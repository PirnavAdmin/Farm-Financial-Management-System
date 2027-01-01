using System.Globalization;
using System.Text;
using AgriMan.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services;
using FarmManagementApi.Services.Finance;

namespace FarmManagementApi.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    [Route("api/Loans")]
    [Tags("14. Loan & Finance (Module 14)")]
    public class LoanController : ControllerBase
    {
        private readonly FarmDbContext _context;
        private readonly IWebHostEnvironment _env;
        private readonly IBankAccountService? _bankAccountService;
        private readonly IAuditService? _auditService;

        private const long MaxDocumentSizeBytes = 10 * 1024 * 1024; // 10 MB

        private static readonly HashSet<string> AllowedLoanStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Active", "Closed", "Overdue", "Pending"
        };

        private static readonly Dictionary<string, HashSet<string>> AllowedDocumentTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            [".pdf"] = new(StringComparer.OrdinalIgnoreCase) { "application/pdf" },
            [".jpg"] = new(StringComparer.OrdinalIgnoreCase) { "image/jpeg", "image/jpg" },
            [".jpeg"] = new(StringComparer.OrdinalIgnoreCase) { "image/jpeg", "image/jpg" },
            [".png"] = new(StringComparer.OrdinalIgnoreCase) { "image/png" },
            [".webp"] = new(StringComparer.OrdinalIgnoreCase) { "image/webp" },
            [".doc"] = new(StringComparer.OrdinalIgnoreCase) { "application/msword", "application/octet-stream" },
            [".docx"] = new(StringComparer.OrdinalIgnoreCase) { "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip" },
            [".xls"] = new(StringComparer.OrdinalIgnoreCase) { "application/vnd.ms-excel", "application/octet-stream" },
            [".xlsx"] = new(StringComparer.OrdinalIgnoreCase) { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/zip" }
        };

        public LoanController(
            FarmDbContext context,
            IWebHostEnvironment env,
            IBankAccountService? bankAccountService = null,
            IAuditService? auditService = null)
        {
            _context = context;
            _env = env;
            _bankAccountService = bankAccountService;
            _auditService = auditService;
        }

        private async Task WriteAuditAsync(string action, string entityType, string entityId, string details)
        {
            if (_auditService == null) return;
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            var ip = HttpContext?.Connection?.RemoteIpAddress?.ToString();
            await _auditService.LogActionAsync(actorId, actorName, action, entityType, entityId, details, ip);
        }

        private static string? ValidateAccountPair(int? bankAccountId, int? cashAccountId)
        {
            if (bankAccountId.HasValue && cashAccountId.HasValue)
                return "Specify either BankAccountId or CashAccountId, not both.";
            if (bankAccountId.HasValue && bankAccountId.Value <= 0)
                return "BankAccountId must be greater than zero.";
            if (cashAccountId.HasValue && cashAccountId.Value <= 0)
                return "CashAccountId must be greater than zero.";
            return null;
        }

        private static string ComputeEffectiveLoanStatus(Loan loan, DateTime today)
        {
            if (string.Equals(loan.Status, "Closed", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(loan.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                return loan.Status;

            if (loan.Installments.Any(i => i.Status != "Paid" && i.DueDate.Date < today))
                return "Overdue";

            return loan.Status;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        private IQueryable<Loan> ApplyLoanScope(IQueryable<Loan> query, FinanceCallerScope scope)
        {
            query = query.Where(l => !l.IsDeleted);

            if (!scope.IsAuthenticated)
                return query;

            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tenantId = scope.TenantId;
                query = query.Where(l => l.TenantId == tenantId);
            }
            else
            {
                query = query.Where(l => l.TenantId == null);
            }

            if (scope.RequiresOwnerFilter)
            {
                var uid = scope.UserId;
                var fid = scope.FarmerId;
                if (uid.HasValue && fid.HasValue)
                {
                    var u = uid.Value;
                    var f = fid.Value;
                    query = query.Where(l => l.OwnerUserId == u || l.FarmerId == f);
                }
                else if (uid.HasValue)
                {
                    var u = uid.Value;
                    query = query.Where(l => l.OwnerUserId == u);
                }
                else if (fid.HasValue)
                {
                    var f = fid.Value;
                    query = query.Where(l => l.FarmerId == f);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }

            return query;
        }

        private static string BuildSafeDisbursementPrefix(string loanNo)
        {
            var normalized = (loanNo ?? string.Empty).Trim().ToUpperInvariant();
            // DisbursementNo column is MaxLength(50): "DSB-" (4) + segment (<=38) + "-" (1) + seq (<=6) <= 49
            if (normalized.Length > 38)
                normalized = normalized[..38];
            return $"DSB-{normalized}-";
        }

        private async Task<Loan?> LoadLoanForUpdateAsync(int loanId)
        {
            if (_context.Database.IsRelational())
            {
                // Acquire InnoDB row lock on the loan row via top-level FOR UPDATE (no .FirstOrDefaultAsync() composition)
                await _context.Loans
                    .FromSqlInterpolated($"SELECT * FROM `loans` WHERE `Id` = {loanId} FOR UPDATE")
                    .ToListAsync();
            }

            return await _context.Loans
                .Include(l => l.Disbursements)
                .Include(l => l.Payments)
                .Include(l => l.Installments)
                .FirstOrDefaultAsync(l => l.Id == loanId && !l.IsDeleted);
        }

        private async Task<string> GenerateNextVoucherNoAsync(string prefix)
        {
            List<string> existingVouchers;
            if (_context.Database.IsRelational())
            {
                var pattern = $"{prefix}%";
                existingVouchers = await _context.Database
                    .SqlQuery<string>($"SELECT `VoucherNo` AS `Value` FROM `loan_payments` WHERE `VoucherNo` LIKE {pattern} FOR UPDATE")
                    .ToListAsync();
            }
            else
            {
                existingVouchers = await _context.LoanPayments
                    .AsNoTracking()
                    .Where(p => p.VoucherNo.StartsWith(prefix))
                    .Select(p => p.VoucherNo)
                    .ToListAsync();
            }

            int maxSeq = 0;
            foreach (var v in existingVouchers)
            {
                if (v.Length > prefix.Length && int.TryParse(v[prefix.Length..], out int seq) && seq > maxSeq)
                    maxSeq = seq;
            }

            return $"{prefix}{(maxSeq + 1):D3}";
        }

        private async Task<string> GenerateNextDisbursementNoAsync(string loanNo)
        {
            var prefix = BuildSafeDisbursementPrefix(loanNo);
            List<string> existing;
            if (_context.Database.IsRelational())
            {
                var pattern = $"{prefix}%";
                existing = await _context.Database
                    .SqlQuery<string>($"SELECT `DisbursementNo` AS `Value` FROM `loan_disbursements` WHERE `DisbursementNo` LIKE {pattern} FOR UPDATE")
                    .ToListAsync();
            }
            else
            {
                existing = await _context.LoanDisbursements
                    .AsNoTracking()
                    .Where(d => d.DisbursementNo.StartsWith(prefix))
                    .Select(d => d.DisbursementNo)
                    .ToListAsync();
            }

            int maxSeq = 0;
            foreach (var dNo in existing)
            {
                if (dNo.Length > prefix.Length && int.TryParse(dNo[prefix.Length..], out int seq) && seq > maxSeq)
                    maxSeq = seq;
            }

            return $"{prefix}{(maxSeq + 1):D3}";
        }

        // =========================================================================
        // 1. LOAN LIST & OVERVIEW
        // =========================================================================

        // GET: api/Loan/next-number
        [HttpGet("next-number")]
        public async Task<IActionResult> GetNextLoanNumber()
        {
            var scope = GetScope();
            var year = DateTime.UtcNow.Year;
            var prefix = $"LOAN-{year}-";
            var query = _context.Loans
                .AsNoTracking()
                .Where(l => l.LoanNo.StartsWith(prefix));

            if (scope.IsAuthenticated)
            {
                if (!string.IsNullOrWhiteSpace(scope.TenantId))
                {
                    var tid = scope.TenantId;
                    query = query.Where(l => l.TenantId == tid);
                }
                else
                {
                    query = query.Where(l => l.TenantId == null);
                }
            }

            var existingNos = await query
                .Select(l => l.LoanNo)
                .ToListAsync();

            int maxSeq = 0;
            foreach (var no in existingNos)
            {
                if (no.Length > prefix.Length && int.TryParse(no[prefix.Length..], out var seq) && seq > maxSeq)
                    maxSeq = seq;
            }

            return Ok(new { nextLoanNo = $"{prefix}{(maxSeq + 1):D3}" });
        }

        // GET: api/Loan/disbursements (All disbursements across scoped active loans)
        [HttpGet("disbursements")]
        public async Task<IActionResult> GetAllDisbursements(
            [FromQuery] string? search = null,
            [FromQuery] string? loanNo = null,
            [FromQuery] string? bank = null,
            [FromQuery] DateTime? fromDate = null,
            [FromQuery] DateTime? toDate = null,
            [FromQuery] int? page = null,
            [FromQuery] int? pageSize = null)
        {
            var scope = GetScope();
            var allowedLoanIds = await ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .Select(l => l.Id)
                .ToListAsync();

            var query = _context.LoanDisbursements
                .AsNoTracking()
                .Include(d => d.Loan)
                .Where(d => allowedLoanIds.Contains(d.LoanId));

            if (!string.IsNullOrWhiteSpace(loanNo))
            {
                var ln = loanNo.Trim().ToLower();
                query = query.Where(d => d.Loan != null && d.Loan.LoanNo.ToLower() == ln);
            }

            if (!string.IsNullOrWhiteSpace(bank) && !bank.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var b = bank.Trim().ToLower();
                query = query.Where(d => (d.BankAccount != null && d.BankAccount.ToLower().Contains(b)) ||
                                         (d.Loan != null && d.Loan.BankLender.ToLower().Contains(b)));
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(d =>
                    d.DisbursementNo.ToLower().Contains(s) ||
                    (d.ReferenceNo != null && d.ReferenceNo.ToLower().Contains(s)) ||
                    (d.BankAccount != null && d.BankAccount.ToLower().Contains(s)) ||
                    (d.Loan != null && (d.Loan.LoanNo.ToLower().Contains(s) || d.Loan.BankLender.ToLower().Contains(s))));
            }

            if (fromDate.HasValue)
                query = query.Where(d => d.DisbursementDate >= fromDate.Value.Date);

            if (toDate.HasValue)
            {
                var end = toDate.Value.TimeOfDay == TimeSpan.Zero ? toDate.Value.Date.AddDays(1).AddTicks(-1) : toDate.Value;
                query = query.Where(d => d.DisbursementDate <= end);
            }

            var totalCount = await query.CountAsync();
            IQueryable<LoanDisbursement> ordered = query.OrderByDescending(d => d.DisbursementDate).ThenByDescending(d => d.Id);

            if (page.HasValue || pageSize.HasValue)
            {
                var safePage = page.GetValueOrDefault(1) > 0 ? page.GetValueOrDefault(1) : 1;
                var safeSize = Math.Clamp(pageSize.GetValueOrDefault(50), 1, 500);
                if (Response != null)
                {
                    Response.Headers["X-Total-Count"] = totalCount.ToString(CultureInfo.InvariantCulture);
                    Response.Headers["X-Page"] = safePage.ToString(CultureInfo.InvariantCulture);
                    Response.Headers["X-Page-Size"] = safeSize.ToString(CultureInfo.InvariantCulture);
                }
                ordered = ordered.Skip((safePage - 1) * safeSize).Take(safeSize);
            }
            else if (Response != null)
            {
                Response.Headers["X-Total-Count"] = totalCount.ToString(CultureInfo.InvariantCulture);
            }

            var rows = await ordered.ToListAsync();
            return Ok(rows.Select(d => new
            {
                id = d.Id,
                loanId = d.LoanId,
                loanNo = d.Loan?.LoanNo ?? string.Empty,
                bankLender = d.Loan?.BankLender ?? string.Empty,
                loanType = d.Loan?.LoanType ?? string.Empty,
                disbursementNo = d.DisbursementNo,
                disbursementDate = d.DisbursementDate,
                disbursedAmount = d.DisbursedAmount,
                bankAccount = d.BankAccount,
                bankAccountId = d.BankAccountId,
                cashAccountId = d.CashAccountId,
                referenceNo = d.ReferenceNo,
                remarks = d.Remarks,
                createdAt = d.CreatedAt
            }));
        }

        // GET: api/Loan/export/csv
        [HttpGet("export/csv")]
        [Produces("text/csv")]
        public async Task<IActionResult> ExportLoansCsv(
            [FromQuery] string? search = null,
            [FromQuery] string? status = null,
            [FromQuery] string? loanType = null,
            [FromQuery] string? bank = null)
        {
            var scope = GetScope();
            var query = ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .Include(l => l.Payments)
                .Include(l => l.Installments)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(l => l.LoanNo.ToLower().Contains(s) || l.BankLender.ToLower().Contains(s) || l.LoanType.ToLower().Contains(s));
            }
            if (!string.IsNullOrWhiteSpace(loanType) && !loanType.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(l => l.LoanType == loanType);
            if (!string.IsNullOrWhiteSpace(bank) && !bank.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(l => l.BankLender == bank);

            var today = DateTime.UtcNow.Date;
            var list = await query.OrderByDescending(l => l.CreatedAt).ToListAsync();
            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                list = list.Where(l => string.Equals(ComputeEffectiveLoanStatus(l, today), status, StringComparison.OrdinalIgnoreCase)).ToList();
            }

            var sb = new StringBuilder();
            sb.AppendLine("LoanNo,BankLender,LoanType,SanctionAmount,DisbursedAmount,OutstandingPrincipal,InterestRate,TenureMonths,RepaymentFrequency,EmiAmount,StartDate,EndDate,Status,TotalPaid");
            foreach (var l in list)
            {
                sb.AppendLine(string.Join(",",
                    FinanceCsvHelper.EscapeQuoted(l.LoanNo),
                    FinanceCsvHelper.EscapeQuoted(l.BankLender),
                    FinanceCsvHelper.EscapeQuoted(l.LoanType),
                    l.SanctionAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    l.DisbursedAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    l.OutstandingPrincipal.ToString("0.00", CultureInfo.InvariantCulture),
                    l.InterestRate.ToString("0.00", CultureInfo.InvariantCulture),
                    l.TenureMonths.ToString(CultureInfo.InvariantCulture),
                    FinanceCsvHelper.EscapeQuoted(l.RepaymentFrequency),
                    l.EmiAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    FinanceCsvHelper.EscapeQuoted(l.StartDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
                    FinanceCsvHelper.EscapeQuoted(l.EndDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
                    FinanceCsvHelper.EscapeQuoted(ComputeEffectiveLoanStatus(l, today)),
                    l.Payments.Sum(p => p.TotalPayment).ToString("0.00", CultureInfo.InvariantCulture)));
            }

            var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
            return File(bytes, "text/csv", $"loans_export_{DateTime.UtcNow:yyyyMMdd_HHmmss}.csv");
        }

        // GET: api/Loan
        [HttpGet]
        public async Task<IActionResult> GetLoans(
            [FromQuery] string? search,
            [FromQuery] string? status,
            [FromQuery] string? loanType,
            [FromQuery] string? bank,
            [FromQuery] int? page = null,
            [FromQuery] int? pageSize = null)
        {
            var scope = GetScope();
            var query = ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .Include(l => l.Disbursements)
                .Include(l => l.Payments)
                .Include(l => l.Installments)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(l => l.LoanNo.ToLower().Contains(s) ||
                                         (l.LoanAccountNo != null && l.LoanAccountNo.ToLower().Contains(s)) ||
                                         l.BankLender.ToLower().Contains(s) ||
                                         l.LoanType.ToLower().Contains(s) ||
                                         (l.Remarks != null && l.Remarks.ToLower().Contains(s)));
            }

            if (!string.IsNullOrWhiteSpace(loanType) && !loanType.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(l => l.LoanType == loanType);
            }

            if (!string.IsNullOrWhiteSpace(bank) && !bank.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(l => l.BankLender == bank);
            }

            var today = DateTime.UtcNow.Date;
            var list = await query.OrderByDescending(l => l.CreatedAt).ToListAsync();

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                list = list.Where(l => string.Equals(ComputeEffectiveLoanStatus(l, today), status, StringComparison.OrdinalIgnoreCase) ||
                                       string.Equals(l.Status, status, StringComparison.OrdinalIgnoreCase)).ToList();
            }

            var totalCount = list.Count;
            if (Response != null)
                Response.Headers["X-Total-Count"] = totalCount.ToString(CultureInfo.InvariantCulture);

            if (page.HasValue || pageSize.HasValue)
            {
                var safePage = page.GetValueOrDefault(1) > 0 ? page.GetValueOrDefault(1) : 1;
                var safeSize = Math.Clamp(pageSize.GetValueOrDefault(50), 1, 500);
                if (Response != null)
                {
                    Response.Headers["X-Page"] = safePage.ToString(CultureInfo.InvariantCulture);
                    Response.Headers["X-Page-Size"] = safeSize.ToString(CultureInfo.InvariantCulture);
                }
                list = list.Skip((safePage - 1) * safeSize).Take(safeSize).ToList();
            }

            var result = list.Select(l =>
            {
                var principalPaid = l.Payments.Sum(p => p.Principal);
                var interestPaid = l.Payments.Sum(p => p.Interest);
                var penaltyPaid = l.Payments.Sum(p => p.Penalty);
                var totalPaid = l.Payments.Sum(p => p.TotalPayment);
                var effectiveStatus = ComputeEffectiveLoanStatus(l, today);

                return new
                {
                    loanId = l.Id,
                    loanNo = l.LoanNo,
                    loanAccountNo = l.LoanAccountNo,
                    bankLender = l.BankLender,
                    bankName = l.BankLender,
                    loanType = l.LoanType,
                    loanPurpose = l.LoanPurpose,
                    sanctionAmount = l.SanctionAmount,
                    disbursedAmount = l.DisbursedAmount,
                    outstandingAmount = l.OutstandingPrincipal,
                    outstandingPrincipal = l.OutstandingPrincipal,
                    interestRate = l.InterestRate,
                    interestType = l.InterestType,
                    tenureMonths = l.TenureMonths,
                    repaymentFrequency = l.RepaymentFrequency,
                    emi = l.EmiAmount,
                    emiAmount = l.EmiAmount,
                    startDate = l.StartDate,
                    endDate = l.EndDate,
                    nextEmiDueDate = l.NextEmiDueDate,
                    processingFees = l.ProcessingFees,
                    status = effectiveStatus,
                    remarks = l.Remarks,
                    closedDate = l.ClosedDate,
                    totalPaid,
                    principalPaid,
                    interestPaid,
                    penaltyPaid,
                    disbursementsCount = l.Disbursements.Count,
                    installmentsCount = l.Installments.Count,
                    paymentsCount = l.Payments.Count
                };
            });

            return Ok(result);
        }

        // GET: api/Loan/summary
        [HttpGet("summary")]
        public async Task<ActionResult<LoanSummaryDto>> GetSummary()
        {
            var scope = GetScope();
            var loans = await ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .Include(l => l.Payments)
                .Include(l => l.Installments)
                .ToListAsync();

            var today = DateTime.UtcNow.Date;

            var activeLoans = loans.Count(l => l.Status == "Active");
            var totalSanctioned = loans.Sum(l => l.SanctionAmount);
            var totalDisbursed = loans.Sum(l => l.DisbursedAmount);
            var totalOutstanding = loans.Sum(l => l.OutstandingPrincipal);

            var allPayments = loans.SelectMany(l => l.Payments).ToList();
            var totalAmountPaid = allPayments.Sum(p => p.TotalPayment);
            var totalPrincipalPaid = allPayments.Sum(p => p.Principal);
            var totalInterestPaid = allPayments.Sum(p => p.Interest + p.Penalty);

            var openInstallments = loans
                .Where(l => !string.Equals(l.Status, "Closed", StringComparison.OrdinalIgnoreCase)
                         && !string.Equals(l.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                .SelectMany(l => l.Installments)
                .ToList();
            var upcomingCount = openInstallments.Count(i => i.Status != "Paid" && i.DueDate >= today && i.DueDate <= today.AddDays(30));
            var overdueCount = openInstallments.Count(i => i.Status == "Overdue" || (i.Status != "Paid" && i.DueDate < today));

            return Ok(new LoanSummaryDto
            {
                ActiveLoans = activeLoans,
                TotalLoans = loans.Count,
                TotalSanctioned = totalSanctioned,
                TotalDisbursed = totalDisbursed,
                TotalOutstanding = totalOutstanding,
                TotalAmountPaid = totalAmountPaid,
                TotalPrincipalPaid = totalPrincipalPaid,
                TotalInterestPaid = totalInterestPaid,
                UpcomingPaymentsCount = upcomingCount,
                OverdueInstallmentsCount = overdueCount
            });
        }

        // GET: api/Loan/payments
        [HttpGet("payments")]
        public async Task<IActionResult> GetPayments(
            [FromQuery] string? search,
            [FromQuery] string? loanNo,
            [FromQuery] string? paymentMode)
        {
            var scope = GetScope();
            var allowedLoanIds = await ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .Select(l => l.Id)
                .ToListAsync();

            var query = _context.LoanPayments
                .Include(p => p.Loan)
                .AsNoTracking()
                .Where(p => allowedLoanIds.Contains(p.LoanId));

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(p => p.VoucherNo.ToLower().Contains(s) ||
                                         p.Loan!.LoanNo.ToLower().Contains(s) ||
                                         p.PaymentMode.ToLower().Contains(s) ||
                                         (p.ReferenceNo != null && p.ReferenceNo.ToLower().Contains(s)) ||
                                         (p.Remarks != null && p.Remarks.ToLower().Contains(s)));
            }

            if (!string.IsNullOrWhiteSpace(loanNo) && !loanNo.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(p => p.Loan!.LoanNo == loanNo);
            }

            if (!string.IsNullOrWhiteSpace(paymentMode) && !paymentMode.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(p => p.PaymentMode == paymentMode);
            }

            var payments = await query.OrderByDescending(p => p.PaymentDate).ThenByDescending(p => p.Id).ToListAsync();

            var result = payments.Select(p => new
            {
                paymentId = p.Id,
                id = p.VoucherNo,
                voucherNo = p.VoucherNo,
                loanId = p.LoanId,
                loanNo = p.Loan?.LoanNo ?? string.Empty,
                bankName = p.Loan?.BankLender ?? string.Empty,
                paymentDate = p.PaymentDate,
                installmentNumber = p.InstallmentNumber,
                principal = p.Principal,
                interest = p.Interest,
                penalty = p.Penalty,
                totalPayment = p.TotalPayment,
                paymentMode = p.PaymentMode,
                referenceNo = p.ReferenceNo,
                remarks = p.Remarks,
                paymentType = p.PaymentType,
                createdAt = p.CreatedAt
            });

            return Ok(result);
        }

        // GET: api/Loan/payment-summary
        [HttpGet("payment-summary")]
        public async Task<ActionResult<LoanPaymentSummaryDto>> GetPaymentSummary()
        {
            var scope = GetScope();
            var allowedLoanIds = await ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .Select(l => l.Id)
                .ToListAsync();

            var payments = await _context.LoanPayments
                .AsNoTracking()
                .Where(p => allowedLoanIds.Contains(p.LoanId))
                .ToListAsync();

            return Ok(new LoanPaymentSummaryDto
            {
                TotalPaymentsCount = payments.Count,
                TotalAmountPaid = payments.Sum(p => p.TotalPayment),
                PrincipalReductions = payments.Sum(p => p.Principal),
                InterestAndCharges = payments.Sum(p => p.Interest + p.Penalty)
            });
        }

        // GET: api/Loan/{id}
        [HttpGet("{id}")]
        public async Task<IActionResult> GetLoanById(int id)
        {
            var scope = GetScope();
            var loan = await ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .Include(l => l.Disbursements)
                .Include(l => l.Installments.OrderBy(i => i.InstallmentNumber))
                .Include(l => l.Payments.OrderByDescending(p => p.PaymentDate))
                .Include(l => l.Documents)
                .FirstOrDefaultAsync(l => l.Id == id);

            if (loan == null) return NotFound(new { message = $"Loan with ID {id} was not found." });

            var principalPaid = loan.Payments.Sum(p => p.Principal);
            var interestPaid = loan.Payments.Sum(p => p.Interest);
            var penaltyPaid = loan.Payments.Sum(p => p.Penalty);
            var totalPaid = loan.Payments.Sum(p => p.TotalPayment);
            var todayUtc = DateTime.UtcNow.Date;
            var effectiveLoanStatus = string.Equals(loan.Status, "Active", StringComparison.OrdinalIgnoreCase) &&
                loan.Installments.Any(i => !string.Equals(i.Status, "Paid", StringComparison.OrdinalIgnoreCase) && i.DueDate.Date < todayUtc)
                    ? "Overdue"
                    : loan.Status;

            return Ok(new
            {
                loanId = loan.Id,
                loanNo = loan.LoanNo,
                loanAccountNo = loan.LoanAccountNo,
                bankLender = loan.BankLender,
                bankName = loan.BankLender,
                loanType = loan.LoanType,
                loanPurpose = loan.LoanPurpose,
                sanctionAmount = loan.SanctionAmount,
                disbursedAmount = loan.DisbursedAmount,
                outstandingAmount = loan.OutstandingPrincipal,
                outstandingPrincipal = loan.OutstandingPrincipal,
                interestRate = loan.InterestRate,
                interestType = loan.InterestType,
                tenureMonths = loan.TenureMonths,
                repaymentFrequency = loan.RepaymentFrequency,
                emi = loan.EmiAmount,
                emiAmount = loan.EmiAmount,
                startDate = loan.StartDate,
                endDate = loan.EndDate,
                nextEmiDueDate = loan.NextEmiDueDate,
                processingFees = loan.ProcessingFees,
                status = effectiveLoanStatus,
                remarks = loan.Remarks,
                closedDate = loan.ClosedDate,
                closureCertificateUrl = loan.ClosureCertificateUrl,
                closureRemarks = loan.ClosureRemarks,
                totalPaid,
                principalPaid,
                interestPaid,
                penaltyPaid,
                disbursements = loan.Disbursements.Select(d => new
                {
                    d.Id,
                    d.DisbursementNo,
                    d.DisbursementDate,
                    d.DisbursedAmount,
                    d.BankAccount,
                    d.ReferenceNo,
                    d.Remarks
                }),
                installments = loan.Installments.Select(i => new
                {
                    i.Id,
                    i.InstallmentNumber,
                    i.DueDate,
                    i.OpeningPrincipal,
                    i.PrincipalAmount,
                    i.InterestAmount,
                    i.EmiAmount,
                    i.PaidAmount,
                    i.RemainingAmount,
                    i.ClosingPrincipal,
                    Status = !string.Equals(i.Status, "Paid", StringComparison.OrdinalIgnoreCase) &&
                             !string.Equals(i.Status, "Partially Paid", StringComparison.OrdinalIgnoreCase) &&
                             i.DueDate.Date < todayUtc
                        ? "Overdue"
                        : i.Status,
                    i.PaidDate
                }),
                payments = loan.Payments.Select(p => new
                {
                    paymentId = p.Id,
                    id = p.VoucherNo,
                    voucherNo = p.VoucherNo,
                    p.PaymentDate,
                    p.InstallmentNumber,
                    p.Principal,
                    p.Interest,
                    p.Penalty,
                    p.TotalPayment,
                    p.PaymentMode,
                    p.ReferenceNo,
                    p.Remarks,
                    p.PaymentType
                }),
                documents = loan.Documents.Select(doc => new
                {
                    doc.Id,
                    doc.DocumentName,
                    doc.DocumentType,
                    FileUrl = $"/api/Loan/{loan.Id}/documents/{doc.Id}/download",
                    DownloadUrl = $"/api/Loan/{loan.Id}/documents/{doc.Id}/download",
                    doc.UploadedAt
                })
            });
        }

        // =========================================================================
        // 2. CREATE, EDIT & DELETE LOAN
        // =========================================================================

        private void RebuildRemainingInstallments(Loan loan, decimal? explicitEmiOverride = null)
        {
            var settledInstallments = loan.Installments
                .Where(i => i.Status == "Paid" || i.Status == "Partially Paid")
                .OrderBy(i => i.InstallmentNumber)
                .ToList();

            var unpaidInstallments = loan.Installments
                .Where(i => i.Status != "Paid" && i.Status != "Partially Paid")
                .ToList();
            if (unpaidInstallments.Count > 0)
            {
                _context.LoanInstallments.RemoveRange(unpaidInstallments);
            }

            if (loan.OutstandingPrincipal <= 0m || string.Equals(loan.Status, "Closed", StringComparison.OrdinalIgnoreCase))
            {
                loan.NextEmiDueDate = null;
                return;
            }

            // Subtract unpaid principal already committed to preserved Partially Paid installments so it isn't double-scheduled
            decimal partialPendingPrincipal = settledInstallments
                .Where(i => i.Status == "Partially Paid")
                .Sum(i =>
                {
                    decimal principalAlreadyCovered = Math.Max(0m, i.PaidAmount - i.InterestAmount);
                    decimal principalStillDue = Math.Max(0m, i.PrincipalAmount - principalAlreadyCovered);
                    return Math.Min(principalStillDue, i.RemainingAmount);
                });

            decimal principalToSchedule = Math.Round(
                Math.Max(0m, loan.OutstandingPrincipal - partialPendingPrincipal),
                2,
                MidpointRounding.AwayFromZero);

            if (principalToSchedule <= 0m)
            {
                loan.NextEmiDueDate = settledInstallments
                    .Where(i => i.Status == "Partially Paid")
                    .OrderBy(i => i.DueDate)
                    .FirstOrDefault()?.DueDate;
                return;
            }

            int totalPeriods = LoanCalculationService.GetTotalPeriods(loan.TenureMonths, loan.RepaymentFrequency);
            int maxSettledNo = settledInstallments.Count > 0 ? settledInstallments.Max(i => i.InstallmentNumber) : 0;
            int startingNo = maxSettledNo + 1;
            int remainingPeriods = Math.Max(1, totalPeriods - settledInstallments.Count);
            DateTime anchorDate = settledInstallments.Count > 0
                ? settledInstallments.Last().DueDate
                : loan.StartDate;

            int periodsPerYear = LoanCalculationService.GetPeriodsPerYear(loan.RepaymentFrequency);
            int monthsPerPeriod = Math.Max(1, 12 / periodsPerYear);
            decimal recalculatedEmi = explicitEmiOverride.HasValue && explicitEmiOverride.Value > 0m
                ? Math.Round(explicitEmiOverride.Value, 2, MidpointRounding.AwayFromZero)
                : LoanCalculationService.CalculateEmi(
                    principalToSchedule,
                    loan.InterestRate,
                    remainingPeriods * monthsPerPeriod,
                    loan.RepaymentFrequency);

            loan.EmiAmount = recalculatedEmi;

            var newSchedule = LoanCalculationService.GenerateRemainingSchedule(
                loan,
                principalToSchedule,
                startingNo,
                anchorDate,
                remainingPeriods,
                recalculatedEmi);

            foreach (var inst in newSchedule)
            {
                _context.LoanInstallments.Add(inst);
            }

            var earliestPartialDue = settledInstallments
                .Where(i => i.Status == "Partially Paid")
                .OrderBy(i => i.DueDate)
                .Select(i => (DateTime?)i.DueDate)
                .FirstOrDefault();

            var firstNewDue = newSchedule.FirstOrDefault()?.DueDate;
            loan.NextEmiDueDate = earliestPartialDue.HasValue && firstNewDue.HasValue
                ? (earliestPartialDue.Value <= firstNewDue.Value ? earliestPartialDue : firstNewDue)
                : (earliestPartialDue ?? firstNewDue);
        }

        // POST: api/Loan
        [HttpPost]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> CreateLoan([FromBody] CreateLoanDto dto)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            if (string.IsNullOrWhiteSpace(dto.LoanNo))
                return BadRequest(new { message = "Loan Number is required." });

            if (string.IsNullOrWhiteSpace(dto.BankLender))
                return BadRequest(new { message = "Bank/Lender is required." });

            if (dto.SanctionAmount <= 0m)
                return BadRequest(new { message = "Sanction amount must be greater than zero." });

            if (dto.InterestRate < 0m || dto.InterestRate > 100m)
                return BadRequest(new { message = "Interest rate must be between 0% and 100%." });

            if (dto.ProcessingFees < 0m)
                return BadRequest(new { message = "Processing fees cannot be negative." });

            if (dto.StartDate == default || dto.StartDate < new DateTime(1990, 1, 1) || dto.StartDate > DateTime.UtcNow.AddYears(5))
                return BadRequest(new { message = "Loan start date is invalid." });

            var tenure = dto.TenureMonths == 0 ? 12 : dto.TenureMonths;
            if (tenure < 1 || tenure > LoanCalculationService.MaxTenureMonths)
                return BadRequest(new { message = $"Tenure months must be between 1 and {LoanCalculationService.MaxTenureMonths}." });

            var endDate = dto.EndDate ?? dto.StartDate.AddMonths(tenure);
            if (endDate < dto.StartDate)
                return BadRequest(new { message = "Loan end date cannot be earlier than start date." });

            var disbursed = Math.Round(dto.DisbursedAmount ?? dto.SanctionAmount, 2, MidpointRounding.AwayFromZero);
            if (disbursed < 0m || disbursed > dto.SanctionAmount)
                return BadRequest(new { message = "Disbursed amount must be between 0 and the sanction amount." });

            var outstanding = Math.Round(dto.OutstandingAmount ?? disbursed, 2, MidpointRounding.AwayFromZero);
            if (outstanding < 0m || outstanding > disbursed)
                return BadRequest(new { message = "Outstanding amount must be between 0 and the disbursed amount." });

            if (dto.Emi.HasValue && dto.Emi.Value < 0m)
                return BadRequest(new { message = "EMI amount cannot be negative." });

            if (!string.IsNullOrWhiteSpace(dto.Status) && !AllowedLoanStatuses.Contains(dto.Status.Trim()))
                return BadRequest(new { message = $"Invalid loan status '{dto.Status}'. Allowed: Active, Closed, Overdue, Pending." });

            var frequency = string.IsNullOrWhiteSpace(dto.RepaymentFrequency) ? "Monthly" : dto.RepaymentFrequency.Trim();
            var principalForEmi = outstanding;

            if (dto.Emi.HasValue && dto.Emi.Value > 0m && principalForEmi > 0m
                && !LoanCalculationService.IsValidCustomEmi(principalForEmi, dto.InterestRate, frequency, dto.Emi.Value))
            {
                var firstInterest = LoanCalculationService.ComputeFirstPeriodInterest(principalForEmi, dto.InterestRate, frequency);
                return BadRequest(new { message = $"Custom EMI (₹{dto.Emi.Value:N2}) must exceed first-period interest (₹{firstInterest:N2}) to prevent negative amortization." });
            }

            var emi = dto.Emi.HasValue && dto.Emi.Value > 0m
                ? Math.Round(dto.Emi.Value, 2, MidpointRounding.AwayFromZero)
                : (principalForEmi > 0m ? LoanCalculationService.CalculateEmi(principalForEmi, dto.InterestRate, tenure, frequency) : 0m);

            var initialStatus = disbursed == 0m && outstanding == 0m
                ? (string.IsNullOrWhiteSpace(dto.Status) ? "Pending" : dto.Status.Trim())
                : (outstanding <= 0m ? "Closed" : (string.IsNullOrWhiteSpace(dto.Status) ? "Active" : dto.Status.Trim()));

            DateTime? closedDate = string.Equals(initialStatus, "Closed", StringComparison.OrdinalIgnoreCase)
                ? DateTime.UtcNow
                : null;

            DateTime? nextDueDate = principalForEmi > 0m && !string.Equals(initialStatus, "Closed", StringComparison.OrdinalIgnoreCase)
                ? LoanCalculationService.GetPeriodDueDate(dto.StartDate, 1, frequency)
                : null;

            var accErr = ValidateAccountPair(dto.BankAccountId, dto.CashAccountId);
            if (accErr != null)
                return BadRequest(new { message = accErr });

            var scope = GetScope();
            var normalizedLoanNo = dto.LoanNo.Trim();
            var targetFarmerId = scope.RequiresOwnerFilter ? scope.FarmerId : (dto.FarmerId ?? scope.FarmerId);

            Loan? createdLoan = null;
            var createResult = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var loanDupQuery = _context.Loans.Where(l => l.LoanNo.ToLower() == normalizedLoanNo.ToLower());
                    if (scope.IsAuthenticated)
                    {
                        loanDupQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                            ? loanDupQuery.Where(l => l.TenantId == scope.TenantId)
                            : loanDupQuery.Where(l => l.TenantId == null);
                    }
                    var existing = await loanDupQuery.AnyAsync();
                    if (existing)
                    {
                        return (false, (IActionResult)Conflict(new { message = $"Loan Number '{normalizedLoanNo}' already exists." }));
                    }

                    var loan = new Loan
                    {
                        LoanNo = normalizedLoanNo,
                        LoanAccountNo = dto.LoanAccountNo?.Trim(),
                        BankLender = dto.BankLender.Trim(),
                        LoanType = dto.LoanType,
                        LoanPurpose = dto.LoanPurpose,
                        SanctionAmount = Math.Round(dto.SanctionAmount, 2, MidpointRounding.AwayFromZero),
                        DisbursedAmount = disbursed,
                        OutstandingPrincipal = outstanding,
                        InterestRate = dto.InterestRate,
                        InterestType = dto.InterestType ?? "Fixed",
                        TenureMonths = tenure,
                        RepaymentFrequency = frequency,
                        EmiAmount = emi,
                        StartDate = dto.StartDate,
                        EndDate = endDate,
                        NextEmiDueDate = nextDueDate,
                        ProcessingFees = Math.Round(dto.ProcessingFees, 2, MidpointRounding.AwayFromZero),
                        Status = initialStatus,
                        ClosedDate = closedDate,
                        Remarks = dto.Remarks,
                        FarmerId = targetFarmerId,
                        OwnerUserId = scope.UserId,
                        TenantId = scope.TenantId,
                        RowVersion = 1,
                        IsDeleted = false,
                        CreatedAt = DateTime.UtcNow
                    };

                    // Add Initial Disbursement if amount disbursed > 0
                    if (disbursed > 0m)
                    {
                        loan.Disbursements.Add(new LoanDisbursement
                        {
                            DisbursementNo = $"{BuildSafeDisbursementPrefix(normalizedLoanNo)}001",
                            DisbursementDate = dto.StartDate,
                            DisbursedAmount = disbursed,
                            BankAccount = dto.BankLender.Trim(),
                            BankAccountId = dto.BankAccountId,
                            CashAccountId = dto.CashAccountId,
                            ReferenceNo = "INITIAL-SANCTION-DISBURSAL",
                            Remarks = "Initial loan disbursement",
                            CreatedAt = DateTime.UtcNow
                        });
                    }

                    // Generate Amortization Repayment Schedule (returns empty if undisbursed or already closed)
                    var schedule = LoanCalculationService.GenerateSchedule(loan);
                    foreach (var inst in schedule)
                    {
                        loan.Installments.Add(inst);
                    }

                    _context.Loans.Add(loan);
                    await _context.SaveChangesAsync();

                    if (disbursed > 0m && _bankAccountService != null && (dto.BankAccountId.HasValue || dto.CashAccountId.HasValue))
                    {
                        var kind = dto.CashAccountId.HasValue ? "Cash" : "Bank";
                        var accountId = dto.CashAccountId ?? dto.BankAccountId!.Value;
                        var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                            kind,
                            accountId,
                            isWithdrawal: false,
                            new CreateBankTransactionDto
                            {
                                TransactionDate = dto.StartDate,
                                Amount = disbursed,
                                TransactionType = "Loan Disbursement",
                                Category = "Loan Finance",
                                Mode = "Bank Transfer",
                                Description = $"Initial disbursement for Loan {loan.LoanNo} ({loan.BankLender})",
                                LinkedRef = loan.LoanNo,
                                IdempotencyKey = $"LN-INIT-{loan.Id}"
                            });
                        if (error != null)
                            return (false, (IActionResult)StatusCode(statusCode, new { message = error }));
                    }

                    createdLoan = loan;
                    return (true, (IActionResult)CreatedAtAction(nameof(GetLoanById), new { id = loan.Id }, new { loanId = loan.Id, loanNo = loan.LoanNo }));
                },
                maxAttempts: 3);

            if (createdLoan != null)
            {
                await WriteAuditAsync("CREATE", "Loan", createdLoan.Id.ToString(), $"Created loan {createdLoan.LoanNo} sanctioned ₹{createdLoan.SanctionAmount:N2}, disbursed ₹{createdLoan.DisbursedAmount:N2}");
            }

            return createResult;
        }

        // PUT: api/Loan/{id}
        [HttpPut("{id}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> UpdateLoan(int id, [FromBody] UpdateLoanDto dto)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            if (string.IsNullOrWhiteSpace(dto.LoanNo))
                return BadRequest(new { message = "Loan Number is required." });

            if (string.IsNullOrWhiteSpace(dto.BankLender))
                return BadRequest(new { message = "Bank/Lender is required." });

            if (dto.SanctionAmount <= 0m)
                return BadRequest(new { message = "Sanction amount must be greater than zero." });

            if (dto.InterestRate < 0m || dto.InterestRate > 100m)
                return BadRequest(new { message = "Interest rate must be between 0% and 100%." });

            if (dto.ProcessingFees < 0m)
                return BadRequest(new { message = "Processing fees cannot be negative." });

            if (dto.TenureMonths < 1 || dto.TenureMonths > LoanCalculationService.MaxTenureMonths)
                return BadRequest(new { message = $"Tenure months must be between 1 and {LoanCalculationService.MaxTenureMonths}." });

            if (dto.StartDate == default || dto.StartDate < new DateTime(1990, 1, 1) || dto.StartDate > DateTime.UtcNow.AddYears(5))
                return BadRequest(new { message = "Loan start date is invalid." });

            if (dto.EndDate.HasValue && dto.EndDate.Value < dto.StartDate)
                return BadRequest(new { message = "Loan end date cannot be earlier than start date." });

            if (dto.DisbursedAmount.HasValue && (dto.DisbursedAmount.Value < 0m || dto.DisbursedAmount.Value > dto.SanctionAmount))
                return BadRequest(new { message = "Disbursed amount must be between 0 and the sanction amount." });

            if (dto.OutstandingAmount.HasValue && (dto.OutstandingAmount.Value < 0m || dto.OutstandingAmount.Value > dto.SanctionAmount))
                return BadRequest(new { message = "Outstanding amount must be between 0 and the sanction amount." });

            if (dto.Emi.HasValue && dto.Emi.Value < 0m)
                return BadRequest(new { message = "EMI amount cannot be negative." });

            if (!string.IsNullOrWhiteSpace(dto.Status) && !AllowedLoanStatuses.Contains(dto.Status.Trim()))
                return BadRequest(new { message = $"Invalid loan status '{dto.Status}'. Allowed: Active, Closed, Overdue, Pending." });

            var scope = GetScope();

            return await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var loan = await LoadLoanForUpdateAsync(id);
                    if (loan == null || !scope.CanAccessRecord(loan.OwnerUserId, loan.FarmerId, loan.TenantId, forWrite: true))
                        return (false, (IActionResult)NotFound(new { message = $"Loan with ID {id} was not found." }));

                    if (!string.Equals(loan.LoanNo, dto.LoanNo.Trim(), StringComparison.OrdinalIgnoreCase))
                    {
                        var loanDupQuery = _context.Loans.Where(l => l.Id != id && l.LoanNo.ToLower() == dto.LoanNo.Trim().ToLower());
                        if (scope.IsAuthenticated)
                        {
                            loanDupQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                                ? loanDupQuery.Where(l => l.TenantId == scope.TenantId)
                                : loanDupQuery.Where(l => l.TenantId == null);
                        }
                        var duplicate = await loanDupQuery.AnyAsync();
                        if (duplicate) return (false, (IActionResult)Conflict(new { message = $"Loan Number '{dto.LoanNo}' already exists on another loan." }));
                        loan.LoanNo = dto.LoanNo.Trim();
                    }

                    var targetDisbursed = dto.DisbursedAmount.HasValue
                        ? Math.Round(dto.DisbursedAmount.Value, 2, MidpointRounding.AwayFromZero)
                        : loan.DisbursedAmount;

                    if (loan.Disbursements.Any() && targetDisbursed != loan.DisbursedAmount)
                    {
                        return (false, (IActionResult)BadRequest(new
                        {
                            message = "Disbursed amount cannot be edited directly once disbursement records exist. Add or delete disbursements via the disbursements endpoint."
                        }));
                    }

                    if (dto.SanctionAmount < targetDisbursed)
                        return (false, (IActionResult)BadRequest(new { message = $"Sanction amount (₹{dto.SanctionAmount:N2}) cannot be reduced below disbursed amount (₹{targetDisbursed:N2})." }));

                    var newSanction = Math.Round(dto.SanctionAmount, 2, MidpointRounding.AwayFromZero);
                    var newFrequency = string.IsNullOrWhiteSpace(dto.RepaymentFrequency) ? loan.RepaymentFrequency : dto.RepaymentFrequency.Trim();
                    var newOutstanding = dto.OutstandingAmount.HasValue
                        ? Math.Round(dto.OutstandingAmount.Value, 2, MidpointRounding.AwayFromZero)
                        : loan.OutstandingPrincipal;

                    if (newOutstanding > targetDisbursed)
                        return (false, (IActionResult)BadRequest(new { message = $"Outstanding amount (₹{newOutstanding:N2}) cannot exceed disbursed amount (₹{targetDisbursed:N2})." }));

                    var explicitEmi = dto.Emi.HasValue && dto.Emi.Value > 0m
                        ? Math.Round(dto.Emi.Value, 2, MidpointRounding.AwayFromZero)
                        : (decimal?)null;

                    if (explicitEmi.HasValue && newOutstanding > 0m
                        && !LoanCalculationService.IsValidCustomEmi(newOutstanding, dto.InterestRate, newFrequency, explicitEmi.Value))
                    {
                        var firstInterest = LoanCalculationService.ComputeFirstPeriodInterest(newOutstanding, dto.InterestRate, newFrequency);
                        return (false, (IActionResult)BadRequest(new { message = $"Custom EMI (₹{explicitEmi.Value:N2}) must exceed first-period interest (₹{firstInterest:N2}) to prevent negative amortization." }));
                    }

                    bool scheduleTermsChanged =
                        loan.SanctionAmount != newSanction ||
                        loan.DisbursedAmount != targetDisbursed ||
                        loan.OutstandingPrincipal != newOutstanding ||
                        loan.InterestRate != dto.InterestRate ||
                        loan.TenureMonths != dto.TenureMonths ||
                        !string.Equals(loan.RepaymentFrequency, newFrequency, StringComparison.OrdinalIgnoreCase) ||
                        loan.StartDate.Date != dto.StartDate.Date ||
                        (explicitEmi.HasValue && loan.EmiAmount != explicitEmi.Value);

                    loan.LoanAccountNo = dto.LoanAccountNo?.Trim();
                    loan.BankLender = dto.BankLender.Trim();
                    loan.LoanType = dto.LoanType;
                    loan.LoanPurpose = dto.LoanPurpose;
                    loan.SanctionAmount = newSanction;
                    loan.DisbursedAmount = targetDisbursed;
                    loan.OutstandingPrincipal = newOutstanding;
                    loan.InterestRate = dto.InterestRate;
                    loan.InterestType = dto.InterestType;
                    loan.TenureMonths = dto.TenureMonths;
                    loan.RepaymentFrequency = newFrequency;
                    loan.StartDate = dto.StartDate;
                    loan.EndDate = dto.EndDate ?? dto.StartDate.AddMonths(dto.TenureMonths);
                    loan.ProcessingFees = Math.Round(dto.ProcessingFees, 2, MidpointRounding.AwayFromZero);
                    loan.Remarks = dto.Remarks;

                    if (!string.IsNullOrWhiteSpace(dto.Status))
                    {
                        loan.Status = dto.Status.Trim();
                    }

                    if (loan.OutstandingPrincipal <= 0m && loan.DisbursedAmount > 0m)
                    {
                        loan.Status = "Closed";
                        loan.ClosedDate ??= DateTime.UtcNow;
                        loan.NextEmiDueDate = null;
                    }
                    else if (loan.OutstandingPrincipal > 0m && string.Equals(loan.Status, "Closed", StringComparison.OrdinalIgnoreCase))
                    {
                        loan.Status = "Active";
                        loan.ClosedDate = null;
                    }

                    if (scheduleTermsChanged)
                    {
                        // Pass explicitEmi only if the caller specifically changed EMI; otherwise recalculate EMI for the new terms
                        decimal? emiOverride = explicitEmi.HasValue && explicitEmi.Value != loan.EmiAmount
                            ? explicitEmi
                            : null;
                        RebuildRemainingInstallments(loan, emiOverride);
                    }
                    else if (explicitEmi.HasValue)
                    {
                        loan.EmiAmount = explicitEmi.Value;
                    }

                    loan.RowVersion++;
                    loan.UpdatedAt = DateTime.UtcNow;

                    await _context.SaveChangesAsync();

                    return (true, (IActionResult)Ok(new { message = "Loan updated successfully", loanId = loan.Id, emiAmount = loan.EmiAmount, status = loan.Status }));
                },
                maxAttempts: 5);
        }

        // DELETE: api/Loan/{id}
        [HttpDelete("{id}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        public async Task<IActionResult> DeleteLoan(int id)
        {
            var scope = GetScope();

            return await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var loan = await LoadLoanForUpdateAsync(id);
                    if (loan == null || !scope.CanAccessRecord(loan.OwnerUserId, loan.FarmerId, loan.TenantId, forWrite: true))
                        return (false, (IActionResult)NotFound(new { message = $"Loan with ID {id} was not found." }));

                    // Financial Safety Restriction: Never delete loans with recorded financial payments or disbursements
                    if (loan.Payments.Any())
                    {
                        return (false, (IActionResult)Conflict(new
                        {
                            message = $"Cannot delete loan '{loan.LoanNo}' because {loan.Payments.Count} financial payment transactions have already been recorded. Use Loan Closure or settlement instead."
                        }));
                    }

                    if (loan.Disbursements.Any())
                    {
                        return (false, (IActionResult)Conflict(new
                        {
                            message = $"Cannot delete loan '{loan.LoanNo}' because {loan.Disbursements.Count} disbursement transaction(s) have already been recorded. Close the loan instead."
                        }));
                    }

                    loan.IsDeleted = true;
                    loan.DeletedAt = DateTime.UtcNow;
                    loan.Status = "Cancelled";
                    loan.NextEmiDueDate = null;
                    loan.RowVersion++;
                    loan.UpdatedAt = DateTime.UtcNow;

                    await _context.SaveChangesAsync();

                    return (true, (IActionResult)Ok(new { message = $"Loan '{loan.LoanNo}' archived (soft-deleted) successfully." }));
                },
                maxAttempts: 5);
        }

        // =========================================================================
        // 3. DISBURSEMENT MANAGEMENT
        // =========================================================================

        // GET: api/Loan/{loanId}/disbursements
        [HttpGet("{loanId}/disbursements")]
        public async Task<IActionResult> GetDisbursements(int loanId)
        {
            var scope = GetScope();
            var exists = await ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .AnyAsync(l => l.Id == loanId);
            if (!exists) return NotFound(new { message = $"Loan with ID {loanId} was not found." });

            var disbursements = await _context.LoanDisbursements
                .Where(d => d.LoanId == loanId)
                .OrderByDescending(d => d.DisbursementDate)
                .AsNoTracking()
                .ToListAsync();

            return Ok(disbursements);
        }

        // POST: api/Loan/{loanId}/disbursements
        [HttpPost("{loanId}/disbursements")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> RecordDisbursement(int loanId, [FromBody] RecordDisbursementDto dto)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            var accErr = ValidateAccountPair(dto.BankAccountId, dto.CashAccountId);
            if (accErr != null)
                return BadRequest(new { message = accErr });

            var disbursedAmt = Math.Round(dto.DisbursedAmount, 2, MidpointRounding.AwayFromZero);
            if (disbursedAmt <= 0m)
                return BadRequest(new { message = "Disbursement amount must be greater than zero." });

            var scope = GetScope();
            var autoGeneratedNo = string.IsNullOrWhiteSpace(dto.DisbursementNo);
            string? auditDetail = null;

            var result = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var loan = await LoadLoanForUpdateAsync(loanId);
                    if (loan == null || !scope.CanAccessRecord(loan.OwnerUserId, loan.FarmerId, loan.TenantId, forWrite: true))
                        return (false, NotFound(new { message = $"Loan with ID {loanId} was not found." }));

                    if (loan.Status == "Closed")
                        return (false, BadRequest(new { message = "Cannot record a disbursement on a Closed loan." }));

                    if (dto.DisbursementDate < loan.StartDate.Date || dto.DisbursementDate > DateTime.UtcNow.AddYears(1))
                        return (false, BadRequest(new { message = "Disbursement date cannot be earlier than loan start date or more than 1 year in the future." }));

                    var currentDisbursed = loan.Disbursements.Sum(d => d.DisbursedAmount);
                    if (currentDisbursed + disbursedAmt > loan.SanctionAmount)
                    {
                        return (false, BadRequest(new
                        {
                            message = $"Total disbursements (₹{currentDisbursed + disbursedAmt:N2}) would exceed the Sanctioned Amount (₹{loan.SanctionAmount:N2}). Requires authorized sanction revision."
                        }));
                    }

                    var dsbNo = autoGeneratedNo
                        ? await GenerateNextDisbursementNoAsync(loan.LoanNo)
                        : dto.DisbursementNo!.Trim();

                    var dupDisbNo = await _context.LoanDisbursements.AnyAsync(d => d.DisbursementNo.ToLower() == dsbNo.ToLower());
                    if (dupDisbNo)
                    {
                        if (autoGeneratedNo)
                            throw new DbUpdateException("Duplicate entry for generated disbursement number.");
                        return (false, Conflict(new { message = $"Disbursement number '{dsbNo}' already exists." }));
                    }

                    if (!string.IsNullOrWhiteSpace(dto.ReferenceNo))
                    {
                        var refTrimmed = dto.ReferenceNo.Trim();
                        var dupRef = loan.Disbursements.Any(d => !string.IsNullOrWhiteSpace(d.ReferenceNo)
                            && d.ReferenceNo.Equals(refTrimmed, StringComparison.OrdinalIgnoreCase));
                        if (dupRef)
                            return (false, Conflict(new { message = $"Disbursement reference '{refTrimmed}' is already recorded on this loan." }));
                    }

                    var disbursement = new LoanDisbursement
                    {
                        LoanId = loanId,
                        DisbursementNo = dsbNo,
                        DisbursementDate = dto.DisbursementDate,
                        DisbursedAmount = disbursedAmt,
                        BankAccount = dto.BankAccount ?? loan.BankLender,
                        BankAccountId = dto.BankAccountId,
                        CashAccountId = dto.CashAccountId,
                        ReferenceNo = dto.ReferenceNo?.Trim(),
                        Remarks = dto.Remarks,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.LoanDisbursements.Add(disbursement);

                    // Update loan disbursed and outstanding principal safely
                    loan.DisbursedAmount = Math.Round(currentDisbursed + disbursedAmt, 2, MidpointRounding.AwayFromZero);
                    loan.OutstandingPrincipal = Math.Round(loan.OutstandingPrincipal + disbursedAmt, 2, MidpointRounding.AwayFromZero);
                    if (loan.Status == "Pending") loan.Status = "Active";
                    loan.RowVersion++;
                    loan.UpdatedAt = DateTime.UtcNow;

                    RebuildRemainingInstallments(loan);

                    await _context.SaveChangesAsync();

                    if (_bankAccountService != null && (dto.BankAccountId.HasValue || dto.CashAccountId.HasValue))
                    {
                        var kind = dto.CashAccountId.HasValue ? "Cash" : "Bank";
                        var accountId = dto.CashAccountId ?? dto.BankAccountId!.Value;
                        var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                            kind,
                            accountId,
                            isWithdrawal: false,
                            new CreateBankTransactionDto
                            {
                                TransactionDate = dto.DisbursementDate,
                                Amount = disbursedAmt,
                                TransactionType = "Loan Disbursement",
                                Category = "Loan Finance",
                                Mode = "Bank Transfer",
                                Description = $"Loan disbursement {dsbNo} for {loan.LoanNo}",
                                LinkedRef = loan.LoanNo,
                                ReferenceNo = disbursement.ReferenceNo,
                                IdempotencyKey = $"LN-DSB-{disbursement.Id}"
                            });
                        if (error != null)
                            return (false, StatusCode(statusCode, new { message = error }));
                    }

                    auditDetail = $"Recorded disbursement {dsbNo} of ₹{disbursedAmt:N2} for Loan {loan.LoanNo}";
                    return (true, Ok(new
                    {
                        message = "Disbursement recorded successfully",
                        disbursementId = disbursement.Id,
                        disbursementNo = disbursement.DisbursementNo,
                        totalDisbursed = loan.DisbursedAmount,
                        outstandingPrincipal = loan.OutstandingPrincipal,
                        emiAmount = loan.EmiAmount
                    }));
                },
                maxAttempts: 5);

            if (auditDetail != null)
                await WriteAuditAsync("DISBURSEMENT", "Loan", loanId.ToString(), auditDetail);

            return result;
        }

        // DELETE: api/Loan/{loanId}/disbursements/{disbursementId}
        [HttpDelete("{loanId}/disbursements/{disbursementId}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        public async Task<IActionResult> DeleteDisbursement(int loanId, int disbursementId)
        {
            var scope = GetScope();
            string? auditDetail = null;

            var result = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var loan = await LoadLoanForUpdateAsync(loanId);
                    if (loan == null || !scope.CanAccessRecord(loan.OwnerUserId, loan.FarmerId, loan.TenantId, forWrite: true))
                        return (false, (IActionResult)NotFound(new { message = $"Loan with ID {loanId} was not found." }));

                    if (loan.Status == "Closed")
                        return (false, (IActionResult)BadRequest(new { message = "Cannot delete a disbursement on a Closed loan." }));

                    var disbursement = loan.Disbursements.FirstOrDefault(d => d.Id == disbursementId);
                    if (disbursement == null)
                        return (false, (IActionResult)NotFound(new { message = $"Disbursement {disbursementId} was not found on loan {loanId}." }));

                    var principalPaid = loan.Payments.Sum(p => p.Principal);
                    var nextDisbursed = Math.Round(loan.DisbursedAmount - disbursement.DisbursedAmount, 2, MidpointRounding.AwayFromZero);
                    if (nextDisbursed < principalPaid)
                    {
                        return (false, (IActionResult)BadRequest(new
                        {
                            message = $"Cannot delete disbursement {disbursement.DisbursementNo} because ₹{principalPaid:N2} of principal has already been repaid."
                        }));
                    }

                    // Reverse bank/cash deposit if linked
                    if (_bankAccountService != null && (disbursement.BankAccountId.HasValue || disbursement.CashAccountId.HasValue))
                    {
                        var kind = disbursement.BankAccountId.HasValue ? "bank" : "cash";
                        var accId = disbursement.BankAccountId ?? disbursement.CashAccountId!.Value;
                        var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                            kind,
                            accId,
                            isWithdrawal: true,
                            new CreateBankTransactionDto
                            {
                                TransactionDate = DateTime.UtcNow,
                                Amount = disbursement.DisbursedAmount,
                                TransactionType = "Loan Disbursement Reversal",
                                Category = "Loan Finance",
                                Mode = "Bank Transfer",
                                Description = $"Reversal of loan disbursement {disbursement.DisbursementNo} for {loan.LoanNo}",
                                LinkedRef = loan.LoanNo,
                                ReferenceNo = disbursement.DisbursementNo
                            });
                        if (error != null)
                            return (false, StatusCode(statusCode, new { message = error }));
                    }

                    var dsbNo = disbursement.DisbursementNo;
                    var amt = disbursement.DisbursedAmount;
                    loan.Disbursements.Remove(disbursement);
                    _context.LoanDisbursements.Remove(disbursement);

                    loan.DisbursedAmount = Math.Max(0m, nextDisbursed);
                    loan.OutstandingPrincipal = Math.Max(0m, Math.Round(loan.DisbursedAmount - principalPaid, 2, MidpointRounding.AwayFromZero));
                    RebuildRemainingInstallments(loan);
                    loan.RowVersion++;
                    loan.UpdatedAt = DateTime.UtcNow;

                    await _context.SaveChangesAsync();
                    auditDetail = $"Deleted disbursement {dsbNo} (₹{amt:N2}) from Loan {loan.LoanNo}";

                    return (true, (IActionResult)Ok(new
                    {
                        message = $"Disbursement {dsbNo} deleted and loan balances recalculated.",
                        totalDisbursed = loan.DisbursedAmount,
                        outstandingPrincipal = loan.OutstandingPrincipal,
                        emiAmount = loan.EmiAmount
                    }));
                },
                maxAttempts: 5);

            if (auditDetail != null)
                await WriteAuditAsync("DELETE_DISBURSEMENT", "Loan", loanId.ToString(), auditDetail);

            return result;
        }

        // =========================================================================
        // 4. REPAYMENT SCHEDULE & INSTALLMENTS
        // =========================================================================

        // GET: api/Loan/{loanId}/schedule
        [HttpGet("{loanId}/schedule")]
        public async Task<IActionResult> GetRepaymentSchedule(int loanId)
        {
            var scope = GetScope();
            var loan = await ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .FirstOrDefaultAsync(l => l.Id == loanId);
            if (loan == null) return NotFound(new { message = $"Loan with ID {loanId} was not found." });

            var installments = await _context.LoanInstallments
                .Where(i => i.LoanId == loanId)
                .OrderBy(i => i.InstallmentNumber)
                .AsNoTracking()
                .ToListAsync();

            var today = DateTime.UtcNow.Date;
            if (!string.Equals(loan.Status, "Closed", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(loan.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
            {
                foreach (var inst in installments)
                {
                    if (inst.Status != "Paid" && inst.DueDate.Date < today)
                    {
                        inst.Status = "Overdue";
                    }
                }
            }

            return Ok(installments);
        }

        // POST: api/Loan/{loanId}/recalculate-schedule
        [HttpPost("{loanId}/recalculate-schedule")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> RecalculateSchedule(int loanId)
        {
            var scope = GetScope();

            return await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var loan = await LoadLoanForUpdateAsync(loanId);
                    if (loan == null || !scope.CanAccessRecord(loan.OwnerUserId, loan.FarmerId, loan.TenantId, forWrite: true))
                        return (false, (IActionResult)NotFound(new { message = $"Loan with ID {loanId} was not found." }));

                    RebuildRemainingInstallments(loan);
                    loan.RowVersion++;
                    loan.UpdatedAt = DateTime.UtcNow;

                    await _context.SaveChangesAsync();

                    var activeScheduleCount = loan.Installments.Count(i => i.Status != "Paid");
                    return (true, (IActionResult)Ok(new { message = "Repayment schedule recalculated successfully", count = activeScheduleCount, emiAmount = loan.EmiAmount }));
                },
                maxAttempts: 5);
        }

        // =========================================================================
        // 5. LOAN PAYMENT MANAGEMENT & ALLOCATION
        // =========================================================================

        // POST: api/Loan/{loanId}/payments
        [HttpPost("{loanId}/payments")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> RecordPayment(int loanId, [FromBody] RecordLoanPaymentDto dto)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            var principalPaid = Math.Round(dto.Principal, 2, MidpointRounding.AwayFromZero);
            var interestPaid = Math.Round(dto.Interest, 2, MidpointRounding.AwayFromZero);
            var penaltyPaid = Math.Round(dto.Penalty, 2, MidpointRounding.AwayFromZero);

            if (principalPaid < 0m || interestPaid < 0m || penaltyPaid < 0m)
                return BadRequest(new { message = "Principal, interest, and penalty amounts cannot be negative." });

            var totalCalc = Math.Round(principalPaid + interestPaid + penaltyPaid, 2, MidpointRounding.AwayFromZero);
            if (totalCalc <= 0m)
                return BadRequest(new { message = "Total payment must be greater than zero." });

            if (dto.TotalPayment.HasValue && Math.Abs(dto.TotalPayment.Value - totalCalc) > 0.05m)
                return BadRequest(new { message = "Total payment must equal the sum of Principal + Interest + Penalty." });

            var accErr = ValidateAccountPair(dto.BankAccountId, dto.CashAccountId);
            if (accErr != null)
                return BadRequest(new { message = accErr });

            var scope = GetScope();
            var autoGeneratedVoucher = string.IsNullOrWhiteSpace(dto.VoucherNo);
            string? auditDetail = null;

            var payResult = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var loan = await LoadLoanForUpdateAsync(loanId);
                    if (loan == null || !scope.CanAccessRecord(loan.OwnerUserId, loan.FarmerId, loan.TenantId, forWrite: true))
                        return (false, NotFound(new { message = $"Loan with ID {loanId} was not found." }));

                    if (loan.Status == "Closed")
                        return (false, BadRequest(new { message = "This loan is already Closed. No further ordinary payments are accepted." }));

                    if (dto.PaymentDate == default || dto.PaymentDate < loan.StartDate.Date || dto.PaymentDate > DateTime.UtcNow.AddYears(1))
                        return (false, BadRequest(new { message = "Payment date cannot be earlier than the loan start date or more than 1 year in the future." }));

                    if (principalPaid > loan.OutstandingPrincipal)
                    {
                        return (false, BadRequest(new
                        {
                            message = $"Principal payment (₹{principalPaid:N2}) cannot exceed current outstanding principal (₹{loan.OutstandingPrincipal:N2})."
                        }));
                    }

                    if (dto.InstallmentNumber.HasValue)
                    {
                        var target = loan.Installments.FirstOrDefault(i => i.InstallmentNumber == dto.InstallmentNumber.Value);
                        if (target == null)
                            return (false, BadRequest(new { message = $"Installment #{dto.InstallmentNumber.Value} does not exist on this loan." }));
                        if (target.Status == "Paid")
                            return (false, BadRequest(new { message = $"Installment #{dto.InstallmentNumber.Value} is already Paid." }));
                    }

                    string voucherNo;
                    if (!autoGeneratedVoucher)
                    {
                        voucherNo = dto.VoucherNo!.Trim();
                        var dupVoucher = await _context.LoanPayments.AnyAsync(p => p.VoucherNo.ToLower() == voucherNo.ToLower());
                        if (dupVoucher)
                            return (false, Conflict(new { message = $"Duplicate payment voucher number '{voucherNo}' already exists." }));
                    }
                    else
                    {
                        voucherNo = await GenerateNextVoucherNoAsync($"VCH-LN-{DateTime.UtcNow.Year}-");
                    }

                    if (!string.IsNullOrWhiteSpace(dto.ReferenceNo))
                    {
                        var refTrimmed = dto.ReferenceNo.Trim();
                        var dupRef = loan.Payments.Any(p => !string.IsNullOrWhiteSpace(p.ReferenceNo)
                            && p.ReferenceNo.Equals(refTrimmed, StringComparison.OrdinalIgnoreCase));
                        if (dupRef)
                            return (false, Conflict(new { message = $"Duplicate reference number '{refTrimmed}' is already recorded on this loan." }));
                    }

                    var payment = new LoanPayment
                    {
                        LoanId = loanId,
                        VoucherNo = voucherNo,
                        PaymentDate = dto.PaymentDate,
                        InstallmentNumber = dto.InstallmentNumber,
                        Principal = principalPaid,
                        Interest = interestPaid,
                        Penalty = penaltyPaid,
                        TotalPayment = totalCalc,
                        PaymentMode = dto.PaymentMode,
                        BankAccountId = dto.BankAccountId,
                        CashAccountId = dto.CashAccountId,
                        ReferenceNo = dto.ReferenceNo?.Trim(),
                        Remarks = dto.Remarks,
                        PaymentType = dto.PaymentType ?? "Regular EMI",
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.LoanPayments.Add(payment);

                    // 1. Strictly reduce outstanding principal by principal portion only!
                    loan.OutstandingPrincipal = Math.Round(Math.Max(0m, loan.OutstandingPrincipal - principalPaid), 2, MidpointRounding.AwayFromZero);

                    // 2. Allocate Principal + Interest (excluding Penalty) to installment(s)
                    decimal remainingEmiAllocation = Math.Round(principalPaid + interestPaid, 2, MidpointRounding.AwayFromZero);

                    if (dto.InstallmentNumber.HasValue && remainingEmiAllocation > 0m)
                    {
                        var targetInst = loan.Installments.FirstOrDefault(i => i.InstallmentNumber == dto.InstallmentNumber.Value);
                        if (targetInst != null && targetInst.Status != "Paid")
                        {
                            decimal needed = targetInst.RemainingAmount > 0m
                                ? targetInst.RemainingAmount
                                : Math.Max(0m, targetInst.EmiAmount - targetInst.PaidAmount);
                            decimal alloc = Math.Min(needed, remainingEmiAllocation);
                            targetInst.PaidAmount = Math.Round(targetInst.PaidAmount + alloc, 2, MidpointRounding.AwayFromZero);
                            targetInst.RemainingAmount = Math.Round(Math.Max(0m, targetInst.EmiAmount - targetInst.PaidAmount), 2, MidpointRounding.AwayFromZero);
                            targetInst.Status = targetInst.RemainingAmount <= 0m ? "Paid" : "Partially Paid";
                            targetInst.PaidDate = dto.PaymentDate;
                            remainingEmiAllocation = Math.Round(remainingEmiAllocation - alloc, 2, MidpointRounding.AwayFromZero);
                        }
                    }

                    // Spill any unallocated Principal + Interest chronologically across open installments
                    if (remainingEmiAllocation > 0m)
                    {
                        var pendingList = loan.Installments
                            .Where(i => i.Status != "Paid")
                            .OrderBy(i => i.InstallmentNumber)
                            .ToList();

                        foreach (var inst in pendingList)
                        {
                            if (remainingEmiAllocation <= 0m) break;
                            decimal needed = inst.RemainingAmount > 0m
                                ? inst.RemainingAmount
                                : Math.Max(0m, inst.EmiAmount - inst.PaidAmount);
                            if (needed <= 0m) continue;
                            decimal alloc = Math.Min(needed, remainingEmiAllocation);

                            inst.PaidAmount = Math.Round(inst.PaidAmount + alloc, 2, MidpointRounding.AwayFromZero);
                            inst.RemainingAmount = Math.Round(Math.Max(0m, inst.EmiAmount - inst.PaidAmount), 2, MidpointRounding.AwayFromZero);
                            inst.Status = inst.RemainingAmount <= 0m ? "Paid" : "Partially Paid";
                            inst.PaidDate = dto.PaymentDate;

                            remainingEmiAllocation = Math.Round(remainingEmiAllocation - alloc, 2, MidpointRounding.AwayFromZero);
                        }
                    }

                    // 3. Update loan status
                    if (loan.OutstandingPrincipal <= 0m)
                    {
                        foreach (var inst in loan.Installments.Where(i => i.Status != "Paid"))
                        {
                            inst.RemainingAmount = 0m;
                            inst.Status = "Paid";
                            inst.PaidDate ??= dto.PaymentDate;
                        }
                        loan.Status = "Closed";
                        loan.ClosedDate = dto.PaymentDate;
                        loan.NextEmiDueDate = null;
                    }
                    else
                    {
                        var nextPending = loan.Installments
                            .Where(i => i.Status != "Paid")
                            .OrderBy(i => i.DueDate)
                            .FirstOrDefault();

                        loan.NextEmiDueDate = nextPending?.DueDate;

                        var isOverdue = loan.Installments.Any(i => i.Status == "Overdue" || (i.Status != "Paid" && i.DueDate < DateTime.UtcNow.Date));
                        loan.Status = isOverdue ? "Overdue" : "Active";
                    }

                    loan.RowVersion++;
                    loan.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();

                    if (_bankAccountService != null && (dto.BankAccountId.HasValue || dto.CashAccountId.HasValue))
                    {
                        var kind = dto.CashAccountId.HasValue ? "Cash" : "Bank";
                        var accountId = dto.CashAccountId ?? dto.BankAccountId!.Value;
                        var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                            kind,
                            accountId,
                            isWithdrawal: true,
                            new CreateBankTransactionDto
                            {
                                TransactionDate = dto.PaymentDate,
                                Amount = totalCalc,
                                TransactionType = "Loan Repayment",
                                Category = "Loan Finance",
                                Mode = dto.PaymentMode,
                                Description = $"Loan repayment {payment.VoucherNo} for {loan.LoanNo} (Principal ₹{principalPaid:N2}, Interest ₹{interestPaid:N2})",
                                LinkedRef = loan.LoanNo,
                                ReferenceNo = payment.ReferenceNo,
                                IdempotencyKey = $"LN-PAY-{payment.Id}"
                            });
                        if (error != null)
                            return (false, StatusCode(statusCode, new { message = error }));
                    }

                    auditDetail = $"Recorded loan payment {payment.VoucherNo} of ₹{payment.TotalPayment:N2} on {loan.LoanNo}";
                    return (true, Ok(new
                    {
                        message = "Payment recorded successfully",
                        paymentId = payment.Id,
                        voucherNo = payment.VoucherNo,
                        totalPaid = payment.TotalPayment,
                        outstandingPrincipal = loan.OutstandingPrincipal,
                        loanStatus = loan.Status
                    }));
                },
                maxAttempts: 5);

            if (auditDetail != null)
                await WriteAuditAsync("PAYMENT", "Loan", loanId.ToString(), auditDetail);

            return payResult;
        }

        // DELETE: api/Loan/{loanId}/payments/{paymentId} (Reverse a loan payment atomically with Bank/Cash refund)
        [HttpDelete("{loanId:int}/payments/{paymentId:int}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        public async Task<IActionResult> ReverseLoanPayment(int loanId, int paymentId)
        {
            var scope = GetScope();
            string? auditDetail = null;

            var result = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var loan = await LoadLoanForUpdateAsync(loanId);
                    if (loan == null || !scope.CanAccessRecord(loan.OwnerUserId, loan.FarmerId, loan.TenantId, forWrite: true))
                        return (false, (IActionResult)NotFound(new { message = $"Loan with ID {loanId} was not found." }));

                    var payment = loan.Payments.FirstOrDefault(p => p.Id == paymentId);
                    if (payment == null)
                        return (false, (IActionResult)NotFound(new { message = $"Loan payment ID {paymentId} was not found." }));

                    if (string.Equals(payment.PaymentType, "Finance Payment", StringComparison.OrdinalIgnoreCase) ||
                        (!string.IsNullOrWhiteSpace(payment.VoucherNo) && payment.VoucherNo.StartsWith("PAY-", StringComparison.OrdinalIgnoreCase)))
                    {
                        return (false, (IActionResult)BadRequest(new { message = $"Loan payment #{paymentId} is linked to Finance Payment '{payment.VoucherNo}'. Cancel or delete that Finance Payment instead to avoid duplicate bank/cash reversals." }));
                    }

                    var reversedVoucher = payment.VoucherNo;
                    var reversedTotal = payment.TotalPayment;
                    var reversedPrincipal = payment.Principal;
                    var bankId = payment.BankAccountId;
                    var cashId = payment.CashAccountId;

                    _context.LoanPayments.Remove(payment);
                    loan.Payments.Remove(payment);

                    loan.OutstandingPrincipal = Math.Round(Math.Min(loan.DisbursedAmount, loan.OutstandingPrincipal + reversedPrincipal), 2, MidpointRounding.AwayFromZero);
                    if (loan.OutstandingPrincipal > 0m && string.Equals(loan.Status, "Closed", StringComparison.OrdinalIgnoreCase))
                    {
                        loan.Status = "Active";
                        loan.ClosedDate = null;
                    }

                    // Reset installments and replay remaining valid payments so reversed EMI / foreclosure settlements
                    // are accurately undone before rebuilding remaining open installments.
                    var todayUtc = DateTime.UtcNow.Date;
                    var orderedInstallments = loan.Installments.OrderBy(i => i.InstallmentNumber).ToList();
                    foreach (var inst in orderedInstallments)
                    {
                        inst.PaidAmount = 0m;
                        inst.RemainingAmount = inst.EmiAmount;
                        inst.PaidDate = null;
                        inst.Status = inst.DueDate.Date < todayUtc ? "Overdue" : "Pending";
                    }

                    foreach (var remPay in loan.Payments.OrderBy(p => p.PaymentDate).ThenBy(p => p.Id))
                    {
                        var allocatable = Math.Round(remPay.Principal + remPay.Interest, 2, MidpointRounding.AwayFromZero);
                        if (allocatable <= 0m) continue;

                        if (remPay.InstallmentNumber.HasValue)
                        {
                            var targeted = orderedInstallments.FirstOrDefault(i => i.InstallmentNumber == remPay.InstallmentNumber.Value);
                            if (targeted != null && targeted.RemainingAmount > 0m)
                            {
                                var applied = Math.Min(allocatable, targeted.RemainingAmount);
                                targeted.PaidAmount = Math.Round(targeted.PaidAmount + applied, 2, MidpointRounding.AwayFromZero);
                                targeted.RemainingAmount = Math.Max(0m, Math.Round(targeted.EmiAmount - targeted.PaidAmount, 2, MidpointRounding.AwayFromZero));
                                targeted.Status = targeted.RemainingAmount <= 0.01m ? "Paid" : "Partially Paid";
                                if (targeted.Status == "Paid")
                                {
                                    targeted.RemainingAmount = 0m;
                                    targeted.PaidDate = remPay.PaymentDate;
                                }
                                allocatable = Math.Round(allocatable - applied, 2, MidpointRounding.AwayFromZero);
                            }
                        }

                        if (allocatable > 0m)
                        {
                            foreach (var inst in orderedInstallments.Where(i => i.RemainingAmount > 0m))
                            {
                                if (allocatable <= 0m) break;
                                var applied = Math.Min(allocatable, inst.RemainingAmount);
                                inst.PaidAmount = Math.Round(inst.PaidAmount + applied, 2, MidpointRounding.AwayFromZero);
                                inst.RemainingAmount = Math.Max(0m, Math.Round(inst.EmiAmount - inst.PaidAmount, 2, MidpointRounding.AwayFromZero));
                                inst.Status = inst.RemainingAmount <= 0.01m ? "Paid" : "Partially Paid";
                                if (inst.Status == "Paid")
                                {
                                    inst.RemainingAmount = 0m;
                                    inst.PaidDate = remPay.PaymentDate;
                                }
                                allocatable = Math.Round(allocatable - applied, 2, MidpointRounding.AwayFromZero);
                            }
                        }
                    }

                    // Rebuild open installments based on updated outstanding principal
                    RebuildRemainingInstallments(loan);
                    loan.RowVersion++;
                    loan.UpdatedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();

                    if (reversedTotal > 0m && _bankAccountService != null && (bankId.HasValue || cashId.HasValue))
                    {
                        var kind = cashId.HasValue ? "Cash" : "Bank";
                        var accountId = cashId ?? bankId!.Value;
                        var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                            kind,
                            accountId,
                            isWithdrawal: false,
                            new CreateBankTransactionDto
                            {
                                TransactionDate = DateTime.UtcNow,
                                Amount = reversedTotal,
                                TransactionType = "Loan Payment Reversal",
                                Category = "Loan Finance",
                                Mode = "Reversal",
                                Description = $"Reversal of loan payment {reversedVoucher} on {loan.LoanNo}",
                                LinkedRef = loan.LoanNo,
                                IdempotencyKey = $"LN-PAY-REV-{paymentId}"
                            });
                        if (error != null)
                            return (false, (IActionResult)StatusCode(statusCode, new { message = error }));
                    }

                    auditDetail = $"Reversed loan payment {reversedVoucher} (₹{reversedTotal:N2}) on Loan {loan.LoanNo}";
                    return (true, (IActionResult)Ok(new
                    {
                        message = $"Loan payment '{reversedVoucher}' reversed successfully.",
                        outstandingPrincipal = loan.OutstandingPrincipal,
                        loanStatus = loan.Status
                    }));
                },
                maxAttempts: 5);

            if (auditDetail != null)
                await WriteAuditAsync("PAYMENT_REVERSE", "Loan", loanId.ToString(), auditDetail);

            return result;
        }

        // =========================================================================
        // 6. LOAN CLOSURE & SETTLEMENT
        // =========================================================================

        // POST: api/Loan/{loanId}/close
        [HttpPost("{loanId}/close")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> CloseLoan(int loanId, [FromBody] LoanClosureDto dto)
        {
            if (dto.FinalSettlementAmount < 0m)
                return BadRequest(new { message = "Final settlement amount cannot be negative." });

            var accErr = ValidateAccountPair(dto.BankAccountId, dto.CashAccountId);
            if (accErr != null)
                return BadRequest(new { message = accErr });

            var scope = GetScope();
            string? auditDetail = null;

            var closeResult = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var loan = await LoadLoanForUpdateAsync(loanId);
                    if (loan == null || !scope.CanAccessRecord(loan.OwnerUserId, loan.FarmerId, loan.TenantId, forWrite: true))
                        return (false, (IActionResult)NotFound(new { message = $"Loan with ID {loanId} was not found." }));

                    if (loan.Status == "Closed")
                        return (false, (IActionResult)BadRequest(new { message = "This loan is already Closed." }));

                    if (dto.ClosedDate == default || dto.ClosedDate < loan.StartDate.Date)
                        return (false, (IActionResult)BadRequest(new { message = "Closure date cannot be earlier than loan start date." }));

                    if (loan.OutstandingPrincipal > 0m && dto.FinalSettlementAmount < loan.OutstandingPrincipal)
                    {
                        return (false, (IActionResult)BadRequest(new
                        {
                            message = $"Final settlement amount (₹{dto.FinalSettlementAmount:N2}) must at least cover the remaining outstanding principal (₹{loan.OutstandingPrincipal:N2})."
                        }));
                    }

                    decimal totalSettlement = 0m;
                    LoanPayment? settlementPayment = null;

                    // Record final settlement payment whenever outstanding principal > 0 OR a non-zero settlement fee/interest is paid
                    if (loan.OutstandingPrincipal > 0m || dto.FinalSettlementAmount > 0m)
                    {
                        var finalPrincipal = Math.Round(loan.OutstandingPrincipal, 2, MidpointRounding.AwayFromZero);
                        var finalInterest = Math.Round(Math.Max(0m, dto.FinalSettlementAmount - finalPrincipal), 2, MidpointRounding.AwayFromZero);
                        totalSettlement = Math.Round(finalPrincipal + finalInterest, 2, MidpointRounding.AwayFromZero);

                        var settlementVoucher = await GenerateNextVoucherNoAsync($"VCH-LN-CLS-{DateTime.UtcNow.Year}-");

                        settlementPayment = new LoanPayment
                        {
                            LoanId = loanId,
                            VoucherNo = settlementVoucher,
                            PaymentDate = dto.ClosedDate,
                            Principal = finalPrincipal,
                            Interest = finalInterest,
                            Penalty = 0m,
                            TotalPayment = totalSettlement,
                            PaymentMode = dto.PaymentMode,
                            BankAccountId = dto.BankAccountId,
                            CashAccountId = dto.CashAccountId,
                            ReferenceNo = string.IsNullOrWhiteSpace(dto.ReferenceNo) ? $"FORECLOSE-{loan.LoanNo}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}" : dto.ReferenceNo.Trim(),
                            Remarks = "Full loan settlement and closure payment",
                            PaymentType = "Prepayment / Foreclosure",
                            CreatedAt = DateTime.UtcNow
                        };

                        _context.LoanPayments.Add(settlementPayment);
                        loan.OutstandingPrincipal = 0m;
                    }

                    // Mark all remaining installments as Paid / Settled AND synchronize PaidAmount
                    foreach (var inst in loan.Installments.Where(i => i.Status != "Paid"))
                    {
                        inst.PaidAmount = inst.EmiAmount;
                        inst.RemainingAmount = 0m;
                        inst.Status = "Paid";
                        inst.PaidDate = dto.ClosedDate;
                    }

                    loan.Status = "Closed";
                    loan.ClosedDate = dto.ClosedDate;
                    loan.ClosureCertificateUrl = dto.ClosureCertificateUrl;
                    loan.ClosureRemarks = dto.Remarks ?? "Loan successfully settled and closed.";
                    loan.NextEmiDueDate = null;
                    loan.RowVersion++;
                    loan.UpdatedAt = DateTime.UtcNow;

                    await _context.SaveChangesAsync();

                    if (totalSettlement > 0m && _bankAccountService != null && (dto.BankAccountId.HasValue || dto.CashAccountId.HasValue))
                    {
                        var kind = dto.CashAccountId.HasValue ? "Cash" : "Bank";
                        var accountId = dto.CashAccountId ?? dto.BankAccountId!.Value;
                        var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                            kind,
                            accountId,
                            isWithdrawal: true,
                            new CreateBankTransactionDto
                            {
                                TransactionDate = dto.ClosedDate,
                                Amount = totalSettlement,
                                TransactionType = "Loan Closure Settlement",
                                Category = "Loan Finance",
                                Mode = dto.PaymentMode,
                                Description = $"Full foreclosure settlement for Loan {loan.LoanNo}",
                                LinkedRef = loan.LoanNo,
                                ReferenceNo = settlementPayment?.ReferenceNo,
                                IdempotencyKey = $"LN-CLOSE-{loan.Id}-{settlementPayment?.Id ?? 0}"
                            });
                        if (error != null)
                            return (false, (IActionResult)StatusCode(statusCode, new { message = error }));
                    }

                    auditDetail = $"Closed loan {loan.LoanNo} with settlement ₹{totalSettlement:N2}";
                    return (true, Ok(new
                    {
                        message = $"Loan '{loan.LoanNo}' has been closed successfully.",
                        closedDate = loan.ClosedDate,
                        status = loan.Status,
                        outstandingPrincipal = loan.OutstandingPrincipal
                    }));
                },
                maxAttempts: 5);

            if (auditDetail != null)
                await WriteAuditAsync("CLOSE", "Loan", loanId.ToString(), auditDetail);

            return closeResult;
        }

        // =========================================================================
        // 7. LOAN REPORTS
        // =========================================================================

        // GET: api/Loan/reports/{reportType}
        [HttpGet("reports/{reportType}")]
        public async Task<IActionResult> GetReport(
            string reportType,
            [FromQuery] DateTime? fromDate,
            [FromQuery] DateTime? toDate,
            [FromQuery] string? bank,
            [FromQuery] string? loanType,
            [FromQuery] string? status)
        {
            var scope = GetScope();
            var loansQuery = ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .Include(l => l.Disbursements)
                .Include(l => l.Installments)
                .Include(l => l.Payments)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(bank) && !bank.Equals("All", StringComparison.OrdinalIgnoreCase))
                loansQuery = loansQuery.Where(l => l.BankLender == bank);

            if (!string.IsNullOrWhiteSpace(loanType) && !loanType.Equals("All", StringComparison.OrdinalIgnoreCase))
                loansQuery = loansQuery.Where(l => l.LoanType == loanType);

            var today = DateTime.UtcNow.Date;
            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                if (status.Equals("Overdue", StringComparison.OrdinalIgnoreCase))
                {
                    loansQuery = loansQuery.Where(l =>
                        l.Status != "Closed" && l.Status != "Cancelled" &&
                        (l.Status == "Overdue" || l.Installments.Any(i => i.Status != "Paid" && i.DueDate < today)));
                }
                else
                {
                    loansQuery = loansQuery.Where(l => l.Status == status);
                }
            }

            var loans = await loansQuery.ToListAsync();
            var filteredLoanIds = loans.Select(l => l.Id).ToHashSet();

            DateTime? inclusiveToDate = toDate.HasValue
                ? (toDate.Value.TimeOfDay == TimeSpan.Zero ? toDate.Value.Date.AddDays(1).AddTicks(-1) : toDate.Value)
                : null;

            switch (reportType.ToLower())
            {
                case "summary":
                    var summaryLoans = loans.Where(l =>
                        (!fromDate.HasValue || l.StartDate >= fromDate.Value.Date) &&
                        (!inclusiveToDate.HasValue || l.StartDate <= inclusiveToDate.Value));
                    var summaryData = summaryLoans.Select(l => new
                    {
                        l.LoanNo,
                        l.BankLender,
                        l.LoanType,
                        l.SanctionAmount,
                        l.DisbursedAmount,
                        l.OutstandingPrincipal,
                        l.InterestRate,
                        l.TenureMonths,
                        l.EmiAmount,
                        l.StartDate,
                        l.EndDate,
                        Status = ComputeEffectiveLoanStatus(l, today),
                        TotalPaid = l.Payments.Sum(p => p.TotalPayment),
                        PrincipalRepaid = l.Payments.Sum(p => p.Principal),
                        InterestPaid = l.Payments.Sum(p => p.Interest + p.Penalty)
                    });
                    return Ok(summaryData);

                case "outstanding":
                    var outstandingData = loans
                        .Where(l => l.OutstandingPrincipal > 0 &&
                            (!fromDate.HasValue || l.StartDate >= fromDate.Value.Date) &&
                            (!inclusiveToDate.HasValue || l.StartDate <= inclusiveToDate.Value))
                        .Select(l => new
                        {
                            l.LoanNo,
                            l.BankLender,
                            l.LoanType,
                            l.SanctionAmount,
                            l.OutstandingPrincipal,
                            l.NextEmiDueDate,
                            l.EmiAmount,
                            OverdueInstallments = l.Installments.Count(i => i.Status == "Overdue" || (i.Status != "Paid" && i.DueDate < today)),
                            Status = ComputeEffectiveLoanStatus(l, today)
                        });
                    return Ok(outstandingData);

                case "schedule":
                    var scheduleData = loans.SelectMany(l => l.Installments
                        .Where(i => (!fromDate.HasValue || i.DueDate >= fromDate.Value.Date) &&
                                    (!inclusiveToDate.HasValue || i.DueDate <= inclusiveToDate.Value))
                        .Select(i => new
                        {
                            l.LoanNo,
                            l.BankLender,
                            i.InstallmentNumber,
                            i.DueDate,
                            i.OpeningPrincipal,
                            i.PrincipalAmount,
                            i.InterestAmount,
                            i.EmiAmount,
                            i.PaidAmount,
                            i.RemainingAmount,
                            i.ClosingPrincipal,
                            Status = i.Status != "Paid" && i.DueDate.Date < today ? "Overdue" : i.Status
                        })).OrderBy(i => i.LoanNo).ThenBy(i => i.InstallmentNumber);
                    return Ok(scheduleData);

                case "upcoming":
                    var upcomingEnd = inclusiveToDate ?? today.AddDays(30);
                    var upcomingStart = fromDate?.Date ?? today;
                    var upcomingData = loans
                        .Where(l => !string.Equals(l.Status, "Closed", StringComparison.OrdinalIgnoreCase)
                                 && !string.Equals(l.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                        .SelectMany(l => l.Installments
                            .Where(i => i.Status != "Paid" && i.DueDate >= upcomingStart && i.DueDate <= upcomingEnd)
                            .Select(i => new
                            {
                                l.LoanNo,
                                l.BankLender,
                                l.LoanType,
                                i.InstallmentNumber,
                                i.DueDate,
                                i.EmiAmount,
                                i.RemainingAmount,
                                DaysRemaining = (i.DueDate.Date - today).Days
                            })).OrderBy(i => i.DueDate);
                    return Ok(upcomingData);

                case "overdue":
                    var overdueData = loans
                        .Where(l => !string.Equals(l.Status, "Closed", StringComparison.OrdinalIgnoreCase)
                                 && !string.Equals(l.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                        .SelectMany(l => l.Installments
                            .Where(i => (i.Status == "Overdue" || (i.Status != "Paid" && i.DueDate < today))
                                        && (!fromDate.HasValue || i.DueDate >= fromDate.Value.Date)
                                        && (!inclusiveToDate.HasValue || i.DueDate <= inclusiveToDate.Value))
                            .Select(i => new
                            {
                                l.LoanNo,
                                l.BankLender,
                                i.InstallmentNumber,
                                i.DueDate,
                                i.EmiAmount,
                                i.PaidAmount,
                                i.RemainingAmount,
                                DaysOverdue = Math.Max(0, (today - i.DueDate.Date).Days)
                            })).OrderBy(i => i.DueDate);
                    return Ok(overdueData);

                case "principal-repayment":
                    var prPayments = await _context.LoanPayments
                        .Include(p => p.Loan)
                        .AsNoTracking()
                        .Where(p => filteredLoanIds.Contains(p.LoanId)
                                    && (!fromDate.HasValue || p.PaymentDate >= fromDate.Value.Date)
                                    && (!inclusiveToDate.HasValue || p.PaymentDate <= inclusiveToDate.Value))
                        .ToListAsync();
                    var principalGrouped = prPayments
                        .GroupBy(p => p.LoanId)
                        .Select(g =>
                        {
                            var loan = g.First().Loan;
                            var disbursed = loan?.DisbursedAmount ?? 0m;
                            var principalRepaid = Math.Round(g.Sum(x => x.Principal), 2, MidpointRounding.AwayFromZero);
                            return new
                            {
                                LoanNo = loan?.LoanNo,
                                BankLender = loan?.BankLender,
                                LoanType = loan?.LoanType,
                                DisbursedAmount = disbursed,
                                PrincipalRepaid = principalRepaid,
                                OutstandingPrincipal = loan?.OutstandingPrincipal ?? 0m,
                                RepaymentProgressPercent = disbursed > 0m ? Math.Round(principalRepaid / disbursed * 100m, 2) : 0m,
                                PaymentsCount = g.Count(),
                                LastPaymentDate = g.Max(x => x.PaymentDate)
                            };
                        })
                        .OrderByDescending(x => x.PrincipalRepaid);
                    return Ok(principalGrouped);

                case "interest-paid":
                    var intPayments = await _context.LoanPayments
                        .Include(p => p.Loan)
                        .AsNoTracking()
                        .Where(p => filteredLoanIds.Contains(p.LoanId)
                                    && (!fromDate.HasValue || p.PaymentDate >= fromDate.Value.Date)
                                    && (!inclusiveToDate.HasValue || p.PaymentDate <= inclusiveToDate.Value))
                        .ToListAsync();
                    var interestGrouped = intPayments
                        .GroupBy(p => p.LoanId)
                        .Select(g =>
                        {
                            var loan = g.First().Loan;
                            var interestPaid = Math.Round(g.Sum(x => x.Interest), 2, MidpointRounding.AwayFromZero);
                            var penaltyPaid = Math.Round(g.Sum(x => x.Penalty), 2, MidpointRounding.AwayFromZero);
                            return new
                            {
                                LoanNo = loan?.LoanNo,
                                BankLender = loan?.BankLender,
                                LoanType = loan?.LoanType,
                                InterestRate = loan?.InterestRate ?? 0m,
                                InterestPaid = interestPaid,
                                PenaltyPaid = penaltyPaid,
                                TotalFinancingCost = Math.Round(interestPaid + penaltyPaid, 2, MidpointRounding.AwayFromZero),
                                PaymentsCount = g.Count(),
                                LastPaymentDate = g.Max(x => x.PaymentDate)
                            };
                        })
                        .OrderByDescending(x => x.TotalFinancingCost);
                    return Ok(interestGrouped);

                case "payment-history":
                    var paymentsQuery = _context.LoanPayments
                        .Include(p => p.Loan)
                        .AsNoTracking()
                        .Where(p => filteredLoanIds.Contains(p.LoanId));

                    if (fromDate.HasValue) paymentsQuery = paymentsQuery.Where(p => p.PaymentDate >= fromDate.Value.Date);
                    if (inclusiveToDate.HasValue) paymentsQuery = paymentsQuery.Where(p => p.PaymentDate <= inclusiveToDate.Value);

                    var payments = await paymentsQuery.OrderByDescending(p => p.PaymentDate).ToListAsync();
                    var pData = payments.Select(p => new
                    {
                        p.VoucherNo,
                        LoanNo = p.Loan?.LoanNo,
                        BankLender = p.Loan?.BankLender,
                        LoanType = p.Loan?.LoanType,
                        LoanStatus = p.Loan?.Status,
                        p.PaymentDate,
                        p.InstallmentNumber,
                        p.Principal,
                        p.Interest,
                        p.Penalty,
                        p.TotalPayment,
                        p.PaymentMode,
                        p.ReferenceNo,
                        p.PaymentType
                    });
                    return Ok(pData);

                case "disbursement-history":
                    var dsbQuery = _context.LoanDisbursements
                        .Include(d => d.Loan)
                        .AsNoTracking()
                        .Where(d => filteredLoanIds.Contains(d.LoanId));

                    if (fromDate.HasValue) dsbQuery = dsbQuery.Where(d => d.DisbursementDate >= fromDate.Value.Date);
                    if (inclusiveToDate.HasValue) dsbQuery = dsbQuery.Where(d => d.DisbursementDate <= inclusiveToDate.Value);

                    var disbursements = await dsbQuery.OrderByDescending(d => d.DisbursementDate).ToListAsync();
                    var dData = disbursements.Select(d => new
                    {
                        d.DisbursementNo,
                        LoanNo = d.Loan?.LoanNo,
                        BankLender = d.Loan?.BankLender,
                        LoanType = d.Loan?.LoanType,
                        LoanStatus = d.Loan?.Status,
                        d.DisbursementDate,
                        d.DisbursedAmount,
                        d.BankAccount,
                        d.ReferenceNo,
                        d.Remarks
                    });
                    return Ok(dData);

                case "closure-statement":
                    var closedLoans = loans
                        .Where(l => l.Status == "Closed" &&
                            (!fromDate.HasValue || (l.ClosedDate.HasValue && l.ClosedDate.Value >= fromDate.Value.Date)) &&
                            (!inclusiveToDate.HasValue || (l.ClosedDate.HasValue && l.ClosedDate.Value <= inclusiveToDate.Value)))
                        .Select(l => new
                        {
                            l.LoanNo,
                            l.BankLender,
                            l.LoanType,
                            l.SanctionAmount,
                            l.DisbursedAmount,
                            l.StartDate,
                            l.ClosedDate,
                            TotalPrincipalRepaid = l.Payments.Sum(p => p.Principal),
                            TotalInterestPaid = l.Payments.Sum(p => p.Interest + p.Penalty),
                            TotalSettlementPaid = l.Payments.Sum(p => p.TotalPayment),
                            l.ClosureRemarks,
                            l.ClosureCertificateUrl
                        });
                    return Ok(closedLoans);

                default:
                    return BadRequest(new { message = $"Unknown report type '{reportType}'." });
            }
        }

        // =========================================================================
        // 8. LOAN DOCUMENTS
        // =========================================================================

        private static bool HasValidMagicBytes(string extension, ReadOnlySpan<byte> header)
        {
            if (header.Length < 4) return false;
            return extension.ToLowerInvariant() switch
            {
                ".pdf" => header[0] == 0x25 && header[1] == 0x50 && header[2] == 0x44 && header[3] == 0x46, // %PDF
                ".png" => header.Length >= 8 && header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47,
                ".jpg" or ".jpeg" => header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
                ".webp" => header.Length >= 12 && header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46
                           && header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50,
                ".docx" or ".xlsx" => header[0] == 0x50 && header[1] == 0x4B && (header[2] == 0x03 || header[2] == 0x05 || header[2] == 0x07),
                ".doc" or ".xls" => header[0] == 0xD0 && header[1] == 0xCF && header[2] == 0x11 && header[3] == 0xE0,
                _ => false
            };
        }

        private static string GetSafeContentType(string extension) => extension.ToLowerInvariant() switch
        {
            ".pdf" => "application/pdf",
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".webp" => "image/webp",
            ".doc" => "application/msword",
            ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".xls" => "application/vnd.ms-excel",
            ".xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            _ => "application/octet-stream"
        };

        // GET: api/Loan/{loanId}/documents/{docId}/download
        [HttpGet("{loanId:int}/documents/{docId:int}/download")]
        public async Task<IActionResult> DownloadDocument(int loanId, int docId)
        {
            var scope = GetScope();
            var loanExists = await ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .AnyAsync(l => l.Id == loanId);
            if (!loanExists)
                return NotFound(new { message = $"Loan with ID {loanId} was not found." });

            var doc = await _context.LoanDocuments
                .AsNoTracking()
                .FirstOrDefaultAsync(d => d.Id == docId && d.LoanId == loanId);
            if (doc == null)
                return NotFound(new { message = $"Document with ID {docId} was not found." });

            var safeFileName = Path.GetFileName(doc.FileUrl ?? string.Empty);
            if (string.IsNullOrWhiteSpace(safeFileName))
                return NotFound(new { message = "Document file reference is missing." });

            var uploadsFolder = Path.GetFullPath(Path.Combine(_env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot"), "uploads", "loans"));
            var filePath = Path.GetFullPath(Path.Combine(uploadsFolder, safeFileName));
            if (!filePath.StartsWith(uploadsFolder + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
                || !System.IO.File.Exists(filePath))
            {
                return NotFound(new { message = "Document file could not be found on storage." });
            }

            var ext = Path.GetExtension(safeFileName);
            var contentType = GetSafeContentType(ext);
            var downloadName = string.IsNullOrWhiteSpace(doc.DocumentName) ? safeFileName : doc.DocumentName;
            return PhysicalFile(filePath, contentType, downloadName);
        }

        // DELETE: api/Loan/{loanId}/documents/{docId}
        [HttpDelete("{loanId:int}/documents/{docId:int}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        public async Task<IActionResult> DeleteDocument(int loanId, int docId)
        {
            var scope = GetScope();
            var loanExists = await ApplyLoanScope(_context.Loans.AsNoTracking(), scope)
                .AnyAsync(l => l.Id == loanId);
            if (!loanExists)
                return NotFound(new { message = $"Loan with ID {loanId} was not found." });

            var doc = await _context.LoanDocuments
                .FirstOrDefaultAsync(d => d.Id == docId && d.LoanId == loanId);
            if (doc == null)
                return NotFound(new { message = $"Document with ID {docId} was not found." });

            var safeFileName = Path.GetFileName(doc.FileUrl ?? string.Empty);
            var docName = doc.DocumentName;

            _context.LoanDocuments.Remove(doc);
            await _context.SaveChangesAsync();

            if (!string.IsNullOrWhiteSpace(safeFileName))
            {
                var uploadsFolder = Path.GetFullPath(Path.Combine(_env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot"), "uploads", "loans"));
                var filePath = Path.GetFullPath(Path.Combine(uploadsFolder, safeFileName));
                if (filePath.StartsWith(uploadsFolder + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
                    && System.IO.File.Exists(filePath))
                {
                    try { System.IO.File.Delete(filePath); } catch { /* ignore physical cleanup failure */ }
                }
            }

            await WriteAuditAsync("DELETE_DOCUMENT", "Loan", loanId.ToString(), $"Deleted document #{docId} ({docName}) from loan #{loanId}");
            return NoContent();
        }

        // POST: api/Loan/{loanId}/documents
        [HttpPost("{loanId}/documents")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(MaxDocumentSizeBytes)]
        public async Task<IActionResult> UploadDocument(int loanId, IFormFile file, [FromForm] string? documentType)
        {
            var scope = GetScope();
            var loan = await ApplyLoanScope(_context.Loans, scope)
                .FirstOrDefaultAsync(l => l.Id == loanId);
            if (loan == null) return NotFound(new { message = $"Loan with ID {loanId} was not found." });

            if (file == null || file.Length == 0)
            {
                return BadRequest(new { message = "No file was uploaded." });
            }

            if (file.Length > MaxDocumentSizeBytes)
            {
                return BadRequest(new { message = $"File exceeds maximum allowed size of {MaxDocumentSizeBytes / (1024 * 1024)} MB." });
            }

            var normalizedDocType = string.IsNullOrWhiteSpace(documentType) ? "Sanction Letter" : documentType.Trim();
            if (normalizedDocType.Length > 100)
            {
                return BadRequest(new { message = "Document type cannot exceed 100 characters." });
            }

            var originalFileName = Path.GetFileName(file.FileName ?? string.Empty).Trim();
            var extension = Path.GetExtension(originalFileName).ToLowerInvariant();
            if (string.IsNullOrWhiteSpace(extension) || !AllowedDocumentTypes.TryGetValue(extension, out var allowedMimes))
            {
                return BadRequest(new { message = $"File type '{extension}' is not allowed. Permitted types: PDF, JPG, JPEG, PNG, WEBP, DOC, DOCX, XLS, XLSX." });
            }

            var contentType = (file.ContentType ?? string.Empty).Trim();
            if (!string.IsNullOrWhiteSpace(contentType) && !allowedMimes.Contains(contentType))
            {
                return BadRequest(new { message = $"Content type '{contentType}' does not match allowed MIME types for '{extension}'." });
            }

            // Validate magic bytes to prevent disguised executable/HTML/SVG payloads
            var header = new byte[12];
            int bytesRead;
            await using (var peekStream = file.OpenReadStream())
            {
                bytesRead = await peekStream.ReadAsync(header.AsMemory(0, header.Length));
            }
            if (!HasValidMagicBytes(extension, header.AsSpan(0, bytesRead)))
            {
                return BadRequest(new { message = "Uploaded file content does not match its declared file format." });
            }

            var uploadsFolder = Path.GetFullPath(Path.Combine(_env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot"), "uploads", "loans"));
            if (!Directory.Exists(uploadsFolder)) Directory.CreateDirectory(uploadsFolder);

            // Never interpolate loan.LoanNo or raw user fileName into disk path (prevents path traversal & stored XSS)
            var safeFileName = $"loan_{loan.Id}_{Guid.NewGuid():N}{extension}";
            var filePath = Path.GetFullPath(Path.Combine(uploadsFolder, safeFileName));
            if (!filePath.StartsWith(uploadsFolder + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "Invalid target file path." });
            }

            await using (var stream = new FileStream(filePath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                await file.CopyToAsync(stream);
            }

            var fileUrl = $"/uploads/loans/{safeFileName}";
            var sanitizedDisplayName = new string(originalFileName.Where(ch => !char.IsControl(ch)).ToArray());
            if (sanitizedDisplayName.Length > 200) sanitizedDisplayName = sanitizedDisplayName[..200];

            var doc = new LoanDocument
            {
                LoanId = loanId,
                DocumentName = string.IsNullOrWhiteSpace(sanitizedDisplayName) ? safeFileName : sanitizedDisplayName,
                DocumentType = normalizedDocType,
                FileUrl = fileUrl,
                UploadedAt = DateTime.UtcNow
            };

            try
            {
                _context.LoanDocuments.Add(doc);
                await _context.SaveChangesAsync();
            }
            catch
            {
                try
                {
                    if (System.IO.File.Exists(filePath))
                        System.IO.File.Delete(filePath);
                }
                catch
                {
                    // Ignore cleanup errors so the original DB exception surfaces
                }
                throw;
            }

            var downloadUrl = $"/api/Loan/{loanId}/documents/{doc.Id}/download";

            return Ok(new
            {
                message = "Document uploaded successfully",
                documentId = doc.Id,
                doc.DocumentName,
                doc.DocumentType,
                fileUrl = downloadUrl,
                downloadUrl
            });
        }
    }
}

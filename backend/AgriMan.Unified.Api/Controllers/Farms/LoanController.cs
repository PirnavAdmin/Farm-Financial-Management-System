using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services;
using FarmManagementApi.Services.Finance;

namespace FarmManagementApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Route("api/Loans")]
    [Tags("14. Loan & Finance (Module 14)")]
    public class LoanController : ControllerBase
    {
        private readonly FarmDbContext _context;
        private readonly IWebHostEnvironment _env;

        public LoanController(FarmDbContext context, IWebHostEnvironment env)
        {
            _context = context;
            _env = env;
        }

        // =========================================================================
        // 1. LOAN LIST & OVERVIEW
        // =========================================================================

        // GET: api/Loan
        [HttpGet]
        public async Task<IActionResult> GetLoans(
            [FromQuery] string? search,
            [FromQuery] string? status,
            [FromQuery] string? loanType,
            [FromQuery] string? bank)
        {
            var query = _context.Loans
                .Include(l => l.Disbursements)
                .Include(l => l.Payments)
                .Include(l => l.Installments)
                .AsNoTracking()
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

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(l => l.Status == status);
            }

            if (!string.IsNullOrWhiteSpace(loanType) && !loanType.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(l => l.LoanType == loanType);
            }

            if (!string.IsNullOrWhiteSpace(bank) && !bank.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(l => l.BankLender == bank);
            }

            var list = await query.OrderByDescending(l => l.CreatedAt).ToListAsync();

            var result = list.Select(l =>
            {
                var principalPaid = l.Payments.Sum(p => p.Principal);
                var interestPaid = l.Payments.Sum(p => p.Interest);
                var totalPaid = l.Payments.Sum(p => p.TotalPayment);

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
                    status = l.Status,
                    remarks = l.Remarks,
                    closedDate = l.ClosedDate,
                    totalPaid,
                    principalPaid,
                    interestPaid,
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
            var loans = await _context.Loans
                .Include(l => l.Payments)
                .Include(l => l.Installments)
                .AsNoTracking()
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

            var allInstallments = loans.SelectMany(l => l.Installments).ToList();
            var upcomingCount = allInstallments.Count(i => i.Status != "Paid" && i.DueDate >= today && i.DueDate <= today.AddDays(30));
            var overdueCount = allInstallments.Count(i => i.Status == "Overdue" || (i.Status != "Paid" && i.DueDate < today));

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
            var query = _context.LoanPayments
                .Include(p => p.Loan)
                .AsNoTracking()
                .AsQueryable();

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
            var payments = await _context.LoanPayments.AsNoTracking().ToListAsync();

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
            var loan = await _context.Loans
                .Include(l => l.Disbursements)
                .Include(l => l.Installments.OrderBy(i => i.InstallmentNumber))
                .Include(l => l.Payments.OrderByDescending(p => p.PaymentDate))
                .Include(l => l.Documents)
                .AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == id);

            if (loan == null) return NotFound(new { message = $"Loan with ID {id} was not found." });

            var principalPaid = loan.Payments.Sum(p => p.Principal);
            var interestPaid = loan.Payments.Sum(p => p.Interest);
            var totalPaid = loan.Payments.Sum(p => p.TotalPayment);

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
                status = loan.Status,
                remarks = loan.Remarks,
                closedDate = loan.ClosedDate,
                closureCertificateUrl = loan.ClosureCertificateUrl,
                closureRemarks = loan.ClosureRemarks,
                totalPaid,
                principalPaid,
                interestPaid,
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
                    i.Status,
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
                    doc.FileUrl,
                    doc.UploadedAt
                })
            });
        }

        // =========================================================================
        // 2. CREATE, EDIT & DELETE LOAN
        // =========================================================================

        private void RebuildRemainingInstallments(Loan loan)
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

            if (loan.OutstandingPrincipal <= 0m)
            {
                loan.NextEmiDueDate = null;
                return;
            }

            int totalPeriods = LoanCalculationService.GetTotalPeriods(loan.TenureMonths, loan.RepaymentFrequency);
            int maxSettledNo = settledInstallments.Count > 0 ? settledInstallments.Max(i => i.InstallmentNumber) : 0;
            int startingNo = maxSettledNo + 1;
            int remainingPeriods = Math.Max(1, totalPeriods - maxSettledNo);
            DateTime anchorDate = settledInstallments.Count > 0
                ? settledInstallments.Last().DueDate
                : loan.StartDate;

            int periodsPerYear = LoanCalculationService.GetPeriodsPerYear(loan.RepaymentFrequency);
            int monthsPerPeriod = Math.Max(1, 12 / periodsPerYear);
            decimal recalculatedEmi = LoanCalculationService.CalculateEmi(
                loan.OutstandingPrincipal,
                loan.InterestRate,
                remainingPeriods * monthsPerPeriod,
                loan.RepaymentFrequency);

            loan.EmiAmount = recalculatedEmi;

            var newSchedule = LoanCalculationService.GenerateRemainingSchedule(
                loan,
                loan.OutstandingPrincipal,
                startingNo,
                anchorDate,
                remainingPeriods,
                recalculatedEmi);

            foreach (var inst in newSchedule)
            {
                _context.LoanInstallments.Add(inst);
            }

            loan.NextEmiDueDate = newSchedule.FirstOrDefault()?.DueDate;
        }

        // POST: api/Loan
        [HttpPost]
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

            var tenure = dto.TenureMonths > 0 ? dto.TenureMonths : 12;
            var endDate = dto.EndDate ?? dto.StartDate.AddMonths(tenure);
            if (endDate < dto.StartDate)
                return BadRequest(new { message = "Loan end date cannot be earlier than start date." });

            var disbursed = Math.Round(dto.DisbursedAmount ?? dto.SanctionAmount, 2, MidpointRounding.AwayFromZero);
            if (disbursed < 0m || disbursed > dto.SanctionAmount)
                return BadRequest(new { message = "Disbursed amount must be between 0 and the sanction amount." });

            var outstanding = Math.Round(dto.OutstandingAmount ?? disbursed, 2, MidpointRounding.AwayFromZero);
            if (outstanding < 0m || outstanding > dto.SanctionAmount)
                return BadRequest(new { message = "Outstanding amount must be between 0 and the sanction amount." });

            if (dto.Emi.HasValue && dto.Emi.Value < 0m)
                return BadRequest(new { message = "EMI amount cannot be negative." });

            var existing = await _context.Loans.AnyAsync(l => l.LoanNo.ToLower() == dto.LoanNo.Trim().ToLower());
            if (existing)
            {
                return BadRequest(new { message = $"Loan Number '{dto.LoanNo}' already exists." });
            }

            var frequency = string.IsNullOrWhiteSpace(dto.RepaymentFrequency) ? "Monthly" : dto.RepaymentFrequency.Trim();
            var emi = dto.Emi.HasValue && dto.Emi.Value > 0m
                ? Math.Round(dto.Emi.Value, 2, MidpointRounding.AwayFromZero)
                : LoanCalculationService.CalculateEmi(outstanding > 0m ? outstanding : disbursed, dto.InterestRate, tenure, frequency);
            var nextDueDate = outstanding > 0m
                ? (DateTime?)LoanCalculationService.GetPeriodDueDate(dto.StartDate, 1, frequency)
                : null;

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var loan = new Loan
                {
                    LoanNo = dto.LoanNo.Trim(),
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
                    Status = outstanding <= 0m ? "Closed" : (dto.Status ?? "Active"),
                    Remarks = dto.Remarks,
                    FarmerId = dto.FarmerId,
                    CreatedAt = DateTime.UtcNow
                };

                // Add Initial Disbursement if amount disbursed > 0
                if (disbursed > 0m)
                {
                    loan.Disbursements.Add(new LoanDisbursement
                    {
                        DisbursementNo = $"DSB-{dto.LoanNo.Trim().ToUpperInvariant()}-001",
                        DisbursementDate = dto.StartDate,
                        DisbursedAmount = disbursed,
                        BankAccount = dto.BankLender.Trim(),
                        ReferenceNo = "INITIAL-SANCTION-DISBURSAL",
                        Remarks = "Initial loan disbursement",
                        CreatedAt = DateTime.UtcNow
                    });
                }

                // Generate Amortization Repayment Schedule
                var schedule = LoanCalculationService.GenerateSchedule(loan);
                foreach (var inst in schedule)
                {
                    loan.Installments.Add(inst);
                }

                _context.Loans.Add(loan);
                await _context.SaveChangesAsync();

                return (true, CreatedAtAction(nameof(GetLoanById), new { id = loan.Id }, new { loanId = loan.Id, loanNo = loan.LoanNo }));
            });
        }

        // PUT: api/Loan/{id}
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateLoan(int id, [FromBody] UpdateLoanDto dto)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            if (dto.SanctionAmount <= 0m)
                return BadRequest(new { message = "Sanction amount must be greater than zero." });

            if (dto.InterestRate < 0m || dto.InterestRate > 100m)
                return BadRequest(new { message = "Interest rate must be between 0% and 100%." });

            if (dto.ProcessingFees < 0m)
                return BadRequest(new { message = "Processing fees cannot be negative." });

            if (dto.EndDate.HasValue && dto.EndDate.Value < dto.StartDate)
                return BadRequest(new { message = "Loan end date cannot be earlier than start date." });

            if (dto.OutstandingAmount.HasValue && (dto.OutstandingAmount.Value < 0m || dto.OutstandingAmount.Value > dto.SanctionAmount))
                return BadRequest(new { message = "Outstanding amount must be between 0 and the sanction amount." });

            if (dto.Emi.HasValue && dto.Emi.Value < 0m)
                return BadRequest(new { message = "EMI amount cannot be negative." });

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var loan = await _context.Loans
                    .Include(l => l.Installments)
                    .Include(l => l.Payments)
                    .FirstOrDefaultAsync(l => l.Id == id);

                if (loan == null) return (false, NotFound(new { message = $"Loan with ID {id} was not found." }));

                if (!string.Equals(loan.LoanNo, dto.LoanNo.Trim(), StringComparison.OrdinalIgnoreCase))
                {
                    var duplicate = await _context.Loans.AnyAsync(l => l.Id != id && l.LoanNo.ToLower() == dto.LoanNo.Trim().ToLower());
                    if (duplicate) return (false, BadRequest(new { message = $"Loan Number '{dto.LoanNo}' already exists on another loan." }));
                    loan.LoanNo = dto.LoanNo.Trim();
                }

                if (dto.SanctionAmount < loan.DisbursedAmount)
                    return (false, BadRequest(new { message = $"Sanction amount (₹{dto.SanctionAmount:N2}) cannot be reduced below already disbursed amount (₹{loan.DisbursedAmount:N2})." }));

                loan.LoanAccountNo = dto.LoanAccountNo?.Trim();
                loan.BankLender = dto.BankLender.Trim();
                loan.LoanType = dto.LoanType;
                loan.LoanPurpose = dto.LoanPurpose;
                loan.SanctionAmount = Math.Round(dto.SanctionAmount, 2, MidpointRounding.AwayFromZero);
                loan.InterestRate = dto.InterestRate;
                loan.InterestType = dto.InterestType;
                loan.StartDate = dto.StartDate;
                loan.EndDate = dto.EndDate ?? loan.EndDate;
                loan.ProcessingFees = Math.Round(dto.ProcessingFees, 2, MidpointRounding.AwayFromZero);
                loan.Remarks = dto.Remarks;
                loan.UpdatedAt = DateTime.UtcNow;

                if (dto.OutstandingAmount.HasValue)
                {
                    loan.OutstandingPrincipal = Math.Round(dto.OutstandingAmount.Value, 2, MidpointRounding.AwayFromZero);
                    if (loan.OutstandingPrincipal <= 0m) loan.Status = "Closed";
                    else if (loan.Status == "Closed") loan.Status = "Active";
                }

                if (dto.Emi.HasValue && dto.Emi.Value > 0m)
                {
                    loan.EmiAmount = Math.Round(dto.Emi.Value, 2, MidpointRounding.AwayFromZero);
                }

                await _context.SaveChangesAsync();

                return (true, Ok(new { message = "Loan updated successfully", loanId = loan.Id }));
            });
        }

        // DELETE: api/Loan/{id}
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteLoan(int id)
        {
            var loan = await _context.Loans
                .Include(l => l.Payments)
                .FirstOrDefaultAsync(l => l.Id == id);

            if (loan == null) return NotFound(new { message = $"Loan with ID {id} was not found." });

            // Financial Safety Restriction: Never delete completed financial transactions
            if (loan.Payments.Any())
            {
                return BadRequest(new
                {
                    message = $"Cannot delete loan '{loan.LoanNo}' because {loan.Payments.Count} financial payment transactions have already been recorded. Use Loan Closure or settlement instead."
                });
            }

            _context.Loans.Remove(loan);
            await _context.SaveChangesAsync();

            return Ok(new { message = $"Loan '{loan.LoanNo}' deleted successfully." });
        }

        // =========================================================================
        // 3. DISBURSEMENT MANAGEMENT
        // =========================================================================

        // GET: api/Loan/{loanId}/disbursements
        [HttpGet("{loanId}/disbursements")]
        public async Task<IActionResult> GetDisbursements(int loanId)
        {
            var disbursements = await _context.LoanDisbursements
                .Where(d => d.LoanId == loanId)
                .OrderByDescending(d => d.DisbursementDate)
                .AsNoTracking()
                .ToListAsync();

            return Ok(disbursements);
        }

        // POST: api/Loan/{loanId}/disbursements
        [HttpPost("{loanId}/disbursements")]
        public async Task<IActionResult> RecordDisbursement(int loanId, [FromBody] RecordDisbursementDto dto)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);

            var disbursedAmt = Math.Round(dto.DisbursedAmount, 2, MidpointRounding.AwayFromZero);
            if (disbursedAmt <= 0m)
                return BadRequest(new { message = "Disbursement amount must be greater than zero." });

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var loan = await _context.Loans
                    .Include(l => l.Disbursements)
                    .Include(l => l.Installments)
                    .FirstOrDefaultAsync(l => l.Id == loanId);

                if (loan == null) return (false, NotFound(new { message = $"Loan with ID {loanId} was not found." }));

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

                var dsbNo = !string.IsNullOrWhiteSpace(dto.DisbursementNo)
                    ? dto.DisbursementNo.Trim()
                    : $"DSB-{loan.LoanNo.ToUpperInvariant()}-{loan.Disbursements.Count + 1:D3}";

                var dupDisbNo = await _context.LoanDisbursements.AnyAsync(d => d.DisbursementNo.ToLower() == dsbNo.ToLower());
                if (dupDisbNo)
                    return (false, BadRequest(new { message = $"Disbursement number '{dsbNo}' already exists." }));

                if (!string.IsNullOrWhiteSpace(dto.ReferenceNo))
                {
                    var refTrimmed = dto.ReferenceNo.Trim();
                    var dupRef = loan.Disbursements.Any(d => !string.IsNullOrWhiteSpace(d.ReferenceNo)
                        && d.ReferenceNo.Equals(refTrimmed, StringComparison.OrdinalIgnoreCase));
                    if (dupRef)
                        return (false, BadRequest(new { message = $"Disbursement reference '{refTrimmed}' is already recorded on this loan." }));
                }

                var disbursement = new LoanDisbursement
                {
                    LoanId = loanId,
                    DisbursementNo = dsbNo,
                    DisbursementDate = dto.DisbursementDate,
                    DisbursedAmount = disbursedAmt,
                    BankAccount = dto.BankAccount ?? loan.BankLender,
                    ReferenceNo = dto.ReferenceNo?.Trim(),
                    Remarks = dto.Remarks,
                    CreatedAt = DateTime.UtcNow
                };

                _context.LoanDisbursements.Add(disbursement);

                // Update loan disbursed and outstanding principal safely
                loan.DisbursedAmount = Math.Round(currentDisbursed + disbursedAmt, 2, MidpointRounding.AwayFromZero);
                loan.OutstandingPrincipal = Math.Round(loan.OutstandingPrincipal + disbursedAmt, 2, MidpointRounding.AwayFromZero);
                loan.UpdatedAt = DateTime.UtcNow;

                RebuildRemainingInstallments(loan);

                await _context.SaveChangesAsync();

                return (true, Ok(new
                {
                    message = "Disbursement recorded successfully",
                    disbursementId = disbursement.Id,
                    disbursementNo = disbursement.DisbursementNo,
                    totalDisbursed = loan.DisbursedAmount,
                    outstandingPrincipal = loan.OutstandingPrincipal,
                    emiAmount = loan.EmiAmount
                }));
            });
        }

        // =========================================================================
        // 4. REPAYMENT SCHEDULE & INSTALLMENTS
        // =========================================================================

        // GET: api/Loan/{loanId}/schedule
        [HttpGet("{loanId}/schedule")]
        public async Task<IActionResult> GetRepaymentSchedule(int loanId)
        {
            var installments = await _context.LoanInstallments
                .Where(i => i.LoanId == loanId)
                .OrderBy(i => i.InstallmentNumber)
                .AsNoTracking()
                .ToListAsync();

            return Ok(installments);
        }

        // POST: api/Loan/{loanId}/recalculate-schedule
        [HttpPost("{loanId}/recalculate-schedule")]
        public async Task<IActionResult> RecalculateSchedule(int loanId)
        {
            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var loan = await _context.Loans
                    .Include(l => l.Installments)
                    .FirstOrDefaultAsync(l => l.Id == loanId);

                if (loan == null) return (false, NotFound(new { message = $"Loan with ID {loanId} was not found." }));

                RebuildRemainingInstallments(loan);
                loan.UpdatedAt = DateTime.UtcNow;

                await _context.SaveChangesAsync();

                var activeScheduleCount = loan.Installments.Count(i => i.Status != "Paid");
                return (true, Ok(new { message = "Repayment schedule recalculated successfully", count = activeScheduleCount, emiAmount = loan.EmiAmount }));
            });
        }

        // =========================================================================
        // 5. LOAN PAYMENT MANAGEMENT & ALLOCATION
        // =========================================================================

        // POST: api/Loan/{loanId}/payments
        [HttpPost("{loanId}/payments")]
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

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var loan = await _context.Loans
                    .Include(l => l.Payments)
                    .Include(l => l.Installments.OrderBy(i => i.InstallmentNumber))
                    .FirstOrDefaultAsync(l => l.Id == loanId);

                if (loan == null) return (false, NotFound(new { message = $"Loan with ID {loanId} was not found." }));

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
                if (!string.IsNullOrWhiteSpace(dto.VoucherNo))
                {
                    voucherNo = dto.VoucherNo.Trim();
                    var dupVoucher = await _context.LoanPayments.AnyAsync(p => p.VoucherNo.ToLower() == voucherNo.ToLower());
                    if (dupVoucher)
                        return (false, BadRequest(new { message = $"Duplicate payment voucher number '{voucherNo}' already exists." }));
                }
                else
                {
                    var prefix = $"VCH-LN-{DateTime.UtcNow.Year}-";
                    var existingVouchers = await _context.LoanPayments
                        .AsNoTracking()
                        .Where(p => p.VoucherNo.StartsWith(prefix))
                        .Select(p => p.VoucherNo)
                        .ToListAsync();
                    int maxSeq = 0;
                    foreach (var v in existingVouchers)
                    {
                        var suffix = v.Substring(prefix.Length);
                        if (int.TryParse(suffix, out int seq) && seq > maxSeq) maxSeq = seq;
                    }
                    voucherNo = $"{prefix}{(maxSeq + 1):D3}";
                }

                if (!string.IsNullOrWhiteSpace(dto.ReferenceNo))
                {
                    var refTrimmed = dto.ReferenceNo.Trim();
                    var dupRef = loan.Payments.Any(p => !string.IsNullOrWhiteSpace(p.ReferenceNo)
                        && p.ReferenceNo.Equals(refTrimmed, StringComparison.OrdinalIgnoreCase));
                    if (dupRef)
                        return (false, BadRequest(new { message = $"Duplicate reference number '{refTrimmed}' is already recorded on this loan." }));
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

                loan.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();

                return (true, Ok(new
                {
                    message = "Payment recorded successfully",
                    voucherNo = payment.VoucherNo,
                    totalPaid = payment.TotalPayment,
                    outstandingPrincipal = loan.OutstandingPrincipal,
                    loanStatus = loan.Status
                }));
            });
        }

        // =========================================================================
        // 6. LOAN CLOSURE & SETTLEMENT
        // =========================================================================

        // POST: api/Loan/{loanId}/close
        [HttpPost("{loanId}/close")]
        public async Task<IActionResult> CloseLoan(int loanId, [FromBody] LoanClosureDto dto)
        {
            if (dto.FinalSettlementAmount < 0m)
                return BadRequest(new { message = "Final settlement amount cannot be negative." });

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var loan = await _context.Loans
                    .Include(l => l.Payments)
                    .Include(l => l.Installments)
                    .FirstOrDefaultAsync(l => l.Id == loanId);

                if (loan == null) return (false, NotFound(new { message = $"Loan with ID {loanId} was not found." }));

                if (loan.Status == "Closed")
                    return (false, BadRequest(new { message = "This loan is already Closed." }));

                if (dto.ClosedDate == default || dto.ClosedDate < loan.StartDate.Date)
                    return (false, BadRequest(new { message = "Closure date cannot be earlier than loan start date." }));

                if (loan.OutstandingPrincipal > 0m && dto.FinalSettlementAmount < loan.OutstandingPrincipal)
                {
                    return (false, BadRequest(new
                    {
                        message = $"Final settlement amount (₹{dto.FinalSettlementAmount:N2}) must at least cover the remaining outstanding principal (₹{loan.OutstandingPrincipal:N2})."
                    }));
                }

                // If outstanding principal > 0, record final settlement payment cleanly
                if (loan.OutstandingPrincipal > 0m)
                {
                    var finalPrincipal = Math.Round(loan.OutstandingPrincipal, 2, MidpointRounding.AwayFromZero);
                    var finalInterest = Math.Round(Math.Max(0m, dto.FinalSettlementAmount - finalPrincipal), 2, MidpointRounding.AwayFromZero);
                    var totalSettlement = Math.Round(finalPrincipal + finalInterest, 2, MidpointRounding.AwayFromZero);

                    var clsPrefix = $"VCH-LN-CLS-{DateTime.UtcNow.Year}-";
                    var clsCount = await _context.LoanPayments.CountAsync(p => p.VoucherNo.StartsWith(clsPrefix));
                    var settlementVoucher = $"{clsPrefix}{(clsCount + 1):D3}";

                    var settlementPayment = new LoanPayment
                    {
                        LoanId = loanId,
                        VoucherNo = settlementVoucher,
                        PaymentDate = dto.ClosedDate,
                        Principal = finalPrincipal,
                        Interest = finalInterest,
                        Penalty = 0m,
                        TotalPayment = totalSettlement,
                        PaymentMode = dto.PaymentMode,
                        ReferenceNo = string.IsNullOrWhiteSpace(dto.ReferenceNo) ? "FULL-LOAN-FORECLOSURE" : dto.ReferenceNo.Trim(),
                        Remarks = "Full loan settlement and closure payment",
                        PaymentType = "Prepayment / Foreclosure",
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.LoanPayments.Add(settlementPayment);
                    loan.OutstandingPrincipal = 0m;
                }

                // Mark all remaining installments as Paid / Settled
                foreach (var inst in loan.Installments.Where(i => i.Status != "Paid"))
                {
                    inst.Status = "Paid";
                    inst.PaidDate = dto.ClosedDate;
                    inst.RemainingAmount = 0m;
                }

                loan.Status = "Closed";
                loan.ClosedDate = dto.ClosedDate;
                loan.ClosureCertificateUrl = dto.ClosureCertificateUrl;
                loan.ClosureRemarks = dto.Remarks ?? "Loan successfully settled and closed.";
                loan.NextEmiDueDate = null;
                loan.UpdatedAt = DateTime.UtcNow;

                await _context.SaveChangesAsync();

                return (true, Ok(new
                {
                    message = $"Loan '{loan.LoanNo}' has been closed successfully.",
                    closedDate = loan.ClosedDate,
                    status = loan.Status,
                    outstandingPrincipal = loan.OutstandingPrincipal
                }));
            });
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
            var loansQuery = _context.Loans
                .Include(l => l.Disbursements)
                .Include(l => l.Installments)
                .Include(l => l.Payments)
                .AsNoTracking()
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(bank) && !bank.Equals("All", StringComparison.OrdinalIgnoreCase))
                loansQuery = loansQuery.Where(l => l.BankLender == bank);

            if (!string.IsNullOrWhiteSpace(loanType) && !loanType.Equals("All", StringComparison.OrdinalIgnoreCase))
                loansQuery = loansQuery.Where(l => l.LoanType == loanType);

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
                loansQuery = loansQuery.Where(l => l.Status == status);

            var loans = await loansQuery.ToListAsync();

            var today = DateTime.UtcNow.Date;

            switch (reportType.ToLower())
            {
                case "summary":
                    var summaryData = loans.Select(l => new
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
                        l.Status,
                        TotalPaid = l.Payments.Sum(p => p.TotalPayment),
                        PrincipalRepaid = l.Payments.Sum(p => p.Principal),
                        InterestPaid = l.Payments.Sum(p => p.Interest + p.Penalty)
                    });
                    return Ok(summaryData);

                case "outstanding":
                    var outstandingData = loans.Where(l => l.OutstandingPrincipal > 0).Select(l => new
                    {
                        l.LoanNo,
                        l.BankLender,
                        l.LoanType,
                        l.SanctionAmount,
                        l.OutstandingPrincipal,
                        l.NextEmiDueDate,
                        l.EmiAmount,
                        OverdueInstallments = l.Installments.Count(i => i.Status == "Overdue"),
                        l.Status
                    });
                    return Ok(outstandingData);

                case "schedule":
                    var scheduleData = loans.SelectMany(l => l.Installments.Select(i => new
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
                        i.Status
                    })).OrderBy(i => i.LoanNo).ThenBy(i => i.InstallmentNumber);
                    return Ok(scheduleData);

                case "upcoming":
                    var upcomingData = loans.SelectMany(l => l.Installments
                        .Where(i => i.Status != "Paid" && i.DueDate >= today && i.DueDate <= today.AddDays(45))
                        .Select(i => new
                        {
                            l.LoanNo,
                            l.BankLender,
                            l.LoanType,
                            i.InstallmentNumber,
                            i.DueDate,
                            i.EmiAmount,
                            i.RemainingAmount,
                            DaysRemaining = (i.DueDate - today).Days
                        })).OrderBy(i => i.DueDate);
                    return Ok(upcomingData);

                case "overdue":
                    var overdueData = loans.SelectMany(l => l.Installments
                        .Where(i => i.Status == "Overdue" || (i.Status != "Paid" && i.DueDate < today))
                        .Select(i => new
                        {
                            l.LoanNo,
                            l.BankLender,
                            i.InstallmentNumber,
                            i.DueDate,
                            i.EmiAmount,
                            i.PaidAmount,
                            i.RemainingAmount,
                            DaysOverdue = (today - i.DueDate).Days
                        })).OrderBy(i => i.DueDate);
                    return Ok(overdueData);

                case "principal-repayment":
                case "interest-paid":
                case "payment-history":
                    var paymentsQuery = _context.LoanPayments
                        .Include(p => p.Loan)
                        .AsNoTracking()
                        .AsQueryable();

                    if (fromDate.HasValue) paymentsQuery = paymentsQuery.Where(p => p.PaymentDate >= fromDate.Value);
                    if (toDate.HasValue) paymentsQuery = paymentsQuery.Where(p => p.PaymentDate <= toDate.Value);
                    if (!string.IsNullOrWhiteSpace(bank) && !bank.Equals("All", StringComparison.OrdinalIgnoreCase))
                        paymentsQuery = paymentsQuery.Where(p => p.Loan!.BankLender == bank);

                    var payments = await paymentsQuery.OrderByDescending(p => p.PaymentDate).ToListAsync();
                    var pData = payments.Select(p => new
                    {
                        p.VoucherNo,
                        LoanNo = p.Loan?.LoanNo,
                        BankLender = p.Loan?.BankLender,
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
                        .AsQueryable();

                    if (fromDate.HasValue) dsbQuery = dsbQuery.Where(d => d.DisbursementDate >= fromDate.Value);
                    if (toDate.HasValue) dsbQuery = dsbQuery.Where(d => d.DisbursementDate <= toDate.Value);

                    var disbursements = await dsbQuery.OrderByDescending(d => d.DisbursementDate).ToListAsync();
                    var dData = disbursements.Select(d => new
                    {
                        d.DisbursementNo,
                        LoanNo = d.Loan?.LoanNo,
                        d.DisbursementDate,
                        d.DisbursedAmount,
                        d.BankAccount,
                        d.ReferenceNo,
                        d.Remarks
                    });
                    return Ok(dData);

                case "closure-statement":
                    var closedLoans = loans.Where(l => l.Status == "Closed").Select(l => new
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

        // POST: api/Loan/{loanId}/documents
        [HttpPost("{loanId}/documents")]
        [Consumes("multipart/form-data")]
        public async Task<IActionResult> UploadDocument(int loanId, IFormFile file, [FromForm] string? documentType)
        {
            var loan = await _context.Loans.FindAsync(loanId);
            if (loan == null) return NotFound(new { message = $"Loan with ID {loanId} was not found." });

            var docType = string.IsNullOrWhiteSpace(documentType) ? "Other" : documentType.Trim();

            if (file == null || file.Length == 0)
            {
                return BadRequest(new { message = "No file was uploaded." });
            }

            var uploadsFolder = Path.Combine(_env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot"), "uploads", "loans");
            if (!Directory.Exists(uploadsFolder)) Directory.CreateDirectory(uploadsFolder);

            var fileName = $"{loan.LoanNo}_{DateTime.UtcNow.Ticks}_{Path.GetFileName(file.FileName)}";
            var filePath = Path.Combine(uploadsFolder, fileName);

            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            var fileUrl = $"/uploads/loans/{fileName}";

            var doc = new LoanDocument
            {
                LoanId = loanId,
                DocumentName = file.FileName,
                DocumentType = string.IsNullOrWhiteSpace(documentType) ? "Sanction Letter" : documentType,
                FileUrl = fileUrl,
                UploadedAt = DateTime.UtcNow
            };

            _context.LoanDocuments.Add(doc);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Document uploaded successfully",
                documentId = doc.Id,
                doc.DocumentName,
                doc.DocumentType,
                doc.FileUrl
            });
        }
    }
}

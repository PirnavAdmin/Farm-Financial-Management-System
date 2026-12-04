using System.Globalization;
using System.Security.Claims;
using System.Text;
using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.Models;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using SalesApi.Data;
using SalesApi.Models;

namespace FarmManagementApi.Services
{
    public class PaymentReceiptService : IPaymentReceiptService
    {
        private readonly FarmDbContext _context;
        private readonly IAuditService _auditService;
        private readonly ILogger<PaymentReceiptService> _logger;
        private readonly IHttpContextAccessor? _httpContextAccessor;
        private readonly SalesDbContext? _salesContext;
        private readonly ExpenseDbContext? _expenseContext;

        private static readonly HashSet<string> AllowedStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Completed", "Pending", "Processing", "Failed", "Cancelled"
        };

        public PaymentReceiptService(
            FarmDbContext context,
            IAuditService auditService,
            ILogger<PaymentReceiptService> logger,
            IHttpContextAccessor? httpContextAccessor = null,
            SalesDbContext? salesContext = null,
            ExpenseDbContext? expenseContext = null)
        {
            _context = context;
            _auditService = auditService;
            _logger = logger;
            _httpContextAccessor = httpContextAccessor;
            _salesContext = salesContext;
            _expenseContext = expenseContext;
        }

        private FinanceCallerScope GetScope(ClaimsPrincipal? actor = null)
            => actor?.Identity?.IsAuthenticated == true
                ? FinanceScopeResolver.FromPrincipal(actor)
                : FinanceScopeResolver.FromHttpContext(_httpContextAccessor);

        private IQueryable<FinancePayment> ApplyPaymentScope(IQueryable<FinancePayment> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(p => p.TenantId == tid);
            }
            if (scope.RequiresOwnerFilter)
            {
                var uid = scope.UserId;
                var fid = scope.FarmerId;
                query = query.Where(p =>
                    (uid.HasValue && p.OwnerUserId == uid.Value) ||
                    (fid.HasValue && p.FarmerId == fid.Value));
            }
            return query;
        }

        private IQueryable<FinanceReceipt> ApplyReceiptScope(IQueryable<FinanceReceipt> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(r => r.TenantId == tid);
            }
            if (scope.RequiresOwnerFilter)
            {
                var uid = scope.UserId;
                var fid = scope.FarmerId;
                query = query.Where(r =>
                    (uid.HasValue && r.OwnerUserId == uid.Value) ||
                    (fid.HasValue && r.FarmerId == fid.Value));
            }
            return query;
        }

        // ══════════════════════════════════════════════════════════════════════
        // PAYMENTS (OUTFLOWS)
        // ══════════════════════════════════════════════════════════════════════

        public async Task<List<FinancePaymentResponseDto>> GetPaymentsAsync(PaymentQueryParameters parameters)
        {
            var query = BuildPaymentQuery(parameters);

            query = ApplyPaymentSorting(query, parameters.SortBy, parameters.SortDescending);

            if (parameters.Page.HasValue && parameters.PageSize.HasValue && parameters.Page > 0 && parameters.PageSize > 0)
            {
                query = query
                    .Skip((parameters.Page.Value - 1) * parameters.PageSize.Value)
                    .Take(parameters.PageSize.Value);
            }

            var items = await query.ToListAsync();
            return items.Select(MapPayment).ToList();
        }

        public async Task<FinancePaymentResponseDto?> GetPaymentByIdAsync(int id)
        {
            var scope = GetScope();
            var entity = await ApplyPaymentScope(_context.FinancePayments.AsNoTracking(), scope)
                .FirstOrDefaultAsync(p => p.Id == id);
            return entity == null ? null : MapPayment(entity);
        }

        public async Task<string> GetNextPaymentNoAsync()
        {
            var year = DateTime.UtcNow.Year;
            var prefix = $"PAY-{year}-";
            var existingNos = await _context.FinancePayments
                .AsNoTracking()
                .Where(p => p.PaymentNo.StartsWith(prefix))
                .Select(p => p.PaymentNo)
                .ToListAsync();

            var maxSeq = 0;
            foreach (var no in existingNos)
            {
                var suffix = no.Substring(prefix.Length);
                if (int.TryParse(suffix, out var seq) && seq > maxSeq)
                    maxSeq = seq;
            }

            return $"{prefix}{maxSeq + 1:D4}";
        }

        public async Task<PaymentSummaryDto> GetPaymentSummaryAsync(PaymentQueryParameters parameters)
        {
            var query = BuildPaymentQuery(parameters);
            var now = DateTime.UtcNow;
            var firstOfMonth = new DateTime(now.Year, now.Month, 1);
            var firstOfNextMonth = firstOfMonth.AddMonths(1);

            // Aggregate in SQL/IQueryable instead of materializing all rows in memory
            var grouped = await query
                .GroupBy(p => new
                {
                    StatusLower = (p.Status ?? "Completed").ToLower(),
                    IsThisMonth = p.Date >= firstOfMonth && p.Date < firstOfNextMonth
                })
                .Select(g => new
                {
                    g.Key.StatusLower,
                    g.Key.IsThisMonth,
                    Count = g.Count(),
                    SumTotal = g.Sum(p => p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount))
                })
                .ToListAsync();

            var summary = new PaymentSummaryDto();
            foreach (var row in grouped)
            {
                var net = Math.Max(0m, row.SumTotal);
                var status = NormalizeStatus(row.StatusLower);

                switch (status)
                {
                    case "Completed":
                        summary.CompletedCount += row.Count;
                        summary.TotalRecords += row.Count;
                        summary.TotalPayments += net;
                        summary.SuccessfulAmount += net;
                        if (row.IsThisMonth)
                            summary.ThisMonthAmount += net;
                        break;
                    case "Pending":
                        summary.PendingCount += row.Count;
                        summary.TotalRecords += row.Count;
                        summary.TotalPayments += net;
                        summary.PendingAmount += net;
                        break;
                    case "Processing":
                        summary.ProcessingCount += row.Count;
                        summary.TotalRecords += row.Count;
                        summary.TotalPayments += net;
                        summary.PendingAmount += net;
                        break;
                    case "Failed":
                        summary.FailedCount += row.Count;
                        summary.TotalRecords += row.Count;
                        summary.TotalPayments += net;
                        break;
                    case "Cancelled":
                        summary.CancelledCount += row.Count;
                        summary.CancelledAmount += net;
                        break;
                }
            }

            summary.TotalPayments = Math.Round(summary.TotalPayments, 2);
            summary.SuccessfulAmount = Math.Round(summary.SuccessfulAmount, 2);
            summary.PendingAmount = Math.Round(summary.PendingAmount, 2);
            summary.ThisMonthAmount = Math.Round(summary.ThisMonthAmount, 2);
            summary.CancelledAmount = Math.Round(summary.CancelledAmount, 2);

            return summary;
        }

        public async Task<FinanceServiceResult<PaymentVoucherDto>> GetPaymentVoucherAsync(int id)
        {
            var scope = GetScope();
            var entity = await ApplyPaymentScope(_context.FinancePayments.AsNoTracking(), scope)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (entity == null)
                return FinanceServiceResult<PaymentVoucherDto>.Fail($"Payment with ID {id} was not found.", 404);

            var dto = MapPayment(entity);
            return FinanceServiceResult<PaymentVoucherDto>.Ok(new PaymentVoucherDto
            {
                VoucherTitle = "PAYMENT VOUCHER",
                Payment = dto,
                AmountInWords = NumberToWordsInr(dto.TotalAmount),
                GeneratedAt = DateTime.UtcNow
            });
        }

        public async Task<AnalyticsReportResponseDto<FinancePaymentResponseDto>> GetPaymentReportAsync(string reportType, PaymentQueryParameters parameters)
        {
            var key = (reportType ?? "summary").Trim().ToLowerInvariant();
            var baseQuery = BuildPaymentQuery(parameters);
            var activeQuery = baseQuery.Where(p => p.Status == null || (p.Status.ToLower() != "cancelled" && p.Status.ToLower() != "canceled"));

            var response = new AnalyticsReportResponseDto<FinancePaymentResponseDto>
            {
                ReportType = key
            };

            switch (key)
            {
                case "by-purpose":
                    await BuildGroupedPaymentReportFromQueryAsync(response, "Payments by Purpose / Category", activeQuery,
                        p => p.Purpose == null || p.Purpose == "" ? p.PaymentType : p.Purpose);
                    break;
                case "by-payee":
                    await BuildGroupedPaymentReportFromQueryAsync(response, "Payments by Payee Name", activeQuery,
                        p => p.Party == null || p.Party == "" ? "Unspecified Payee" : p.Party);
                    break;
                case "by-payee-type":
                    await BuildGroupedPaymentReportFromQueryAsync(response, "Payments by Payee Type", activeQuery,
                        p => p.PayeeType == null || p.PayeeType == "" ? "Other Payee" : p.PayeeType);
                    break;
                case "by-mode":
                    await BuildGroupedPaymentReportFromQueryAsync(response, "Payments by Payment Mode", activeQuery,
                        p => p.PaymentMode == null || p.PaymentMode == "" ? "Other" : p.PaymentMode);
                    break;
                case "by-farm":
                    await BuildGroupedPaymentReportFromQueryAsync(response, "Payments by Farm Allocation", activeQuery,
                        p => p.Farm == null || p.Farm == "" ? "General / Unassigned Farm" : p.Farm);
                    break;
                case "by-crop":
                    await BuildGroupedPaymentReportFromQueryAsync(response, "Payments by Crop Cost", activeQuery,
                        p => p.Crop == null || p.Crop == "" ? "General / Non-Crop" : p.Crop);
                    break;
                case "monthly-outflow":
                    await BuildMonthlyPaymentReportFromQueryAsync(response, "Monthly Outflow Trend", activeQuery);
                    break;
                case "seasonal-outflow":
                    await BuildGroupedPaymentReportFromQueryAsync(response, "Seasonal Outflow", activeQuery,
                        p => p.Season == null || p.Season == "" ? "Unspecified Season" : p.Season);
                    break;
                case "pending-disbursements":
                {
                    var pending = (await baseQuery
                        .Where(p => p.Status != null && (p.Status.ToLower() == "pending" || p.Status.ToLower() == "processing"))
                        .OrderByDescending(p => p.Date)
                        .ThenByDescending(p => p.Id)
                        .ToListAsync())
                        .Select(MapPayment)
                        .ToList();
                    response.ReportTitle = "Pending Disbursements";
                    response.IsGrouped = false;
                    response.Items = pending;
                    response.TotalCount = pending.Count;
                    response.GrandTotal = Math.Round(pending.Sum(x => x.TotalAmount), 2);
                    break;
                }
                case "cheques-issued":
                {
                    var cheques = (await baseQuery
                        .Where(p => p.PaymentMode.ToLower() == "cheque" || (p.ChequeNo != null && p.ChequeNo != ""))
                        .OrderByDescending(p => p.Date)
                        .ThenByDescending(p => p.Id)
                        .ToListAsync())
                        .Select(MapPayment)
                        .ToList();
                    response.ReportTitle = "Cheques Issued Register";
                    response.IsGrouped = false;
                    response.Items = cheques;
                    response.TotalCount = cheques.Count;
                    response.GrandTotal = Math.Round(cheques.Sum(x => x.TotalAmount), 2);
                    break;
                }
                case "top-disbursements":
                {
                    var top = (await activeQuery
                        .OrderByDescending(p => p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount))
                        .ThenByDescending(p => p.Id)
                        .Take(20)
                        .ToListAsync())
                        .Select(MapPayment)
                        .ToList();
                    response.ReportTitle = "Top Disbursements";
                    response.IsGrouped = false;
                    response.Items = top;
                    response.TotalCount = top.Count;
                    response.GrandTotal = Math.Round(top.Sum(x => x.TotalAmount), 2);
                    break;
                }
                default:
                {
                    var allMapped = (await baseQuery
                        .OrderByDescending(p => p.Date)
                        .ThenByDescending(p => p.Id)
                        .ToListAsync())
                        .Select(MapPayment)
                        .ToList();
                    var activeCount = await activeQuery.CountAsync();
                    var activeTotal = await activeQuery.SumAsync(p => (decimal?)(p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount))) ?? 0m;
                    response.ReportType = "summary";
                    response.ReportTitle = "Payment Summary";
                    response.IsGrouped = false;
                    response.Items = allMapped;
                    response.TotalCount = activeCount;
                    response.GrandTotal = Math.Round(activeTotal, 2);
                    break;
                }
            }

            return response;
        }

        public async Task<string> ExportPaymentsCsvAsync(PaymentQueryParameters parameters, string? reportType = null)
        {
            var effectiveReport = (!string.IsNullOrWhiteSpace(reportType) ? reportType : parameters.ReportType)?.Trim().ToLowerInvariant();
            if (!string.IsNullOrWhiteSpace(effectiveReport) && effectiveReport != "summary" && effectiveReport != "all")
            {
                var report = await GetPaymentReportAsync(effectiveReport, parameters);
                if (report.IsGrouped)
                {
                    return BuildGroupedAnalyticsCsv(report.Groups);
                }

                return BuildPaymentsItemCsv(report.Items);
            }

            var items = await GetPaymentsAsync(parameters);
            return BuildPaymentsItemCsv(items);
        }

        private static string BuildPaymentsItemCsv(List<FinancePaymentResponseDto> items)
        {
            var sb = new StringBuilder();
            sb.AppendLine("Payment No,Date,Purpose,Category,Payee Name,Payee Type,Farm,Field Parcel,Crop,Season,Ref Type,Ref No,Base Amount (INR),Additional Charges,Discount,Total Amount (INR),Payment Mode,Bank Account,Transaction Ref,Cheque No,Cheque Date,Status,Remarks");

            foreach (var r in items)
            {
                sb.AppendLine(string.Join(",",
                    FinanceCsvHelper.EscapeQuoted(r.PaymentNo),
                    FinanceCsvHelper.EscapeQuoted(r.PaymentDate),
                    FinanceCsvHelper.EscapeQuoted(r.Purpose),
                    FinanceCsvHelper.EscapeQuoted(r.Category),
                    FinanceCsvHelper.EscapeQuoted(r.PayeeName),
                    FinanceCsvHelper.EscapeQuoted(r.PayeeType),
                    FinanceCsvHelper.EscapeQuoted(r.Farm),
                    FinanceCsvHelper.EscapeQuoted(r.FieldParcel),
                    FinanceCsvHelper.EscapeQuoted(r.Crop),
                    FinanceCsvHelper.EscapeQuoted(r.Season),
                    FinanceCsvHelper.EscapeQuoted(r.RefType),
                    FinanceCsvHelper.EscapeQuoted(r.RefNo),
                    r.Amount.ToString("0.00", CultureInfo.InvariantCulture),
                    r.AdditionalCharges.ToString("0.00", CultureInfo.InvariantCulture),
                    r.Discount.ToString("0.00", CultureInfo.InvariantCulture),
                    r.TotalAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    FinanceCsvHelper.EscapeQuoted(r.PaymentMode),
                    FinanceCsvHelper.EscapeQuoted(r.BankAccount),
                    FinanceCsvHelper.EscapeQuoted(r.TransactionRef),
                    FinanceCsvHelper.EscapeQuoted(r.ChequeNo),
                    FinanceCsvHelper.EscapeQuoted(r.ChequeDate),
                    FinanceCsvHelper.EscapeQuoted(r.Status),
                    FinanceCsvHelper.EscapeQuoted(r.Remarks)));
            }

            return sb.ToString();
        }

        private static string BuildGroupedAnalyticsCsv(List<AnalyticsGroupRowDto> groups)
        {
            var sb = new StringBuilder();
            sb.AppendLine("Category / Group,Count,Total Amount (INR),Completed Amount (INR),Pending Amount (INR),Share (%)");
            foreach (var g in groups)
            {
                sb.AppendLine(string.Join(",",
                    FinanceCsvHelper.EscapeQuoted(g.Label),
                    g.Count.ToString(CultureInfo.InvariantCulture),
                    g.TotalAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    g.CompletedAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    g.PendingAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    g.SharePercent.ToString("0.00", CultureInfo.InvariantCulture)));
            }
            return sb.ToString();
        }

        public async Task<FinanceServiceResult<FinancePaymentResponseDto>> CreatePaymentAsync(
            CreateFinancePaymentDto dto,
            ClaimsPrincipal? actor,
            string? ipAddress)
        {
            var validationError = ValidatePaymentInput(dto);
            if (validationError != null)
                return FinanceServiceResult<FinancePaymentResponseDto>.Fail(validationError, 400);

            var status = NormalizeStatus(dto.Status ?? "Completed");
            if (!AllowedStatuses.Contains(status))
                return FinanceServiceResult<FinancePaymentResponseDto>.Fail($"Invalid payment status '{dto.Status}'. Allowed values: Completed, Pending, Processing, Failed, Cancelled.", 400);

            var amount = Math.Round(dto.Amount, 2);
            var additionalCharges = Math.Max(0m, Math.Round(dto.AdditionalCharges, 2));
            var discount = Math.Max(0m, Math.Round(dto.Discount, 2));
            var totalAmount = ComputePaymentTotal(amount, additionalCharges, discount);

            var purpose = FirstNonEmpty(dto.Purpose, dto.PaymentType, "Supplier Payment");
            var payeeName = FirstNonEmpty(dto.PayeeName, dto.Party, string.Empty);
            var paymentMode = FirstNonEmpty(dto.PaymentMode, "Bank Transfer");
            var refNo = FirstNonEmpty(dto.RefNo, dto.ReferenceTransaction, string.Empty);
            var txnRef = FirstNonEmpty(dto.TransactionRef, dto.ReferenceNo, string.Empty);

            var scope = GetScope(actor);
            var autoGeneratedNo = string.IsNullOrWhiteSpace(dto.PaymentNo);
            const int maxAttempts = 5;
            var attemptedNo = dto.PaymentNo?.Trim() ?? string.Empty;

            FinanceServiceResult<FinancePaymentResponseDto>? finalResult = null;

            for (var attempt = 1; attempt <= maxAttempts; attempt++)
            {
                try
                {
                    finalResult = await ExecuteInTransactionAsync(async () =>
                    {
                        var paymentNo = autoGeneratedNo
                            ? await GetNextPaymentNoAsync()
                            : dto.PaymentNo!.Trim();
                        attemptedNo = paymentNo;

                        var duplicateExists = await _context.FinancePayments
                            .AsNoTracking()
                            .AnyAsync(p => p.PaymentNo.ToLower() == paymentNo.ToLower());
                        if (duplicateExists)
                            return FinanceServiceResult<FinancePaymentResponseDto>.Fail($"Payment voucher number '{paymentNo}' already exists.", 409);

                        var (bankAccount, cashAccount, resolveErr) = await ResolveLinkedAccountStrictAsync(
                            dto.BankAccountId, dto.BankAccount, paymentMode, requireResolved: status == "Completed", scope);
                        if (resolveErr != null)
                            return FinanceServiceResult<FinancePaymentResponseDto>.Fail(resolveErr, 400);

                        var bankAccountName = bankAccount != null
                            ? bankAccount.AccountName
                            : (cashAccount != null
                                ? cashAccount.AccountName
                                : (!string.IsNullOrWhiteSpace(dto.BankAccount) ? dto.BankAccount.Trim() : "Main Operational Account"));

                        if (status == "Completed")
                        {
                            var balErr = await AdjustLinkedAccountBalanceStrictAsync(bankAccount, cashAccount, -totalAmount, requireActiveAccount: true);
                            if (balErr != null)
                                return FinanceServiceResult<FinancePaymentResponseDto>.Fail(balErr, 400);
                        }

                        var entity = new FinancePayment
                        {
                            PaymentNo = paymentNo,
                            Date = dto.PaymentDate ?? dto.Date ?? DateTime.UtcNow,
                            Party = payeeName,
                            PaymentType = FirstNonEmpty(dto.PaymentType, purpose),
                            Purpose = purpose,
                            Category = FirstNonEmpty(dto.Category, purpose),
                            PayeeType = FirstNonEmpty(dto.PayeeType, "Supplier / Vendor"),
                            ContactInfo = dto.ContactInfo?.Trim(),
                            Farm = dto.Farm?.Trim(),
                            FieldParcel = dto.FieldParcel?.Trim(),
                            Crop = dto.Crop?.Trim(),
                            Season = dto.Season?.Trim(),
                            RefType = FirstNonEmpty(dto.RefType, "None"),
                            ReferenceTransaction = string.IsNullOrWhiteSpace(refNo) ? null : refNo,
                            OriginalAmount = dto.OriginalAmount.HasValue && dto.OriginalAmount.Value > 0
                                ? Math.Round(dto.OriginalAmount.Value, 2)
                                : amount,
                            OutstandingAmount = Math.Max(0m, Math.Round(dto.OutstandingAmount ?? 0m, 2)),
                            Amount = amount,
                            AdditionalCharges = additionalCharges,
                            Discount = discount,
                            TotalAmount = totalAmount,
                            PaymentMode = paymentMode,
                            BankAccountId = bankAccount?.Id,
                            BankAccount = bankAccountName,
                            ReferenceNo = string.IsNullOrWhiteSpace(txnRef) ? null : txnRef,
                            ChequeNo = dto.ChequeNo?.Trim(),
                            ChequeDate = dto.ChequeDate,
                            SupplierId = dto.SupplierId,
                            LabourId = dto.LabourId,
                            FarmerId = scope.FarmerId,
                            OwnerUserId = scope.UserId,
                            TenantId = scope.TenantId,
                            Remarks = dto.Remarks?.Trim(),
                            Status = status,
                            CancelledAt = status == "Cancelled" ? DateTime.UtcNow : null,
                            CreatedAt = DateTime.UtcNow
                        };

                        _context.FinancePayments.Add(entity);
                        await _context.SaveChangesAsync();

                        await SyncLinkedPaymentEntitiesAsync(entity, isCompleted: status == "Completed", isDeleted: false);

                        return FinanceServiceResult<FinancePaymentResponseDto>.Ok(MapPayment(entity), 201);
                    });

                    break;
                }
                catch (DbUpdateConcurrencyException) when (attempt < maxAttempts)
                {
                    _context.ChangeTracker.Clear();
                    continue;
                }
                catch (DbUpdateException ex) when (IsDuplicateKeyException(ex))
                {
                    _context.ChangeTracker.Clear();
                    if (autoGeneratedNo && attempt < maxAttempts)
                        continue;

                    return FinanceServiceResult<FinancePaymentResponseDto>.Fail($"Payment voucher number '{attemptedNo}' already exists.", 409);
                }
            }

            if (finalResult == null)
                return FinanceServiceResult<FinancePaymentResponseDto>.Fail("Unable to create payment due to a concurrent voucher number conflict.", 409);

            if (finalResult.Success && finalResult.Data != null)
            {
                var created = finalResult.Data;
                await TryAuditAsync(actor, "CREATE", "FinancePayment", created.PaymentNo,
                    $"Payee={created.Party}; Purpose={created.Purpose}; TotalAmount={created.TotalAmount:0.00}; Mode={created.PaymentMode}; Status={created.Status}",
                    ipAddress);
            }

            return finalResult;
        }

        public async Task<FinanceServiceResult<FinancePaymentResponseDto>> UpdatePaymentAsync(
            int id,
            UpdateFinancePaymentDto dto,
            ClaimsPrincipal? actor,
            string? ipAddress)
        {
            var validationError = ValidatePaymentInput(dto);
            if (validationError != null)
                return FinanceServiceResult<FinancePaymentResponseDto>.Fail(validationError, 400);

            var scope = GetScope(actor);
            var attemptedNo = dto.PaymentNo?.Trim();
            FinanceServiceResult<FinancePaymentResponseDto> result;

            try
            {
                result = await ExecuteInTransactionAsync(async () =>
                {
                    var entity = await ApplyPaymentScope(_context.FinancePayments, scope)
                        .FirstOrDefaultAsync(p => p.Id == id);
                    if (entity == null)
                        return FinanceServiceResult<FinancePaymentResponseDto>.Fail($"Payment with ID {id} was not found.", 404);

                    var newStatus = NormalizeStatus(dto.Status ?? entity.Status);
                    if (!AllowedStatuses.Contains(newStatus))
                        return FinanceServiceResult<FinancePaymentResponseDto>.Fail($"Invalid payment status '{dto.Status}'.", 400);

                    if (!string.IsNullOrWhiteSpace(dto.PaymentNo) &&
                        !string.Equals(dto.PaymentNo.Trim(), entity.PaymentNo, StringComparison.OrdinalIgnoreCase))
                    {
                        var nextNo = dto.PaymentNo.Trim();
                        attemptedNo = nextNo;
                        var dup = await _context.FinancePayments.AsNoTracking()
                            .AnyAsync(p => p.Id != id && p.PaymentNo.ToLower() == nextNo.ToLower());
                        if (dup)
                            return FinanceServiceResult<FinancePaymentResponseDto>.Fail($"Payment voucher number '{nextNo}' already exists.", 409);
                        entity.PaymentNo = nextNo;
                    }

                    var oldStatus = NormalizeStatus(entity.Status);
                    var oldTotal = GetEffectivePaymentTotal(entity);
                    var (oldBank, oldCash, _) = oldStatus == "Completed"
                        ? await ResolveLinkedAccountStrictAsync(entity.BankAccountId, entity.BankAccount, entity.PaymentMode, requireResolved: false, scope)
                        : (null, null, null);

                    var amount = Math.Round(dto.Amount, 2);
                    var additionalCharges = Math.Max(0m, Math.Round(dto.AdditionalCharges, 2));
                    var discount = Math.Max(0m, Math.Round(dto.Discount, 2));
                    var newTotal = ComputePaymentTotal(amount, additionalCharges, discount);

                    var purpose = FirstNonEmpty(dto.Purpose, dto.PaymentType, entity.Purpose);
                    var payeeName = FirstNonEmpty(dto.PayeeName, dto.Party, entity.Party);
                    var paymentMode = FirstNonEmpty(dto.PaymentMode, entity.PaymentMode);
                    var refNo = FirstNonEmpty(dto.RefNo, dto.ReferenceTransaction, string.Empty);
                    var txnRef = FirstNonEmpty(dto.TransactionRef, dto.ReferenceNo, string.Empty);

                    var (newBank, newCash, resolveErr) = await ResolveLinkedAccountStrictAsync(
                        dto.BankAccountId, dto.BankAccount ?? entity.BankAccount, paymentMode, requireResolved: newStatus == "Completed", scope);
                    if (resolveErr != null)
                        return FinanceServiceResult<FinancePaymentResponseDto>.Fail(resolveErr, 400);

                    // Apply balance delta safely BEFORE committing
                    if (oldStatus == "Completed" && newStatus == "Completed" &&
                        oldBank != null && newBank != null && oldBank.Id == newBank.Id)
                    {
                        var err = await AdjustLinkedAccountBalanceStrictAsync(oldBank, null, Math.Round(oldTotal - newTotal, 2), requireActiveAccount: true);
                        if (err != null) return FinanceServiceResult<FinancePaymentResponseDto>.Fail(err, 400);
                    }
                    else if (oldStatus == "Completed" && newStatus == "Completed" &&
                             oldCash != null && newCash != null && oldCash.Id == newCash.Id)
                    {
                        var err = await AdjustLinkedAccountBalanceStrictAsync(null, oldCash, Math.Round(oldTotal - newTotal, 2), requireActiveAccount: true);
                        if (err != null) return FinanceServiceResult<FinancePaymentResponseDto>.Fail(err, 400);
                    }
                    else
                    {
                        if (oldStatus == "Completed" && (oldBank != null || oldCash != null))
                        {
                            var revErr = await AdjustLinkedAccountBalanceStrictAsync(oldBank, oldCash, oldTotal, requireActiveAccount: false);
                            if (revErr != null) return FinanceServiceResult<FinancePaymentResponseDto>.Fail(revErr, 400);
                        }
                        if (newStatus == "Completed")
                        {
                            var debErr = await AdjustLinkedAccountBalanceStrictAsync(newBank, newCash, -newTotal, requireActiveAccount: true);
                            if (debErr != null) return FinanceServiceResult<FinancePaymentResponseDto>.Fail(debErr, 400);
                        }
                    }

                    var bankAccountName = newBank != null
                        ? newBank.AccountName
                        : (newCash != null
                            ? newCash.AccountName
                            : (!string.IsNullOrWhiteSpace(dto.BankAccount) ? dto.BankAccount.Trim() : entity.BankAccount));

                    entity.Date = dto.PaymentDate ?? dto.Date ?? entity.Date;
                    entity.Party = payeeName;
                    entity.PaymentType = FirstNonEmpty(dto.PaymentType, purpose);
                    entity.Purpose = purpose;
                    entity.Category = FirstNonEmpty(dto.Category, purpose);
                    entity.PayeeType = FirstNonEmpty(dto.PayeeType, entity.PayeeType);
                    entity.ContactInfo = dto.ContactInfo?.Trim();
                    entity.Farm = dto.Farm?.Trim();
                    entity.FieldParcel = dto.FieldParcel?.Trim();
                    entity.Crop = dto.Crop?.Trim();
                    entity.Season = dto.Season?.Trim();
                    entity.RefType = FirstNonEmpty(dto.RefType, entity.RefType);
                    entity.ReferenceTransaction = string.IsNullOrWhiteSpace(refNo) ? null : refNo;
                    entity.OriginalAmount = dto.OriginalAmount.HasValue && dto.OriginalAmount.Value > 0
                        ? Math.Round(dto.OriginalAmount.Value, 2)
                        : amount;
                    entity.OutstandingAmount = Math.Max(0m, Math.Round(dto.OutstandingAmount ?? entity.OutstandingAmount, 2));
                    entity.Amount = amount;
                    entity.AdditionalCharges = additionalCharges;
                    entity.Discount = discount;
                    entity.TotalAmount = newTotal;
                    entity.PaymentMode = paymentMode;
                    entity.BankAccountId = newBank?.Id;
                    entity.BankAccount = bankAccountName;
                    entity.ReferenceNo = string.IsNullOrWhiteSpace(txnRef) ? null : txnRef;
                    entity.ChequeNo = dto.ChequeNo?.Trim();
                    entity.ChequeDate = dto.ChequeDate;
                    entity.SupplierId = dto.SupplierId;
                    entity.LabourId = dto.LabourId;
                    entity.Remarks = dto.Remarks?.Trim();
                    entity.Status = newStatus;
                    entity.CancelledAt = newStatus == "Cancelled" ? (entity.CancelledAt ?? DateTime.UtcNow) : null;
                    if (newStatus != "Cancelled") entity.CancellationReason = null;
                    entity.UpdatedAt = DateTime.UtcNow;

                    await _context.SaveChangesAsync();

                    await SyncLinkedPaymentEntitiesAsync(entity, isCompleted: newStatus == "Completed", isDeleted: false);

                    return FinanceServiceResult<FinancePaymentResponseDto>.Ok(MapPayment(entity));
                });
            }
            catch (DbUpdateException ex) when (IsDuplicateKeyException(ex))
            {
                _context.ChangeTracker.Clear();
                return FinanceServiceResult<FinancePaymentResponseDto>.Fail($"Payment voucher number '{attemptedNo}' already exists.", 409);
            }

            if (result.Success && result.Data != null)
            {
                var updated = result.Data;
                await TryAuditAsync(actor, "UPDATE", "FinancePayment", updated.PaymentNo,
                    $"Payee={updated.Party}; TotalAmount={updated.TotalAmount:0.00}; Status={updated.Status}",
                    ipAddress);
            }

            return result;
        }

        public async Task<FinanceServiceResult<FinancePaymentResponseDto>> UpdatePaymentStatusAsync(
            int id,
            UpdateTransactionStatusDto dto,
            ClaimsPrincipal? actor,
            string? ipAddress)
        {
            var newStatus = NormalizeStatus(dto.Status);
            if (!AllowedStatuses.Contains(newStatus))
                return FinanceServiceResult<FinancePaymentResponseDto>.Fail($"Invalid payment status '{dto.Status}'. Allowed values: Completed, Pending, Processing, Failed, Cancelled.", 400);

            var scope = GetScope(actor);
            var oldStatusCaptured = string.Empty;

            var result = await ExecuteInTransactionAsync(async () =>
            {
                var entity = await ApplyPaymentScope(_context.FinancePayments, scope)
                    .FirstOrDefaultAsync(p => p.Id == id);
                if (entity == null)
                    return FinanceServiceResult<FinancePaymentResponseDto>.Fail($"Payment with ID {id} was not found.", 404);

                var oldStatus = NormalizeStatus(entity.Status);
                oldStatusCaptured = oldStatus;
                var effectiveTotal = GetEffectivePaymentTotal(entity);

                if (oldStatus != newStatus)
                {
                    var delta = 0m;
                    if (oldStatus == "Completed") delta += effectiveTotal;
                    if (newStatus == "Completed") delta -= effectiveTotal;

                    if (delta != 0m)
                    {
                        var (bank, cash, resolveErr) = await ResolveLinkedAccountStrictAsync(
                            entity.BankAccountId, entity.BankAccount, entity.PaymentMode, requireResolved: newStatus == "Completed", scope);
                        if (resolveErr != null)
                            return FinanceServiceResult<FinancePaymentResponseDto>.Fail(resolveErr, 400);

                        if (bank != null || cash != null)
                        {
                            var balErr = await AdjustLinkedAccountBalanceStrictAsync(bank, cash, delta, requireActiveAccount: newStatus == "Completed");
                            if (balErr != null)
                                return FinanceServiceResult<FinancePaymentResponseDto>.Fail(balErr, 400);
                        }
                    }
                }

                entity.Status = newStatus;
                if (newStatus == "Cancelled")
                {
                    entity.CancellationReason = string.IsNullOrWhiteSpace(dto.Reason) ? "Payment cancelled" : dto.Reason.Trim();
                    entity.CancelledAt = oldStatus == "Cancelled" ? (entity.CancelledAt ?? DateTime.UtcNow) : DateTime.UtcNow;
                }
                else
                {
                    entity.CancellationReason = null;
                    entity.CancelledAt = null;
                }
                entity.UpdatedAt = DateTime.UtcNow;

                await _context.SaveChangesAsync();

                await SyncLinkedPaymentEntitiesAsync(entity, isCompleted: newStatus == "Completed", isDeleted: false);

                return FinanceServiceResult<FinancePaymentResponseDto>.Ok(MapPayment(entity));
            });

            if (result.Success && result.Data != null)
            {
                await TryAuditAsync(actor, "STATUS_CHANGE", "FinancePayment", result.Data.PaymentNo,
                    $"OldStatus={oldStatusCaptured}; NewStatus={newStatus}; Reason={dto.Reason}",
                    ipAddress);
            }

            return result;
        }

        public Task<FinanceServiceResult<FinancePaymentResponseDto>> CancelPaymentAsync(
            int id,
            CancelTransactionDto? dto,
            ClaimsPrincipal? actor,
            string? ipAddress)
        {
            var reason = string.IsNullOrWhiteSpace(dto?.Reason)
                ? "Payment cancelled or reversed"
                : dto!.Reason!.Trim();

            return UpdatePaymentStatusAsync(id, new UpdateTransactionStatusDto
            {
                Status = "Cancelled",
                Reason = reason
            }, actor, ipAddress);
        }

        public async Task<FinanceServiceResult<bool>> DeletePaymentAsync(int id, ClaimsPrincipal? actor, string? ipAddress)
        {
            var scope = GetScope(actor);
            var paymentNo = string.Empty;
            var total = 0m;

            var result = await ExecuteInTransactionAsync(async () =>
            {
                var entity = await ApplyPaymentScope(_context.FinancePayments, scope)
                    .FirstOrDefaultAsync(p => p.Id == id);
                if (entity == null)
                    return FinanceServiceResult<bool>.Fail($"Payment with ID {id} was not found.", 404);

                paymentNo = entity.PaymentNo;
                total = GetEffectivePaymentTotal(entity);
                var wasCompleted = NormalizeStatus(entity.Status) == "Completed";

                if (wasCompleted)
                {
                    var (bank, cash, _) = await ResolveLinkedAccountStrictAsync(
                        entity.BankAccountId, entity.BankAccount, entity.PaymentMode, requireResolved: false, scope);
                    if (bank != null || cash != null)
                    {
                        var balErr = await AdjustLinkedAccountBalanceStrictAsync(bank, cash, total, requireActiveAccount: false);
                        if (balErr != null)
                            return FinanceServiceResult<bool>.Fail(balErr, 400);
                    }
                }

                await SyncLinkedPaymentEntitiesAsync(entity, isCompleted: false, isDeleted: true);

                _context.FinancePayments.Remove(entity);
                await _context.SaveChangesAsync();

                return FinanceServiceResult<bool>.Ok(true);
            });

            if (result.Success)
            {
                await TryAuditAsync(actor, "DELETE", "FinancePayment", paymentNo,
                    $"Deleted payment {paymentNo} (TotalAmount={total:0.00})",
                    ipAddress);
            }

            return result;
        }

        // ══════════════════════════════════════════════════════════════════════
        // RECEIPTS (INFLOWS)
        // ══════════════════════════════════════════════════════════════════════

        public async Task<List<FinanceReceiptResponseDto>> GetReceiptsAsync(ReceiptQueryParameters parameters)
        {
            var query = BuildReceiptQuery(parameters);

            query = ApplyReceiptSorting(query, parameters.SortBy, parameters.SortDescending);

            if (parameters.Page.HasValue && parameters.PageSize.HasValue && parameters.Page > 0 && parameters.PageSize > 0)
            {
                query = query
                    .Skip((parameters.Page.Value - 1) * parameters.PageSize.Value)
                    .Take(parameters.PageSize.Value);
            }

            var items = await query.ToListAsync();
            return items.Select(MapReceipt).ToList();
        }

        public async Task<FinanceReceiptResponseDto?> GetReceiptByIdAsync(int id)
        {
            var scope = GetScope();
            var entity = await ApplyReceiptScope(_context.FinanceReceipts.AsNoTracking(), scope)
                .FirstOrDefaultAsync(r => r.Id == id);
            return entity == null ? null : MapReceipt(entity);
        }

        public async Task<string> GetNextReceiptNoAsync()
        {
            var year = DateTime.UtcNow.Year;
            var prefix = $"REC-{year}-";
            var existingNos = await _context.FinanceReceipts
                .AsNoTracking()
                .Where(r => r.ReceiptNo.StartsWith(prefix))
                .Select(r => r.ReceiptNo)
                .ToListAsync();

            var maxSeq = 0;
            foreach (var no in existingNos)
            {
                var suffix = no.Substring(prefix.Length);
                if (int.TryParse(suffix, out var seq) && seq > maxSeq)
                    maxSeq = seq;
            }

            return $"{prefix}{maxSeq + 1:D4}";
        }

        public async Task<ReceiptSummaryDto> GetReceiptSummaryAsync(ReceiptQueryParameters parameters)
        {
            var query = BuildReceiptQuery(parameters);
            var now = DateTime.UtcNow;
            var firstOfMonth = new DateTime(now.Year, now.Month, 1);
            var firstOfNextMonth = firstOfMonth.AddMonths(1);

            // Aggregate in SQL/IQueryable instead of loading all rows into memory
            var grouped = await query
                .GroupBy(r => new
                {
                    StatusLower = (r.Status ?? "Completed").ToLower(),
                    IsThisMonth = r.Date >= firstOfMonth && r.Date < firstOfNextMonth
                })
                .Select(g => new
                {
                    g.Key.StatusLower,
                    g.Key.IsThisMonth,
                    Count = g.Count(),
                    SumTotal = g.Sum(r => r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges))
                })
                .ToListAsync();

            var summary = new ReceiptSummaryDto();
            foreach (var row in grouped)
            {
                var net = Math.Max(0m, row.SumTotal);
                var status = NormalizeStatus(row.StatusLower);

                switch (status)
                {
                    case "Completed":
                        summary.CompletedCount += row.Count;
                        summary.TotalReceipts += row.Count;
                        summary.TotalReceived += net;
                        if (row.IsThisMonth)
                            summary.ThisMonthAmount += net;
                        break;
                    case "Pending":
                        summary.PendingCount += row.Count;
                        summary.TotalReceipts += row.Count;
                        summary.PendingReceivables += net;
                        break;
                    case "Processing":
                        summary.ProcessingCount += row.Count;
                        summary.TotalReceipts += row.Count;
                        summary.PendingReceivables += net;
                        break;
                    case "Failed":
                        summary.FailedCount += row.Count;
                        summary.TotalReceipts += row.Count;
                        break;
                    case "Cancelled":
                        summary.CancelledCount += row.Count;
                        summary.CancelledAmount += net;
                        break;
                }
            }

            summary.TotalReceived = Math.Round(summary.TotalReceived, 2);
            summary.PendingReceivables = Math.Round(summary.PendingReceivables, 2);
            summary.ThisMonthAmount = Math.Round(summary.ThisMonthAmount, 2);
            summary.CancelledAmount = Math.Round(summary.CancelledAmount, 2);

            return summary;
        }

        public async Task<FinanceServiceResult<ReceiptVoucherDto>> GetReceiptVoucherAsync(int id)
        {
            var scope = GetScope();
            var entity = await ApplyReceiptScope(_context.FinanceReceipts.AsNoTracking(), scope)
                .FirstOrDefaultAsync(r => r.Id == id);
            if (entity == null)
                return FinanceServiceResult<ReceiptVoucherDto>.Fail($"Receipt with ID {id} was not found.", 404);

            var dto = MapReceipt(entity);
            return FinanceServiceResult<ReceiptVoucherDto>.Ok(new ReceiptVoucherDto
            {
                VoucherTitle = "OFFICIAL RECEIPT",
                Receipt = dto,
                AmountInWords = NumberToWordsInr(dto.FinalAmount),
                GeneratedAt = DateTime.UtcNow
            });
        }

        public async Task<AnalyticsReportResponseDto<FinanceReceiptResponseDto>> GetReceiptReportAsync(string reportType, ReceiptQueryParameters parameters)
        {
            var key = (reportType ?? "summary").Trim().ToLowerInvariant();
            var baseQuery = BuildReceiptQuery(parameters);
            var activeQuery = baseQuery.Where(r => r.Status == null || (r.Status.ToLower() != "cancelled" && r.Status.ToLower() != "canceled"));

            var response = new AnalyticsReportResponseDto<FinanceReceiptResponseDto>
            {
                ReportType = key
            };

            switch (key)
            {
                case "by-purpose":
                    await BuildGroupedReceiptReportFromQueryAsync(response, "Receipts by Purpose / Category", activeQuery,
                        r => r.Purpose == null || r.Purpose == "" ? "Crop Sales" : r.Purpose);
                    break;
                case "by-payer":
                    await BuildGroupedReceiptReportFromQueryAsync(response, "Customer-wise Collections", activeQuery,
                        r => r.From == null || r.From == "" ? "Unspecified Customer" : r.From);
                    break;
                case "by-payer-type":
                    await BuildGroupedReceiptReportFromQueryAsync(response, "Receipts by Payer Type", activeQuery,
                        r => r.PayerType == null || r.PayerType == "" ? "Other Payer" : r.PayerType);
                    break;
                case "by-mode":
                    await BuildGroupedReceiptReportFromQueryAsync(response, "Collection Mode-wise Receipts", activeQuery,
                        r => r.PaymentMode == null || r.PaymentMode == "" ? "Other" : r.PaymentMode);
                    break;
                case "by-farm":
                    await BuildGroupedReceiptReportFromQueryAsync(response, "Farm-wise Collections", activeQuery,
                        r => r.Farm == null || r.Farm == "" ? "General / Unassigned Farm" : r.Farm);
                    break;
                case "by-crop":
                    await BuildGroupedReceiptReportFromQueryAsync(response, "Crop-wise Collections", activeQuery,
                        r => r.Crop == null || r.Crop == "" ? "General / Non-Crop" : r.Crop);
                    break;
                case "monthly-receipts":
                    await BuildMonthlyReceiptReportFromQueryAsync(response, "Monthly Receipts Trend", activeQuery);
                    break;
                case "seasonal-receipts":
                    await BuildGroupedReceiptReportFromQueryAsync(response, "Seasonal Collections", activeQuery,
                        r => r.Season == null || r.Season == "" ? "Unspecified Season" : r.Season);
                    break;
                case "pending-receivables":
                {
                    var pending = (await baseQuery
                        .Where(r => r.Status != null && (r.Status.ToLower() == "pending" || r.Status.ToLower() == "processing"))
                        .OrderByDescending(r => r.Date)
                        .ThenByDescending(r => r.Id)
                        .ToListAsync())
                        .Select(MapReceipt)
                        .ToList();
                    response.ReportTitle = "Pending Receivables";
                    response.IsGrouped = false;
                    response.Items = pending;
                    response.TotalCount = pending.Count;
                    response.GrandTotal = Math.Round(pending.Sum(x => x.FinalAmount), 2);
                    break;
                }
                case "cheques-register":
                {
                    var cheques = (await baseQuery
                        .Where(r => r.PaymentMode.ToLower() == "cheque" || (r.ChequeNo != null && r.ChequeNo != ""))
                        .OrderByDescending(r => r.Date)
                        .ThenByDescending(r => r.Id)
                        .ToListAsync())
                        .Select(MapReceipt)
                        .ToList();
                    response.ReportTitle = "Cheques Register";
                    response.IsGrouped = false;
                    response.Items = cheques;
                    response.TotalCount = cheques.Count;
                    response.GrandTotal = Math.Round(cheques.Sum(x => x.FinalAmount), 2);
                    break;
                }
                case "top-collections":
                {
                    var top = (await activeQuery
                        .OrderByDescending(r => r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges))
                        .ThenByDescending(r => r.Id)
                        .Take(20)
                        .ToListAsync())
                        .Select(MapReceipt)
                        .ToList();
                    response.ReportTitle = "Top Collections";
                    response.IsGrouped = false;
                    response.Items = top;
                    response.TotalCount = top.Count;
                    response.GrandTotal = Math.Round(top.Sum(x => x.FinalAmount), 2);
                    break;
                }
                default:
                {
                    var allMapped = (await baseQuery
                        .OrderByDescending(r => r.Date)
                        .ThenByDescending(r => r.Id)
                        .ToListAsync())
                        .Select(MapReceipt)
                        .ToList();
                    var activeCount = await activeQuery.CountAsync();
                    var activeTotal = await activeQuery.SumAsync(r => (decimal?)(r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges))) ?? 0m;
                    response.ReportType = "summary";
                    response.ReportTitle = "Receipt Summary";
                    response.IsGrouped = false;
                    response.Items = allMapped;
                    response.TotalCount = activeCount;
                    response.GrandTotal = Math.Round(activeTotal, 2);
                    break;
                }
            }

            return response;
        }

        public async Task<string> ExportReceiptsCsvAsync(ReceiptQueryParameters parameters, string? reportType = null)
        {
            var effectiveReport = (!string.IsNullOrWhiteSpace(reportType) ? reportType : parameters.ReportType)?.Trim().ToLowerInvariant();
            if (!string.IsNullOrWhiteSpace(effectiveReport) && effectiveReport != "summary" && effectiveReport != "all")
            {
                var report = await GetReceiptReportAsync(effectiveReport, parameters);
                if (report.IsGrouped)
                {
                    return BuildGroupedAnalyticsCsv(report.Groups);
                }

                return BuildReceiptsItemCsv(report.Items);
            }

            var items = await GetReceiptsAsync(parameters);
            return BuildReceiptsItemCsv(items);
        }

        private static string BuildReceiptsItemCsv(List<FinanceReceiptResponseDto> items)
        {
            var sb = new StringBuilder();
            sb.AppendLine("Receipt No,Date,Purpose,Category,Customer / Payer,Payer Type,Farm,Field Parcel,Crop,Season,Ref Type,Ref No,Base Amount (INR),Discount,Other Charges,Final Amount (INR),Collection Mode,Bank Account,Transaction Ref,Cheque No,Cheque Date,Status,Remarks");

            foreach (var r in items)
            {
                sb.AppendLine(string.Join(",",
                    FinanceCsvHelper.EscapeQuoted(r.ReceiptNo),
                    FinanceCsvHelper.EscapeQuoted(r.ReceiptDate),
                    FinanceCsvHelper.EscapeQuoted(r.Purpose),
                    FinanceCsvHelper.EscapeQuoted(r.Category),
                    FinanceCsvHelper.EscapeQuoted(r.PayerName),
                    FinanceCsvHelper.EscapeQuoted(r.PayerType),
                    FinanceCsvHelper.EscapeQuoted(r.Farm),
                    FinanceCsvHelper.EscapeQuoted(r.FieldParcel),
                    FinanceCsvHelper.EscapeQuoted(r.Crop),
                    FinanceCsvHelper.EscapeQuoted(r.Season),
                    FinanceCsvHelper.EscapeQuoted(r.RefType),
                    FinanceCsvHelper.EscapeQuoted(r.RefNo),
                    r.Amount.ToString("0.00", CultureInfo.InvariantCulture),
                    r.Discount.ToString("0.00", CultureInfo.InvariantCulture),
                    r.OtherCharges.ToString("0.00", CultureInfo.InvariantCulture),
                    r.FinalAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    FinanceCsvHelper.EscapeQuoted(r.CollectionMode),
                    FinanceCsvHelper.EscapeQuoted(r.BankAccount),
                    FinanceCsvHelper.EscapeQuoted(r.TransactionRef),
                    FinanceCsvHelper.EscapeQuoted(r.ChequeNo),
                    FinanceCsvHelper.EscapeQuoted(r.ChequeDate),
                    FinanceCsvHelper.EscapeQuoted(r.Status),
                    FinanceCsvHelper.EscapeQuoted(r.Remarks)));
            }

            return sb.ToString();
        }

        public async Task<FinanceServiceResult<FinanceReceiptResponseDto>> CreateReceiptAsync(
            CreateFinanceReceiptDto dto,
            ClaimsPrincipal? actor,
            string? ipAddress)
        {
            var validationError = ValidateReceiptInput(dto);
            if (validationError != null)
                return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(validationError, 400);

            var status = NormalizeStatus(dto.Status ?? "Completed");
            if (!AllowedStatuses.Contains(status))
                return FinanceServiceResult<FinanceReceiptResponseDto>.Fail($"Invalid receipt status '{dto.Status}'. Allowed values: Completed, Pending, Processing, Failed, Cancelled.", 400);

            var amount = Math.Round(dto.Amount, 2);
            var discount = Math.Max(0m, Math.Round(dto.Discount, 2));
            var otherCharges = Math.Max(0m, Math.Round(dto.OtherCharges, 2));
            var finalAmount = ComputeReceiptTotal(amount, discount, otherCharges);

            var purpose = FirstNonEmpty(dto.Purpose, "Crop Sales");
            var payerName = FirstNonEmpty(dto.PayerName, dto.From, string.Empty);
            var mode = FirstNonEmpty(dto.CollectionMode, dto.PaymentMode, "Bank Transfer");
            var refNo = FirstNonEmpty(dto.RefNo, dto.Reference, string.Empty);

            var scope = GetScope(actor);
            var autoGeneratedNo = string.IsNullOrWhiteSpace(dto.ReceiptNo);
            const int maxAttempts = 5;
            var attemptedNo = dto.ReceiptNo?.Trim() ?? string.Empty;

            FinanceServiceResult<FinanceReceiptResponseDto>? finalResult = null;

            for (var attempt = 1; attempt <= maxAttempts; attempt++)
            {
                try
                {
                    finalResult = await ExecuteInTransactionAsync(async () =>
                    {
                        var receiptNo = autoGeneratedNo
                            ? await GetNextReceiptNoAsync()
                            : dto.ReceiptNo!.Trim();
                        attemptedNo = receiptNo;

                        var duplicateExists = await _context.FinanceReceipts
                            .AsNoTracking()
                            .AnyAsync(r => r.ReceiptNo.ToLower() == receiptNo.ToLower());
                        if (duplicateExists)
                            return FinanceServiceResult<FinanceReceiptResponseDto>.Fail($"Receipt voucher number '{receiptNo}' already exists.", 409);

                        var (bankAccount, cashAccount, resolveErr) = await ResolveLinkedAccountStrictAsync(
                            dto.BankAccountId, dto.BankAccount, mode, requireResolved: status == "Completed", scope);
                        if (resolveErr != null)
                            return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(resolveErr, 400);

                        var bankAccountName = bankAccount != null
                            ? bankAccount.AccountName
                            : (cashAccount != null
                                ? cashAccount.AccountName
                                : (!string.IsNullOrWhiteSpace(dto.BankAccount) ? dto.BankAccount.Trim() : "Main Farm Account"));

                        if (status == "Completed")
                        {
                            var balErr = await AdjustLinkedAccountBalanceStrictAsync(bankAccount, cashAccount, finalAmount, requireActiveAccount: true);
                            if (balErr != null)
                                return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(balErr, 400);
                        }

                        var entity = new FinanceReceipt
                        {
                            ReceiptNo = receiptNo,
                            Date = dto.ReceiptDate ?? dto.Date ?? DateTime.UtcNow,
                            From = payerName,
                            Purpose = purpose,
                            Category = FirstNonEmpty(dto.Category, purpose),
                            PayerType = FirstNonEmpty(dto.PayerType, "Wholesale Buyer / Trader"),
                            ContactInfo = dto.ContactInfo?.Trim(),
                            Farm = dto.Farm?.Trim(),
                            FieldParcel = dto.FieldParcel?.Trim(),
                            Crop = dto.Crop?.Trim(),
                            Season = dto.Season?.Trim(),
                            RefType = FirstNonEmpty(dto.RefType, "None"),
                            Reference = string.IsNullOrWhiteSpace(refNo) ? null : refNo,
                            OriginalAmount = dto.OriginalAmount.HasValue && dto.OriginalAmount.Value > 0
                                ? Math.Round(dto.OriginalAmount.Value, 2)
                                : amount,
                            OutstandingAmount = Math.Max(0m, Math.Round(dto.OutstandingAmount ?? 0m, 2)),
                            Amount = amount,
                            Discount = discount,
                            OtherCharges = otherCharges,
                            FinalAmount = finalAmount,
                            PaymentMode = mode,
                            BankAccountId = bankAccount?.Id,
                            BankAccount = bankAccountName,
                            TransactionRef = dto.TransactionRef?.Trim(),
                            ChequeNo = dto.ChequeNo?.Trim(),
                            ChequeDate = dto.ChequeDate,
                            BuyerId = dto.BuyerId,
                            SaleId = dto.SaleId,
                            FarmerId = scope.FarmerId,
                            OwnerUserId = scope.UserId,
                            TenantId = scope.TenantId,
                            Remarks = dto.Remarks?.Trim(),
                            Status = status,
                            CancelledAt = status == "Cancelled" ? DateTime.UtcNow : null,
                            CreatedAt = DateTime.UtcNow
                        };

                        _context.FinanceReceipts.Add(entity);
                        await _context.SaveChangesAsync();

                        await SyncLinkedReceiptEntitiesAsync(entity, isCompleted: status == "Completed", isDeleted: false);

                        return FinanceServiceResult<FinanceReceiptResponseDto>.Ok(MapReceipt(entity), 201);
                    });

                    break;
                }
                catch (DbUpdateConcurrencyException) when (attempt < maxAttempts)
                {
                    _context.ChangeTracker.Clear();
                    continue;
                }
                catch (DbUpdateException ex) when (IsDuplicateKeyException(ex))
                {
                    _context.ChangeTracker.Clear();
                    if (autoGeneratedNo && attempt < maxAttempts)
                        continue;

                    return FinanceServiceResult<FinanceReceiptResponseDto>.Fail($"Receipt voucher number '{attemptedNo}' already exists.", 409);
                }
            }

            if (finalResult == null)
                return FinanceServiceResult<FinanceReceiptResponseDto>.Fail("Unable to create receipt due to a concurrent voucher number conflict.", 409);

            if (finalResult.Success && finalResult.Data != null)
            {
                var created = finalResult.Data;
                await TryAuditAsync(actor, "CREATE", "FinanceReceipt", created.ReceiptNo,
                    $"Payer={created.From}; Purpose={created.Purpose}; FinalAmount={created.FinalAmount:0.00}; Mode={created.PaymentMode}; Status={created.Status}",
                    ipAddress);
            }

            return finalResult;
        }

        public async Task<FinanceServiceResult<FinanceReceiptResponseDto>> UpdateReceiptAsync(
            int id,
            UpdateFinanceReceiptDto dto,
            ClaimsPrincipal? actor,
            string? ipAddress)
        {
            var validationError = ValidateReceiptInput(dto);
            if (validationError != null)
                return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(validationError, 400);

            var scope = GetScope(actor);
            var attemptedNo = dto.ReceiptNo?.Trim();
            FinanceServiceResult<FinanceReceiptResponseDto> result;

            try
            {
                result = await ExecuteInTransactionAsync(async () =>
                {
                    var entity = await ApplyReceiptScope(_context.FinanceReceipts, scope)
                        .FirstOrDefaultAsync(r => r.Id == id);
                    if (entity == null)
                        return FinanceServiceResult<FinanceReceiptResponseDto>.Fail($"Receipt with ID {id} was not found.", 404);

                    var newStatus = NormalizeStatus(dto.Status ?? entity.Status);
                    if (!AllowedStatuses.Contains(newStatus))
                        return FinanceServiceResult<FinanceReceiptResponseDto>.Fail($"Invalid receipt status '{dto.Status}'.", 400);

                    if (!string.IsNullOrWhiteSpace(dto.ReceiptNo) &&
                        !string.Equals(dto.ReceiptNo.Trim(), entity.ReceiptNo, StringComparison.OrdinalIgnoreCase))
                    {
                        var nextNo = dto.ReceiptNo.Trim();
                        attemptedNo = nextNo;
                        var dup = await _context.FinanceReceipts.AsNoTracking()
                            .AnyAsync(r => r.Id != id && r.ReceiptNo.ToLower() == nextNo.ToLower());
                        if (dup)
                            return FinanceServiceResult<FinanceReceiptResponseDto>.Fail($"Receipt voucher number '{nextNo}' already exists.", 409);
                        entity.ReceiptNo = nextNo;
                    }

                    var oldStatus = NormalizeStatus(entity.Status);
                    var oldFinal = GetEffectiveReceiptTotal(entity);
                    var (oldBank, oldCash, _) = oldStatus == "Completed"
                        ? await ResolveLinkedAccountStrictAsync(entity.BankAccountId, entity.BankAccount, entity.PaymentMode, requireResolved: false, scope)
                        : (null, null, null);

                    var amount = Math.Round(dto.Amount, 2);
                    var discount = Math.Max(0m, Math.Round(dto.Discount, 2));
                    var otherCharges = Math.Max(0m, Math.Round(dto.OtherCharges, 2));
                    var newFinal = ComputeReceiptTotal(amount, discount, otherCharges);

                    var purpose = FirstNonEmpty(dto.Purpose, entity.Purpose);
                    var payerName = FirstNonEmpty(dto.PayerName, dto.From, entity.From);
                    var mode = FirstNonEmpty(dto.CollectionMode, dto.PaymentMode, entity.PaymentMode);
                    var refNo = FirstNonEmpty(dto.RefNo, dto.Reference, string.Empty);

                    var (newBank, newCash, resolveErr) = await ResolveLinkedAccountStrictAsync(
                        dto.BankAccountId, dto.BankAccount ?? entity.BankAccount, mode, requireResolved: newStatus == "Completed", scope);
                    if (resolveErr != null)
                        return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(resolveErr, 400);

                    if (oldStatus == "Completed" && newStatus == "Completed" &&
                        oldBank != null && newBank != null && oldBank.Id == newBank.Id)
                    {
                        var err = await AdjustLinkedAccountBalanceStrictAsync(oldBank, null, Math.Round(newFinal - oldFinal, 2), requireActiveAccount: true);
                        if (err != null) return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(err, 400);
                    }
                    else if (oldStatus == "Completed" && newStatus == "Completed" &&
                             oldCash != null && newCash != null && oldCash.Id == newCash.Id)
                    {
                        var err = await AdjustLinkedAccountBalanceStrictAsync(null, oldCash, Math.Round(newFinal - oldFinal, 2), requireActiveAccount: true);
                        if (err != null) return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(err, 400);
                    }
                    else
                    {
                        if (oldStatus == "Completed" && (oldBank != null || oldCash != null))
                        {
                            var revErr = await AdjustLinkedAccountBalanceStrictAsync(oldBank, oldCash, -oldFinal, requireActiveAccount: false);
                            if (revErr != null) return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(revErr, 400);
                        }
                        if (newStatus == "Completed")
                        {
                            var credErr = await AdjustLinkedAccountBalanceStrictAsync(newBank, newCash, newFinal, requireActiveAccount: true);
                            if (credErr != null) return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(credErr, 400);
                        }
                    }

                    var bankAccountName = newBank != null
                        ? newBank.AccountName
                        : (newCash != null
                            ? newCash.AccountName
                            : (!string.IsNullOrWhiteSpace(dto.BankAccount) ? dto.BankAccount.Trim() : entity.BankAccount));

                    entity.Date = dto.ReceiptDate ?? dto.Date ?? entity.Date;
                    entity.From = payerName;
                    entity.Purpose = purpose;
                    entity.Category = FirstNonEmpty(dto.Category, purpose);
                    entity.PayerType = FirstNonEmpty(dto.PayerType, entity.PayerType);
                    entity.ContactInfo = dto.ContactInfo?.Trim();
                    entity.Farm = dto.Farm?.Trim();
                    entity.FieldParcel = dto.FieldParcel?.Trim();
                    entity.Crop = dto.Crop?.Trim();
                    entity.Season = dto.Season?.Trim();
                    entity.RefType = FirstNonEmpty(dto.RefType, entity.RefType);
                    entity.Reference = string.IsNullOrWhiteSpace(refNo) ? null : refNo;
                    entity.OriginalAmount = dto.OriginalAmount.HasValue && dto.OriginalAmount.Value > 0
                        ? Math.Round(dto.OriginalAmount.Value, 2)
                        : amount;
                    entity.OutstandingAmount = Math.Max(0m, Math.Round(dto.OutstandingAmount ?? entity.OutstandingAmount, 2));
                    entity.Amount = amount;
                    entity.Discount = discount;
                    entity.OtherCharges = otherCharges;
                    entity.FinalAmount = newFinal;
                    entity.PaymentMode = mode;
                    entity.BankAccountId = newBank?.Id;
                    entity.BankAccount = bankAccountName;
                    entity.TransactionRef = dto.TransactionRef?.Trim();
                    entity.ChequeNo = dto.ChequeNo?.Trim();
                    entity.ChequeDate = dto.ChequeDate;
                    entity.BuyerId = dto.BuyerId;
                    entity.SaleId = dto.SaleId;
                    entity.Remarks = dto.Remarks?.Trim();
                    entity.Status = newStatus;
                    entity.CancelledAt = newStatus == "Cancelled" ? (entity.CancelledAt ?? DateTime.UtcNow) : null;
                    if (newStatus != "Cancelled") entity.CancellationReason = null;
                    entity.UpdatedAt = DateTime.UtcNow;

                    await _context.SaveChangesAsync();

                    await SyncLinkedReceiptEntitiesAsync(entity, isCompleted: newStatus == "Completed", isDeleted: false);

                    return FinanceServiceResult<FinanceReceiptResponseDto>.Ok(MapReceipt(entity));
                });
            }
            catch (DbUpdateException ex) when (IsDuplicateKeyException(ex))
            {
                _context.ChangeTracker.Clear();
                return FinanceServiceResult<FinanceReceiptResponseDto>.Fail($"Receipt voucher number '{attemptedNo}' already exists.", 409);
            }

            if (result.Success && result.Data != null)
            {
                var updated = result.Data;
                await TryAuditAsync(actor, "UPDATE", "FinanceReceipt", updated.ReceiptNo,
                    $"Payer={updated.From}; FinalAmount={updated.FinalAmount:0.00}; Status={updated.Status}",
                    ipAddress);
            }

            return result;
        }

        public async Task<FinanceServiceResult<FinanceReceiptResponseDto>> UpdateReceiptStatusAsync(
            int id,
            UpdateTransactionStatusDto dto,
            ClaimsPrincipal? actor,
            string? ipAddress)
        {
            var newStatus = NormalizeStatus(dto.Status);
            if (!AllowedStatuses.Contains(newStatus))
                return FinanceServiceResult<FinanceReceiptResponseDto>.Fail($"Invalid receipt status '{dto.Status}'. Allowed values: Completed, Pending, Processing, Failed, Cancelled.", 400);

            var scope = GetScope(actor);
            var oldStatusCaptured = string.Empty;

            var result = await ExecuteInTransactionAsync(async () =>
            {
                var entity = await ApplyReceiptScope(_context.FinanceReceipts, scope)
                    .FirstOrDefaultAsync(r => r.Id == id);
                if (entity == null)
                    return FinanceServiceResult<FinanceReceiptResponseDto>.Fail($"Receipt with ID {id} was not found.", 404);

                var oldStatus = NormalizeStatus(entity.Status);
                oldStatusCaptured = oldStatus;
                var effectiveFinal = GetEffectiveReceiptTotal(entity);

                if (oldStatus != newStatus)
                {
                    var delta = 0m;
                    if (oldStatus == "Completed") delta -= effectiveFinal;
                    if (newStatus == "Completed") delta += effectiveFinal;

                    if (delta != 0m)
                    {
                        var (bank, cash, resolveErr) = await ResolveLinkedAccountStrictAsync(
                            entity.BankAccountId, entity.BankAccount, entity.PaymentMode, requireResolved: newStatus == "Completed", scope);
                        if (resolveErr != null)
                            return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(resolveErr, 400);

                        if (bank != null || cash != null)
                        {
                            var balErr = await AdjustLinkedAccountBalanceStrictAsync(bank, cash, delta, requireActiveAccount: newStatus == "Completed");
                            if (balErr != null)
                                return FinanceServiceResult<FinanceReceiptResponseDto>.Fail(balErr, 400);
                        }
                    }
                }

                entity.Status = newStatus;
                if (newStatus == "Cancelled")
                {
                    entity.CancellationReason = string.IsNullOrWhiteSpace(dto.Reason) ? "Receipt cancelled or reversed" : dto.Reason.Trim();
                    entity.CancelledAt = oldStatus == "Cancelled" ? (entity.CancelledAt ?? DateTime.UtcNow) : DateTime.UtcNow;
                }
                else
                {
                    entity.CancellationReason = null;
                    entity.CancelledAt = null;
                }
                entity.UpdatedAt = DateTime.UtcNow;

                await _context.SaveChangesAsync();

                await SyncLinkedReceiptEntitiesAsync(entity, isCompleted: newStatus == "Completed", isDeleted: false);

                return FinanceServiceResult<FinanceReceiptResponseDto>.Ok(MapReceipt(entity));
            });

            if (result.Success && result.Data != null)
            {
                await TryAuditAsync(actor, "STATUS_CHANGE", "FinanceReceipt", result.Data.ReceiptNo,
                    $"OldStatus={oldStatusCaptured}; NewStatus={newStatus}; Reason={dto.Reason}",
                    ipAddress);
            }

            return result;
        }

        public Task<FinanceServiceResult<FinanceReceiptResponseDto>> CancelReceiptAsync(
            int id,
            CancelTransactionDto? dto,
            ClaimsPrincipal? actor,
            string? ipAddress)
        {
            var reason = string.IsNullOrWhiteSpace(dto?.Reason)
                ? "Receipt cancelled or reversed"
                : dto!.Reason!.Trim();

            return UpdateReceiptStatusAsync(id, new UpdateTransactionStatusDto
            {
                Status = "Cancelled",
                Reason = reason
            }, actor, ipAddress);
        }

        public async Task<FinanceServiceResult<bool>> DeleteReceiptAsync(int id, ClaimsPrincipal? actor, string? ipAddress)
        {
            var scope = GetScope(actor);
            var receiptNo = string.Empty;
            var finalAmt = 0m;

            var result = await ExecuteInTransactionAsync(async () =>
            {
                var entity = await ApplyReceiptScope(_context.FinanceReceipts, scope)
                    .FirstOrDefaultAsync(r => r.Id == id);
                if (entity == null)
                    return FinanceServiceResult<bool>.Fail($"Receipt with ID {id} was not found.", 404);

                receiptNo = entity.ReceiptNo;
                finalAmt = GetEffectiveReceiptTotal(entity);
                var wasCompleted = NormalizeStatus(entity.Status) == "Completed";

                if (wasCompleted)
                {
                    var (bank, cash, _) = await ResolveLinkedAccountStrictAsync(
                        entity.BankAccountId, entity.BankAccount, entity.PaymentMode, requireResolved: false, scope);
                    if (bank != null || cash != null)
                    {
                        var balErr = await AdjustLinkedAccountBalanceStrictAsync(bank, cash, -finalAmt, requireActiveAccount: false);
                        if (balErr != null)
                            return FinanceServiceResult<bool>.Fail(balErr, 400);
                    }
                }

                await SyncLinkedReceiptEntitiesAsync(entity, isCompleted: false, isDeleted: true);

                _context.FinanceReceipts.Remove(entity);
                await _context.SaveChangesAsync();

                return FinanceServiceResult<bool>.Ok(true);
            });

            if (result.Success)
            {
                await TryAuditAsync(actor, "DELETE", "FinanceReceipt", receiptNo,
                    $"Deleted receipt {receiptNo} (FinalAmount={finalAmt:0.00})",
                    ipAddress);
            }

            return result;
        }

        // ══════════════════════════════════════════════════════════════════════
        // LINKED ENTITY SYNCHRONIZATION (SUPPLIERS / EXPENSES / SALES / INCOMES)
        // ══════════════════════════════════════════════════════════════════════

        private async Task SyncLinkedPaymentEntitiesAsync(FinancePayment payment, bool isCompleted, bool isDeleted)
        {
            var amount = GetEffectivePaymentTotal(payment);

            // 1. Sync SupplierPayment & open SupplierTransactions when SupplierId is linked
            if (payment.SupplierId.HasValue && payment.SupplierId.Value > 0)
            {
                var supplier = await _context.Suppliers.FirstOrDefaultAsync(s => s.Id == payment.SupplierId.Value);
                if (supplier != null)
                {
                    var existingSp = await _context.SupplierPayments
                        .FirstOrDefaultAsync(sp => sp.PaymentCode == payment.PaymentNo);

                    if (isCompleted && !isDeleted)
                    {
                        if (existingSp == null)
                        {
                            _context.SupplierPayments.Add(new SupplierPayment
                            {
                                PaymentCode = payment.PaymentNo,
                                PaymentDate = payment.Date,
                                SupplierId = supplier.Id,
                                SupplierName = string.IsNullOrWhiteSpace(supplier.SupplierName) ? payment.Party : supplier.SupplierName,
                                AmountPaid = amount,
                                PaymentMode = payment.PaymentMode,
                                ReferenceNo = payment.ReferenceNo ?? payment.PaymentNo,
                                BankAccount = payment.BankAccount,
                                Notes = payment.Remarks,
                                CreatedAt = DateTime.UtcNow
                            });
                        }
                        else
                        {
                            existingSp.PaymentDate = payment.Date;
                            existingSp.AmountPaid = amount;
                            existingSp.PaymentMode = payment.PaymentMode;
                            existingSp.ReferenceNo = payment.ReferenceNo ?? payment.PaymentNo;
                            existingSp.BankAccount = payment.BankAccount;
                            existingSp.Notes = payment.Remarks;
                        }
                    }
                    else if (existingSp != null)
                    {
                        _context.SupplierPayments.Remove(existingSp);
                    }

                    await _context.SaveChangesAsync();

                    // Reconcile supplier's open purchase transactions FIFO against total supplier payments
                    var totalPaidForSupplier = await _context.SupplierPayments
                        .Where(sp => sp.SupplierId == supplier.Id)
                        .SumAsync(sp => (decimal?)sp.AmountPaid) ?? 0m;

                    var supplierTxns = await _context.SupplierTransactions
                        .Where(st => st.SupplierId == supplier.Id)
                        .OrderBy(st => st.TransactionDate)
                        .ThenBy(st => st.Id)
                        .ToListAsync();

                    var remaining = totalPaidForSupplier;
                    foreach (var st in supplierTxns)
                    {
                        var alloc = Math.Min(st.Amount, Math.Max(0m, remaining));
                        st.PaidAmount = Math.Round(alloc, 2, MidpointRounding.AwayFromZero);
                        st.BalanceAmount = Math.Round(Math.Max(0m, st.Amount - st.PaidAmount), 2, MidpointRounding.AwayFromZero);
                        st.PaymentStatus = st.BalanceAmount <= 0m ? "Paid" : (st.PaidAmount > 0m ? "Partially Paid" : "Pending");
                        remaining = Math.Max(0m, remaining - alloc);
                    }

                    await _context.SaveChangesAsync();
                }
            }

            // 2. Sync linked ExpenseTransaction when RefType is Expense and ReferenceTransaction is set
            if (_expenseContext != null &&
                !string.IsNullOrWhiteSpace(payment.ReferenceTransaction) &&
                (string.Equals(payment.RefType, "Expense", StringComparison.OrdinalIgnoreCase) ||
                 payment.ReferenceTransaction.StartsWith("EXP-", StringComparison.OrdinalIgnoreCase)))
            {
                var refNoLower = payment.ReferenceTransaction.Trim().ToLower();
                var expense = await _expenseContext.ExpenseTransactions
                    .Include(e => e.Payments)
                    .FirstOrDefaultAsync(e => !e.IsDeleted && e.ExpenseNo.ToLower() == refNoLower);

                if (expense != null)
                {
                    var linkedExpPayment = expense.Payments.FirstOrDefault(p =>
                        string.Equals(p.ReferenceNo, payment.PaymentNo, StringComparison.OrdinalIgnoreCase));

                    if (isCompleted && !isDeleted)
                    {
                        if (linkedExpPayment == null)
                        {
                            expense.Payments.Add(new ExpensePayment
                            {
                                PaymentDate = payment.Date,
                                PaymentMode = payment.PaymentMode,
                                Amount = amount,
                                BankOrCash = payment.BankAccount,
                                ReferenceNo = payment.PaymentNo,
                                Status = "Completed",
                                Remarks = $"Linked finance payment {payment.PaymentNo}",
                                CreatedAt = DateTime.UtcNow
                            });
                        }
                        else
                        {
                            linkedExpPayment.PaymentDate = payment.Date;
                            linkedExpPayment.PaymentMode = payment.PaymentMode;
                            linkedExpPayment.Amount = amount;
                            linkedExpPayment.BankOrCash = payment.BankAccount;
                            linkedExpPayment.Status = "Completed";
                        }
                    }
                    else if (linkedExpPayment != null)
                    {
                        _expenseContext.ExpensePayments.Remove(linkedExpPayment);
                    }

                    await _expenseContext.SaveChangesAsync();

                    var totalExpPaid = await _expenseContext.ExpensePayments
                        .Where(p => p.ExpenseId == expense.Id && p.Status != "Cancelled")
                        .SumAsync(p => (decimal?)p.Amount) ?? 0m;

                    expense.Status = totalExpPaid >= expense.Amount
                        ? "Paid"
                        : (totalExpPaid > 0m ? "Partially Paid" : "Pending");
                    expense.UpdatedAt = DateTime.UtcNow;
                    await _expenseContext.SaveChangesAsync();
                }
            }
        }

        private async Task SyncLinkedReceiptEntitiesAsync(FinanceReceipt receipt, bool isCompleted, bool isDeleted)
        {
            var amount = GetEffectiveReceiptTotal(receipt);

            // 1. Sync linked Sale & SalesPayments (and Buyer receivables via Sale.Payments)
            if (_salesContext != null &&
                (receipt.SaleId.HasValue ||
                 (!string.IsNullOrWhiteSpace(receipt.Reference) &&
                  (receipt.RefType.Contains("Sale", StringComparison.OrdinalIgnoreCase) ||
                   receipt.Reference.StartsWith("SAL-", StringComparison.OrdinalIgnoreCase)))))
            {
                Sale? sale = null;
                if (receipt.SaleId.HasValue && receipt.SaleId.Value > 0)
                {
                    sale = await _salesContext.Sales
                        .Include(s => s.Payments)
                        .FirstOrDefaultAsync(s => s.Id == receipt.SaleId.Value);
                }
                else if (!string.IsNullOrWhiteSpace(receipt.Reference))
                {
                    var salesNoLower = receipt.Reference.Trim().ToLower();
                    sale = await _salesContext.Sales
                        .Include(s => s.Payments)
                        .FirstOrDefaultAsync(s => s.SalesNo.ToLower() == salesNoLower);
                }

                if (sale != null)
                {
                    var linkedSalePay = sale.Payments.FirstOrDefault(sp =>
                        string.Equals(sp.PaymentNo, receipt.ReceiptNo, StringComparison.OrdinalIgnoreCase));

                    if (isCompleted && !isDeleted)
                    {
                        if (linkedSalePay == null)
                        {
                            sale.Payments.Add(new SalesPayment
                            {
                                PaymentNo = receipt.ReceiptNo,
                                PaymentDate = receipt.Date,
                                SaleId = sale.Id,
                                BuyerId = receipt.BuyerId ?? sale.BuyerId,
                                Buyer = sale.Buyer,
                                SalesNo = sale.SalesNo,
                                PaymentAmount = amount,
                                PaymentMode = receipt.PaymentMode,
                                ReferenceNo = receipt.TransactionRef ?? receipt.ReceiptNo,
                                Remarks = $"Linked finance receipt {receipt.ReceiptNo}",
                                CreatedAt = DateTime.UtcNow
                            });
                        }
                        else
                        {
                            linkedSalePay.PaymentDate = receipt.Date;
                            linkedSalePay.PaymentAmount = amount;
                            linkedSalePay.PaymentMode = receipt.PaymentMode;
                            linkedSalePay.ReferenceNo = receipt.TransactionRef ?? receipt.ReceiptNo;
                            linkedSalePay.UpdatedAt = DateTime.UtcNow;
                        }
                    }
                    else if (linkedSalePay != null)
                    {
                        _salesContext.SalesPayments.Remove(linkedSalePay);
                    }

                    await _salesContext.SaveChangesAsync();

                    var totalSalePaid = await _salesContext.SalesPayments
                        .Where(sp => sp.SaleId == sale.Id)
                        .SumAsync(sp => (decimal?)sp.PaymentAmount) ?? 0m;

                    sale.PaymentStatus = totalSalePaid >= sale.NetAmount
                        ? "Paid"
                        : (totalSalePaid > 0m ? "Partially Paid" : "Pending");
                    sale.UpdatedAt = DateTime.UtcNow;
                    await _salesContext.SaveChangesAsync();
                }
            }

            // 2. Sync linked IncomeTransaction when RefType is Income and Reference matches an IncomeNo
            if (!string.IsNullOrWhiteSpace(receipt.Reference) &&
                (receipt.RefType.Contains("Income", StringComparison.OrdinalIgnoreCase) ||
                 receipt.Reference.StartsWith("INC-", StringComparison.OrdinalIgnoreCase)))
            {
                var incNoLower = receipt.Reference.Trim().ToLower();
                var income = await _context.IncomeTransactions
                    .Include(i => i.Payments)
                    .FirstOrDefaultAsync(i => !i.IsDeleted && i.IncomeNo.ToLower() == incNoLower);

                if (income != null)
                {
                    var linkedIncPay = income.Payments.FirstOrDefault(p =>
                        string.Equals(p.ReferenceNumber, receipt.ReceiptNo, StringComparison.OrdinalIgnoreCase));

                    if (isCompleted && !isDeleted)
                    {
                        if (linkedIncPay == null)
                        {
                            income.Payments.Add(new IncomePayment
                            {
                                Amount = amount,
                                PaymentMode = receipt.PaymentMode,
                                BankOrCash = receipt.BankAccount,
                                ReferenceNumber = receipt.ReceiptNo,
                                PaymentDate = receipt.Date
                            });
                        }
                        else
                        {
                            linkedIncPay.Amount = amount;
                            linkedIncPay.PaymentMode = receipt.PaymentMode;
                            linkedIncPay.BankOrCash = receipt.BankAccount;
                            linkedIncPay.PaymentDate = receipt.Date;
                        }
                    }
                    else if (linkedIncPay != null)
                    {
                        _context.IncomePayments.Remove(linkedIncPay);
                    }

                    await _context.SaveChangesAsync();

                    var totalIncPaid = await _context.IncomePayments
                        .Where(p => p.TransactionId == income.Id)
                        .SumAsync(p => (decimal?)p.Amount) ?? 0m;

                    income.Status = totalIncPaid >= income.NetAmount
                        ? "Completed"
                        : (totalIncPaid > 0m ? "Partially Paid" : "Pending");
                    await _context.SaveChangesAsync();
                }
            }
        }

        // ══════════════════════════════════════════════════════════════════════
        // QUERY BUILDERS, MAPPERS & HELPERS
        // ══════════════════════════════════════════════════════════════════════

        private IQueryable<FinancePayment> BuildPaymentQuery(PaymentQueryParameters parameters)
        {
            var scope = GetScope();
            var query = ApplyPaymentScope(_context.FinancePayments.AsNoTracking(), scope);

            var purpose = FirstNonEmpty(parameters.Purpose, parameters.PaymentType, string.Empty);
            if (!string.IsNullOrWhiteSpace(purpose) &&
                !purpose.Equals("All", StringComparison.OrdinalIgnoreCase) &&
                !purpose.Equals("All Purposes", StringComparison.OrdinalIgnoreCase))
            {
                var pLower = purpose.ToLower();
                query = query.Where(p => p.Purpose.ToLower() == pLower || p.PaymentType.ToLower() == pLower);
            }

            if (!string.IsNullOrWhiteSpace(parameters.PayeeType) &&
                !parameters.PayeeType.Equals("All", StringComparison.OrdinalIgnoreCase) &&
                !parameters.PayeeType.Equals("All Payees", StringComparison.OrdinalIgnoreCase))
            {
                var ptLower = parameters.PayeeType.Trim().ToLower();
                query = query.Where(p => p.PayeeType.ToLower() == ptLower);
            }

            if (!string.IsNullOrWhiteSpace(parameters.PaymentMode) &&
                !parameters.PaymentMode.Equals("All", StringComparison.OrdinalIgnoreCase) &&
                !parameters.PaymentMode.Equals("All Modes", StringComparison.OrdinalIgnoreCase))
            {
                var modeLower = parameters.PaymentMode.Trim().ToLower();
                query = query.Where(p => p.PaymentMode.ToLower() == modeLower);
            }

            if (!string.IsNullOrWhiteSpace(parameters.Status) &&
                !parameters.Status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var statusLower = parameters.Status.Trim().ToLower();
                query = query.Where(p => p.Status.ToLower() == statusLower);
            }

            if (!string.IsNullOrWhiteSpace(parameters.Farm))
            {
                var fLower = parameters.Farm.Trim().ToLower();
                query = query.Where(p => p.Farm != null && p.Farm.ToLower().Contains(fLower));
            }

            if (!string.IsNullOrWhiteSpace(parameters.Crop))
            {
                var cLower = parameters.Crop.Trim().ToLower();
                query = query.Where(p => p.Crop != null && p.Crop.ToLower().Contains(cLower));
            }

            if (!string.IsNullOrWhiteSpace(parameters.Season))
            {
                var sLower = parameters.Season.Trim().ToLower();
                query = query.Where(p => p.Season != null && p.Season.ToLower() == sLower);
            }

            var fromDate = parameters.StartDate ?? parameters.FromDate;
            var toDate = parameters.EndDate ?? parameters.ToDate;

            if (fromDate.HasValue)
                query = query.Where(p => p.Date >= fromDate.Value.Date);

            if (toDate.HasValue)
            {
                var endExclusive = toDate.Value.Date.AddDays(1);
                query = query.Where(p => p.Date < endExclusive);
            }

            if (!string.IsNullOrWhiteSpace(parameters.Search))
            {
                var q = parameters.Search.Trim().ToLower();
                query = query.Where(p =>
                    p.PaymentNo.ToLower().Contains(q) ||
                    p.Party.ToLower().Contains(q) ||
                    p.Purpose.ToLower().Contains(q) ||
                    p.Category.ToLower().Contains(q) ||
                    (p.ReferenceTransaction != null && p.ReferenceTransaction.ToLower().Contains(q)) ||
                    (p.ReferenceNo != null && p.ReferenceNo.ToLower().Contains(q)) ||
                    (p.ChequeNo != null && p.ChequeNo.ToLower().Contains(q)) ||
                    (p.Remarks != null && p.Remarks.ToLower().Contains(q)));
            }

            return query;
        }

        private static IQueryable<FinancePayment> ApplyPaymentSorting(IQueryable<FinancePayment> query, string? sortBy, bool desc)
        {
            return (sortBy ?? "date").Trim().ToLowerInvariant() switch
            {
                "amount" or "totalamount" => desc ? query.OrderByDescending(p => p.TotalAmount).ThenByDescending(p => p.Id) : query.OrderBy(p => p.TotalAmount).ThenBy(p => p.Id),
                "paymentno" => desc ? query.OrderByDescending(p => p.PaymentNo) : query.OrderBy(p => p.PaymentNo),
                "payee" or "party" => desc ? query.OrderByDescending(p => p.Party) : query.OrderBy(p => p.Party),
                "status" => desc ? query.OrderByDescending(p => p.Status) : query.OrderBy(p => p.Status),
                _ => desc ? query.OrderByDescending(p => p.Date).ThenByDescending(p => p.Id) : query.OrderBy(p => p.Date).ThenBy(p => p.Id)
            };
        }

        private IQueryable<FinanceReceipt> BuildReceiptQuery(ReceiptQueryParameters parameters)
        {
            var scope = GetScope();
            var query = ApplyReceiptScope(_context.FinanceReceipts.AsNoTracking(), scope);

            if (!string.IsNullOrWhiteSpace(parameters.Purpose) &&
                !parameters.Purpose.Equals("All", StringComparison.OrdinalIgnoreCase) &&
                !parameters.Purpose.Equals("All Purposes", StringComparison.OrdinalIgnoreCase))
            {
                var pLower = parameters.Purpose.Trim().ToLower();
                query = query.Where(r => r.Purpose.ToLower() == pLower);
            }

            if (!string.IsNullOrWhiteSpace(parameters.PayerType) &&
                !parameters.PayerType.Equals("All", StringComparison.OrdinalIgnoreCase) &&
                !parameters.PayerType.Equals("All Payers", StringComparison.OrdinalIgnoreCase))
            {
                var ptLower = parameters.PayerType.Trim().ToLower();
                query = query.Where(r => r.PayerType.ToLower() == ptLower);
            }

            var mode = FirstNonEmpty(parameters.CollectionMode, parameters.PaymentMode, string.Empty);
            if (!string.IsNullOrWhiteSpace(mode) &&
                !mode.Equals("All", StringComparison.OrdinalIgnoreCase) &&
                !mode.Equals("All Modes", StringComparison.OrdinalIgnoreCase))
            {
                var mLower = mode.ToLower();
                query = query.Where(r => r.PaymentMode.ToLower() == mLower);
            }

            if (!string.IsNullOrWhiteSpace(parameters.Status) &&
                !parameters.Status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var sLower = parameters.Status.Trim().ToLower();
                query = query.Where(r => r.Status.ToLower() == sLower);
            }

            if (!string.IsNullOrWhiteSpace(parameters.Farm))
            {
                var fLower = parameters.Farm.Trim().ToLower();
                query = query.Where(r => r.Farm != null && r.Farm.ToLower().Contains(fLower));
            }

            if (!string.IsNullOrWhiteSpace(parameters.Crop))
            {
                var cLower = parameters.Crop.Trim().ToLower();
                query = query.Where(r => r.Crop != null && r.Crop.ToLower().Contains(cLower));
            }

            if (!string.IsNullOrWhiteSpace(parameters.Season))
            {
                var sLower = parameters.Season.Trim().ToLower();
                query = query.Where(r => r.Season != null && r.Season.ToLower() == sLower);
            }

            var fromDate = parameters.StartDate ?? parameters.FromDate;
            var toDate = parameters.EndDate ?? parameters.ToDate;

            if (fromDate.HasValue)
                query = query.Where(r => r.Date >= fromDate.Value.Date);

            if (toDate.HasValue)
            {
                var endExclusive = toDate.Value.Date.AddDays(1);
                query = query.Where(r => r.Date < endExclusive);
            }

            if (!string.IsNullOrWhiteSpace(parameters.Search))
            {
                var q = parameters.Search.Trim().ToLower();
                query = query.Where(r =>
                    r.ReceiptNo.ToLower().Contains(q) ||
                    r.From.ToLower().Contains(q) ||
                    r.Purpose.ToLower().Contains(q) ||
                    r.Category.ToLower().Contains(q) ||
                    (r.Reference != null && r.Reference.ToLower().Contains(q)) ||
                    (r.TransactionRef != null && r.TransactionRef.ToLower().Contains(q)) ||
                    (r.ChequeNo != null && r.ChequeNo.ToLower().Contains(q)) ||
                    (r.Remarks != null && r.Remarks.ToLower().Contains(q)));
            }

            return query;
        }

        private static IQueryable<FinanceReceipt> ApplyReceiptSorting(IQueryable<FinanceReceipt> query, string? sortBy, bool desc)
        {
            return (sortBy ?? "date").Trim().ToLowerInvariant() switch
            {
                "amount" or "finalamount" => desc ? query.OrderByDescending(r => r.FinalAmount).ThenByDescending(r => r.Id) : query.OrderBy(r => r.FinalAmount).ThenBy(r => r.Id),
                "receiptno" => desc ? query.OrderByDescending(r => r.ReceiptNo) : query.OrderBy(r => r.ReceiptNo),
                "payer" or "from" => desc ? query.OrderByDescending(r => r.From) : query.OrderBy(r => r.From),
                "status" => desc ? query.OrderByDescending(r => r.Status) : query.OrderBy(r => r.Status),
                _ => desc ? query.OrderByDescending(r => r.Date).ThenByDescending(r => r.Id) : query.OrderBy(r => r.Date).ThenBy(r => r.Id)
            };
        }

        private static string? ValidatePaymentInput(CreateFinancePaymentDto dto)
        {
            if (dto.Amount <= 0)
                return "Payment amount must be greater than zero.";
            if (dto.AdditionalCharges < 0 || dto.Discount < 0)
                return "Additional charges and discount cannot be negative.";
            if (dto.Discount > dto.Amount + dto.AdditionalCharges)
                return "Discount cannot exceed amount plus additional charges.";
            var txDate = dto.PaymentDate ?? dto.Date;
            if (txDate.HasValue && (txDate.Value < new DateTime(1990, 1, 1) || txDate.Value > DateTime.UtcNow.AddYears(1)))
                return "Payment date is invalid or out of acceptable range.";
            if (string.IsNullOrWhiteSpace(dto.PayeeName) && string.IsNullOrWhiteSpace(dto.Party))
                return "Payee name (Party) is required.";
            var mode = FirstNonEmpty(dto.PaymentMode, "Bank Transfer");
            if (mode.Equals("Cheque", StringComparison.OrdinalIgnoreCase) && string.IsNullOrWhiteSpace(dto.ChequeNo))
                return "Cheque number is required when Payment Mode is Cheque.";
            return null;
        }

        private static string? ValidateReceiptInput(CreateFinanceReceiptDto dto)
        {
            if (dto.Amount <= 0)
                return "Receipt amount must be greater than zero.";
            if (dto.OtherCharges < 0 || dto.Discount < 0)
                return "Other charges and discount cannot be negative.";
            if (dto.Discount > dto.Amount + dto.OtherCharges)
                return "Discount cannot exceed amount plus other charges.";
            var txDate = dto.ReceiptDate ?? dto.Date;
            if (txDate.HasValue && (txDate.Value < new DateTime(1990, 1, 1) || txDate.Value > DateTime.UtcNow.AddYears(1)))
                return "Receipt date is invalid or out of acceptable range.";
            if (string.IsNullOrWhiteSpace(dto.PayerName) && string.IsNullOrWhiteSpace(dto.From))
                return "Customer / Payer name (From) is required.";
            var mode = FirstNonEmpty(dto.CollectionMode, dto.PaymentMode, "Bank Transfer");
            if (mode.Equals("Cheque", StringComparison.OrdinalIgnoreCase) && string.IsNullOrWhiteSpace(dto.ChequeNo))
                return "Cheque number is required when Collection Mode is Cheque.";
            return null;
        }

        private async Task<FinanceServiceResult<T>> ExecuteInTransactionAsync<T>(Func<Task<FinanceServiceResult<T>>> operation)
        {
            if (!_context.Database.IsRelational())
                return await operation();

            var strategy = _context.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(async () =>
            {
                _context.ChangeTracker.Clear();
                await using var transaction = await _context.Database.BeginTransactionAsync();
                try
                {
                    var result = await operation();
                    if (!result.Success)
                    {
                        await transaction.RollbackAsync();
                        return result;
                    }

                    await transaction.CommitAsync();
                    return result;
                }
                catch
                {
                    await transaction.RollbackAsync();
                    throw;
                }
            });
        }

        private static bool BankMatchesName(BankAccount bank, string accountName)
        {
            var trimmed = accountName.Trim();
            return string.Equals(bank.AccountName, trimmed, StringComparison.OrdinalIgnoreCase)
                || string.Equals(bank.BankName, trimmed, StringComparison.OrdinalIgnoreCase)
                || string.Equals(bank.AccountNumber, trimmed, StringComparison.OrdinalIgnoreCase)
                || string.Equals($"{bank.BankName} - {bank.AccountName}", trimmed, StringComparison.OrdinalIgnoreCase);
        }

        private async Task<(BankAccount? Bank, CashAccount? Cash, string? Error)> ResolveLinkedAccountStrictAsync(
            int? bankAccountId,
            string? accountName,
            string? paymentMode,
            bool requireResolved,
            FinanceCallerScope scope)
        {
            if (bankAccountId.HasValue && bankAccountId.Value > 0)
            {
                var byId = await _context.BankAccounts.AsNoTracking()
                    .FirstOrDefaultAsync(b => b.Id == bankAccountId.Value);

                if (byId == null || !scope.CanAccessRecord(byId.OwnerUserId, byId.FarmerId, byId.TenantId))
                    return (null, null, $"Bank account ID {bankAccountId.Value} was not found.");

                // Guard against stale bankAccountId when caller explicitly supplied a different account name
                if (!string.IsNullOrWhiteSpace(accountName) && !BankMatchesName(byId, accountName))
                {
                    return (null, null, $"BankAccountId ({bankAccountId.Value}: '{byId.AccountName}') does not match the specified BankAccount name '{accountName.Trim()}'.");
                }

                return (byId, null, null);
            }

            if (!string.IsNullOrWhiteSpace(accountName))
            {
                var name = accountName.Trim().ToLower();
                var bank = await _context.BankAccounts.AsNoTracking()
                    .FirstOrDefaultAsync(b =>
                        b.AccountName.ToLower() == name ||
                        b.BankName.ToLower() == name ||
                        b.AccountNumber.ToLower() == name ||
                        (b.BankName + " - " + b.AccountName).ToLower() == name);

                if (bank != null && scope.CanAccessRecord(bank.OwnerUserId, bank.FarmerId, bank.TenantId))
                    return (bank, null, null);

                var cash = await _context.CashAccounts.AsNoTracking()
                    .FirstOrDefaultAsync(c =>
                        c.AccountName.ToLower() == name ||
                        c.AccountCode.ToLower() == name);

                if (cash != null && scope.CanAccessRecord(cash.OwnerUserId, cash.FarmerId, cash.TenantId))
                    return (null, cash, null);

                // If mode is Cash and user passed a generic cash label like "Cash in Hand" / "Cash", fall back to default active cash account
                if (string.Equals(paymentMode?.Trim(), "Cash", StringComparison.OrdinalIgnoreCase) &&
                    (name == "cash" || name == "cash in hand" || name == "cash account"))
                {
                    var defaultCash = await _context.CashAccounts.AsNoTracking()
                        .Where(c => c.Status == "Active")
                        .OrderBy(c => c.Id)
                        .FirstOrDefaultAsync();
                    if (defaultCash != null && scope.CanAccessRecord(defaultCash.OwnerUserId, defaultCash.FarmerId, defaultCash.TenantId))
                        return (null, defaultCash, null);
                }

                if (requireResolved)
                    return (null, null, $"Account '{accountName.Trim()}' was not found in Bank or Cash accounts.");

                return (null, null, null);
            }

            if (string.Equals(paymentMode?.Trim(), "Cash", StringComparison.OrdinalIgnoreCase))
            {
                var defaultCash = await _context.CashAccounts.AsNoTracking()
                    .Where(c => c.Status == "Active")
                    .OrderBy(c => c.Id)
                    .FirstOrDefaultAsync();
                if (defaultCash != null && scope.CanAccessRecord(defaultCash.OwnerUserId, defaultCash.FarmerId, defaultCash.TenantId))
                    return (null, defaultCash, null);
            }

            if (requireResolved)
                return (null, null, "A valid linked bank or cash account is required for Completed transactions.");

            return (null, null, null);
        }

        private async Task<string?> AdjustLinkedAccountBalanceStrictAsync(
            BankAccount? bankAccount,
            CashAccount? cashAccount,
            decimal signedDelta,
            bool requireActiveAccount)
        {
            if (signedDelta == 0m) return null;

            var now = DateTime.UtcNow;

            if (bankAccount != null)
            {
                BankAccount? tracked;
                if (_context.Database.IsRelational())
                {
                    // Avoid composing .FirstOrDefaultAsync() on FromSqlInterpolated(... FOR UPDATE), which wraps FOR UPDATE in an invalid MySQL subquery
                    tracked = (await _context.BankAccounts
                        .FromSqlInterpolated($"SELECT * FROM `bank_accounts` WHERE `Id` = {bankAccount.Id} FOR UPDATE")
                        .ToListAsync())
                        .FirstOrDefault();
                }
                else
                {
                    tracked = await _context.BankAccounts.FirstOrDefaultAsync(b => b.Id == bankAccount.Id);
                }

                if (tracked == null)
                    return $"Bank account ID {bankAccount.Id} was not found.";

                if (requireActiveAccount && !string.Equals(tracked.Status, "Active", StringComparison.OrdinalIgnoreCase))
                    return $"Bank account '{tracked.AccountName}' is {tracked.Status} and cannot process completed transactions.";

                var nextBalance = Math.Round(tracked.CurrentBalance + signedDelta, 2, MidpointRounding.AwayFromZero);
                if (signedDelta < 0m && nextBalance < 0m)
                    return $"Insufficient balance in '{tracked.AccountName}' (available ₹{tracked.CurrentBalance:N2}, required ₹{Math.Abs(signedDelta):N2}).";

                tracked.CurrentBalance = nextBalance;
                tracked.RowVersion++;
                tracked.UpdatedAt = now;
                await _context.SaveChangesAsync();
                return null;
            }

            if (cashAccount != null)
            {
                CashAccount? tracked;
                if (_context.Database.IsRelational())
                {
                    tracked = (await _context.CashAccounts
                        .FromSqlInterpolated($"SELECT * FROM `cash_accounts` WHERE `Id` = {cashAccount.Id} FOR UPDATE")
                        .ToListAsync())
                        .FirstOrDefault();
                }
                else
                {
                    tracked = await _context.CashAccounts.FirstOrDefaultAsync(c => c.Id == cashAccount.Id);
                }

                if (tracked == null)
                    return $"Cash account ID {cashAccount.Id} was not found.";

                if (requireActiveAccount && !string.Equals(tracked.Status, "Active", StringComparison.OrdinalIgnoreCase))
                    return $"Cash account '{tracked.AccountName}' is {tracked.Status} and cannot process completed transactions.";

                var nextBalance = Math.Round(tracked.CurrentBalance + signedDelta, 2, MidpointRounding.AwayFromZero);
                if (signedDelta < 0m && nextBalance < 0m)
                    return $"Insufficient balance in '{tracked.AccountName}' (available ₹{tracked.CurrentBalance:N2}, required ₹{Math.Abs(signedDelta):N2}).";

                tracked.CurrentBalance = nextBalance;
                tracked.RowVersion++;
                tracked.UpdatedAt = now;
                await _context.SaveChangesAsync();
                return null;
            }

            return "No linked bank or cash account could be resolved for balance update.";
        }

        private static bool IsDuplicateKeyException(DbUpdateException ex)
            => EfTransactionHelper.IsDuplicateKeyException(ex);

        private static decimal ComputePaymentTotal(decimal amount, decimal additionalCharges, decimal discount) =>
            Math.Max(0m, Math.Round(amount + additionalCharges - discount, 2));

        private static decimal ComputeReceiptTotal(decimal amount, decimal discount, decimal otherCharges) =>
            Math.Max(0m, Math.Round(amount - discount + otherCharges, 2));

        private static decimal GetEffectivePaymentTotal(FinancePayment p) =>
            p.TotalAmount > 0 ? p.TotalAmount : ComputePaymentTotal(p.Amount, p.AdditionalCharges, p.Discount);

        private static decimal GetEffectiveReceiptTotal(FinanceReceipt r) =>
            r.FinalAmount > 0 ? r.FinalAmount : ComputeReceiptTotal(r.Amount, r.Discount, r.OtherCharges);

        private static string NormalizeStatus(string? raw)
        {
            var s = (raw ?? "Completed").Trim();
            return s.ToLowerInvariant() switch
            {
                "completed" or "paid" or "received" or "success" => "Completed",
                "pending" => "Pending",
                "processing" => "Processing",
                "failed" => "Failed",
                "cancelled" or "canceled" => "Cancelled",
                _ => s
            };
        }

        private static string FirstNonEmpty(params string?[] candidates)
        {
            foreach (var c in candidates)
            {
                if (!string.IsNullOrWhiteSpace(c))
                    return c.Trim();
            }
            return string.Empty;
        }

        private static FinancePaymentResponseDto MapPayment(FinancePayment p)
        {
            var total = GetEffectivePaymentTotal(p);
            var status = NormalizeStatus(p.Status);
            var purpose = FirstNonEmpty(p.Purpose, p.PaymentType, "Operational Expense");

            return new FinancePaymentResponseDto
            {
                Id = p.Id,
                PaymentNo = p.PaymentNo,
                Date = p.Date,
                PaymentDate = p.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                PaymentDateDisplay = p.Date.ToString("dd MMM yyyy", CultureInfo.InvariantCulture),
                Purpose = purpose,
                PaymentType = FirstNonEmpty(p.PaymentType, purpose),
                Category = FirstNonEmpty(p.Category, purpose),
                PayeeType = FirstNonEmpty(p.PayeeType, "Supplier / Vendor"),
                PayeeName = p.Party,
                Party = p.Party,
                ContactInfo = p.ContactInfo ?? string.Empty,
                Farm = p.Farm ?? string.Empty,
                FieldParcel = p.FieldParcel ?? string.Empty,
                Crop = p.Crop ?? string.Empty,
                Season = p.Season ?? string.Empty,
                RefType = FirstNonEmpty(p.RefType, string.IsNullOrWhiteSpace(p.ReferenceTransaction) ? "None" : "Expense"),
                RefNo = p.ReferenceTransaction ?? string.Empty,
                ReferenceTransaction = p.ReferenceTransaction,
                OriginalAmount = p.OriginalAmount > 0 ? p.OriginalAmount : p.Amount,
                OutstandingAmount = p.OutstandingAmount,
                Amount = p.Amount,
                AdditionalCharges = p.AdditionalCharges,
                Discount = p.Discount,
                TotalAmount = total,
                PaymentMode = p.PaymentMode,
                BankAccountId = p.BankAccountId,
                BankAccount = p.BankAccount,
                TransactionRef = p.ReferenceNo ?? string.Empty,
                ReferenceNo = p.ReferenceNo,
                ChequeNo = p.ChequeNo ?? string.Empty,
                ChequeDate = p.ChequeDate.HasValue ? p.ChequeDate.Value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : string.Empty,
                SupplierId = p.SupplierId,
                LabourId = p.LabourId,
                Remarks = p.Remarks ?? string.Empty,
                Status = status,
                CancellationReason = p.CancellationReason,
                CancelledAt = p.CancelledAt,
                CreatedAt = p.CreatedAt,
                UpdatedAt = p.UpdatedAt
            };
        }

        private static FinanceReceiptResponseDto MapReceipt(FinanceReceipt r)
        {
            var finalAmt = GetEffectiveReceiptTotal(r);
            var status = NormalizeStatus(r.Status);
            var purpose = FirstNonEmpty(r.Purpose, "Crop Sales");

            return new FinanceReceiptResponseDto
            {
                Id = r.Id,
                ReceiptNo = r.ReceiptNo,
                Date = r.Date,
                ReceiptDate = r.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                ReceiptDateDisplay = r.Date.ToString("dd MMM yyyy", CultureInfo.InvariantCulture),
                Purpose = purpose,
                Category = FirstNonEmpty(r.Category, purpose),
                PayerType = FirstNonEmpty(r.PayerType, "Wholesale Buyer / Trader"),
                PayerName = r.From,
                From = r.From,
                ContactInfo = r.ContactInfo ?? string.Empty,
                Farm = r.Farm ?? string.Empty,
                FieldParcel = r.FieldParcel ?? string.Empty,
                Crop = r.Crop ?? string.Empty,
                Season = r.Season ?? string.Empty,
                RefType = FirstNonEmpty(r.RefType, string.IsNullOrWhiteSpace(r.Reference) ? "None" : "Sales Invoice"),
                RefNo = r.Reference ?? string.Empty,
                Reference = r.Reference,
                OriginalAmount = r.OriginalAmount > 0 ? r.OriginalAmount : r.Amount,
                OutstandingAmount = r.OutstandingAmount,
                Amount = r.Amount,
                Discount = r.Discount,
                OtherCharges = r.OtherCharges,
                FinalAmount = finalAmt,
                CollectionMode = r.PaymentMode,
                PaymentMode = r.PaymentMode,
                BankAccountId = r.BankAccountId,
                BankAccount = r.BankAccount,
                TransactionRef = r.TransactionRef ?? string.Empty,
                ChequeNo = r.ChequeNo ?? string.Empty,
                ChequeDate = r.ChequeDate.HasValue ? r.ChequeDate.Value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : string.Empty,
                BuyerId = r.BuyerId,
                SaleId = r.SaleId,
                Remarks = r.Remarks ?? string.Empty,
                Status = status,
                CancellationReason = r.CancellationReason,
                CancelledAt = r.CancelledAt,
                CreatedAt = r.CreatedAt,
                UpdatedAt = r.UpdatedAt
            };
        }

        private static async Task BuildGroupedPaymentReportFromQueryAsync(
            AnalyticsReportResponseDto<FinancePaymentResponseDto> response,
            string title,
            IQueryable<FinancePayment> activeQuery,
            System.Linq.Expressions.Expression<Func<FinancePayment, string>> keySelector)
        {
            var rawGroups = await activeQuery
                .GroupBy(keySelector)
                .Select(g => new
                {
                    Label = g.Key,
                    Count = g.Count(),
                    TotalAmount = g.Sum(p => p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount)),
                    CompletedAmount = g.Sum(p =>
                        p.Status != null && (p.Status.ToLower() == "completed" || p.Status.ToLower() == "paid" || p.Status.ToLower() == "success")
                            ? (p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount))
                            : 0m),
                    PendingAmount = g.Sum(p =>
                        p.Status != null && (p.Status.ToLower() == "pending" || p.Status.ToLower() == "processing")
                            ? (p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount))
                            : 0m)
                })
                .ToListAsync();

            var grandTotal = rawGroups.Sum(x => x.TotalAmount);
            var totalCount = rawGroups.Sum(x => x.Count);

            response.ReportTitle = title;
            response.IsGrouped = true;
            response.TotalCount = totalCount;
            response.GrandTotal = Math.Round(grandTotal, 2);
            response.Groups = rawGroups
                .Select(g => new AnalyticsGroupRowDto
                {
                    Label = g.Label,
                    Count = g.Count,
                    TotalAmount = Math.Round(g.TotalAmount, 2),
                    CompletedAmount = Math.Round(g.CompletedAmount, 2),
                    PendingAmount = Math.Round(g.PendingAmount, 2),
                    SharePercent = grandTotal > 0m ? Math.Round((g.TotalAmount / grandTotal) * 100m, 2) : 0m
                })
                .OrderByDescending(g => g.TotalAmount)
                .ToList();
        }

        private static async Task BuildMonthlyPaymentReportFromQueryAsync(
            AnalyticsReportResponseDto<FinancePaymentResponseDto> response,
            string title,
            IQueryable<FinancePayment> activeQuery)
        {
            var rawGroups = await activeQuery
                .GroupBy(p => new { p.Date.Year, p.Date.Month })
                .Select(g => new
                {
                    g.Key.Year,
                    g.Key.Month,
                    Count = g.Count(),
                    TotalAmount = g.Sum(p => p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount)),
                    CompletedAmount = g.Sum(p =>
                        p.Status != null && (p.Status.ToLower() == "completed" || p.Status.ToLower() == "paid" || p.Status.ToLower() == "success")
                            ? (p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount))
                            : 0m),
                    PendingAmount = g.Sum(p =>
                        p.Status != null && (p.Status.ToLower() == "pending" || p.Status.ToLower() == "processing")
                            ? (p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount))
                            : 0m)
                })
                .ToListAsync();

            var grandTotal = rawGroups.Sum(x => x.TotalAmount);
            response.ReportTitle = title;
            response.IsGrouped = true;
            response.TotalCount = rawGroups.Sum(x => x.Count);
            response.GrandTotal = Math.Round(grandTotal, 2);
            response.Groups = rawGroups
                .Select(g => new AnalyticsGroupRowDto
                {
                    Label = new DateTime(g.Year, g.Month, 1).ToString("yyyy-MM (MMM yyyy)", CultureInfo.InvariantCulture),
                    Count = g.Count,
                    TotalAmount = Math.Round(g.TotalAmount, 2),
                    CompletedAmount = Math.Round(g.CompletedAmount, 2),
                    PendingAmount = Math.Round(g.PendingAmount, 2),
                    SharePercent = grandTotal > 0m ? Math.Round((g.TotalAmount / grandTotal) * 100m, 2) : 0m
                })
                .OrderByDescending(g => g.Label)
                .ToList();
        }

        private static async Task BuildGroupedReceiptReportFromQueryAsync(
            AnalyticsReportResponseDto<FinanceReceiptResponseDto> response,
            string title,
            IQueryable<FinanceReceipt> activeQuery,
            System.Linq.Expressions.Expression<Func<FinanceReceipt, string>> keySelector)
        {
            var rawGroups = await activeQuery
                .GroupBy(keySelector)
                .Select(g => new
                {
                    Label = g.Key,
                    Count = g.Count(),
                    TotalAmount = g.Sum(r => r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges)),
                    CompletedAmount = g.Sum(r =>
                        r.Status != null && (r.Status.ToLower() == "completed" || r.Status.ToLower() == "paid" || r.Status.ToLower() == "received" || r.Status.ToLower() == "success")
                            ? (r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges))
                            : 0m),
                    PendingAmount = g.Sum(r =>
                        r.Status != null && (r.Status.ToLower() == "pending" || r.Status.ToLower() == "processing")
                            ? (r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges))
                            : 0m)
                })
                .ToListAsync();

            var grandTotal = rawGroups.Sum(x => x.TotalAmount);
            var totalCount = rawGroups.Sum(x => x.Count);

            response.ReportTitle = title;
            response.IsGrouped = true;
            response.TotalCount = totalCount;
            response.GrandTotal = Math.Round(grandTotal, 2);
            response.Groups = rawGroups
                .Select(g => new AnalyticsGroupRowDto
                {
                    Label = g.Label,
                    Count = g.Count,
                    TotalAmount = Math.Round(g.TotalAmount, 2),
                    CompletedAmount = Math.Round(g.CompletedAmount, 2),
                    PendingAmount = Math.Round(g.PendingAmount, 2),
                    SharePercent = grandTotal > 0m ? Math.Round((g.TotalAmount / grandTotal) * 100m, 2) : 0m
                })
                .OrderByDescending(g => g.TotalAmount)
                .ToList();
        }

        private static async Task BuildMonthlyReceiptReportFromQueryAsync(
            AnalyticsReportResponseDto<FinanceReceiptResponseDto> response,
            string title,
            IQueryable<FinanceReceipt> activeQuery)
        {
            var rawGroups = await activeQuery
                .GroupBy(r => new { r.Date.Year, r.Date.Month })
                .Select(g => new
                {
                    g.Key.Year,
                    g.Key.Month,
                    Count = g.Count(),
                    TotalAmount = g.Sum(r => r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges)),
                    CompletedAmount = g.Sum(r =>
                        r.Status != null && (r.Status.ToLower() == "completed" || r.Status.ToLower() == "paid" || r.Status.ToLower() == "received" || r.Status.ToLower() == "success")
                            ? (r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges))
                            : 0m),
                    PendingAmount = g.Sum(r =>
                        r.Status != null && (r.Status.ToLower() == "pending" || r.Status.ToLower() == "processing")
                            ? (r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges))
                            : 0m)
                })
                .ToListAsync();

            var grandTotal = rawGroups.Sum(x => x.TotalAmount);
            response.ReportTitle = title;
            response.IsGrouped = true;
            response.TotalCount = rawGroups.Sum(x => x.Count);
            response.GrandTotal = Math.Round(grandTotal, 2);
            response.Groups = rawGroups
                .Select(g => new AnalyticsGroupRowDto
                {
                    Label = new DateTime(g.Year, g.Month, 1).ToString("yyyy-MM (MMM yyyy)", CultureInfo.InvariantCulture),
                    Count = g.Count,
                    TotalAmount = Math.Round(g.TotalAmount, 2),
                    CompletedAmount = Math.Round(g.CompletedAmount, 2),
                    PendingAmount = Math.Round(g.PendingAmount, 2),
                    SharePercent = grandTotal > 0m ? Math.Round((g.TotalAmount / grandTotal) * 100m, 2) : 0m
                })
                .OrderByDescending(g => g.Label)
                .ToList();
        }

        public static string NumberToWordsInr(decimal amount)
        {
            var rounded = Math.Round(Math.Abs(amount), 2, MidpointRounding.AwayFromZero);
            var rupees = (long)Math.Floor(rounded);
            var paise = (int)Math.Round((rounded - rupees) * 100m, MidpointRounding.AwayFromZero);

            if (rupees == 0 && paise == 0)
                return "Zero Rupees Only";

            string[] ones =
            {
                "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
                "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"
            };
            string[] tens = { "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety" };

            string ConvertBelowThousand(long n)
            {
                var sb = new StringBuilder();
                if (n >= 100)
                {
                    sb.Append(ones[n / 100]).Append(" Hundred ");
                    n %= 100;
                }
                if (n >= 20)
                {
                    sb.Append(tens[n / 10]).Append(' ');
                    n %= 10;
                }
                if (n > 0)
                    sb.Append(ones[n]).Append(' ');
                return sb.ToString().Trim();
            }

            string ConvertIndian(long n)
            {
                if (n <= 0) return string.Empty;
                if (n < 1000) return ConvertBelowThousand(n);

                var sb = new StringBuilder();
                var crore = n / 10000000;
                var rem = n % 10000000;
                var lakh = rem / 100000;
                rem %= 100000;
                var thousand = rem / 1000;
                rem %= 1000;

                if (crore > 0) sb.Append(ConvertIndian(crore)).Append(" Crore ");
                if (lakh > 0) sb.Append(ConvertBelowThousand(lakh)).Append(" Lakh ");
                if (thousand > 0) sb.Append(ConvertBelowThousand(thousand)).Append(" Thousand ");
                if (rem > 0) sb.Append(ConvertBelowThousand(rem)).Append(' ');

                return sb.ToString().Trim();
            }

            var rupeeWords = ConvertIndian(rupees);
            var result = !string.IsNullOrEmpty(rupeeWords) ? $"{rupeeWords} Rupees" : string.Empty;
            if (paise > 0)
            {
                var paiseWords = ConvertBelowThousand(paise);
                result = string.IsNullOrEmpty(result)
                    ? $"{paiseWords} Paise Only"
                    : $"{result} and {paiseWords} Paise Only";
            }
            else
            {
                result += " Only";
            }

            return result;
        }

        private async Task TryAuditAsync(ClaimsPrincipal? principal, string action, string entityType, string entityId, string details, string? ipAddress)
        {
            try
            {
                var (userId, actorName) = _auditService.GetActorFromPrincipal(principal);
                await _auditService.LogActionAsync(userId, actorName, action, entityType, entityId, details, ipAddress);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "[Module 17 Audit] Non-fatal audit log error for {EntityType} {EntityId}", entityType, entityId);
            }
        }
    }
}

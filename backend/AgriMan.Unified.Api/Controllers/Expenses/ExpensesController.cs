using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.DTOs;
using AgriMan.Expenses.Api.Models;
using FarmManagementApi.DTOs;
using FarmManagementApi.Services;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using System.Text;

namespace AgriMan.Expenses.Api.Controllers;

/// <summary>
/// API endpoints for managing Farm Expenditures in the AGRIMAN Finance Workspace.
/// </summary>
[Authorize]
[ApiController]
[Route("api/expenses")]
[Route("api/v1/expenses")]
[Produces("application/json")]
public class ExpensesController : ControllerBase
{
    private readonly ExpenseDbContext _context;
    private readonly ILogger<ExpensesController> _logger;
    private readonly IBankAccountService? _bankAccountService;
    private readonly IAuditService? _auditService;
    private readonly IWebHostEnvironment? _env;
    private static readonly CultureInfo IndianCulture = new("en-IN");

    public ExpensesController(
        ExpenseDbContext context,
        ILogger<ExpensesController> logger,
        IBankAccountService? bankAccountService = null,
        IAuditService? auditService = null,
        IWebHostEnvironment? env = null)
    {
        _context = context;
        _logger = logger;
        _bankAccountService = bankAccountService;
        _auditService = auditService;
        _env = env;
    }

    private async Task WriteAuditAsync(string action, string entityId, string details)
    {
        if (_auditService == null) return;
        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext?.Connection?.RemoteIpAddress?.ToString();
        await _auditService.LogActionAsync(actorId, actorName, action, "ExpenseTransaction", entityId, details, ip);
    }

    private static string ResolveBankOrCashLabel(string? requestedBankOrCash, string paymentMode)
    {
        if (!string.IsNullOrWhiteSpace(requestedBankOrCash))
            return Clamp(requestedBankOrCash, 100);
        return Clamp(paymentMode.Equals("Cash", StringComparison.OrdinalIgnoreCase) ? "Cash in Hand" : $"{paymentMode} Account", 100);
    }

    private static readonly HashSet<string> AllowedStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "Pending",
        "Overdue",
        "Partially Paid",
        "Partial",
        "Paid",
        "Cancelled"
    };

    private static string Clamp(string? value, int maxLength)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        var trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
    }

    private static IQueryable<ExpenseCategory> ApplyCategoryReadScope(IQueryable<ExpenseCategory> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        if (!string.IsNullOrWhiteSpace(scope.TenantId))
        {
            var tid = scope.TenantId;
            return query.Where(c => c.TenantId == null || c.TenantId == tid);
        }
        return query.Where(c => c.TenantId == null);
    }

    private static bool IsFinancePaymentLinked(ExpensePayment p) =>
        !string.IsNullOrWhiteSpace(p.ReferenceNo) &&
        p.ReferenceNo.StartsWith("PAY-", StringComparison.OrdinalIgnoreCase);

    private static decimal SumActivePayments(IEnumerable<ExpensePayment> payments) =>
        Math.Round(
            payments
                .Where(p => !string.Equals(p.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                         && !string.Equals(p.Status, "Failed", StringComparison.OrdinalIgnoreCase))
                .Sum(p => p.Amount),
            2,
            MidpointRounding.AwayFromZero);

    private static decimal SumDirectActivePayments(IEnumerable<ExpensePayment> payments) =>
        SumActivePayments(payments.Where(p => !IsFinancePaymentLinked(p)));

    private static string? ValidateLinkedAccountPair(int? bankAccountId, int? cashAccountId)
    {
        if (bankAccountId.HasValue && cashAccountId.HasValue)
            return "Specify either BankAccountId or CashAccountId, not both.";
        if (bankAccountId.HasValue && bankAccountId.Value <= 0)
            return "BankAccountId must be greater than zero.";
        if (cashAccountId.HasValue && cashAccountId.Value <= 0)
            return "CashAccountId must be greater than zero.";
        return null;
    }

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

    private IQueryable<ExpenseTransaction> ApplyBaseScope(IQueryable<ExpenseTransaction> query, FinanceCallerScope scope)
    {
        query = query.Where(t => !t.IsDeleted);

        if (!scope.IsAuthenticated)
            return query;

        if (!scope.IsPlatformAdmin)
        {
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tenantId = scope.TenantId;
                query = query.Where(t => t.TenantId == tenantId);
            }
            else
            {
                query = query.Where(t => t.TenantId == null);
            }
        }

        if (scope.HasFarmRestriction)
        {
            var allowedNames = (scope.AllowedFarmNames ?? new HashSet<string>(StringComparer.OrdinalIgnoreCase))
                .Select(n => n.ToLowerInvariant())
                .ToList();
            return allowedNames.Count == 0
                ? query.Where(_ => false)
                : query.Where(t => allowedNames.Contains(t.Farm.ToLower()));
        }

        if (scope.RequiresOwnerFilter)
        {
            var uid = scope.UserId;
            var fid = scope.FarmerId;
            if (uid.HasValue && fid.HasValue)
            {
                var u = uid.Value;
                var f = fid.Value;
                query = query.Where(t => t.OwnerUserId == u || t.FarmerId == f);
            }
            else if (uid.HasValue)
            {
                var u = uid.Value;
                query = query.Where(t => t.OwnerUserId == u);
            }
            else if (fid.HasValue)
            {
                var f = fid.Value;
                query = query.Where(t => t.FarmerId == f);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }

        return query;
    }

    private async Task<ExpenseTransaction?> LoadExpenseForUpdateAsync(int id)
    {
        ExpenseTransaction? entity;
        if (_context.Database.IsRelational())
        {
            var rows = await _context.ExpenseTransactions
                .FromSqlInterpolated($"SELECT * FROM `expense_transactions` WHERE `id` = {id} FOR UPDATE")
                .ToListAsync();
            entity = rows.FirstOrDefault();
            if (entity != null)
            {
                await _context.Entry(entity).Collection(e => e.Items).LoadAsync();
                await _context.Entry(entity).Collection(e => e.Payments).LoadAsync();
            }
        }
        else
        {
            entity = await _context.ExpenseTransactions
                .Include(e => e.Items)
                .Include(e => e.Payments)
                .FirstOrDefaultAsync(e => e.Id == id);
        }

        return entity != null && !entity.IsDeleted ? entity : null;
    }

    private static IQueryable<ExpenseTransaction> ApplyFilters(
        IQueryable<ExpenseTransaction> query,
        ExpenseListQueryParameters parameters)
    {
        // 1. Text Search Filter across multiple columns
        if (!string.IsNullOrWhiteSpace(parameters.Search))
        {
            var search = parameters.Search.Trim().ToLower();
            query = query.Where(t =>
                t.ExpenseNo.ToLower().Contains(search) ||
                t.Farmer.ToLower().Contains(search) ||
                t.Farm.ToLower().Contains(search) ||
                t.Crop.ToLower().Contains(search) ||
                t.ExpenseCategory.ToLower().Contains(search) ||
                t.Supplier.ToLower().Contains(search) ||
                t.Description.ToLower().Contains(search) ||
                (t.ReferenceNo != null && t.ReferenceNo.ToLower().Contains(search)) ||
                (t.Remarks != null && t.Remarks.ToLower().Contains(search)));
        }

        // 2. Specific Category Filter
        if (!string.IsNullOrWhiteSpace(parameters.ExpenseCategory) && !parameters.ExpenseCategory.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var cat = parameters.ExpenseCategory.Trim().ToLower();
            query = query.Where(t => t.ExpenseCategory.ToLower() == cat);
        }

        // 3. Farmer Filter
        if (!string.IsNullOrWhiteSpace(parameters.Farmer))
        {
            var farmer = parameters.Farmer.Trim().ToLower();
            query = query.Where(t => t.Farmer.ToLower().Contains(farmer));
        }

        // 4. Farm Filter
        if (!string.IsNullOrWhiteSpace(parameters.Farm))
        {
            var farm = parameters.Farm.Trim().ToLower();
            query = query.Where(t => t.Farm.ToLower().Contains(farm));
        }

        // 5. Crop Filter
        if (!string.IsNullOrWhiteSpace(parameters.Crop))
        {
            var crop = parameters.Crop.Trim().ToLower();
            query = query.Where(t => t.Crop.ToLower().Contains(crop));
        }

        // 6. Supplier Filter
        if (!string.IsNullOrWhiteSpace(parameters.Supplier) && !parameters.Supplier.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var supplier = parameters.Supplier.Trim().ToLower();
            query = query.Where(t => t.Supplier.ToLower().Contains(supplier));
        }

        // 7. Payment Mode Filter
        if (!string.IsNullOrWhiteSpace(parameters.PaymentMode) && !parameters.PaymentMode.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var mode = parameters.PaymentMode.Trim().ToLower();
            query = query.Where(t => t.PaymentMode.ToLower() == mode);
        }

        // 8. Status Filter (Overdue includes Pending / Partially Paid expenses past DueDate)
        if (!string.IsNullOrWhiteSpace(parameters.Status) && !parameters.Status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var status = parameters.Status.Trim().ToLower();
            if (status == "overdue")
            {
                var today = DateTime.UtcNow.Date;
                query = query.Where(t =>
                    t.Status.ToLower() == "overdue" ||
                    ((t.Status.ToLower() == "pending" || t.Status.ToLower() == "partially paid") &&
                     t.DueDate.HasValue && t.DueDate.Value < today));
            }
            else
            {
                query = query.Where(t => t.Status.ToLower() == status);
            }
        }

        // 9. Date Range Filters (support both StartDate/EndDate and FromDate/ToDate aliases)
        var effectiveStart = parameters.StartDate ?? parameters.FromDate;
        var effectiveEnd = parameters.EndDate ?? parameters.ToDate;
        if (effectiveStart.HasValue)
        {
            query = query.Where(t => t.ExpenseDate >= effectiveStart.Value.Date);
        }
        if (effectiveEnd.HasValue)
        {
            var inclusiveEnd = effectiveEnd.Value.TimeOfDay == TimeSpan.Zero
                ? effectiveEnd.Value.Date.AddDays(1).AddTicks(-1)
                : effectiveEnd.Value;
            query = query.Where(t => t.ExpenseDate <= inclusiveEnd);
        }

        return query;
    }

    /// <summary>
    /// Get paginated list of Farm Expenses with searching, category filtering, and UI workspace card metrics.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<ExpenseListItemResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<ExpenseListItemResponse>>> GetList([FromQuery] ExpenseListQueryParameters parameters)
    {
        var scope = GetScope();
        var baseQuery = ApplyBaseScope(_context.ExpenseTransactions.AsNoTracking(), scope);
        var totalWorkspaceCount = await baseQuery.CountAsync();

        var query = ApplyFilters(baseQuery, parameters);

        var matchingCount = await query.CountAsync();
        var totalAmount = await query
            .Where(t => t.Status.ToLower() != "cancelled")
            .SumAsync(t => (decimal?)t.Amount) ?? 0m;

        // Sorting
        query = parameters.SortBy?.ToLower() switch
        {
            "amount" => parameters.SortDescending ? query.OrderByDescending(t => t.Amount) : query.OrderBy(t => t.Amount),
            "expenseno" => parameters.SortDescending ? query.OrderByDescending(t => t.ExpenseNo) : query.OrderBy(t => t.ExpenseNo),
            "farmer" => parameters.SortDescending ? query.OrderByDescending(t => t.Farmer) : query.OrderBy(t => t.Farmer),
            "farm" => parameters.SortDescending ? query.OrderByDescending(t => t.Farm) : query.OrderBy(t => t.Farm),
            "crop" => parameters.SortDescending ? query.OrderByDescending(t => t.Crop) : query.OrderBy(t => t.Crop),
            _ => parameters.SortDescending ? query.OrderByDescending(t => t.ExpenseDate).ThenByDescending(t => t.Id)
                                           : query.OrderBy(t => t.ExpenseDate).ThenBy(t => t.Id)
        };

        // Pagination (cap pageSize to prevent unbounded memory DoS)
        var page = parameters.Page > 0 ? parameters.Page : 1;
        var pageSize = parameters.PageSize > 0 ? Math.Min(parameters.PageSize, 500) : 10;
        var totalPages = (int)Math.Ceiling((double)matchingCount / pageSize);

        var rawItems = await query
            .Include(t => t.Payments)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var todayUtc = DateTime.UtcNow.Date;
        var items = rawItems.Select(t =>
        {
            var isCancelled = string.Equals(t.Status, "Cancelled", StringComparison.OrdinalIgnoreCase);
            var paid = isCancelled ? 0m : SumActivePayments(t.Payments);
            var clampedPaid = Math.Min(t.Amount, Math.Max(0m, paid));
            var pending = isCancelled ? 0m : Math.Max(0m, Math.Round(t.Amount - clampedPaid, 2, MidpointRounding.AwayFromZero));
            var isOverdue = !isCancelled && pending > 0m &&
                (string.Equals(t.Status, "Overdue", StringComparison.OrdinalIgnoreCase) ||
                 (t.DueDate.HasValue && t.DueDate.Value.Date < todayUtc));

            return new ExpenseListItemResponse
            {
                Id = t.Id,
                ExpenseDate = t.ExpenseDate,
                FormattedDate = t.ExpenseDate.ToString("dd MMM yyyy", CultureInfo.InvariantCulture),
                ExpenseNo = t.ExpenseNo,
                Farmer = t.Farmer,
                Farm = t.Farm,
                Crop = t.Crop,
                ExpenseCategory = t.ExpenseCategory,
                Supplier = t.Supplier,
                Description = t.Description,
                Amount = t.Amount,
                AmountPaid = clampedPaid,
                PendingAmount = pending,
                FormattedAmount = string.Format(IndianCulture, "₹{0:N2}", t.Amount),
                PaymentMode = t.PaymentMode,
                ReferenceNo = t.ReferenceNo,
                Remarks = t.Remarks,
                DueDate = t.DueDate,
                IsOverdue = isOverdue,
                Status = t.Status
            };
        }).ToList();

        var result = new PagedResult<ExpenseListItemResponse>
        {
            Data = items,
            Page = page,
            PageSize = pageSize,
            TotalRecords = matchingCount,
            TotalPages = totalPages,
            Metrics = new ExpenseSummaryMetricsDto
            {
                TotalRecords = totalWorkspaceCount,
                RowsOnPage = items.Count,
                MatchingFilters = matchingCount,
                TotalAmount = totalAmount,
                FormattedTotalAmount = string.Format(IndianCulture, "₹{0:N2}", totalAmount)
            }
        };

        return Ok(result);
    }

    /// <summary>
    /// Get workspace summary metric cards (excludes Cancelled expenses from TotalAmount and computes true Paid/Pending/Overdue balances).
    /// </summary>
    [HttpGet("summary")]
    [ProducesResponseType(typeof(ExpenseSummaryMetricsDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ExpenseSummaryMetricsDto>> GetSummary([FromQuery] ExpenseListQueryParameters? parameters = null)
    {
        var scope = GetScope();
        var scopedQuery = ApplyBaseScope(_context.ExpenseTransactions.AsNoTracking(), scope);
        if (parameters != null)
        {
            scopedQuery = ApplyFilters(scopedQuery, parameters);
        }

        var rows = await scopedQuery
            .Include(t => t.Payments)
            .ToListAsync();

        var activeRows = rows.Where(t => !string.Equals(t.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)).ToList();
        var cancelledCount = rows.Count - activeRows.Count;

        decimal totalAmount = 0m, paidAmount = 0m, pendingPayables = 0m, overdueAmount = 0m, thisMonthAmount = 0m;
        var now = DateTime.UtcNow;

        foreach (var exp in activeRows)
        {
            var paid = Math.Min(exp.Amount, Math.Max(0m, SumActivePayments(exp.Payments)));
            var pending = Math.Max(0m, Math.Round(exp.Amount - paid, 2, MidpointRounding.AwayFromZero));

            totalAmount += exp.Amount;
            paidAmount += paid;
            pendingPayables += pending;

            if (string.Equals(exp.Status, "Overdue", StringComparison.OrdinalIgnoreCase) ||
                (pending > 0m && exp.DueDate.HasValue && exp.DueDate.Value.Date < now.Date))
            {
                overdueAmount += pending;
            }

            if (exp.ExpenseDate.Year == now.Year && exp.ExpenseDate.Month == now.Month)
            {
                thisMonthAmount += exp.Amount;
            }
        }

        totalAmount = Math.Round(totalAmount, 2, MidpointRounding.AwayFromZero);

        return Ok(new ExpenseSummaryMetricsDto
        {
            TotalRecords = activeRows.Count,
            RowsOnPage = activeRows.Count,
            MatchingFilters = activeRows.Count,
            TotalAmount = totalAmount,
            FormattedTotalAmount = string.Format(IndianCulture, "₹{0:N2}", totalAmount),
            PaidAmount = Math.Round(paidAmount, 2, MidpointRounding.AwayFromZero),
            PendingPayables = Math.Round(pendingPayables, 2, MidpointRounding.AwayFromZero),
            OverdueAmount = Math.Round(overdueAmount, 2, MidpointRounding.AwayFromZero),
            ThisMonthAmount = Math.Round(thisMonthAmount, 2, MidpointRounding.AwayFromZero),
            CancelledCount = cancelledCount
        });
    }

    private async Task<string> GenerateNextExpenseNoAsync(int year, bool forUpdate = false)
    {
        var scope = GetScope();
        var prefix = $"EXP-{year}-";
        List<string> existingNos;

        if (forUpdate && _context.Database.IsRelational())
        {
            var likePattern = $"{prefix}%";
            // Execute top-level FOR UPDATE directly via SqlQuery without LINQ composition so MySQL doesn't wrap it in a subquery
            if (scope.IsAuthenticated && !string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                existingNos = await _context.Database
                    .SqlQuery<string>($"SELECT `expense_no` AS `Value` FROM `expense_transactions` WHERE `tenant_id` = {tid} AND `expense_no` LIKE {likePattern} FOR UPDATE")
                    .ToListAsync();
            }
            else if (scope.IsAuthenticated)
            {
                existingNos = await _context.Database
                    .SqlQuery<string>($"SELECT `expense_no` AS `Value` FROM `expense_transactions` WHERE `tenant_id` IS NULL AND `expense_no` LIKE {likePattern} FOR UPDATE")
                    .ToListAsync();
            }
            else
            {
                existingNos = await _context.Database
                    .SqlQuery<string>($"SELECT `expense_no` AS `Value` FROM `expense_transactions` WHERE `expense_no` LIKE {likePattern} FOR UPDATE")
                    .ToListAsync();
            }
        }
        else
        {
            var query = _context.ExpenseTransactions
                .AsNoTracking()
                .Where(t => t.ExpenseNo.StartsWith(prefix));
            if (scope.IsAuthenticated)
            {
                query = !string.IsNullOrWhiteSpace(scope.TenantId)
                    ? query.Where(t => t.TenantId == scope.TenantId)
                    : query.Where(t => t.TenantId == null);
            }
            existingNos = await query
                .Select(t => t.ExpenseNo)
                .ToListAsync();
        }

        int maxSeq = 0;
        foreach (var no in existingNos)
        {
            var parts = no.Split('-');
            if (parts.Length == 3 && int.TryParse(parts[2], out int seq) && seq > maxSeq)
            {
                maxSeq = seq;
            }
        }

        if (maxSeq == 0)
        {
            var maxId = (await _context.ExpenseTransactions.MaxAsync(t => (int?)t.Id)) ?? 0;
            maxSeq = maxId + 96;
        }

        return $"{prefix}{(maxSeq + 1):D4}";
    }

    private static (bool IsValid, string? ErrorMessage, decimal RoundedAmount, decimal PaymentAmount) ValidateExpenseBusinessRules(
        DateTime expenseDate,
        decimal amount,
        decimal? amountPaid,
        string? status,
        List<ExpenseItemDto>? items,
        decimal discount = 0m,
        decimal taxPercent = 0m,
        decimal taxAmount = 0m,
        decimal otherCharges = 0m)
    {
        if (expenseDate == default || expenseDate < new DateTime(1990, 1, 1) || expenseDate > DateTime.UtcNow.AddYears(1))
        {
            return (false, "Expense date is invalid or out of acceptable range.", 0m, 0m);
        }

        if (discount < 0m || taxPercent < 0m || taxAmount < 0m || otherCharges < 0m)
        {
            return (false, "Discount, tax, and other charges cannot be negative.", 0m, 0m);
        }

        var roundedAmount = Math.Round(amount, 2, MidpointRounding.AwayFromZero);
        if (roundedAmount <= 0m)
        {
            return (false, "Expense amount must be greater than zero.", 0m, 0m);
        }

        if (items != null && items.Count > 0)
        {
            decimal itemsSum = 0m;
            foreach (var item in items)
            {
                if (string.IsNullOrWhiteSpace(item.ItemName))
                {
                    return (false, "All expense line items must have an item name.", 0m, 0m);
                }
                if (item.Quantity <= 0m || item.UnitPrice < 0m || item.TotalAmount < 0m)
                {
                    return (false, "Expense line item quantity must be positive and prices/totals cannot be negative.", 0m, 0m);
                }

                var expectedLineTotal = Math.Round(item.Quantity * item.UnitPrice, 2, MidpointRounding.AwayFromZero);
                var effectiveLineTotal = item.TotalAmount > 0m
                    ? Math.Round(item.TotalAmount, 2, MidpointRounding.AwayFromZero)
                    : expectedLineTotal;

                if (item.TotalAmount > 0m && item.UnitPrice > 0m && Math.Abs(effectiveLineTotal - expectedLineTotal) > 0.05m)
                {
                    return (false, $"Line item '{item.ItemName}' total ({effectiveLineTotal:0.00}) does not match quantity x unit price ({expectedLineTotal:0.00}).", 0m, 0m);
                }

                itemsSum += effectiveLineTotal;
            }

            itemsSum = Math.Round(itemsSum, 2, MidpointRounding.AwayFromZero);
            var effectiveTax = taxAmount > 0m
                ? Math.Round(taxAmount, 2, MidpointRounding.AwayFromZero)
                : (taxPercent > 0m ? Math.Round(Math.Max(0m, itemsSum - discount) * (taxPercent / 100m), 2, MidpointRounding.AwayFromZero) : 0m);
            var expectedNet = Math.Round(itemsSum - discount + effectiveTax + otherCharges, 2, MidpointRounding.AwayFromZero);

            if (Math.Abs(expectedNet - roundedAmount) > 0.05m)
            {
                return (false, $"Line items net total (₹{expectedNet:N2}) does not match expense Amount (₹{roundedAmount:N2}).", 0m, 0m);
            }
        }

        var normalizedStatus = (status ?? "Paid").Trim();
        if (!AllowedStatuses.Contains(normalizedStatus))
        {
            return (false, $"Invalid expense status '{normalizedStatus}'. Allowed values: Pending, Overdue, Partially Paid, Paid, Cancelled.", 0m, 0m);
        }

        if (amountPaid.HasValue && amountPaid.Value < 0m)
        {
            return (false, "Amount paid cannot be negative.", 0m, 0m);
        }

        bool isUnpaidStatus = normalizedStatus.Equals("Pending", StringComparison.OrdinalIgnoreCase)
            || normalizedStatus.Equals("Overdue", StringComparison.OrdinalIgnoreCase)
            || normalizedStatus.Equals("Cancelled", StringComparison.OrdinalIgnoreCase);
        bool isPartial = normalizedStatus.Equals("Partially Paid", StringComparison.OrdinalIgnoreCase)
            || normalizedStatus.Equals("Partial", StringComparison.OrdinalIgnoreCase);

        decimal paymentAmount;
        if (isUnpaidStatus)
        {
            if (amountPaid.HasValue && amountPaid.Value > 0m)
            {
                return (false, $"Status '{normalizedStatus}' cannot have AmountPaid greater than zero.", 0m, 0m);
            }
            paymentAmount = 0m;
        }
        else if (isPartial)
        {
            if (!amountPaid.HasValue || amountPaid.Value <= 0m || amountPaid.Value >= roundedAmount)
            {
                return (false, "Partially Paid expenses require AmountPaid strictly greater than 0 and less than total expense amount.", 0m, 0m);
            }
            paymentAmount = Math.Round(amountPaid.Value, 2, MidpointRounding.AwayFromZero);
        }
        else
        {
            // Paid
            if (amountPaid.HasValue)
            {
                if (amountPaid.Value > roundedAmount)
                {
                    return (false, "Amount paid cannot exceed total expense amount.", 0m, 0m);
                }
                var roundedPaid = Math.Round(amountPaid.Value, 2, MidpointRounding.AwayFromZero);
                if (roundedPaid < roundedAmount)
                {
                    return (false, "Paid expenses must have AmountPaid equal to the total expense amount. Use 'Partially Paid' or 'Pending' instead.", 0m, 0m);
                }
                paymentAmount = roundedPaid;
            }
            else
            {
                paymentAmount = roundedAmount;
            }
        }

        return (true, null, roundedAmount, paymentAmount);
    }

    /// <summary>
    /// Get the next generated Expense voucher number (e.g., EXP-2026-0001).
    /// </summary>
    [HttpGet("next-number")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<object>> GetNextExpenseNumber()
    {
        var nextNo = await GenerateNextExpenseNoAsync(DateTime.UtcNow.Year);
        return Ok(new { nextExpenseNo = nextNo });
    }

    /// <summary>
    /// Get complete Expense details by Primary Key ID.
    /// </summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(ExpenseDetailResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ExpenseDetailResponse>> GetById(int id)
    {
        var scope = GetScope();
        var entity = await ApplyBaseScope(_context.ExpenseTransactions, scope)
            .Include(e => e.Category)
            .Include(e => e.Items)
            .Include(e => e.Payments)
            .FirstOrDefaultAsync(e => e.Id == id);

        if (entity == null)
        {
            return NotFound(new { message = $"Expense record with ID {id} was not found." });
        }

        return Ok(MapToDetailResponse(entity));
    }

    /// <summary>
    /// Get Expense record by voucher number (e.g., EXP-2026-0098).
    /// </summary>
    [HttpGet("by-no/{expenseNo}")]
    [ProducesResponseType(typeof(ExpenseDetailResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ExpenseDetailResponse>> GetByExpenseNo(string expenseNo)
    {
        var scope = GetScope();
        var entity = await ApplyBaseScope(_context.ExpenseTransactions, scope)
            .Include(e => e.Category)
            .Include(e => e.Items)
            .Include(e => e.Payments)
            .FirstOrDefaultAsync(e => e.ExpenseNo.ToLower() == expenseNo.Trim().ToLower());

        if (entity == null)
        {
            return NotFound(new { message = $"Expense voucher '{expenseNo}' was not found." });
        }

        return Ok(MapToDetailResponse(entity));
    }

    /// <summary>
    /// Add a new Expense record (matches "Add Expenses record" modal UI).
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
    [HttpPost]
    [ProducesResponseType(typeof(ExpenseDetailResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ExpenseDetailResponse>> Create([FromBody] ExpenseCreateRequest request)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var accErr = ValidateLinkedAccountPair(request.BankAccountId, request.CashAccountId);
        if (accErr != null)
        {
            return BadRequest(new { message = accErr });
        }

        var transactionDate = request.ExpenseDate ?? DateTime.UtcNow;
        var normalizedStatus = string.IsNullOrWhiteSpace(request.Status) ? "Paid" : request.Status.Trim();
        var (isValid, errorMsg, roundedAmount, paymentAmount) = ValidateExpenseBusinessRules(
            transactionDate, request.Amount, request.AmountPaid, normalizedStatus, request.Items,
            request.Discount, request.TaxPercent, request.TaxAmount, request.OtherCharges);
        if (!isValid)
        {
            return BadRequest(new { message = errorMsg });
        }

        var scope = GetScope();
        var resolvedFarmerId = scope.RequiresOwnerFilter ? scope.FarmerId : (request.FarmerId ?? scope.FarmerId);
        var autoGeneratedNo = string.IsNullOrWhiteSpace(request.ExpenseNo);
        var explicitExpenseNo = request.ExpenseNo?.Trim();

        ExpenseTransaction? createdEntity = null;
        var persistResult = await EfTransactionHelper.ExecuteWithRetryAsync<ExpenseDetailResponse>(
            _context,
            async _ =>
            {
                string expenseNo;
                if (autoGeneratedNo)
                {
                    expenseNo = await GenerateNextExpenseNoAsync(transactionDate.Year, forUpdate: true);
                }
                else
                {
                    expenseNo = Clamp(explicitExpenseNo, 50);
                    var dupQuery = _context.ExpenseTransactions.Where(e => e.ExpenseNo.ToLower() == expenseNo.ToLower());
                    if (scope.IsAuthenticated)
                    {
                        dupQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                            ? dupQuery.Where(e => e.TenantId == scope.TenantId)
                            : dupQuery.Where(e => e.TenantId == null);
                    }
                    var exists = await dupQuery.AnyAsync();
                    if (exists)
                    {
                        return (false, Conflict(new { message = $"An expense record with voucher number '{expenseNo}' already exists." }));
                    }
                }

                int? categoryId = request.CategoryId;
                var scopedCategories = ApplyCategoryReadScope(_context.ExpenseCategories.AsNoTracking(), scope);
                if (categoryId.HasValue)
                {
                    var cat = await scopedCategories.FirstOrDefaultAsync(c => c.Id == categoryId.Value);
                    if (cat == null)
                    {
                        return (false, BadRequest(new { message = $"Expense category ID {categoryId.Value} does not exist." }));
                    }
                    if (!cat.IsActive)
                    {
                        return (false, BadRequest(new { message = $"Expense category '{cat.Name}' is inactive and cannot be used for new expenses." }));
                    }
                }
                else if (!string.IsNullOrWhiteSpace(request.ExpenseCategory))
                {
                    var matchedCat = await scopedCategories
                        .FirstOrDefaultAsync(c => c.Name.ToLower() == request.ExpenseCategory.Trim().ToLower() ||
                                                  c.Code.ToLower() == request.ExpenseCategory.Trim().ToLower());
                    if (matchedCat != null)
                    {
                        if (!matchedCat.IsActive)
                        {
                            return (false, BadRequest(new { message = $"Expense category '{matchedCat.Name}' is inactive and cannot be used for new expenses." }));
                        }
                        categoryId = matchedCat.Id;
                    }
                }

                var grossAmount = request.GrossAmount.HasValue && request.GrossAmount.Value > 0m
                    ? Math.Round(request.GrossAmount.Value, 2, MidpointRounding.AwayFromZero)
                    : (request.Items != null && request.Items.Count > 0
                        ? Math.Round(request.Items.Sum(i => i.TotalAmount > 0 ? i.TotalAmount : i.Quantity * i.UnitPrice), 2, MidpointRounding.AwayFromZero)
                        : roundedAmount);
                var discount = Math.Round(request.Discount, 2, MidpointRounding.AwayFromZero);
                var taxPercent = Math.Round(request.TaxPercent, 2, MidpointRounding.AwayFromZero);
                var taxAmount = request.TaxAmount > 0m
                    ? Math.Round(request.TaxAmount, 2, MidpointRounding.AwayFromZero)
                    : (taxPercent > 0m ? Math.Round(Math.Max(0m, grossAmount - discount) * (taxPercent / 100m), 2, MidpointRounding.AwayFromZero) : 0m);
                var otherCharges = Math.Round(request.OtherCharges, 2, MidpointRounding.AwayFromZero);

                var entity = new ExpenseTransaction
                {
                    ExpenseNo = expenseNo,
                    ExpenseDate = transactionDate,
                    Farmer = Clamp(request.Farmer, 100),
                    FarmerId = resolvedFarmerId,
                    BankAccountId = request.BankAccountId,
                    CashAccountId = request.CashAccountId,
                    OwnerUserId = scope.UserId,
                    TenantId = scope.TenantId,
                    Farm = Clamp(request.Farm, 100),
                    Crop = Clamp(request.Crop, 100),
                    CategoryId = categoryId,
                    ExpenseCategory = Clamp(request.ExpenseCategory, 100),
                    Supplier = Clamp(request.Supplier, 150),
                    Description = Clamp(request.Description, 500),
                    Amount = roundedAmount,
                    GrossAmount = grossAmount,
                    Discount = discount,
                    TaxPercent = taxPercent,
                    TaxAmount = taxAmount,
                    OtherCharges = otherCharges,
                    Subcategory = string.IsNullOrWhiteSpace(request.Subcategory) ? null : Clamp(request.Subcategory, 100),
                    FieldParcel = string.IsNullOrWhiteSpace(request.FieldParcel) ? null : Clamp(request.FieldParcel, 100),
                    Season = string.IsNullOrWhiteSpace(request.Season) ? null : Clamp(request.Season, 100),
                    InvoiceNo = string.IsNullOrWhiteSpace(request.InvoiceNo) ? null : Clamp(request.InvoiceNo, 100),
                    InvoiceDate = request.InvoiceDate,
                    SupplierRef = string.IsNullOrWhiteSpace(request.SupplierRef) ? null : Clamp(request.SupplierRef, 100),
                    DueDate = request.DueDate,
                    // Receipt attachments must only be set through POST /api/expenses/{id}/attachment to prevent cross-expense/cross-tenant path injection.
                    ReceiptAttachmentUrl = null,
                    PaymentMode = string.IsNullOrWhiteSpace(request.PaymentMode) ? "Cash" : Clamp(request.PaymentMode, 50),
                    ReferenceNo = string.IsNullOrWhiteSpace(request.ReferenceNo) ? null : Clamp(request.ReferenceNo, 100),
                    Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : Clamp(request.Remarks, 500),
                    Status = normalizedStatus,
                    IsDeleted = false,
                    RowVersion = 1,
                    CreatedAt = DateTime.UtcNow
                };

                if (request.Items != null && request.Items.Count > 0)
                {
                    foreach (var item in request.Items)
                    {
                        var lineTotal = item.TotalAmount > 0 ? item.TotalAmount : Math.Round(item.Quantity * item.UnitPrice, 2, MidpointRounding.AwayFromZero);
                        entity.Items.Add(new ExpenseItem
                        {
                            ItemName = Clamp(item.ItemName, 150),
                            Quantity = item.Quantity,
                            Unit = string.IsNullOrWhiteSpace(item.Unit) ? "unit" : Clamp(item.Unit, 20),
                            UnitPrice = Math.Round(item.UnitPrice, 2, MidpointRounding.AwayFromZero),
                            TotalAmount = Math.Round(lineTotal, 2, MidpointRounding.AwayFromZero),
                            Remarks = string.IsNullOrWhiteSpace(item.Remarks) ? null : Clamp(item.Remarks, 255),
                            CreatedAt = DateTime.UtcNow
                        });
                    }
                }
                else
                {
                    entity.Items.Add(new ExpenseItem
                    {
                        ItemName = Clamp(entity.Description, 150),
                        Quantity = 1,
                        Unit = "unit",
                        UnitPrice = entity.Amount,
                        TotalAmount = entity.Amount,
                        Remarks = Clamp(entity.ExpenseCategory, 255),
                        CreatedAt = DateTime.UtcNow
                    });
                }

                if (paymentAmount > 0m)
                {
                    entity.Payments.Add(new ExpensePayment
                    {
                        PaymentDate = transactionDate,
                        PaymentMode = entity.PaymentMode,
                        Amount = paymentAmount,
                        BankOrCash = ResolveBankOrCashLabel(request.BankOrCash, entity.PaymentMode),
                        ReferenceNo = entity.ReferenceNo,
                        Status = "Completed",
                        Remarks = Clamp($"Disbursement for {entity.ExpenseNo} - {entity.Description}", 500),
                        CreatedAt = DateTime.UtcNow
                    });
                }

                _context.ExpenseTransactions.Add(entity);
                await _context.SaveChangesAsync();
                createdEntity = entity;

                return (true, CreatedAtAction(nameof(GetById), new { id = entity.Id }, MapToDetailResponse(entity)));
            },
            maxAttempts: autoGeneratedNo ? 5 : 1,
            onConflictExhausted: () => Conflict(new { message = "Duplicate expense voucher number conflict. Please retry." }));

        if (createdEntity == null)
        {
            return persistResult;
        }

        // Sync with Bank / Cash Account AFTER ExpenseDbContext commits so retries never double-debit.
        // If Bank/Cash movement fails (e.g. insufficient funds), compensate by rolling back the created expense.
        if (paymentAmount > 0m && _bankAccountService != null && (createdEntity.BankAccountId.HasValue || createdEntity.CashAccountId.HasValue))
        {
            var kind = createdEntity.CashAccountId.HasValue ? "Cash" : "Bank";
            var accountId = createdEntity.CashAccountId ?? createdEntity.BankAccountId!.Value;
            var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                kind,
                accountId,
                isWithdrawal: true,
                new CreateBankTransactionDto
                {
                    TransactionDate = transactionDate,
                    Amount = paymentAmount,
                    TransactionType = "Expense Disbursement",
                    Category = createdEntity.ExpenseCategory,
                    Mode = createdEntity.PaymentMode,
                    Description = Clamp($"Expense {createdEntity.ExpenseNo}: {createdEntity.Description}", 300),
                    LinkedRef = createdEntity.ExpenseNo,
                    IdempotencyKey = Clamp($"EXP-CREATE-{createdEntity.ExpenseNo}", 120),
                    Remarks = createdEntity.Remarks
                });

            if (error != null)
            {
                await EfTransactionHelper.ExecuteAsync(_context, async () =>
                {
                    var toRevert = await _context.ExpenseTransactions
                        .Include(e => e.Items)
                        .Include(e => e.Payments)
                        .FirstOrDefaultAsync(e => e.Id == createdEntity.Id);
                    if (toRevert != null)
                    {
                        _context.ExpenseTransactions.Remove(toRevert);
                        await _context.SaveChangesAsync();
                    }
                    return (true, true);
                });
                return StatusCode(statusCode, new { message = error });
            }
        }

        await WriteAuditAsync("CREATE", createdEntity.Id.ToString(), $"Created expense {createdEntity.ExpenseNo} of ₹{createdEntity.Amount:N2} ({createdEntity.Status})");
        _logger.LogInformation("Created new Expense {ExpenseNo} of amount {Amount} for {Farmer}", createdEntity.ExpenseNo, createdEntity.Amount, createdEntity.Farmer);
        return persistResult;
    }

    /// <summary>
    /// Update an existing Expense record with optimistic concurrency, row locking, and Bank/Cash delta sync.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [HttpPut("{id:int}")]
    [ProducesResponseType(typeof(ExpenseDetailResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ExpenseDetailResponse>> Update(int id, [FromBody] ExpenseUpdateRequest request)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var accErr = ValidateLinkedAccountPair(request.BankAccountId, request.CashAccountId);
        if (accErr != null)
        {
            return BadRequest(new { message = accErr });
        }

        var normalizedStatus = string.IsNullOrWhiteSpace(request.Status) ? "Paid" : request.Status.Trim();
        var (isValid, errorMsg, roundedAmount, paymentAmount) = ValidateExpenseBusinessRules(
            request.ExpenseDate, request.Amount, request.AmountPaid, normalizedStatus, request.Items,
            request.Discount, request.TaxPercent, request.TaxAmount, request.OtherCharges);
        if (!isValid)
        {
            return BadRequest(new { message = errorMsg });
        }

        var scope = GetScope();
        decimal previousPaid = 0m;
        decimal directPaymentTarget = paymentAmount;
        int? previousBankAccountId = null;
        int? previousCashAccountId = null;
        int? newBankAccountId = null;
        int? newCashAccountId = null;
        ExpenseTransaction? updatedEntity = null;

        // Pre-update snapshot for compensating rollback if Bank/Cash movement fails after commit
        ExpenseTransaction? snapshot = null;
        List<ExpenseItem> snapshotItems = new();
        List<ExpensePayment> snapshotPayments = new();

        var updateResult = await EfTransactionHelper.ExecuteWithRetryAsync<ExpenseDetailResponse>(
            _context,
            async _ =>
            {
                var entity = await LoadExpenseForUpdateAsync(id);
                if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId, forWrite: true))
                {
                    return (false, NotFound(new { message = $"Expense record with ID {id} was not found." }));
                }

                var trimmedNo = string.IsNullOrWhiteSpace(request.ExpenseNo) ? entity.ExpenseNo : Clamp(request.ExpenseNo, 50);
                if (!entity.ExpenseNo.Equals(trimmedNo, StringComparison.OrdinalIgnoreCase))
                {
                    var dupQuery = _context.ExpenseTransactions.Where(e => e.Id != id && e.ExpenseNo.ToLower() == trimmedNo.ToLower());
                    if (scope.IsAuthenticated)
                    {
                        dupQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                            ? dupQuery.Where(e => e.TenantId == scope.TenantId)
                            : dupQuery.Where(e => e.TenantId == null);
                    }
                    var duplicate = await dupQuery.AnyAsync();
                    if (duplicate)
                    {
                        return (false, Conflict(new { message = $"Voucher number '{trimmedNo}' is already used by another record." }));
                    }
                }

                int? categoryId = request.CategoryId;
                var scopedCategories = ApplyCategoryReadScope(_context.ExpenseCategories.AsNoTracking(), scope);
                if (categoryId.HasValue)
                {
                    var cat = await scopedCategories.FirstOrDefaultAsync(c => c.Id == categoryId.Value);
                    if (cat == null)
                    {
                        return (false, BadRequest(new { message = $"Expense category ID {categoryId.Value} does not exist." }));
                    }
                    if (!cat.IsActive && entity.CategoryId != categoryId.Value)
                    {
                        return (false, BadRequest(new { message = $"Expense category '{cat.Name}' is inactive and cannot be assigned." }));
                    }
                }
                else if (!string.IsNullOrWhiteSpace(request.ExpenseCategory))
                {
                    var matchedCat = await scopedCategories
                        .FirstOrDefaultAsync(c => c.Name.ToLower() == request.ExpenseCategory.Trim().ToLower() ||
                                                  c.Code.ToLower() == request.ExpenseCategory.Trim().ToLower());
                    if (matchedCat != null)
                    {
                        if (!matchedCat.IsActive && entity.CategoryId != matchedCat.Id)
                        {
                            return (false, BadRequest(new { message = $"Expense category '{matchedCat.Name}' is inactive and cannot be assigned." }));
                        }
                        categoryId = matchedCat.Id;
                    }
                }

                snapshot = new ExpenseTransaction
                {
                    ExpenseNo = entity.ExpenseNo,
                    ExpenseDate = entity.ExpenseDate,
                    Farmer = entity.Farmer,
                    FarmerId = entity.FarmerId,
                    BankAccountId = entity.BankAccountId,
                    CashAccountId = entity.CashAccountId,
                    Farm = entity.Farm,
                    Crop = entity.Crop,
                    ExpenseCategory = entity.ExpenseCategory,
                    CategoryId = entity.CategoryId,
                    Supplier = entity.Supplier,
                    Description = entity.Description,
                    Amount = entity.Amount,
                    GrossAmount = entity.GrossAmount,
                    Discount = entity.Discount,
                    TaxPercent = entity.TaxPercent,
                    TaxAmount = entity.TaxAmount,
                    OtherCharges = entity.OtherCharges,
                    Subcategory = entity.Subcategory,
                    FieldParcel = entity.FieldParcel,
                    Season = entity.Season,
                    InvoiceNo = entity.InvoiceNo,
                    InvoiceDate = entity.InvoiceDate,
                    SupplierRef = entity.SupplierRef,
                    DueDate = entity.DueDate,
                    ReceiptAttachmentUrl = entity.ReceiptAttachmentUrl,
                    PaymentMode = entity.PaymentMode,
                    ReferenceNo = entity.ReferenceNo,
                    Remarks = entity.Remarks,
                    Status = entity.Status,
                    UpdatedAt = entity.UpdatedAt
                };
                snapshotItems = entity.Items.Select(i => new ExpenseItem
                {
                    ItemName = i.ItemName,
                    Quantity = i.Quantity,
                    Unit = i.Unit,
                    UnitPrice = i.UnitPrice,
                    TotalAmount = i.TotalAmount,
                    Remarks = i.Remarks,
                    CreatedAt = i.CreatedAt
                }).ToList();
                snapshotPayments = entity.Payments.Select(p => new ExpensePayment
                {
                    PaymentDate = p.PaymentDate,
                    PaymentMode = p.PaymentMode,
                    Amount = p.Amount,
                    BankOrCash = p.BankOrCash,
                    ReferenceNo = p.ReferenceNo,
                    Status = p.Status,
                    Remarks = p.Remarks,
                    CreatedAt = p.CreatedAt
                }).ToList();

                // Exclude FinancePayment-linked (PAY-...) rows from direct BankAccountService reversal/delta
                previousPaid = string.Equals(entity.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                    ? 0m
                    : SumDirectActivePayments(entity.Payments);
                var financeLinkedPaid = SumActivePayments(entity.Payments.Where(IsFinancePaymentLinked));
                directPaymentTarget = Math.Max(0m, Math.Round(paymentAmount - financeLinkedPaid, 2, MidpointRounding.AwayFromZero));
                previousBankAccountId = entity.BankAccountId;
                previousCashAccountId = entity.CashAccountId;

                // Preserve previously linked account if caller omitted both account IDs on update
                if (request.BankAccountId.HasValue || request.CashAccountId.HasValue)
                {
                    newBankAccountId = request.BankAccountId;
                    newCashAccountId = request.CashAccountId;
                }
                else
                {
                    newBankAccountId = entity.BankAccountId;
                    newCashAccountId = entity.CashAccountId;
                }

                var grossAmount = request.GrossAmount.HasValue && request.GrossAmount.Value > 0m
                    ? Math.Round(request.GrossAmount.Value, 2, MidpointRounding.AwayFromZero)
                    : (request.Items != null && request.Items.Count > 0
                        ? Math.Round(request.Items.Sum(i => i.TotalAmount > 0 ? i.TotalAmount : i.Quantity * i.UnitPrice), 2, MidpointRounding.AwayFromZero)
                        : roundedAmount);
                var discount = Math.Round(request.Discount, 2, MidpointRounding.AwayFromZero);
                var taxPercent = Math.Round(request.TaxPercent, 2, MidpointRounding.AwayFromZero);
                var taxAmount = request.TaxAmount > 0m
                    ? Math.Round(request.TaxAmount, 2, MidpointRounding.AwayFromZero)
                    : (taxPercent > 0m ? Math.Round(Math.Max(0m, grossAmount - discount) * (taxPercent / 100m), 2, MidpointRounding.AwayFromZero) : 0m);
                var otherCharges = Math.Round(request.OtherCharges, 2, MidpointRounding.AwayFromZero);

                entity.ExpenseNo = trimmedNo;
                entity.ExpenseDate = request.ExpenseDate;
                entity.Farmer = Clamp(request.Farmer, 100);
                if (!scope.RequiresOwnerFilter && request.FarmerId.HasValue)
                    entity.FarmerId = request.FarmerId;
                entity.BankAccountId = newBankAccountId;
                entity.CashAccountId = newCashAccountId;
                entity.Farm = Clamp(request.Farm, 100);
                entity.Crop = Clamp(request.Crop, 100);
                entity.ExpenseCategory = Clamp(request.ExpenseCategory, 100);
                entity.CategoryId = categoryId;
                entity.Supplier = Clamp(request.Supplier, 150);
                entity.Description = Clamp(request.Description, 500);
                entity.Amount = roundedAmount;
                entity.GrossAmount = grossAmount;
                entity.Discount = discount;
                entity.TaxPercent = taxPercent;
                entity.TaxAmount = taxAmount;
                entity.OtherCharges = otherCharges;
                entity.Subcategory = string.IsNullOrWhiteSpace(request.Subcategory) ? entity.Subcategory : Clamp(request.Subcategory, 100);
                entity.FieldParcel = string.IsNullOrWhiteSpace(request.FieldParcel) ? entity.FieldParcel : Clamp(request.FieldParcel, 100);
                entity.Season = string.IsNullOrWhiteSpace(request.Season) ? entity.Season : Clamp(request.Season, 100);
                entity.InvoiceNo = string.IsNullOrWhiteSpace(request.InvoiceNo) ? entity.InvoiceNo : Clamp(request.InvoiceNo, 100);
                entity.InvoiceDate = request.InvoiceDate ?? entity.InvoiceDate;
                entity.SupplierRef = string.IsNullOrWhiteSpace(request.SupplierRef) ? entity.SupplierRef : Clamp(request.SupplierRef, 100);
                entity.DueDate = request.DueDate ?? entity.DueDate;
                // Preserve existing attachment; attachments are only managed via POST /api/expenses/{id}/attachment.
                entity.PaymentMode = Clamp(request.PaymentMode, 50);
                entity.ReferenceNo = string.IsNullOrWhiteSpace(request.ReferenceNo) ? null : Clamp(request.ReferenceNo, 100);
                entity.Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : Clamp(request.Remarks, 500);
                entity.Status = normalizedStatus;
                entity.RowVersion++;
                entity.UpdatedAt = DateTime.UtcNow;

                // Synchronize line items cleanly (including when replacing multi-item expenses with direct amount)
                if (request.Items != null && request.Items.Count > 0)
                {
                    _context.ExpenseItems.RemoveRange(entity.Items);
                    entity.Items.Clear();
                    foreach (var item in request.Items)
                    {
                        var lineTotal = item.TotalAmount > 0 ? item.TotalAmount : Math.Round(item.Quantity * item.UnitPrice, 2, MidpointRounding.AwayFromZero);
                        entity.Items.Add(new ExpenseItem
                        {
                            ItemName = Clamp(item.ItemName, 150),
                            Quantity = item.Quantity,
                            Unit = string.IsNullOrWhiteSpace(item.Unit) ? "unit" : Clamp(item.Unit, 20),
                            UnitPrice = Math.Round(item.UnitPrice, 2, MidpointRounding.AwayFromZero),
                            TotalAmount = Math.Round(lineTotal, 2, MidpointRounding.AwayFromZero),
                            Remarks = string.IsNullOrWhiteSpace(item.Remarks) ? null : Clamp(item.Remarks, 255),
                            CreatedAt = DateTime.UtcNow
                        });
                    }
                }
                else
                {
                    if (entity.Items.Count > 1)
                    {
                        _context.ExpenseItems.RemoveRange(entity.Items);
                        entity.Items.Clear();
                    }

                    var defaultItem = entity.Items.FirstOrDefault();
                    if (defaultItem != null)
                    {
                        defaultItem.ItemName = Clamp(entity.Description, 150);
                        defaultItem.Quantity = 1m;
                        defaultItem.Unit = string.IsNullOrWhiteSpace(defaultItem.Unit) ? "unit" : defaultItem.Unit;
                        defaultItem.UnitPrice = entity.Amount;
                        defaultItem.TotalAmount = entity.Amount;
                        defaultItem.Remarks = Clamp(entity.ExpenseCategory, 255);
                    }
                    else
                    {
                        entity.Items.Add(new ExpenseItem
                        {
                            ItemName = Clamp(entity.Description, 150),
                            Quantity = 1m,
                            Unit = "unit",
                            UnitPrice = entity.Amount,
                            TotalAmount = entity.Amount,
                            Remarks = Clamp(entity.ExpenseCategory, 255),
                            CreatedAt = DateTime.UtcNow
                        });
                    }
                }

                // Synchronize direct ledger payments accurately while preserving FinancePayment-linked (PAY-...) rows
                var orderedDirectPayments = entity.Payments
                    .Where(p => !IsFinancePaymentLinked(p))
                    .OrderBy(p => p.Id)
                    .ToList();
                if (directPaymentTarget > 0m)
                {
                    var primaryPayment = orderedDirectPayments.FirstOrDefault();
                    if (orderedDirectPayments.Count > 1)
                    {
                        var extras = orderedDirectPayments.Skip(1).ToList();
                        _context.ExpensePayments.RemoveRange(extras);
                        foreach (var extra in extras) entity.Payments.Remove(extra);
                    }

                    var bankOrCashLabel = ResolveBankOrCashLabel(request.BankOrCash, entity.PaymentMode);
                    if (primaryPayment != null)
                    {
                        primaryPayment.PaymentDate = entity.ExpenseDate;
                        primaryPayment.PaymentMode = entity.PaymentMode;
                        primaryPayment.Amount = directPaymentTarget;
                        primaryPayment.BankOrCash = bankOrCashLabel;
                        primaryPayment.ReferenceNo = entity.ReferenceNo;
                        primaryPayment.Status = "Completed";
                        primaryPayment.Remarks = Clamp($"Disbursement for {entity.ExpenseNo} - {entity.Description}", 500);
                    }
                    else
                    {
                        entity.Payments.Add(new ExpensePayment
                        {
                            PaymentDate = entity.ExpenseDate,
                            PaymentMode = entity.PaymentMode,
                            Amount = directPaymentTarget,
                            BankOrCash = bankOrCashLabel,
                            ReferenceNo = entity.ReferenceNo,
                            Status = "Completed",
                            Remarks = Clamp($"Disbursement for {entity.ExpenseNo} - {entity.Description}", 500),
                            CreatedAt = DateTime.UtcNow
                        });
                    }
                }
                else if (orderedDirectPayments.Count > 0)
                {
                    foreach (var p in orderedDirectPayments)
                    {
                        p.Status = "Cancelled";
                    }
                }

                await _context.SaveChangesAsync();
                updatedEntity = entity;
                return (true, Ok(MapToDetailResponse(entity)));
            },
            maxAttempts: 3);

        if (updatedEntity == null)
        {
            return updateResult;
        }

        async Task RestoreExpenseSnapshotAsync()
        {
            if (snapshot == null) return;
            await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var current = await _context.ExpenseTransactions
                    .Include(e => e.Items)
                    .Include(e => e.Payments)
                    .FirstOrDefaultAsync(e => e.Id == id);
                if (current == null) return (false, false);

                current.ExpenseNo = snapshot.ExpenseNo;
                current.ExpenseDate = snapshot.ExpenseDate;
                current.Farmer = snapshot.Farmer;
                current.FarmerId = snapshot.FarmerId;
                current.BankAccountId = snapshot.BankAccountId;
                current.CashAccountId = snapshot.CashAccountId;
                current.Farm = snapshot.Farm;
                current.Crop = snapshot.Crop;
                current.ExpenseCategory = snapshot.ExpenseCategory;
                current.CategoryId = snapshot.CategoryId;
                current.Supplier = snapshot.Supplier;
                current.Description = snapshot.Description;
                current.Amount = snapshot.Amount;
                current.GrossAmount = snapshot.GrossAmount;
                current.Discount = snapshot.Discount;
                current.TaxPercent = snapshot.TaxPercent;
                current.TaxAmount = snapshot.TaxAmount;
                current.OtherCharges = snapshot.OtherCharges;
                current.Subcategory = snapshot.Subcategory;
                current.FieldParcel = snapshot.FieldParcel;
                current.Season = snapshot.Season;
                current.InvoiceNo = snapshot.InvoiceNo;
                current.InvoiceDate = snapshot.InvoiceDate;
                current.SupplierRef = snapshot.SupplierRef;
                current.DueDate = snapshot.DueDate;
                current.ReceiptAttachmentUrl = snapshot.ReceiptAttachmentUrl;
                current.PaymentMode = snapshot.PaymentMode;
                current.ReferenceNo = snapshot.ReferenceNo;
                current.Remarks = snapshot.Remarks;
                current.Status = snapshot.Status;
                current.UpdatedAt = snapshot.UpdatedAt;
                current.RowVersion++;

                _context.ExpenseItems.RemoveRange(current.Items);
                current.Items.Clear();
                foreach (var si in snapshotItems) current.Items.Add(si);

                _context.ExpensePayments.RemoveRange(current.Payments);
                current.Payments.Clear();
                foreach (var sp in snapshotPayments) current.Payments.Add(sp);

                await _context.SaveChangesAsync();
                return (true, true);
            });
        }

        if (_bankAccountService != null)
        {
            var oldKind = previousCashAccountId.HasValue ? "Cash" : (previousBankAccountId.HasValue ? "Bank" : null);
            var oldAccId = previousCashAccountId ?? previousBankAccountId;
            var newKind = newCashAccountId.HasValue ? "Cash" : (newBankAccountId.HasValue ? "Bank" : null);
            var newAccId = newCashAccountId ?? newBankAccountId;

            bool accountChanged = !string.Equals(oldKind, newKind, StringComparison.OrdinalIgnoreCase) || oldAccId != newAccId;

            if (accountChanged)
            {
                // Debit new account FIRST so insufficient balance fails cleanly before crediting the old account
                bool debitedNew = false;
                if (newKind != null && newAccId.HasValue && directPaymentTarget > 0m)
                {
                    var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                        newKind,
                        newAccId.Value,
                        isWithdrawal: true,
                        new CreateBankTransactionDto
                        {
                            TransactionDate = updatedEntity.ExpenseDate,
                            Amount = directPaymentTarget,
                            TransactionType = "Expense Disbursement",
                            Category = updatedEntity.ExpenseCategory,
                            Mode = updatedEntity.PaymentMode,
                            Description = Clamp($"Expense {updatedEntity.ExpenseNo}: {updatedEntity.Description}", 300),
                            LinkedRef = updatedEntity.ExpenseNo,
                            IdempotencyKey = Clamp($"EXP-UPD-NEW-{updatedEntity.ExpenseNo}-V{updatedEntity.RowVersion}", 120)
                        });
                    if (error != null)
                    {
                        await RestoreExpenseSnapshotAsync();
                        return StatusCode(statusCode, new { message = error });
                    }
                    debitedNew = true;
                }

                if (oldKind != null && oldAccId.HasValue && previousPaid > 0m)
                {
                    var (_, _, revCode, revErr) = await _bankAccountService.RecordMovementAsync(
                        oldKind,
                        oldAccId.Value,
                        isWithdrawal: false,
                        new CreateBankTransactionDto
                        {
                            TransactionDate = updatedEntity.ExpenseDate,
                            Amount = previousPaid,
                            TransactionType = "Expense Reversal",
                            Category = updatedEntity.ExpenseCategory,
                            Mode = updatedEntity.PaymentMode,
                            Description = Clamp($"Reversal for Expense {updatedEntity.ExpenseNo} (account changed)", 300),
                            LinkedRef = updatedEntity.ExpenseNo,
                            IdempotencyKey = Clamp($"EXP-UPD-REV-{updatedEntity.ExpenseNo}-V{updatedEntity.RowVersion}", 120)
                        });
                    if (revErr != null)
                    {
                        if (debitedNew && newKind != null && newAccId.HasValue && directPaymentTarget > 0m)
                        {
                            await _bankAccountService.RecordMovementAsync(
                                newKind,
                                newAccId.Value,
                                isWithdrawal: false,
                                new CreateBankTransactionDto
                                {
                                    TransactionDate = DateTime.UtcNow,
                                    Amount = directPaymentTarget,
                                    TransactionType = "Expense Reversal",
                                    Category = updatedEntity.ExpenseCategory,
                                    Mode = "Compensation",
                                    Description = Clamp($"Compensation rollback for Expense {updatedEntity.ExpenseNo}", 300),
                                    LinkedRef = updatedEntity.ExpenseNo,
                                    IdempotencyKey = Clamp($"EXP-UPD-COMP-{updatedEntity.ExpenseNo}-V{updatedEntity.RowVersion}", 120)
                                });
                        }
                        await RestoreExpenseSnapshotAsync();
                        return StatusCode(revCode, new { message = revErr });
                    }
                }
            }
            else if (newKind != null && newAccId.HasValue)
            {
                var paymentDelta = Math.Round(directPaymentTarget - previousPaid, 2, MidpointRounding.AwayFromZero);
                if (paymentDelta != 0m)
                {
                    var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                        newKind,
                        newAccId.Value,
                        isWithdrawal: paymentDelta > 0m,
                        new CreateBankTransactionDto
                        {
                            TransactionDate = updatedEntity.ExpenseDate,
                            Amount = Math.Abs(paymentDelta),
                            TransactionType = paymentDelta > 0m ? "Expense Disbursement Adjustment" : "Expense Refund Adjustment",
                            Category = updatedEntity.ExpenseCategory,
                            Mode = updatedEntity.PaymentMode,
                            Description = Clamp($"Adjustment for Expense {updatedEntity.ExpenseNo}", 300),
                            LinkedRef = updatedEntity.ExpenseNo,
                            IdempotencyKey = Clamp($"EXP-UPD-{updatedEntity.ExpenseNo}-V{updatedEntity.RowVersion}", 120)
                        });
                    if (error != null)
                    {
                        await RestoreExpenseSnapshotAsync();
                        return StatusCode(statusCode, new { message = error });
                    }
                }
            }
        }

        await WriteAuditAsync("UPDATE", updatedEntity.Id.ToString(), $"Updated expense {updatedEntity.ExpenseNo} of ₹{updatedEntity.Amount:N2} ({updatedEntity.Status})");
        return updateResult;
    }

    /// <summary>
    /// Record an incremental payment against a Pending or Partially Paid Expense with Bank/Cash sync.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [HttpPost("{id:int}/payments")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RecordPayment(int id, [FromBody] RecordExpensePaymentRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var accErr = ValidateLinkedAccountPair(request.BankAccountId, request.CashAccountId);
        if (accErr != null)
            return BadRequest(new { message = accErr });

        var amount = Math.Round(request.Amount, 2, MidpointRounding.AwayFromZero);
        if (amount <= 0m)
            return BadRequest(new { message = "Payment amount must be greater than zero." });

        var scope = GetScope();
        ExpensePayment? createdPayment = null;
        ExpenseTransaction? parentExpense = null;
        string? prevStatus = null;
        int? prevBankId = null;
        int? prevCashId = null;

        var result = await EfTransactionHelper.ExecuteWithRetryAsync(
            _context,
            async _ =>
            {
                var entity = await LoadExpenseForUpdateAsync(id);
                if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId, forWrite: true))
                    return (false, NotFound(new { message = $"Expense record with ID {id} was not found." }));

                if (string.Equals(entity.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                    return (false, BadRequest(new { message = "Cannot record a payment on a Cancelled expense." }));

                var existingPaid = SumActivePayments(entity.Payments);
                var remaining = Math.Max(0m, Math.Round(entity.Amount - existingPaid, 2, MidpointRounding.AwayFromZero));
                if (amount > remaining + 0.01m)
                    return (false, BadRequest(new { message = $"Payment amount (₹{amount:N2}) exceeds remaining payable balance (₹{remaining:N2})." }));

                // Prevent switching linked Bank/Cash account while active payments already exist on a different account
                if (existingPaid > 0m && (request.BankAccountId.HasValue || request.CashAccountId.HasValue) &&
                    (entity.BankAccountId.HasValue || entity.CashAccountId.HasValue) &&
                    (request.BankAccountId != entity.BankAccountId || request.CashAccountId != entity.CashAccountId))
                {
                    return (false, BadRequest(new { message = "Incremental payments must use the same linked Bank/Cash account as existing active payments on this expense. Reverse prior payments first to switch accounts." }));
                }

                prevStatus = entity.Status;
                prevBankId = entity.BankAccountId;
                prevCashId = entity.CashAccountId;

                var payDate = request.PaymentDate ?? DateTime.UtcNow;
                var payMode = string.IsNullOrWhiteSpace(request.PaymentMode) ? entity.PaymentMode : Clamp(request.PaymentMode, 50);
                var payment = new ExpensePayment
                {
                    ExpenseId = entity.Id,
                    PaymentDate = payDate,
                    PaymentMode = payMode,
                    Amount = amount,
                    BankOrCash = ResolveBankOrCashLabel(request.BankOrCash, payMode),
                    ReferenceNo = string.IsNullOrWhiteSpace(request.ReferenceNo) ? null : Clamp(request.ReferenceNo, 100),
                    Status = "Completed",
                    Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? Clamp($"Installment payment for {entity.ExpenseNo}", 500) : Clamp(request.Remarks, 500),
                    CreatedAt = DateTime.UtcNow
                };

                entity.Payments.Add(payment);
                var newTotalPaid = Math.Round(existingPaid + amount, 2, MidpointRounding.AwayFromZero);
                entity.Status = newTotalPaid >= entity.Amount ? "Paid" : "Partially Paid";
                if (request.BankAccountId.HasValue || request.CashAccountId.HasValue)
                {
                    entity.BankAccountId = request.BankAccountId;
                    entity.CashAccountId = request.CashAccountId;
                }
                entity.UpdatedAt = DateTime.UtcNow;
                entity.RowVersion++;
                await _context.SaveChangesAsync();

                createdPayment = payment;
                parentExpense = entity;

                return (true, CreatedAtAction(nameof(GetById), new { id = entity.Id }, new
                {
                    payment = new ExpensePaymentDto
                    {
                        Id = payment.Id,
                        PaymentDate = payment.PaymentDate,
                        PaymentMode = payment.PaymentMode,
                        Amount = payment.Amount,
                        BankOrCash = payment.BankOrCash,
                        ReferenceNo = payment.ReferenceNo,
                        Status = payment.Status,
                        Remarks = payment.Remarks
                    },
                    status = entity.Status,
                    amountPaid = newTotalPaid,
                    pendingAmount = Math.Max(0m, Math.Round(entity.Amount - newTotalPaid, 2, MidpointRounding.AwayFromZero))
                }));
            },
            maxAttempts: 3);

        if (createdPayment != null && parentExpense != null)
        {
            var targetCashId = request.CashAccountId ?? (!request.BankAccountId.HasValue ? parentExpense.CashAccountId : null);
            var targetBankId = request.BankAccountId ?? (!request.CashAccountId.HasValue ? parentExpense.BankAccountId : null);

            if (_bankAccountService != null && (targetBankId.HasValue || targetCashId.HasValue))
            {
                var kind = targetCashId.HasValue ? "Cash" : "Bank";
                var accountId = targetCashId ?? targetBankId!.Value;
                var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                    kind,
                    accountId,
                    isWithdrawal: true,
                    new CreateBankTransactionDto
                    {
                        TransactionDate = createdPayment.PaymentDate,
                        Amount = createdPayment.Amount,
                        TransactionType = "Expense Disbursement",
                        Category = parentExpense.ExpenseCategory,
                        Mode = createdPayment.PaymentMode,
                        Description = Clamp($"Payment for Expense {parentExpense.ExpenseNo}: {parentExpense.Description}", 300),
                        LinkedRef = parentExpense.ExpenseNo,
                        ReferenceNo = createdPayment.ReferenceNo,
                        IdempotencyKey = Clamp($"EXP-PAY-{parentExpense.ExpenseNo}-{createdPayment.Id}", 120),
                        Remarks = createdPayment.Remarks
                    });

                if (error != null)
                {
                    await EfTransactionHelper.ExecuteAsync(_context, async () =>
                    {
                        var exp = await _context.ExpenseTransactions.Include(e => e.Payments).FirstOrDefaultAsync(e => e.Id == id);
                        if (exp != null)
                        {
                            var pay = exp.Payments.FirstOrDefault(p => p.Id == createdPayment.Id);
                            if (pay != null) _context.ExpensePayments.Remove(pay);
                            exp.Status = prevStatus ?? exp.Status;
                            exp.BankAccountId = prevBankId;
                            exp.CashAccountId = prevCashId;
                            exp.RowVersion++;
                            await _context.SaveChangesAsync();
                        }
                        return (true, true);
                    });
                    return StatusCode(statusCode, new { message = error });
                }
            }

            await WriteAuditAsync("PAYMENT", id.ToString(), $"Recorded ₹{createdPayment.Amount:N2} payment on {parentExpense.ExpenseNo} (Payment #{createdPayment.Id})");
        }

        return result;
    }

    /// <summary>
    /// Reverse an individual expense payment with compensating Bank/Cash refund.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpDelete("{id:int}/payments/{paymentId:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeletePayment(int id, int paymentId)
    {
        var scope = GetScope();
        ExpenseTransaction? parentExpense = null;
        decimal refundAmount = 0m;
        string? prevStatus = null;
        string? prevPayStatus = null;

        var result = await EfTransactionHelper.ExecuteWithRetryAsync(
            _context,
            async _ =>
            {
                var entity = await LoadExpenseForUpdateAsync(id);
                if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId, forWrite: true))
                    return (false, NotFound(new { message = $"Expense record with ID {id} was not found." }));

                var payment = entity.Payments.FirstOrDefault(p => p.Id == paymentId);
                if (payment == null)
                    return (false, NotFound(new { message = $"Expense payment ID {paymentId} was not found." }));

                if (IsFinancePaymentLinked(payment))
                    return (false, BadRequest(new { message = $"Expense payment #{paymentId} is linked to Finance Payment '{payment.ReferenceNo}'. Cancel or delete that Finance Payment instead to avoid duplicate bank/cash reversals." }));

                if (string.Equals(payment.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                    return (false, BadRequest(new { message = "This payment is already cancelled." }));

                prevStatus = entity.Status;
                prevPayStatus = payment.Status;
                refundAmount = payment.Amount;

                payment.Status = "Cancelled";
                var remainingPaid = SumActivePayments(entity.Payments);
                if (!string.Equals(entity.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                {
                    entity.Status = remainingPaid <= 0m ? "Pending" : (remainingPaid >= entity.Amount ? "Paid" : "Partially Paid");
                }
                entity.UpdatedAt = DateTime.UtcNow;
                entity.RowVersion++;
                await _context.SaveChangesAsync();

                parentExpense = entity;
                return (true, Ok(new
                {
                    message = "Expense payment reversed successfully.",
                    status = entity.Status,
                    amountPaid = remainingPaid,
                    pendingAmount = Math.Max(0m, Math.Round(entity.Amount - remainingPaid, 2, MidpointRounding.AwayFromZero))
                }));
            },
            maxAttempts: 3);

        if (parentExpense != null && refundAmount > 0m && _bankAccountService != null &&
            (parentExpense.BankAccountId.HasValue || parentExpense.CashAccountId.HasValue))
        {
            var kind = parentExpense.CashAccountId.HasValue ? "Cash" : "Bank";
            var accountId = parentExpense.CashAccountId ?? parentExpense.BankAccountId!.Value;
            var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                kind,
                accountId,
                isWithdrawal: false,
                new CreateBankTransactionDto
                {
                    TransactionDate = DateTime.UtcNow,
                    Amount = refundAmount,
                    TransactionType = "Expense Reversal",
                    Category = parentExpense.ExpenseCategory,
                    Mode = "Reversal",
                    Description = Clamp($"Reversal of payment #{paymentId} on Expense {parentExpense.ExpenseNo}", 300),
                    LinkedRef = parentExpense.ExpenseNo,
                    IdempotencyKey = Clamp($"EXP-PAY-DEL-{parentExpense.ExpenseNo}-{paymentId}", 120)
                });

            if (error != null)
            {
                await EfTransactionHelper.ExecuteAsync(_context, async () =>
                {
                    var exp = await _context.ExpenseTransactions.Include(e => e.Payments).FirstOrDefaultAsync(e => e.Id == id);
                    if (exp != null)
                    {
                        var pay = exp.Payments.FirstOrDefault(p => p.Id == paymentId);
                        if (pay != null) pay.Status = prevPayStatus ?? "Completed";
                        exp.Status = prevStatus ?? exp.Status;
                        exp.RowVersion++;
                        await _context.SaveChangesAsync();
                    }
                    return (true, true);
                });
                return StatusCode(statusCode, new { message = error });
            }
        }

        if (parentExpense != null)
        {
            await WriteAuditAsync("PAYMENT_REVERSE", id.ToString(), $"Reversed payment #{paymentId} (₹{refundAmount:N2}) on {parentExpense.ExpenseNo}");
        }

        return result;
    }

    /// <summary>
    /// Upload a receipt attachment for an Expense (PDF, JPG, PNG, WEBP up to 10MB) with magic-byte verification.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
    [HttpPost("{id:int}/attachment")]
    [RequestSizeLimit(10 * 1024 * 1024)]
    public async Task<IActionResult> UploadAttachment(int id, IFormFile? file)
    {
        if (file == null || file.Length == 0)
            return BadRequest(new { message = "Please attach a receipt file." });
        if (file.Length > 10 * 1024 * 1024)
            return BadRequest(new { message = "Receipt file exceeds maximum allowed size of 10 MB." });

        var ext = Path.GetExtension(file.FileName)?.ToLowerInvariant() ?? string.Empty;
        var allowedExts = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".pdf", ".jpg", ".jpeg", ".png", ".webp" };
        if (!allowedExts.Contains(ext))
            return BadRequest(new { message = "Unsupported file type. Allowed formats: PDF, JPG, PNG, WEBP." });

        // Magic byte check
        var header = new byte[12];
        int bytesRead;
        await using (var peek = file.OpenReadStream())
        {
            bytesRead = await peek.ReadAsync(header.AsMemory(0, header.Length));
        }

        bool validSignature = ext switch
        {
            ".pdf" => bytesRead >= 4 && header[0] == 0x25 && header[1] == 0x50 && header[2] == 0x44 && header[3] == 0x46,
            ".png" => bytesRead >= 4 && header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47,
            ".jpg" or ".jpeg" => bytesRead >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
            ".webp" => bytesRead >= 12 && header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46 &&
                       header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50,
            _ => false
        };
        if (!validSignature)
            return BadRequest(new { message = "File contents do not match the declared file extension." });

        var scope = GetScope();
        var entity = await ApplyBaseScope(_context.ExpenseTransactions, scope).FirstOrDefaultAsync(e => e.Id == id);
        if (entity == null)
            return NotFound(new { message = $"Expense record with ID {id} was not found." });

        var root = _env?.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
        var folder = Path.GetFullPath(Path.Combine(root, "uploads", "expenses"));
        Directory.CreateDirectory(folder);

        // Delete previous physical file if replacing an existing attachment belonging to this expense
        if (!string.IsNullOrWhiteSpace(entity.ReceiptAttachmentUrl))
        {
            var oldFileName = Path.GetFileName(entity.ReceiptAttachmentUrl);
            if (!string.IsNullOrWhiteSpace(oldFileName) &&
                oldFileName.StartsWith($"exp_{entity.Id}_", StringComparison.OrdinalIgnoreCase))
            {
                var oldPath = Path.GetFullPath(Path.Combine(folder, oldFileName));
                if (oldPath.StartsWith(folder + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) &&
                    System.IO.File.Exists(oldPath))
                {
                    try { System.IO.File.Delete(oldPath); } catch { /* best-effort cleanup */ }
                }
            }
        }

        var safeFileName = $"exp_{entity.Id}_{Guid.NewGuid():N}{ext}";
        var fullPath = Path.Combine(folder, safeFileName);
        await using (var stream = new FileStream(fullPath, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            await file.CopyToAsync(stream);
        }

        entity.ReceiptAttachmentUrl = $"/uploads/expenses/{safeFileName}";
        entity.UpdatedAt = DateTime.UtcNow;
        entity.RowVersion++;
        await _context.SaveChangesAsync();

        await WriteAuditAsync("UPLOAD_ATTACHMENT", entity.Id.ToString(), $"Uploaded receipt attachment {safeFileName} for {entity.ExpenseNo}");
        return Ok(new
        {
            expenseId = entity.Id,
            fileName = safeFileName,
            downloadUrl = $"/api/expenses/{entity.Id}/attachment"
        });
    }

    /// <summary>
    /// Download an authenticated receipt attachment for an Expense.
    /// </summary>
    [HttpGet("{id:int}/attachment")]
    public async Task<IActionResult> DownloadAttachment(int id)
    {
        var scope = GetScope();
        var entity = await ApplyBaseScope(_context.ExpenseTransactions.AsNoTracking(), scope).FirstOrDefaultAsync(e => e.Id == id);
        if (entity == null || string.IsNullOrWhiteSpace(entity.ReceiptAttachmentUrl))
            return NotFound(new { message = "Receipt attachment not found." });

        var fileName = Path.GetFileName(entity.ReceiptAttachmentUrl);
        if (string.IsNullOrWhiteSpace(fileName) ||
            fileName.Contains("..") ||
            !fileName.StartsWith($"exp_{entity.Id}_", StringComparison.OrdinalIgnoreCase))
            return NotFound(new { message = "Receipt attachment not found." });

        var root = _env?.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
        var folder = Path.GetFullPath(Path.Combine(root, "uploads", "expenses"));
        var fullPath = Path.GetFullPath(Path.Combine(folder, fileName));
        if (!fullPath.StartsWith(folder + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) || !System.IO.File.Exists(fullPath))
            return NotFound(new { message = "Receipt attachment file is missing on server." });

        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        var contentType = ext switch
        {
            ".pdf" => "application/pdf",
            ".png" => "image/png",
            ".jpg" or ".jpeg" => "image/jpeg",
            ".webp" => "image/webp",
            _ => "application/octet-stream"
        };

        var bytes = await System.IO.File.ReadAllBytesAsync(fullPath);
        return File(bytes, contentType, fileName);
    }

    /// <summary>
    /// Soft-delete (cancel &amp; archive) an Expense record and refund any linked Bank/Cash disbursement with rollback on failure.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> Delete(int id)
    {
        var scope = GetScope();
        ExpenseTransaction? deletedEntity = null;
        decimal amountToRefund = 0m;
        string? prevStatus = null;
        Dictionary<int, string> prevPaymentStatuses = new();

        var deleteResult = await EfTransactionHelper.ExecuteActionResultAsync(_context, async () =>
        {
            var entity = await LoadExpenseForUpdateAsync(id);
            if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId, forWrite: true))
            {
                return (false, NotFound(new { message = $"Expense record with ID {id} was not found." }));
            }

            prevStatus = entity.Status;
            prevPaymentStatuses = entity.Payments.ToDictionary(p => p.Id, p => p.Status);
            // Exclude FinancePayment-linked (PAY-...) rows so cancelling the linked FinancePayment doesn't double-reverse
            amountToRefund = string.Equals(entity.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                ? 0m
                : SumDirectActivePayments(entity.Payments);

            entity.IsDeleted = true;
            entity.DeletedAt = DateTime.UtcNow;
            entity.Status = "Cancelled";
            entity.RowVersion++;
            entity.UpdatedAt = DateTime.UtcNow;

            foreach (var p in entity.Payments)
            {
                p.Status = "Cancelled";
            }

            await _context.SaveChangesAsync();
            deletedEntity = entity;

            return (true, Ok(new { message = $"Expense record '{entity.ExpenseNo}' archived (soft-deleted) successfully.", deletedId = id }));
        });

        if (deletedEntity != null && amountToRefund > 0m && _bankAccountService != null &&
            (deletedEntity.BankAccountId.HasValue || deletedEntity.CashAccountId.HasValue))
        {
            var kind = deletedEntity.CashAccountId.HasValue ? "Cash" : "Bank";
            var accountId = deletedEntity.CashAccountId ?? deletedEntity.BankAccountId!.Value;
            var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                kind,
                accountId,
                isWithdrawal: false,
                new CreateBankTransactionDto
                {
                    TransactionDate = DateTime.UtcNow,
                    Amount = amountToRefund,
                    TransactionType = "Expense Reversal",
                    Category = deletedEntity.ExpenseCategory,
                    Mode = deletedEntity.PaymentMode,
                    Description = Clamp($"Reversal for archived Expense {deletedEntity.ExpenseNo}", 300),
                    LinkedRef = deletedEntity.ExpenseNo,
                    IdempotencyKey = Clamp($"EXP-DEL-{deletedEntity.ExpenseNo}-V{deletedEntity.RowVersion}", 120)
                });

            if (error != null)
            {
                await EfTransactionHelper.ExecuteAsync(_context, async () =>
                {
                    var exp = await _context.ExpenseTransactions.Include(e => e.Payments).FirstOrDefaultAsync(e => e.Id == id);
                    if (exp != null)
                    {
                        exp.IsDeleted = false;
                        exp.DeletedAt = null;
                        exp.Status = prevStatus ?? "Paid";
                        foreach (var p in exp.Payments)
                        {
                            if (prevPaymentStatuses.TryGetValue(p.Id, out var oldSt))
                                p.Status = oldSt;
                        }
                        exp.RowVersion++;
                        await _context.SaveChangesAsync();
                    }
                    return (true, true);
                });
                return StatusCode(statusCode, new { message = error });
            }
        }

        if (deletedEntity != null)
        {
            await WriteAuditAsync("DELETE", id.ToString(), $"Archived (soft-deleted) expense {deletedEntity.ExpenseNo}");
        }

        return deleteResult;
    }

    /// <summary>
    /// Export filtered expenses in CSV format with formula-injection protection.
    /// </summary>
    [HttpGet("export/csv")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    public async Task<IActionResult> ExportCsv([FromQuery] ExpenseListQueryParameters parameters)
    {
        var scope = GetScope();
        var query = ApplyFilters(ApplyBaseScope(_context.ExpenseTransactions.AsNoTracking(), scope), parameters);

        var list = await query
            .Include(t => t.Payments)
            .OrderByDescending(t => t.ExpenseDate)
            .ThenByDescending(t => t.Id)
            .ToListAsync();

        var sb = new StringBuilder();
        sb.AppendLine("Expense Date,Expense No,Farmer,Farm,Crop,Expense Category,Supplier,Description,Amount,Amount Paid,Pending Amount,Payment Mode,Reference No,Remarks,Status");

        foreach (var item in list)
        {
            var isCancelled = string.Equals(item.Status, "Cancelled", StringComparison.OrdinalIgnoreCase);
            var paid = isCancelled ? 0m : Math.Min(item.Amount, Math.Max(0m, SumActivePayments(item.Payments)));
            var pending = isCancelled ? 0m : Math.Max(0m, Math.Round(item.Amount - paid, 2, MidpointRounding.AwayFromZero));

            sb.AppendLine(string.Join(",",
                FinanceCsvHelper.EscapeQuoted(item.ExpenseDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
                FinanceCsvHelper.EscapeQuoted(item.ExpenseNo),
                FinanceCsvHelper.EscapeQuoted(item.Farmer),
                FinanceCsvHelper.EscapeQuoted(item.Farm),
                FinanceCsvHelper.EscapeQuoted(item.Crop),
                FinanceCsvHelper.EscapeQuoted(item.ExpenseCategory),
                FinanceCsvHelper.EscapeQuoted(item.Supplier),
                FinanceCsvHelper.EscapeQuoted(item.Description),
                item.Amount.ToString("0.00", CultureInfo.InvariantCulture),
                paid.ToString("0.00", CultureInfo.InvariantCulture),
                pending.ToString("0.00", CultureInfo.InvariantCulture),
                FinanceCsvHelper.EscapeQuoted(item.PaymentMode),
                FinanceCsvHelper.EscapeQuoted(item.ReferenceNo ?? string.Empty),
                FinanceCsvHelper.EscapeQuoted(item.Remarks ?? string.Empty),
                FinanceCsvHelper.EscapeQuoted(item.Status)));
        }

        var bytes = Encoding.UTF8.GetBytes(sb.ToString());
        return File(bytes, "text/csv", $"expenses_export_{DateTime.UtcNow:yyyyMMdd_HHmmss}.csv");
    }

    private static ExpenseDetailResponse MapToDetailResponse(ExpenseTransaction entity)
    {
        var isCancelled = string.Equals(entity.Status, "Cancelled", StringComparison.OrdinalIgnoreCase);
        var paid = isCancelled ? 0m : Math.Min(entity.Amount, Math.Max(0m, SumActivePayments(entity.Payments)));
        var pending = isCancelled ? 0m : Math.Max(0m, Math.Round(entity.Amount - paid, 2, MidpointRounding.AwayFromZero));

        return new ExpenseDetailResponse
        {
            Id = entity.Id,
            ExpenseDate = entity.ExpenseDate,
            FormattedDate = entity.ExpenseDate.ToString("dd MMM yyyy", CultureInfo.InvariantCulture),
            ExpenseNo = entity.ExpenseNo,
            Farmer = entity.Farmer,
            Farm = entity.Farm,
            Crop = entity.Crop,
            CategoryId = entity.CategoryId,
            FarmerId = entity.FarmerId,
            BankAccountId = entity.BankAccountId,
            CashAccountId = entity.CashAccountId,
            ExpenseCategory = entity.ExpenseCategory,
            Supplier = entity.Supplier,
            Description = entity.Description,
            Amount = entity.Amount,
            GrossAmount = entity.GrossAmount > 0m ? entity.GrossAmount : entity.Amount,
            Discount = entity.Discount,
            TaxPercent = entity.TaxPercent,
            TaxAmount = entity.TaxAmount,
            OtherCharges = entity.OtherCharges,
            Subcategory = entity.Subcategory,
            FieldParcel = entity.FieldParcel,
            Season = entity.Season,
            InvoiceNo = entity.InvoiceNo,
            InvoiceDate = entity.InvoiceDate,
            SupplierRef = entity.SupplierRef,
            DueDate = entity.DueDate,
            AmountPaid = paid,
            PendingAmount = pending,
            FormattedAmount = string.Format(IndianCulture, "₹{0:N2}", entity.Amount),
            PaymentMode = entity.PaymentMode,
            ReferenceNo = entity.ReferenceNo,
            Remarks = entity.Remarks,
            Status = entity.Status,
            ReceiptAttachmentUrl = !string.IsNullOrWhiteSpace(entity.ReceiptAttachmentUrl) ? $"/api/expenses/{entity.Id}/attachment" : null,
            CreatedAt = entity.CreatedAt,
            UpdatedAt = entity.UpdatedAt,
            Items = entity.Items.Select(i => new ExpenseItemDto
            {
                Id = i.Id,
                ItemName = i.ItemName,
                Quantity = i.Quantity,
                Unit = i.Unit,
                UnitPrice = i.UnitPrice,
                TotalAmount = i.TotalAmount,
                Remarks = i.Remarks
            }).ToList(),
            Payments = entity.Payments.Select(p => new ExpensePaymentDto
            {
                Id = p.Id,
                PaymentDate = p.PaymentDate,
                PaymentMode = p.PaymentMode,
                Amount = p.Amount,
                BankOrCash = p.BankOrCash,
                ReferenceNo = p.ReferenceNo,
                Status = p.Status,
                Remarks = p.Remarks
            }).ToList()
        };
    }
}

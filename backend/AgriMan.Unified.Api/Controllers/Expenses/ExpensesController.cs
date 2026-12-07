using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.DTOs;
using AgriMan.Expenses.Api.Models;
using FarmManagementApi.DTOs;
using FarmManagementApi.Services;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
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
    private static readonly CultureInfo IndianCulture = new("en-IN");

    public ExpensesController(
        ExpenseDbContext context,
        ILogger<ExpensesController> logger,
        IBankAccountService? bankAccountService = null)
    {
        _context = context;
        _logger = logger;
        _bankAccountService = bankAccountService;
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

    private static decimal SumActivePayments(IEnumerable<ExpensePayment> payments) =>
        Math.Round(
            payments
                .Where(p => !string.Equals(p.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                         && !string.Equals(p.Status, "Failed", StringComparison.OrdinalIgnoreCase))
                .Sum(p => p.Amount),
            2,
            MidpointRounding.AwayFromZero);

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

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromPrincipal(User);

    private IQueryable<ExpenseTransaction> ApplyBaseScope(IQueryable<ExpenseTransaction> query, FinanceCallerScope scope)
    {
        query = query.Where(t => !t.IsDeleted);

        if (!scope.IsAuthenticated)
            return query;

        if (!string.IsNullOrWhiteSpace(scope.TenantId))
        {
            var tenantId = scope.TenantId;
            query = query.Where(t => t.TenantId == tenantId);
        }
        else
        {
            query = query.Where(t => t.TenantId == null);
        }

        if (scope.RequiresOwnerFilter)
        {
            var uid = scope.UserId;
            var fid = scope.FarmerId;
            query = query.Where(t =>
                (uid.HasValue && t.OwnerUserId == uid.Value) ||
                (fid.HasValue && t.FarmerId == fid.Value));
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

        // 8. Status Filter
        if (!string.IsNullOrWhiteSpace(parameters.Status) && !parameters.Status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var status = parameters.Status.Trim().ToLower();
            query = query.Where(t => t.Status.ToLower() == status);
        }

        // 9. Date Range Filters
        if (parameters.StartDate.HasValue)
        {
            query = query.Where(t => t.ExpenseDate >= parameters.StartDate.Value.Date);
        }
        if (parameters.EndDate.HasValue)
        {
            var inclusiveEnd = parameters.EndDate.Value.TimeOfDay == TimeSpan.Zero
                ? parameters.EndDate.Value.Date.AddDays(1).AddTicks(-1)
                : parameters.EndDate.Value;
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

        var items = rawItems.Select(t =>
        {
            var isCancelled = string.Equals(t.Status, "Cancelled", StringComparison.OrdinalIgnoreCase);
            var paid = isCancelled ? 0m : SumActivePayments(t.Payments);
            var clampedPaid = Math.Min(t.Amount, Math.Max(0m, paid));
            var pending = isCancelled ? 0m : Math.Max(0m, Math.Round(t.Amount - clampedPaid, 2, MidpointRounding.AwayFromZero));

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
    /// Get workspace summary metric cards (excludes Cancelled expenses from TotalAmount).
    /// </summary>
    [HttpGet("summary")]
    [ProducesResponseType(typeof(ExpenseSummaryMetricsDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ExpenseSummaryMetricsDto>> GetSummary()
    {
        var scope = GetScope();
        var baseQuery = ApplyBaseScope(_context.ExpenseTransactions.AsNoTracking(), scope)
            .Where(t => t.Status.ToLower() != "cancelled");
        var count = await baseQuery.CountAsync();
        var totalAmount = await baseQuery.SumAsync(t => (decimal?)t.Amount) ?? 0m;

        return Ok(new ExpenseSummaryMetricsDto
        {
            TotalRecords = count,
            RowsOnPage = count,
            MatchingFilters = count,
            TotalAmount = totalAmount,
            FormattedTotalAmount = string.Format(IndianCulture, "₹{0:N2}", totalAmount)
        });
    }

    private async Task<string> GenerateNextExpenseNoAsync(int year, bool forUpdate = false)
    {
        var prefix = $"EXP-{year}-";
        List<string> existingNos;

        if (forUpdate && _context.Database.IsRelational())
        {
            var likePattern = $"{prefix}%";
            // Execute top-level FOR UPDATE directly via SqlQuery without LINQ composition so MySQL doesn't wrap it in a subquery
            existingNos = await _context.Database
                .SqlQuery<string>($"SELECT `expense_no` AS `Value` FROM `expense_transactions` WHERE `expense_no` LIKE {likePattern} FOR UPDATE")
                .ToListAsync();
        }
        else
        {
            existingNos = await _context.ExpenseTransactions
                .AsNoTracking()
                .Where(t => t.ExpenseNo.StartsWith(prefix))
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
        List<ExpenseItemDto>? items)
    {
        if (expenseDate == default || expenseDate < new DateTime(1990, 1, 1) || expenseDate > DateTime.UtcNow.AddYears(1))
        {
            return (false, "Expense date is invalid or out of acceptable range.", 0m, 0m);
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
            if (Math.Abs(itemsSum - roundedAmount) > 0.05m)
            {
                return (false, $"Line items total (₹{itemsSum:N2}) does not match expense Amount (₹{roundedAmount:N2}).", 0m, 0m);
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
    [Authorize(Roles = "Administrator,Admin,Manager,Accountant,Field Staff,Farmer")]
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
            transactionDate, request.Amount, request.AmountPaid, normalizedStatus, request.Items);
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
                    var exists = await _context.ExpenseTransactions.AnyAsync(e => e.ExpenseNo.ToLower() == expenseNo.ToLower());
                    if (exists)
                    {
                        return (false, Conflict(new { message = $"An expense record with voucher number '{expenseNo}' already exists." }));
                    }
                }

                int? categoryId = request.CategoryId;
                if (categoryId.HasValue)
                {
                    var catExists = await _context.ExpenseCategories.AnyAsync(c => c.Id == categoryId.Value);
                    if (!catExists)
                    {
                        return (false, BadRequest(new { message = $"Expense category ID {categoryId.Value} does not exist." }));
                    }
                }
                else if (!string.IsNullOrWhiteSpace(request.ExpenseCategory))
                {
                    var matchedCat = await _context.ExpenseCategories
                        .FirstOrDefaultAsync(c => c.Name.ToLower() == request.ExpenseCategory.Trim().ToLower() ||
                                                  c.Code.ToLower() == request.ExpenseCategory.Trim().ToLower());
                    if (matchedCat != null)
                    {
                        categoryId = matchedCat.Id;
                    }
                }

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
                        BankOrCash = Clamp(entity.PaymentMode.Equals("Cash", StringComparison.OrdinalIgnoreCase) ? "Cash in Hand" : $"{entity.PaymentMode} Account", 100),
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

        _logger.LogInformation("Created new Expense {ExpenseNo} of amount {Amount} for {Farmer}", createdEntity.ExpenseNo, createdEntity.Amount, createdEntity.Farmer);
        return persistResult;
    }

    /// <summary>
    /// Update an existing Expense record with optimistic concurrency, row locking, and Bank/Cash delta sync.
    /// </summary>
    [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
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
            request.ExpenseDate, request.Amount, request.AmountPaid, normalizedStatus, request.Items);
        if (!isValid)
        {
            return BadRequest(new { message = errorMsg });
        }

        var scope = GetScope();
        decimal previousPaid = 0m;
        int? previousBankAccountId = null;
        int? previousCashAccountId = null;
        int? newBankAccountId = null;
        int? newCashAccountId = null;
        ExpenseTransaction? updatedEntity = null;

        var updateResult = await EfTransactionHelper.ExecuteWithRetryAsync<ExpenseDetailResponse>(
            _context,
            async _ =>
            {
                var entity = await LoadExpenseForUpdateAsync(id);
                if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId))
                {
                    return (false, NotFound(new { message = $"Expense record with ID {id} was not found." }));
                }

                var trimmedNo = Clamp(request.ExpenseNo, 50);
                if (!entity.ExpenseNo.Equals(trimmedNo, StringComparison.OrdinalIgnoreCase))
                {
                    var duplicate = await _context.ExpenseTransactions.AnyAsync(e => e.Id != id && e.ExpenseNo.ToLower() == trimmedNo.ToLower());
                    if (duplicate)
                    {
                        return (false, Conflict(new { message = $"Voucher number '{trimmedNo}' is already used by another record." }));
                    }
                }

                int? categoryId = request.CategoryId;
                if (categoryId.HasValue)
                {
                    var catExists = await _context.ExpenseCategories.AnyAsync(c => c.Id == categoryId.Value);
                    if (!catExists)
                    {
                        return (false, BadRequest(new { message = $"Expense category ID {categoryId.Value} does not exist." }));
                    }
                }
                else if (!string.IsNullOrWhiteSpace(request.ExpenseCategory))
                {
                    var matchedCat = await _context.ExpenseCategories
                        .FirstOrDefaultAsync(c => c.Name.ToLower() == request.ExpenseCategory.Trim().ToLower() ||
                                                  c.Code.ToLower() == request.ExpenseCategory.Trim().ToLower());
                    if (matchedCat != null)
                    {
                        categoryId = matchedCat.Id;
                    }
                }

                previousPaid = string.Equals(entity.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                    ? 0m
                    : SumActivePayments(entity.Payments);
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

                // Synchronize ledger payments accurately (never leave stale extra partial payment rows)
                if (paymentAmount > 0m)
                {
                    var orderedPayments = entity.Payments.OrderBy(p => p.Id).ToList();
                    var primaryPayment = orderedPayments.FirstOrDefault();
                    if (orderedPayments.Count > 1)
                    {
                        var extras = orderedPayments.Skip(1).ToList();
                        _context.ExpensePayments.RemoveRange(extras);
                        foreach (var extra in extras) entity.Payments.Remove(extra);
                    }

                    if (primaryPayment != null)
                    {
                        primaryPayment.PaymentDate = entity.ExpenseDate;
                        primaryPayment.PaymentMode = entity.PaymentMode;
                        primaryPayment.Amount = paymentAmount;
                        primaryPayment.BankOrCash = Clamp(entity.PaymentMode.Equals("Cash", StringComparison.OrdinalIgnoreCase) ? "Cash in Hand" : $"{entity.PaymentMode} Account", 100);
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
                            Amount = paymentAmount,
                            BankOrCash = Clamp(entity.PaymentMode.Equals("Cash", StringComparison.OrdinalIgnoreCase) ? "Cash in Hand" : $"{entity.PaymentMode} Account", 100),
                            ReferenceNo = entity.ReferenceNo,
                            Status = "Completed",
                            Remarks = Clamp($"Disbursement for {entity.ExpenseNo} - {entity.Description}", 500),
                            CreatedAt = DateTime.UtcNow
                        });
                    }
                }
                else if (entity.Payments.Count > 0)
                {
                    foreach (var p in entity.Payments)
                    {
                        p.Status = "Cancelled";
                    }
                }

                await _context.SaveChangesAsync();
                updatedEntity = entity;
                return (true, Ok(MapToDetailResponse(entity)));
            },
            maxAttempts: 3);

        if (updatedEntity == null || _bankAccountService == null)
        {
            return updateResult;
        }

        // Sync Bank/Cash movements AFTER ExpenseDbContext commit using deterministic versioned idempotency keys
        var oldKind = previousCashAccountId.HasValue ? "Cash" : (previousBankAccountId.HasValue ? "Bank" : null);
        var oldAccId = previousCashAccountId ?? previousBankAccountId;
        var newKind = newCashAccountId.HasValue ? "Cash" : (newBankAccountId.HasValue ? "Bank" : null);
        var newAccId = newCashAccountId ?? newBankAccountId;

        bool accountChanged = !string.Equals(oldKind, newKind, StringComparison.OrdinalIgnoreCase) || oldAccId != newAccId;

        if (accountChanged)
        {
            if (oldKind != null && oldAccId.HasValue && previousPaid > 0m)
            {
                await _bankAccountService.RecordMovementAsync(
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
            }

            if (newKind != null && newAccId.HasValue && paymentAmount > 0m)
            {
                var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                    newKind,
                    newAccId.Value,
                    isWithdrawal: true,
                    new CreateBankTransactionDto
                    {
                        TransactionDate = updatedEntity.ExpenseDate,
                        Amount = paymentAmount,
                        TransactionType = "Expense Disbursement",
                        Category = updatedEntity.ExpenseCategory,
                        Mode = updatedEntity.PaymentMode,
                        Description = Clamp($"Expense {updatedEntity.ExpenseNo}: {updatedEntity.Description}", 300),
                        LinkedRef = updatedEntity.ExpenseNo,
                        IdempotencyKey = Clamp($"EXP-UPD-NEW-{updatedEntity.ExpenseNo}-V{updatedEntity.RowVersion}", 120)
                    });
                if (error != null)
                {
                    return StatusCode(statusCode, new { message = error });
                }
            }
        }
        else if (newKind != null && newAccId.HasValue)
        {
            var paymentDelta = Math.Round(paymentAmount - previousPaid, 2, MidpointRounding.AwayFromZero);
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
                    return StatusCode(statusCode, new { message = error });
                }
            }
        }

        return updateResult;
    }

    /// <summary>
    /// Soft-delete (cancel &amp; archive) an Expense record and refund any linked Bank/Cash disbursement.
    /// </summary>
    [Authorize(Roles = "Administrator,Admin,Manager")]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> Delete(int id)
    {
        var scope = GetScope();
        ExpenseTransaction? deletedEntity = null;
        decimal amountToRefund = 0m;

        var deleteResult = await EfTransactionHelper.ExecuteActionResultAsync(_context, async () =>
        {
            var entity = await LoadExpenseForUpdateAsync(id);
            if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId))
            {
                return (false, NotFound(new { message = $"Expense record with ID {id} was not found." }));
            }

            amountToRefund = string.Equals(entity.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                ? 0m
                : SumActivePayments(entity.Payments);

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
            await _bankAccountService.RecordMovementAsync(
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
            BankAccountId = entity.BankAccountId,
            CashAccountId = entity.CashAccountId,
            ExpenseCategory = entity.ExpenseCategory,
            Supplier = entity.Supplier,
            Description = entity.Description,
            Amount = entity.Amount,
            AmountPaid = paid,
            PendingAmount = pending,
            FormattedAmount = string.Format(IndianCulture, "₹{0:N2}", entity.Amount),
            PaymentMode = entity.PaymentMode,
            ReferenceNo = entity.ReferenceNo,
            Remarks = entity.Remarks,
            Status = entity.Status,
            ReceiptAttachmentUrl = entity.ReceiptAttachmentUrl,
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

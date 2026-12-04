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

        if (scope.RequiresOwnerFilter)
        {
            var uid = scope.UserId;
            var fid = scope.FarmerId;
            var userNameLower = scope.UserName?.ToLower();
            query = query.Where(t =>
                (uid.HasValue && t.OwnerUserId == uid.Value) ||
                (fid.HasValue && t.FarmerId == fid.Value) ||
                (!string.IsNullOrEmpty(userNameLower) && t.Farmer.ToLower() == userNameLower));
        }

        return query;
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
        var totalAmount = await query.SumAsync(t => (decimal?)t.Amount) ?? 0m;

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

        // Pagination
        var page = parameters.Page > 0 ? parameters.Page : 1;
        var pageSize = parameters.PageSize > 0 ? parameters.PageSize : 10;
        var totalPages = (int)Math.Ceiling((double)matchingCount / pageSize);

        var rawItems = await query
            .Include(t => t.Payments)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var items = rawItems.Select(t =>
        {
            var paid = Math.Round(t.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);
            var clampedPaid = Math.Min(t.Amount, Math.Max(0m, paid));
            var pending = Math.Max(0m, Math.Round(t.Amount - clampedPaid, 2, MidpointRounding.AwayFromZero));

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
                FormattedAmount = string.Format(IndianCulture, "₹{0:N0}", t.Amount),
                PaymentMode = t.PaymentMode,
                ReferenceNo = t.ReferenceNo ?? "—",
                Remarks = t.Remarks ?? "—",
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
                FormattedTotalAmount = string.Format(IndianCulture, "₹{0:N0}", totalAmount)
            }
        };

        return Ok(result);
    }

    /// <summary>
    /// Get workspace summary metric cards (Total Records, Rows on Page, Matching Filters, Total Expense).
    /// </summary>
    [HttpGet("summary")]
    [ProducesResponseType(typeof(ExpenseSummaryMetricsDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<ExpenseSummaryMetricsDto>> GetSummary()
    {
        var scope = GetScope();
        var baseQuery = ApplyBaseScope(_context.ExpenseTransactions.AsNoTracking(), scope);
        var count = await baseQuery.CountAsync();
        var totalAmount = await baseQuery.SumAsync(t => (decimal?)t.Amount) ?? 0m;

        return Ok(new ExpenseSummaryMetricsDto
        {
            TotalRecords = count,
            RowsOnPage = count,
            MatchingFilters = count,
            TotalAmount = totalAmount,
            FormattedTotalAmount = string.Format(IndianCulture, "₹{0:N0}", totalAmount)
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
        bool isPendingOrCancelled = normalizedStatus.Equals("Pending", StringComparison.OrdinalIgnoreCase)
            || normalizedStatus.Equals("Cancelled", StringComparison.OrdinalIgnoreCase);
        bool isPartial = normalizedStatus.Equals("Partially Paid", StringComparison.OrdinalIgnoreCase)
            || normalizedStatus.Equals("Partial", StringComparison.OrdinalIgnoreCase);

        decimal paymentAmount;
        if (isPendingOrCancelled)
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
            // Paid (or equivalent settled status)
            if (amountPaid.HasValue)
            {
                if (amountPaid.Value < 0m || amountPaid.Value > roundedAmount)
                {
                    return (false, "Amount paid must be between 0 and total expense amount.", 0m, 0m);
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

        var transactionDate = request.ExpenseDate ?? DateTime.UtcNow;
        var normalizedStatus = string.IsNullOrWhiteSpace(request.Status) ? "Paid" : request.Status.Trim();
        var (isValid, errorMsg, roundedAmount, paymentAmount) = ValidateExpenseBusinessRules(
            transactionDate, request.Amount, request.AmountPaid, normalizedStatus, request.Items);
        if (!isValid)
        {
            return BadRequest(new { message = errorMsg });
        }

        var scope = GetScope();
        var autoGeneratedNo = string.IsNullOrWhiteSpace(request.ExpenseNo);
        var explicitExpenseNo = request.ExpenseNo?.Trim();

        return await EfTransactionHelper.ExecuteWithRetryAsync<ExpenseDetailResponse>(
            _context,
            async _ =>
            {
                // Auto-generate ExpenseNo atomically inside transaction with retry on unique constraint
                string expenseNo;
                if (autoGeneratedNo)
                {
                    expenseNo = await GenerateNextExpenseNoAsync(transactionDate.Year, forUpdate: true);
                }
                else
                {
                    expenseNo = explicitExpenseNo!;
                    var exists = await _context.ExpenseTransactions.AnyAsync(e => e.ExpenseNo.ToLower() == expenseNo.ToLower());
                    if (exists)
                    {
                        return (false, Conflict(new { message = $"An expense record with voucher number '{expenseNo}' already exists." }));
                    }
                }

                // Resolve CategoryId if omitted, or verify it exists if provided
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
                    Farmer = request.Farmer.Trim(),
                    FarmerId = request.FarmerId ?? scope.FarmerId,
                    OwnerUserId = scope.UserId,
                    TenantId = scope.TenantId,
                    Farm = request.Farm.Trim(),
                    Crop = request.Crop.Trim(),
                    CategoryId = categoryId,
                    ExpenseCategory = request.ExpenseCategory.Trim(),
                    Supplier = request.Supplier.Trim(),
                    Description = request.Description.Trim(),
                    Amount = roundedAmount,
                    PaymentMode = string.IsNullOrWhiteSpace(request.PaymentMode) ? "Cash" : request.PaymentMode.Trim(),
                    ReferenceNo = string.IsNullOrWhiteSpace(request.ReferenceNo) ? null : request.ReferenceNo.Trim(),
                    Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim(),
                    Status = normalizedStatus,
                    IsDeleted = false,
                    CreatedAt = DateTime.UtcNow
                };

                // Add line items if provided, or create single item matching description
                if (request.Items != null && request.Items.Count > 0)
                {
                    foreach (var item in request.Items)
                    {
                        var lineTotal = item.TotalAmount > 0 ? item.TotalAmount : Math.Round(item.Quantity * item.UnitPrice, 2, MidpointRounding.AwayFromZero);
                        entity.Items.Add(new ExpenseItem
                        {
                            ItemName = item.ItemName.Trim(),
                            Quantity = item.Quantity,
                            Unit = string.IsNullOrWhiteSpace(item.Unit) ? "unit" : item.Unit.Trim(),
                            UnitPrice = Math.Round(item.UnitPrice, 2, MidpointRounding.AwayFromZero),
                            TotalAmount = Math.Round(lineTotal, 2, MidpointRounding.AwayFromZero),
                            Remarks = item.Remarks,
                            CreatedAt = DateTime.UtcNow
                        });
                    }
                }
                else
                {
                    entity.Items.Add(new ExpenseItem
                    {
                        ItemName = entity.Description,
                        Quantity = 1,
                        Unit = "unit",
                        UnitPrice = entity.Amount,
                        TotalAmount = entity.Amount,
                        Remarks = entity.ExpenseCategory,
                        CreatedAt = DateTime.UtcNow
                    });
                }

                // Add ledger payment entry only when payment was actually settled
                if (paymentAmount > 0m)
                {
                    entity.Payments.Add(new ExpensePayment
                    {
                        PaymentDate = transactionDate,
                        PaymentMode = entity.PaymentMode,
                        Amount = paymentAmount,
                        BankOrCash = entity.PaymentMode.Equals("Cash", StringComparison.OrdinalIgnoreCase) ? "Cash in Hand" : $"{entity.PaymentMode} Account",
                        ReferenceNo = entity.ReferenceNo,
                        Status = "Completed",
                        Remarks = $"Disbursement for {entity.ExpenseNo} - {entity.Description}",
                        CreatedAt = DateTime.UtcNow
                    });
                }

                _context.ExpenseTransactions.Add(entity);
                await _context.SaveChangesAsync();

                // Synchronize with Bank / Cash Account AFTER SaveChangesAsync so duplicate-key retries never double-debit
                if (paymentAmount > 0m && _bankAccountService != null && (request.BankAccountId.HasValue || request.CashAccountId.HasValue))
                {
                    var kind = request.CashAccountId.HasValue ? "Cash" : "Bank";
                    var accountId = request.CashAccountId ?? request.BankAccountId!.Value;
                    var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                        kind,
                        accountId,
                        isWithdrawal: true,
                        new CreateBankTransactionDto
                        {
                            TransactionDate = transactionDate,
                            Amount = paymentAmount,
                            TransactionType = "Expense Disbursement",
                            Category = entity.ExpenseCategory,
                            Mode = entity.PaymentMode,
                            Description = $"Expense {entity.ExpenseNo}: {entity.Description}",
                            LinkedRef = entity.ExpenseNo,
                            IdempotencyKey = $"EXP-CREATE-{entity.Id}",
                            Remarks = entity.Remarks
                        });

                    if (error != null)
                    {
                        return (false, StatusCode(statusCode, new { message = error }));
                    }
                }

                _logger.LogInformation("Created new Expense {ExpenseNo} of amount {Amount} for {Farmer}", entity.ExpenseNo, entity.Amount, entity.Farmer);

                var response = MapToDetailResponse(entity);
                return (true, CreatedAtAction(nameof(GetById), new { id = entity.Id }, response));
            },
            maxAttempts: autoGeneratedNo ? 5 : 1,
            onConflictExhausted: () => Conflict(new { message = "Duplicate expense voucher number conflict. Please retry." }));
    }

    /// <summary>
    /// Update an existing Expense record.
    /// </summary>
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

        var normalizedStatus = string.IsNullOrWhiteSpace(request.Status) ? "Paid" : request.Status.Trim();
        var (isValid, errorMsg, roundedAmount, paymentAmount) = ValidateExpenseBusinessRules(
            request.ExpenseDate, request.Amount, request.AmountPaid, normalizedStatus, request.Items);
        if (!isValid)
        {
            return BadRequest(new { message = errorMsg });
        }

        var scope = GetScope();

        return await EfTransactionHelper.ExecuteAsync<ExpenseDetailResponse>(_context, async () =>
        {
            var entity = await ApplyBaseScope(_context.ExpenseTransactions, scope)
                .Include(e => e.Items)
                .Include(e => e.Payments)
                .FirstOrDefaultAsync(e => e.Id == id);

            if (entity == null)
            {
                return (false, NotFound(new { message = $"Expense record with ID {id} was not found." }));
            }

            // Check uniqueness if expenseNo changed
            if (!entity.ExpenseNo.Equals(request.ExpenseNo.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                var duplicate = await _context.ExpenseTransactions.AnyAsync(e => e.Id != id && e.ExpenseNo.ToLower() == request.ExpenseNo.Trim().ToLower());
                if (duplicate)
                {
                    return (false, Conflict(new { message = $"Voucher number '{request.ExpenseNo}' is already used by another record." }));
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

            var previousPaid = Math.Round(entity.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);

            entity.ExpenseNo = request.ExpenseNo.Trim();
            entity.ExpenseDate = request.ExpenseDate;
            entity.Farmer = request.Farmer.Trim();
            if (request.FarmerId.HasValue) entity.FarmerId = request.FarmerId;
            entity.Farm = request.Farm.Trim();
            entity.Crop = request.Crop.Trim();
            entity.ExpenseCategory = request.ExpenseCategory.Trim();
            entity.CategoryId = categoryId;
            entity.Supplier = request.Supplier.Trim();
            entity.Description = request.Description.Trim();
            entity.Amount = roundedAmount;
            entity.PaymentMode = request.PaymentMode.Trim();
            entity.ReferenceNo = string.IsNullOrWhiteSpace(request.ReferenceNo) ? null : request.ReferenceNo.Trim();
            entity.Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim();
            entity.Status = normalizedStatus;
            entity.UpdatedAt = DateTime.UtcNow;

            // Update line items
            if (request.Items != null && request.Items.Count > 0)
            {
                _context.ExpenseItems.RemoveRange(entity.Items);
                foreach (var item in request.Items)
                {
                    var lineTotal = item.TotalAmount > 0 ? item.TotalAmount : Math.Round(item.Quantity * item.UnitPrice, 2, MidpointRounding.AwayFromZero);
                    entity.Items.Add(new ExpenseItem
                    {
                        ItemName = item.ItemName.Trim(),
                        Quantity = item.Quantity,
                        Unit = string.IsNullOrWhiteSpace(item.Unit) ? "unit" : item.Unit.Trim(),
                        UnitPrice = Math.Round(item.UnitPrice, 2, MidpointRounding.AwayFromZero),
                        TotalAmount = Math.Round(lineTotal, 2, MidpointRounding.AwayFromZero),
                        Remarks = item.Remarks,
                        CreatedAt = DateTime.UtcNow
                    });
                }
            }
            else if (entity.Items.Count == 1)
            {
                var defaultItem = entity.Items.First();
                defaultItem.ItemName = entity.Description;
                defaultItem.Quantity = 1m;
                defaultItem.Unit = string.IsNullOrWhiteSpace(defaultItem.Unit) ? "unit" : defaultItem.Unit;
                defaultItem.UnitPrice = entity.Amount;
                defaultItem.TotalAmount = entity.Amount;
                defaultItem.Remarks = entity.ExpenseCategory;
            }

            // Synchronize ledger payment entry with status and amount
            var existingPayment = entity.Payments.OrderBy(p => p.Id).FirstOrDefault();
            if (paymentAmount > 0m)
            {
                if (existingPayment != null)
                {
                    existingPayment.PaymentDate = entity.ExpenseDate;
                    existingPayment.PaymentMode = entity.PaymentMode;
                    existingPayment.Amount = paymentAmount;
                    existingPayment.BankOrCash = entity.PaymentMode.Equals("Cash", StringComparison.OrdinalIgnoreCase) ? "Cash in Hand" : $"{entity.PaymentMode} Account";
                    existingPayment.ReferenceNo = entity.ReferenceNo;
                    existingPayment.Status = "Completed";
                    existingPayment.Remarks = $"Disbursement for {entity.ExpenseNo} - {entity.Description}";
                }
                else
                {
                    entity.Payments.Add(new ExpensePayment
                    {
                        PaymentDate = entity.ExpenseDate,
                        PaymentMode = entity.PaymentMode,
                        Amount = paymentAmount,
                        BankOrCash = entity.PaymentMode.Equals("Cash", StringComparison.OrdinalIgnoreCase) ? "Cash in Hand" : $"{entity.PaymentMode} Account",
                        ReferenceNo = entity.ReferenceNo,
                        Status = "Completed",
                        Remarks = $"Disbursement for {entity.ExpenseNo} - {entity.Description}",
                        CreatedAt = DateTime.UtcNow
                    });
                }
            }
            else if (entity.Payments.Count > 0)
            {
                _context.ExpensePayments.RemoveRange(entity.Payments);
            }

            await _context.SaveChangesAsync();

            // Sync balance delta with linked Bank/Cash account after expense persistence succeeds
            var paymentDelta = Math.Round(paymentAmount - previousPaid, 2, MidpointRounding.AwayFromZero);
            if (paymentDelta != 0m && _bankAccountService != null && (request.BankAccountId.HasValue || request.CashAccountId.HasValue))
            {
                var kind = request.CashAccountId.HasValue ? "Cash" : "Bank";
                var accountId = request.CashAccountId ?? request.BankAccountId!.Value;
                var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                    kind,
                    accountId,
                    isWithdrawal: paymentDelta > 0m,
                    new CreateBankTransactionDto
                    {
                        TransactionDate = entity.ExpenseDate,
                        Amount = Math.Abs(paymentDelta),
                        TransactionType = paymentDelta > 0m ? "Expense Disbursement Adjustment" : "Expense Refund Adjustment",
                        Category = entity.ExpenseCategory,
                        Mode = entity.PaymentMode,
                        Description = $"Adjustment for Expense {entity.ExpenseNo}",
                        LinkedRef = entity.ExpenseNo
                    });

                if (error != null)
                {
                    return (false, StatusCode(statusCode, new { message = error }));
                }
            }

            return (true, Ok(MapToDetailResponse(entity)));
        });
    }

    /// <summary>
    /// Soft-delete (cancel &amp; archive) an Expense record while preserving financial audit history.
    /// </summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> Delete(int id)
    {
        var scope = GetScope();

        return await EfTransactionHelper.ExecuteActionResultAsync(_context, async () =>
        {
            var entity = await ApplyBaseScope(_context.ExpenseTransactions, scope)
                .Include(e => e.Items)
                .Include(e => e.Payments)
                .FirstOrDefaultAsync(e => e.Id == id);
            if (entity == null)
            {
                return (false, NotFound(new { message = $"Expense record with ID {id} was not found." }));
            }

            entity.IsDeleted = true;
            entity.DeletedAt = DateTime.UtcNow;
            entity.Status = "Cancelled";
            entity.UpdatedAt = DateTime.UtcNow;

            foreach (var p in entity.Payments)
            {
                p.Status = "Cancelled";
            }

            await _context.SaveChangesAsync();

            return (true, Ok(new { message = $"Expense record '{entity.ExpenseNo}' archived (soft-deleted) successfully.", deletedId = id }));
        });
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
            var paid = Math.Min(item.Amount, Math.Max(0m, Math.Round(item.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero)));
            var pending = Math.Max(0m, Math.Round(item.Amount - paid, 2, MidpointRounding.AwayFromZero));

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
        var paid = Math.Min(entity.Amount, Math.Max(0m, Math.Round(entity.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero)));
        var pending = Math.Max(0m, Math.Round(entity.Amount - paid, 2, MidpointRounding.AwayFromZero));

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
            ExpenseCategory = entity.ExpenseCategory,
            Supplier = entity.Supplier,
            Description = entity.Description,
            Amount = entity.Amount,
            AmountPaid = paid,
            PendingAmount = pending,
            FormattedAmount = string.Format(IndianCulture, "₹{0:N0}", entity.Amount),
            PaymentMode = entity.PaymentMode,
            ReferenceNo = entity.ReferenceNo ?? "—",
            Remarks = entity.Remarks ?? "—",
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

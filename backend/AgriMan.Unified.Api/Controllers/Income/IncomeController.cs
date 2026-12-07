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
    public class IncomeController : ControllerBase
    {
        private readonly FarmDbContext _context;
        private readonly IBankAccountService? _bankAccountService;

        public IncomeController(FarmDbContext context, IBankAccountService? bankAccountService = null)
        {
            _context = context;
            _bankAccountService = bankAccountService;
        }

        private static readonly HashSet<string> AllowedStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Pending",
            "Overdue",
            "Partially Paid",
            "Partial",
            "Paid",
            "Completed",
            "Received",
            "Cancelled"
        };

        private static readonly HashSet<string> AllowedCategoryStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Active",
            "Inactive"
        };

        private static string Clamp(string? value, int maxLength)
        {
            if (string.IsNullOrEmpty(value)) return string.Empty;
            var trimmed = value.Trim();
            return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
        }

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

        private IQueryable<IncomeTransaction> ApplyIncomeScope(IQueryable<IncomeTransaction> query, FinanceCallerScope scope)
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

        private async Task<IncomeTransaction?> LoadIncomeForUpdateAsync(long id)
        {
            IncomeTransaction? tx;
            if (_context.Database.IsRelational())
            {
                var rows = await _context.IncomeTransactions
                    .FromSqlInterpolated($"SELECT * FROM `income_transactions` WHERE `Id` = {id} FOR UPDATE")
                    .ToListAsync();
                tx = rows.FirstOrDefault();
                if (tx != null)
                {
                    await _context.Entry(tx).Collection(t => t.Items).LoadAsync();
                    await _context.Entry(tx).Collection(t => t.Payments).LoadAsync();
                }
            }
            else
            {
                tx = await _context.IncomeTransactions
                    .Include(t => t.Items)
                    .Include(t => t.Payments)
                    .FirstOrDefaultAsync(t => t.Id == id);
            }

            return tx != null && !tx.IsDeleted ? tx : null;
        }

        // GET: api/income/categories
        [HttpGet("categories")]
        public async Task<IActionResult> GetCategories()
        {
            var list = await _context.IncomeCategories
                .AsNoTracking()
                .Select(c => new
                {
                    c.Id,
                    Code = string.IsNullOrEmpty(c.Code) ? $"INC-CAT-{c.Id:D3}" : c.Code,
                    c.Name,
                    Source = c.Source ?? "Farm operations",
                    c.Description,
                    Status = string.IsNullOrEmpty(c.Status) ? (c.IsActive ? "Active" : "Inactive") : c.Status,
                    c.IsActive
                })
                .ToListAsync();

            return Ok(list);
        }

        // GET: api/income/categories/{id}
        [HttpGet("categories/{id}")]
        public async Task<IActionResult> GetCategory(int id)
        {
            var c = await _context.IncomeCategories.FindAsync(id);
            if (c == null) return NotFound();

            return Ok(new
            {
                c.Id,
                Code = string.IsNullOrEmpty(c.Code) ? $"INC-CAT-{c.Id:D3}" : c.Code,
                c.Name,
                Source = c.Source ?? "Farm operations",
                c.Description,
                Status = string.IsNullOrEmpty(c.Status) ? (c.IsActive ? "Active" : "Inactive") : c.Status,
                c.IsActive
            });
        }

        private async Task<string> GenerateNextCategoryCodeAsync(bool forUpdate = false)
        {
            List<string> existingCodes;
            if (forUpdate && _context.Database.IsRelational())
            {
                existingCodes = await _context.Database
                    .SqlQuery<string>($"SELECT COALESCE(`Code`, '') AS `Value` FROM `income_categories` FOR UPDATE")
                    .ToListAsync();
            }
            else
            {
                existingCodes = await _context.IncomeCategories
                    .AsNoTracking()
                    .Select(c => c.Code)
                    .ToListAsync();
            }

            int maxNum = 0;
            foreach (var code in existingCodes)
            {
                if (string.IsNullOrWhiteSpace(code)) continue;
                var idx = code.LastIndexOf('-');
                var tail = idx >= 0 ? code[(idx + 1)..] : code;
                if (int.TryParse(tail, out int parsed) && parsed > maxNum)
                    maxNum = parsed;
            }

            var maxId = (await _context.IncomeCategories.MaxAsync(c => (int?)c.Id)) ?? 0;
            var nextNum = Math.Max(maxNum, maxId) + 1;
            return $"INC-CAT-{nextNum:D3}";
        }

        // POST: api/income/categories
        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPost("categories")]
        public async Task<IActionResult> CreateCategory([FromBody] IncomeCategory category)
        {
            if (string.IsNullOrWhiteSpace(category.Name))
                return BadRequest(new { message = "Category name is required." });

            var trimmedName = category.Name.Trim();
            var autoGenerateCode = string.IsNullOrWhiteSpace(category.Code);

            return await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var exists = await _context.IncomeCategories.AnyAsync(c => c.Name.ToLower() == trimmedName.ToLower());
                    if (exists)
                        return (false, Conflict(new { message = $"Income category '{trimmedName}' already exists." }));

                    var code = autoGenerateCode
                        ? await GenerateNextCategoryCodeAsync(forUpdate: true)
                        : category.Code!.Trim().ToUpperInvariant();

                    var dupCode = await _context.IncomeCategories.AnyAsync(c => c.Code != null && c.Code.ToLower() == code.ToLower());
                    if (dupCode)
                    {
                        if (autoGenerateCode)
                            throw new DbUpdateException("Duplicate entry for generated income category code.");
                        return (false, Conflict(new { message = $"Income category code '{code}' already exists." }));
                    }

                    var entity = new IncomeCategory
                    {
                        Name = trimmedName,
                        Code = code,
                        Source = category.Source,
                        Description = category.Description,
                        IsActive = category.IsActive,
                        Status = string.IsNullOrWhiteSpace(category.Status)
                            ? (category.IsActive ? "Active" : "Inactive")
                            : category.Status.Trim(),
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.IncomeCategories.Add(entity);
                    await _context.SaveChangesAsync();

                    return (true, CreatedAtAction(nameof(GetCategory), new { id = entity.Id }, entity));
                },
                maxAttempts: autoGenerateCode ? 5 : 1,
                onConflictExhausted: () => Conflict(new { message = $"Income category '{trimmedName}' or code already exists." }));
        }

        // PUT: api/income/categories/{id}
        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPut("categories/{id}")]
        public async Task<IActionResult> UpdateCategory(int id, [FromBody] IncomeCategory updated)
        {
            var category = await _context.IncomeCategories.FindAsync(id);
            if (category == null) return NotFound();

            if (string.IsNullOrWhiteSpace(updated.Name))
                return BadRequest(new { message = "Category name is required." });

            var trimmedName = updated.Name.Trim();
            var duplicate = await _context.IncomeCategories.AnyAsync(c => c.Id != id && c.Name.ToLower() == trimmedName.ToLower());
            if (duplicate)
                return Conflict(new { message = $"Income category '{trimmedName}' already exists." });

            if (!string.IsNullOrWhiteSpace(updated.Code))
            {
                var codeUpper = updated.Code.Trim().ToUpperInvariant();
                var dupCode = await _context.IncomeCategories.AnyAsync(c => c.Id != id && c.Code != null && c.Code.ToLower() == codeUpper.ToLower());
                if (dupCode)
                    return Conflict(new { message = $"Income category code '{codeUpper}' already exists." });
                category.Code = codeUpper;
            }

            if (!string.IsNullOrWhiteSpace(updated.Status) && !AllowedCategoryStatuses.Contains(updated.Status.Trim()))
                return BadRequest(new { message = $"Invalid category status '{updated.Status}'. Allowed values: Active, Inactive." });

            category.Name = trimmedName;
            category.Source = updated.Source?.Trim();
            category.Description = updated.Description?.Trim();

            // Respect explicit IsActive = false when status wasn't explicitly changed to Inactive
            if (!updated.IsActive && (string.IsNullOrWhiteSpace(updated.Status) || string.Equals(updated.Status.Trim(), "Active", StringComparison.OrdinalIgnoreCase)))
            {
                category.IsActive = false;
                category.Status = "Inactive";
            }
            else
            {
                category.Status = string.IsNullOrWhiteSpace(updated.Status) ? (updated.IsActive ? "Active" : "Inactive") : updated.Status.Trim();
                category.IsActive = string.Equals(category.Status, "Active", StringComparison.OrdinalIgnoreCase);
            }

            await _context.SaveChangesAsync();
            return Ok(category);
        }

        // DELETE: api/income/categories/{id}
        [Authorize(Roles = "Administrator,Admin,Manager")]
        [HttpDelete("categories/{id}")]
        public async Task<IActionResult> DeleteCategory(int id)
        {
            var category = await _context.IncomeCategories.FindAsync(id);
            if (category == null) return NotFound();

            var inUseActive = await _context.IncomeTransactions.AnyAsync(t => t.CategoryId == id && !t.IsDeleted);
            if (inUseActive)
                return BadRequest(new { message = "Cannot delete category while active income transactions reference it." });

            // Check soft-deleted references too because FK uses ON DELETE RESTRICT
            var hasArchivedRefs = await _context.IncomeTransactions.AnyAsync(t => t.CategoryId == id && t.IsDeleted);
            if (hasArchivedRefs)
            {
                category.IsActive = false;
                category.Status = "Inactive";
                await _context.SaveChangesAsync();
                return Conflict(new { message = "Category is referenced by archived income history and has been deactivated instead of hard-deleted." });
            }

            _context.IncomeCategories.Remove(category);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        // GET: api/income (Screen – Income List)
        [HttpGet]
        public async Task<ActionResult<IEnumerable<IncomeListDto>>> GetIncomes(
            [FromQuery] string? search,
            [FromQuery] int? categoryId,
            [FromQuery] DateTime? fromDate,
            [FromQuery] DateTime? toDate,
            [FromQuery] string? status = null,
            [FromQuery] int? page = null,
            [FromQuery] int? pageSize = null)
        {
            var scope = GetScope();
            var query = ApplyIncomeScope(_context.IncomeTransactions.AsNoTracking(), scope)
                .Include(t => t.Category)
                .Include(t => t.Farmer)
                .Include(t => t.Payments)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                query = query.Where(t => t.IncomeNo.Contains(term) ||
                                         (t.Farmer != null && t.Farmer.FarmerName.Contains(term)) ||
                                         t.Buyer.Contains(term) ||
                                         t.Farm.Contains(term));
            }

            if (categoryId.HasValue)
            {
                query = query.Where(t => t.CategoryId == categoryId.Value);
            }

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var st = status.Trim().ToLower();
                query = query.Where(t => t.Status.ToLower() == st);
            }

            if (fromDate.HasValue)
            {
                query = query.Where(t => t.IncomeDate >= fromDate.Value.Date);
            }

            if (toDate.HasValue)
            {
                var inclusiveEnd = toDate.Value.TimeOfDay == TimeSpan.Zero
                    ? toDate.Value.Date.AddDays(1).AddTicks(-1)
                    : toDate.Value;
                query = query.Where(t => t.IncomeDate <= inclusiveEnd);
            }

            query = query
                .OrderByDescending(t => t.IncomeDate)
                .ThenByDescending(t => t.Id);

            if (page.HasValue || pageSize.HasValue)
            {
                var safePage = page.GetValueOrDefault(1) > 0 ? page.GetValueOrDefault(1) : 1;
                var safeSize = Math.Clamp(pageSize.GetValueOrDefault(50), 1, 500);
                query = query.Skip((safePage - 1) * safeSize).Take(safeSize);
            }

            var rawList = await query.ToListAsync();

            var list = rawList.Select(t =>
            {
                var isCancelled = string.Equals(t.Status, "Cancelled", StringComparison.OrdinalIgnoreCase);
                var received = isCancelled ? 0m : Math.Min(t.NetAmount, Math.Max(0m, Math.Round(t.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero)));
                var pending = isCancelled ? 0m : Math.Max(0m, Math.Round(t.NetAmount - received, 2, MidpointRounding.AwayFromZero));

                return new IncomeListDto
                {
                    Id = t.Id,
                    Date = t.IncomeDate,
                    IncomeNo = t.IncomeNo,
                    Farmer = t.Farmer != null ? t.Farmer.FarmerName : string.Empty,
                    Farm = t.Farm,
                    Crop = t.Crop,
                    IncomeType = t.Category != null ? t.Category.Name : string.Empty,
                    Buyer = t.Buyer,
                    Amount = t.NetAmount,
                    AmountReceived = received,
                    PendingAmount = pending,
                    PaymentMode = t.Payments.Select(p => p.PaymentMode).FirstOrDefault() ?? string.Empty,
                    Status = t.Status,
                    Remarks = t.Remarks
                };
            }).ToList();

            return Ok(list);
        }

        // GET: api/income/{id}
        [HttpGet("{id:long}")]
        public async Task<ActionResult<IncomeDetailDto>> GetIncomeById(long id)
        {
            var scope = GetScope();
            var tx = await ApplyIncomeScope(_context.IncomeTransactions.AsNoTracking(), scope)
                .Include(t => t.Category)
                .Include(t => t.Farmer)
                .Include(t => t.Items)
                .Include(t => t.Payments)
                .FirstOrDefaultAsync(t => t.Id == id);

            if (tx == null)
            {
                return NotFound(new { message = $"Income transaction with ID {id} was not found." });
            }

            var item = tx.Items.FirstOrDefault();
            var payment = tx.Payments.FirstOrDefault();
            var isCancelled = string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase);
            var received = isCancelled ? 0m : Math.Min(tx.NetAmount, Math.Max(0m, Math.Round(tx.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero)));
            var pending = isCancelled ? 0m : Math.Max(0m, Math.Round(tx.NetAmount - received, 2, MidpointRounding.AwayFromZero));

            var detail = new IncomeDetailDto
            {
                Id = tx.Id,
                IncomeNo = tx.IncomeNo,
                IncomeDate = tx.IncomeDate,
                CategoryId = tx.CategoryId,
                IncomeType = tx.Category?.Name ?? string.Empty,
                FarmerId = tx.FarmerId,
                Farmer = tx.Farmer != null ? tx.Farmer.FarmerName : string.Empty,
                Farm = tx.Farm,
                Crop = tx.Crop,
                Buyer = tx.Buyer,
                Quantity = item?.Quantity ?? 0,
                Unit = item?.Unit ?? string.Empty,
                Rate = item?.Rate ?? 0,
                GrossAmount = tx.GrossAmount,
                Discount = tx.Discount,
                OtherCharges = tx.OtherCharges,
                NetAmount = tx.NetAmount,
                AmountReceived = received,
                PendingAmount = pending,
                PaymentMode = payment?.PaymentMode ?? string.Empty,
                BankAccountId = tx.BankAccountId,
                CashAccountId = tx.CashAccountId,
                BankOrCash = payment?.BankOrCash,
                ReferenceNumber = payment?.ReferenceNumber,
                Status = tx.Status,
                Remarks = tx.Remarks
            };

            return Ok(detail);
        }

        private static (bool IsValid, string? ErrorMessage, decimal Quantity, decimal Rate, decimal Discount, decimal OtherCharges, decimal Gross, decimal Net, decimal PaymentAmount) ValidateIncomeInput(CreateIncomeTransactionDto dto)
        {
            if (dto.IncomeDate == default || dto.IncomeDate < new DateTime(1990, 1, 1) || dto.IncomeDate > DateTime.UtcNow.AddYears(1))
                return (false, "Income date is invalid or out of acceptable range.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            if (dto.CategoryId <= 0)
                return (false, "A valid income category is required.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            if (string.IsNullOrWhiteSpace(dto.Farm))
                return (false, "Farm is required.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            if (string.IsNullOrWhiteSpace(dto.Buyer))
                return (false, "Buyer is required.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            if (string.IsNullOrWhiteSpace(dto.Unit))
                return (false, "Unit is required.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            var accErr = ValidateLinkedAccountPair(dto.BankAccountId, dto.CashAccountId);
            if (accErr != null)
                return (false, accErr, 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            if (dto.Quantity <= 0)
                return (false, "Quantity must be greater than zero.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            if (dto.Rate < 0 || dto.Discount < 0 || dto.OtherCharges < 0)
                return (false, "Rate, discount, and other charges cannot be negative.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            // Round components BEFORE computing gross/net so stored columns always satisfy Gross - Discount + OtherCharges == Net
            decimal qty = Math.Round(dto.Quantity, 2, MidpointRounding.AwayFromZero);
            decimal rate = Math.Round(dto.Rate, 2, MidpointRounding.AwayFromZero);
            decimal discount = Math.Round(dto.Discount, 2, MidpointRounding.AwayFromZero);
            decimal otherCharges = Math.Round(dto.OtherCharges, 2, MidpointRounding.AwayFromZero);

            decimal gross = Math.Round(qty * rate, 2, MidpointRounding.AwayFromZero);
            if (discount > gross + otherCharges)
                return (false, "Discount cannot exceed gross amount plus other charges.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            decimal net = Math.Round(gross - discount + otherCharges, 2, MidpointRounding.AwayFromZero);
            if (net <= 0)
                return (false, "Net income amount must be greater than zero.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            var status = (dto.Status ?? "Completed").Trim();
            if (!AllowedStatuses.Contains(status))
                return (false, $"Invalid income status '{status}'. Allowed values: Pending, Overdue, Partially Paid, Completed, Paid, Received, Cancelled.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            if (dto.AmountReceived.HasValue && dto.AmountReceived.Value < 0m)
                return (false, "Amount received cannot be negative.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);

            bool isUnpaidStatus = status.Equals("Pending", StringComparison.OrdinalIgnoreCase)
                || status.Equals("Overdue", StringComparison.OrdinalIgnoreCase)
                || status.Equals("Cancelled", StringComparison.OrdinalIgnoreCase);
            bool isPartial = status.Equals("Partially Paid", StringComparison.OrdinalIgnoreCase)
                || status.Equals("Partial", StringComparison.OrdinalIgnoreCase);

            decimal paymentAmount;
            if (isUnpaidStatus)
            {
                if (dto.AmountReceived.HasValue && dto.AmountReceived.Value > 0m)
                    return (false, $"Status '{status}' cannot have AmountReceived greater than zero.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);
                paymentAmount = 0m;
            }
            else if (isPartial)
            {
                if (!dto.AmountReceived.HasValue || dto.AmountReceived.Value <= 0m || dto.AmountReceived.Value >= net)
                    return (false, "Partially Paid income requires AmountReceived strictly greater than 0 and less than the net income amount.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);
                paymentAmount = Math.Round(dto.AmountReceived.Value, 2, MidpointRounding.AwayFromZero);
            }
            else
            {
                // Completed / Paid / Received
                if (dto.AmountReceived.HasValue)
                {
                    if (dto.AmountReceived.Value > net)
                        return (false, "Amount received cannot exceed the net income amount.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);
                    var roundedReceived = Math.Round(dto.AmountReceived.Value, 2, MidpointRounding.AwayFromZero);
                    if (roundedReceived < net)
                        return (false, "Completed/Received income must have AmountReceived equal to the net income amount. Use 'Partially Paid' or 'Pending' instead.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);
                    paymentAmount = roundedReceived;
                }
                else
                {
                    paymentAmount = net;
                }
            }

            return (true, null, qty, rate, discount, otherCharges, gross, net, paymentAmount);
        }

        private async Task<string> GenerateNextIncomeNoAsync(bool forUpdate = false)
        {
            string datePrefix = $"INC-{DateTime.UtcNow:yyyyMMdd}-";
            List<string> existingNos;

            if (forUpdate && _context.Database.IsRelational())
            {
                var likePattern = $"{datePrefix}%";
                existingNos = await _context.Database
                    .SqlQuery<string>($"SELECT `IncomeNo` AS `Value` FROM `income_transactions` WHERE `IncomeNo` LIKE {likePattern} FOR UPDATE")
                    .ToListAsync();
            }
            else
            {
                existingNos = await _context.IncomeTransactions
                    .AsNoTracking()
                    .Where(t => t.IncomeNo.StartsWith(datePrefix))
                    .Select(t => t.IncomeNo)
                    .ToListAsync();
            }

            int maxSeq = 0;
            foreach (var no in existingNos)
            {
                var suffix = no.Substring(datePrefix.Length);
                if (int.TryParse(suffix, out int seq) && seq > maxSeq)
                    maxSeq = seq;
            }

            return $"{datePrefix}{(maxSeq + 1):D4}";
        }

        // POST: api/income (Add Income)
        [Authorize(Roles = "Administrator,Admin,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<IActionResult> CreateIncome([FromBody] CreateIncomeTransactionDto dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var (isValid, errorMessage, qty, rate, discount, otherCharges, gross, net, paymentAmount) = ValidateIncomeInput(dto);
            if (!isValid)
                return BadRequest(new { message = errorMessage });

            var categoryExists = await _context.IncomeCategories.AnyAsync(c => c.Id == dto.CategoryId);
            if (!categoryExists)
                return BadRequest(new { message = $"Income category ID {dto.CategoryId} does not exist." });

            var scope = GetScope();
            var resolvedFarmerId = scope.RequiresOwnerFilter ? scope.FarmerId : (dto.FarmerId ?? scope.FarmerId);
            if (resolvedFarmerId.HasValue)
            {
                var farmerExists = await _context.Farmers.AnyAsync(f => f.Id == resolvedFarmerId.Value);
                if (!farmerExists)
                    return BadRequest(new { message = $"Farmer ID {resolvedFarmerId.Value} does not exist." });
            }

            return await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    string incomeNo = await GenerateNextIncomeNoAsync(forUpdate: true);
                    string normalizedStatus = string.IsNullOrWhiteSpace(dto.Status) ? "Completed" : dto.Status.Trim();

                    var tx = new IncomeTransaction
                    {
                        IncomeNo = incomeNo,
                        IncomeDate = dto.IncomeDate,
                        CategoryId = dto.CategoryId,
                        FarmerId = resolvedFarmerId,
                        BankAccountId = dto.BankAccountId,
                        CashAccountId = dto.CashAccountId,
                        OwnerUserId = scope.UserId,
                        TenantId = scope.TenantId,
                        Farm = Clamp(dto.Farm, 150),
                        Crop = string.IsNullOrWhiteSpace(dto.Crop) ? null : Clamp(dto.Crop, 100),
                        Buyer = Clamp(dto.Buyer, 150),
                        GrossAmount = gross,
                        Discount = discount,
                        OtherCharges = otherCharges,
                        NetAmount = net,
                        Status = Clamp(normalizedStatus, 30),
                        Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : Clamp(dto.Remarks, 500),
                        IsDeleted = false,
                        RowVersion = 1,
                        CreatedAt = DateTime.UtcNow,
                        Items = new List<IncomeTransactionItem>
                        {
                            new()
                            {
                                ItemName = string.IsNullOrWhiteSpace(dto.Crop) ? "Income Item" : Clamp(dto.Crop, 150),
                                Quantity = qty,
                                Unit = Clamp(dto.Unit, 30),
                                Rate = rate,
                                TotalAmount = gross
                            }
                        },
                        Payments = paymentAmount > 0m
                            ? new List<IncomePayment>
                            {
                                new()
                                {
                                    Amount = paymentAmount,
                                    PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 50),
                                    BankOrCash = string.IsNullOrWhiteSpace(dto.BankOrCash) ? null : Clamp(dto.BankOrCash, 100),
                                    ReferenceNumber = string.IsNullOrWhiteSpace(dto.ReferenceNumber) ? null : Clamp(dto.ReferenceNumber, 100),
                                    PaymentDate = dto.IncomeDate
                                }
                            }
                            : new List<IncomePayment>()
                    };

                    _context.IncomeTransactions.Add(tx);
                    await _context.SaveChangesAsync();

                    // Sync credit with linked Bank / Cash account inside the SAME FarmDbContext ambient transaction
                    if (paymentAmount > 0m && _bankAccountService != null && (tx.BankAccountId.HasValue || tx.CashAccountId.HasValue))
                    {
                        var kind = tx.CashAccountId.HasValue ? "Cash" : "Bank";
                        var accountId = tx.CashAccountId ?? tx.BankAccountId!.Value;
                        var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                            kind,
                            accountId,
                            isWithdrawal: false,
                            new CreateBankTransactionDto
                            {
                                TransactionDate = dto.IncomeDate,
                                Amount = paymentAmount,
                                TransactionType = "Income Collection",
                                Category = "Farm Income",
                                Mode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 60),
                                Description = Clamp($"Income {incomeNo} from {tx.Buyer}", 300),
                                LinkedRef = incomeNo,
                                IdempotencyKey = Clamp($"INC-CREATE-{incomeNo}", 120),
                                Remarks = tx.Remarks
                            });

                        if (error != null)
                        {
                            return (false, StatusCode(statusCode, new { message = error }));
                        }
                    }

                    return (true, CreatedAtAction(nameof(GetIncomeById), new { id = tx.Id }, new { id = tx.Id, incomeNo = tx.IncomeNo }));
                },
                maxAttempts: 5,
                onConflictExhausted: () => Conflict(new { message = "Concurrent income voucher number conflict. Please retry." }));
        }

        // PUT: api/income/{id}
        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPut("{id:long}")]
        public async Task<IActionResult> UpdateIncome(long id, [FromBody] CreateIncomeTransactionDto dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var (isValid, errorMessage, qty, rate, discount, otherCharges, gross, net, paymentAmount) = ValidateIncomeInput(dto);
            if (!isValid)
                return BadRequest(new { message = errorMessage });

            var categoryExists = await _context.IncomeCategories.AnyAsync(c => c.Id == dto.CategoryId);
            if (!categoryExists)
                return BadRequest(new { message = $"Income category ID {dto.CategoryId} does not exist." });

            var scope = GetScope();
            if (!scope.RequiresOwnerFilter && dto.FarmerId.HasValue)
            {
                var farmerExists = await _context.Farmers.AnyAsync(f => f.Id == dto.FarmerId.Value);
                if (!farmerExists)
                    return BadRequest(new { message = $"Farmer ID {dto.FarmerId.Value} does not exist." });
            }

            return await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var tx = await LoadIncomeForUpdateAsync(id);
                    if (tx == null || !scope.CanAccessRecord(tx.OwnerUserId, tx.FarmerId, tx.TenantId))
                        return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));

                    var previousReceived = string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                        ? 0m
                        : Math.Round(tx.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);
                    var previousBankAccountId = tx.BankAccountId;
                    var previousCashAccountId = tx.CashAccountId;

                    int? newBankAccountId;
                    int? newCashAccountId;
                    if (dto.BankAccountId.HasValue || dto.CashAccountId.HasValue)
                    {
                        newBankAccountId = dto.BankAccountId;
                        newCashAccountId = dto.CashAccountId;
                    }
                    else
                    {
                        newBankAccountId = tx.BankAccountId;
                        newCashAccountId = tx.CashAccountId;
                    }

                    tx.IncomeDate = dto.IncomeDate;
                    tx.CategoryId = dto.CategoryId;
                    // Preserve existing FarmerId when omitted in DTO; block cross-farmer overwrite for non-privileged callers
                    if (!scope.RequiresOwnerFilter && dto.FarmerId.HasValue)
                        tx.FarmerId = dto.FarmerId;
                    tx.BankAccountId = newBankAccountId;
                    tx.CashAccountId = newCashAccountId;
                    tx.Farm = Clamp(dto.Farm, 150);
                    tx.Crop = string.IsNullOrWhiteSpace(dto.Crop) ? null : Clamp(dto.Crop, 100);
                    tx.Buyer = Clamp(dto.Buyer, 150);
                    tx.GrossAmount = gross;
                    tx.Discount = discount;
                    tx.OtherCharges = otherCharges;
                    tx.NetAmount = net;
                    tx.Status = Clamp(string.IsNullOrWhiteSpace(dto.Status) ? "Completed" : dto.Status.Trim(), 30);
                    tx.Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : Clamp(dto.Remarks, 500);
                    tx.RowVersion++;

                    // Update associated item
                    var item = tx.Items.FirstOrDefault();
                    if (item != null)
                    {
                        item.ItemName = string.IsNullOrWhiteSpace(dto.Crop) ? "Income Item" : Clamp(dto.Crop, 150);
                        item.Quantity = qty;
                        item.Unit = Clamp(dto.Unit, 30);
                        item.Rate = rate;
                        item.TotalAmount = gross;
                    }
                    else
                    {
                        tx.Items.Add(new IncomeTransactionItem
                        {
                            ItemName = string.IsNullOrWhiteSpace(dto.Crop) ? "Income Item" : Clamp(dto.Crop, 150),
                            Quantity = qty,
                            Unit = Clamp(dto.Unit, 30),
                            Rate = rate,
                            TotalAmount = gross
                        });
                    }

                    // Synchronize associated payments cleanly (remove stale extra partial payment rows)
                    if (paymentAmount > 0m)
                    {
                        var orderedPayments = tx.Payments.OrderBy(p => p.Id).ToList();
                        var primaryPayment = orderedPayments.FirstOrDefault();
                        if (orderedPayments.Count > 1)
                        {
                            var extras = orderedPayments.Skip(1).ToList();
                            _context.IncomePayments.RemoveRange(extras);
                            foreach (var extra in extras) tx.Payments.Remove(extra);
                        }

                        if (primaryPayment != null)
                        {
                            primaryPayment.Amount = paymentAmount;
                            primaryPayment.PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 50);
                            primaryPayment.BankOrCash = string.IsNullOrWhiteSpace(dto.BankOrCash) ? null : Clamp(dto.BankOrCash, 100);
                            primaryPayment.ReferenceNumber = string.IsNullOrWhiteSpace(dto.ReferenceNumber) ? null : Clamp(dto.ReferenceNumber, 100);
                            primaryPayment.PaymentDate = dto.IncomeDate;
                        }
                        else
                        {
                            tx.Payments.Add(new IncomePayment
                            {
                                Amount = paymentAmount,
                                PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 50),
                                BankOrCash = string.IsNullOrWhiteSpace(dto.BankOrCash) ? null : Clamp(dto.BankOrCash, 100),
                                ReferenceNumber = string.IsNullOrWhiteSpace(dto.ReferenceNumber) ? null : Clamp(dto.ReferenceNumber, 100),
                                PaymentDate = dto.IncomeDate
                            });
                        }
                    }
                    else if (tx.Payments.Count > 0)
                    {
                        _context.IncomePayments.RemoveRange(tx.Payments);
                    }

                    await _context.SaveChangesAsync();

                    // Sync balance delta or account switch atomically in the SAME FarmDbContext transaction
                    if (_bankAccountService != null)
                    {
                        var oldKind = previousCashAccountId.HasValue ? "Cash" : (previousBankAccountId.HasValue ? "Bank" : null);
                        var oldAccId = previousCashAccountId ?? previousBankAccountId;
                        var newKind = newCashAccountId.HasValue ? "Cash" : (newBankAccountId.HasValue ? "Bank" : null);
                        var newAccId = newCashAccountId ?? newBankAccountId;

                        bool accountChanged = !string.Equals(oldKind, newKind, StringComparison.OrdinalIgnoreCase) || oldAccId != newAccId;

                        if (accountChanged)
                        {
                            if (oldKind != null && oldAccId.HasValue && previousReceived > 0m)
                            {
                                var (_, _, revCode, revErr) = await _bankAccountService.RecordMovementAsync(
                                    oldKind,
                                    oldAccId.Value,
                                    isWithdrawal: true,
                                    new CreateBankTransactionDto
                                    {
                                        TransactionDate = dto.IncomeDate,
                                        Amount = previousReceived,
                                        TransactionType = "Income Reversal",
                                        Category = "Farm Income",
                                        Mode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 60),
                                        Description = Clamp($"Reversal for Income {tx.IncomeNo} (account changed)", 300),
                                        LinkedRef = tx.IncomeNo,
                                        IdempotencyKey = Clamp($"INC-UPD-REV-{tx.IncomeNo}-V{tx.RowVersion}", 120)
                                    });
                                if (revErr != null)
                                    return (false, StatusCode(revCode, new { message = revErr }));
                            }

                            if (newKind != null && newAccId.HasValue && paymentAmount > 0m)
                            {
                                var (_, _, addCode, addErr) = await _bankAccountService.RecordMovementAsync(
                                    newKind,
                                    newAccId.Value,
                                    isWithdrawal: false,
                                    new CreateBankTransactionDto
                                    {
                                        TransactionDate = dto.IncomeDate,
                                        Amount = paymentAmount,
                                        TransactionType = "Income Collection",
                                        Category = "Farm Income",
                                        Mode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 60),
                                        Description = Clamp($"Income {tx.IncomeNo} from {tx.Buyer}", 300),
                                        LinkedRef = tx.IncomeNo,
                                        IdempotencyKey = Clamp($"INC-UPD-NEW-{tx.IncomeNo}-V{tx.RowVersion}", 120)
                                    });
                                if (addErr != null)
                                    return (false, StatusCode(addCode, new { message = addErr }));
                            }
                        }
                        else if (newKind != null && newAccId.HasValue)
                        {
                            var delta = Math.Round(paymentAmount - previousReceived, 2, MidpointRounding.AwayFromZero);
                            if (delta != 0m)
                            {
                                var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                                    newKind,
                                    newAccId.Value,
                                    isWithdrawal: delta < 0m,
                                    new CreateBankTransactionDto
                                    {
                                        TransactionDate = dto.IncomeDate,
                                        Amount = Math.Abs(delta),
                                        TransactionType = delta > 0m ? "Income Collection Adjustment" : "Income Reversal Adjustment",
                                        Category = "Farm Income",
                                        Mode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 60),
                                        Description = Clamp($"Adjustment for Income {tx.IncomeNo}", 300),
                                        LinkedRef = tx.IncomeNo,
                                        IdempotencyKey = Clamp($"INC-UPD-{tx.IncomeNo}-V{tx.RowVersion}", 120)
                                    });

                                if (error != null)
                                    return (false, StatusCode(statusCode, new { message = error }));
                            }
                        }
                    }

                    return (true, NoContent());
                },
                maxAttempts: 5);
        }

        // DELETE: api/income/{id} (Soft-delete & reverse any linked Bank/Cash collection atomically)
        [Authorize(Roles = "Administrator,Admin,Manager")]
        [HttpDelete("{id:long}")]
        public async Task<IActionResult> DeleteIncome(long id)
        {
            var scope = GetScope();

            return await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var tx = await LoadIncomeForUpdateAsync(id);
                    if (tx == null || !scope.CanAccessRecord(tx.OwnerUserId, tx.FarmerId, tx.TenantId))
                    {
                        return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));
                    }

                    var amountToReverse = string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                        ? 0m
                        : Math.Round(tx.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);

                    tx.IsDeleted = true;
                    tx.DeletedAt = DateTime.UtcNow;
                    tx.Status = "Cancelled";
                    tx.RowVersion++;

                    if (tx.Payments.Count > 0)
                    {
                        _context.IncomePayments.RemoveRange(tx.Payments);
                    }

                    await _context.SaveChangesAsync();

                    if (amountToReverse > 0m && _bankAccountService != null && (tx.BankAccountId.HasValue || tx.CashAccountId.HasValue))
                    {
                        var kind = tx.CashAccountId.HasValue ? "Cash" : "Bank";
                        var accountId = tx.CashAccountId ?? tx.BankAccountId!.Value;
                        var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                            kind,
                            accountId,
                            isWithdrawal: true,
                            new CreateBankTransactionDto
                            {
                                TransactionDate = DateTime.UtcNow,
                                Amount = amountToReverse,
                                TransactionType = "Income Reversal",
                                Category = "Farm Income",
                                Mode = "Reversal",
                                Description = Clamp($"Reversal for archived Income {tx.IncomeNo}", 300),
                                LinkedRef = tx.IncomeNo,
                                IdempotencyKey = Clamp($"INC-DEL-{tx.IncomeNo}-V{tx.RowVersion}", 120)
                            });

                        if (error != null)
                        {
                            return (false, StatusCode(statusCode, new { message = error }));
                        }
                    }

                    return (true, NoContent());
                },
                maxAttempts: 5);
        }
    }
}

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

            category.Name = trimmedName;
            category.Code = string.IsNullOrWhiteSpace(updated.Code) ? category.Code : updated.Code.Trim();
            category.Source = updated.Source;
            category.Description = updated.Description;
            category.Status = string.IsNullOrWhiteSpace(updated.Status) ? "Active" : updated.Status;
            category.IsActive = string.Equals(category.Status, "Active", StringComparison.OrdinalIgnoreCase);

            await _context.SaveChangesAsync();
            return Ok(category);
        }

        // DELETE: api/income/categories/{id}
        [HttpDelete("categories/{id}")]
        public async Task<IActionResult> DeleteCategory(int id)
        {
            var category = await _context.IncomeCategories.FindAsync(id);
            if (category == null) return NotFound();

            var inUse = await _context.IncomeTransactions.AnyAsync(t => t.CategoryId == id && !t.IsDeleted);
            if (inUse)
                return BadRequest(new { message = "Cannot delete category while income transactions reference it." });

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
            [FromQuery] DateTime? toDate)
        {
            var scope = GetScope();
            var query = ApplyIncomeScope(_context.IncomeTransactions.AsNoTracking(), scope)
                .Include(t => t.Category)
                .Include(t => t.Farmer)
                .Include(t => t.Payments)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                query = query.Where(t => t.IncomeNo.Contains(search) ||
                                         (t.Farmer != null && t.Farmer.FarmerName.Contains(search)) ||
                                         t.Buyer.Contains(search) ||
                                         t.Farm.Contains(search));
            }

            if (categoryId.HasValue)
            {
                query = query.Where(t => t.CategoryId == categoryId.Value);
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

            var rawList = await query
                .OrderByDescending(t => t.IncomeDate)
                .ThenByDescending(t => t.Id)
                .ToListAsync();

            var list = rawList.Select(t =>
            {
                var received = Math.Min(t.NetAmount, Math.Max(0m, Math.Round(t.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero)));
                var pending = Math.Max(0m, Math.Round(t.NetAmount - received, 2, MidpointRounding.AwayFromZero));

                return new IncomeListDto
                {
                    Id = t.Id,
                    Date = t.IncomeDate,
                    IncomeNo = t.IncomeNo,
                    Farmer = t.Farmer != null ? t.Farmer.FarmerName : "N/A",
                    Farm = t.Farm,
                    Crop = t.Crop,
                    IncomeType = t.Category != null ? t.Category.Name : "N/A",
                    Buyer = t.Buyer,
                    Amount = t.NetAmount,
                    AmountReceived = received,
                    PendingAmount = pending,
                    PaymentMode = t.Payments.Select(p => p.PaymentMode).FirstOrDefault() ?? "Unpaid",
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
            var received = Math.Min(tx.NetAmount, Math.Max(0m, Math.Round(tx.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero)));
            var pending = Math.Max(0m, Math.Round(tx.NetAmount - received, 2, MidpointRounding.AwayFromZero));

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
                BankOrCash = payment?.BankOrCash,
                ReferenceNumber = payment?.ReferenceNumber,
                Status = tx.Status,
                Remarks = tx.Remarks
            };

            return Ok(detail);
        }

        private static (bool IsValid, string? ErrorMessage, decimal Gross, decimal Net, decimal PaymentAmount) ValidateIncomeInput(CreateIncomeTransactionDto dto)
        {
            if (dto.IncomeDate == default || dto.IncomeDate < new DateTime(1990, 1, 1) || dto.IncomeDate > DateTime.UtcNow.AddYears(1))
                return (false, "Income date is invalid or out of acceptable range.", 0m, 0m, 0m);

            if (dto.CategoryId <= 0)
                return (false, "A valid income category is required.", 0m, 0m, 0m);

            if (dto.Quantity <= 0)
                return (false, "Quantity must be greater than zero.", 0m, 0m, 0m);

            if (dto.Rate < 0 || dto.Discount < 0 || dto.OtherCharges < 0)
                return (false, "Rate, discount, and other charges cannot be negative.", 0m, 0m, 0m);

            decimal gross = Math.Round(dto.Quantity * dto.Rate, 2, MidpointRounding.AwayFromZero);
            if (dto.Discount > gross + dto.OtherCharges)
                return (false, "Discount cannot exceed gross amount plus other charges.", 0m, 0m, 0m);

            decimal net = Math.Round(gross - dto.Discount + dto.OtherCharges, 2, MidpointRounding.AwayFromZero);
            if (net <= 0)
                return (false, "Net income amount must be greater than zero.", 0m, 0m, 0m);

            var status = (dto.Status ?? "Completed").Trim();
            bool isPendingOrCancelled = status.Equals("Pending", StringComparison.OrdinalIgnoreCase)
                || status.Equals("Cancelled", StringComparison.OrdinalIgnoreCase);
            bool isPartial = status.Equals("Partially Paid", StringComparison.OrdinalIgnoreCase)
                || status.Equals("Partial", StringComparison.OrdinalIgnoreCase);

            decimal paymentAmount;
            if (isPendingOrCancelled)
            {
                if (dto.AmountReceived.HasValue && dto.AmountReceived.Value > 0m)
                    return (false, $"Status '{status}' cannot have AmountReceived greater than zero.", 0m, 0m, 0m);
                paymentAmount = 0m;
            }
            else if (isPartial)
            {
                if (!dto.AmountReceived.HasValue || dto.AmountReceived.Value <= 0m || dto.AmountReceived.Value >= net)
                    return (false, "Partially Paid income requires AmountReceived strictly greater than 0 and less than the net income amount.", 0m, 0m, 0m);
                paymentAmount = Math.Round(dto.AmountReceived.Value, 2, MidpointRounding.AwayFromZero);
            }
            else
            {
                // Completed / Paid / Received
                if (dto.AmountReceived.HasValue)
                {
                    if (dto.AmountReceived.Value < 0m || dto.AmountReceived.Value > net)
                        return (false, "Amount received must be between 0 and the net income amount.", 0m, 0m, 0m);
                    var roundedReceived = Math.Round(dto.AmountReceived.Value, 2, MidpointRounding.AwayFromZero);
                    if (roundedReceived < net)
                        return (false, "Completed/Received income must have AmountReceived equal to the net income amount. Use 'Partially Paid' or 'Pending' instead.", 0m, 0m, 0m);
                    paymentAmount = roundedReceived;
                }
                else
                {
                    paymentAmount = net;
                }
            }

            return (true, null, gross, net, paymentAmount);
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
        [HttpPost]
        public async Task<IActionResult> CreateIncome([FromBody] CreateIncomeTransactionDto dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var (isValid, errorMessage, gross, net, paymentAmount) = ValidateIncomeInput(dto);
            if (!isValid)
                return BadRequest(new { message = errorMessage });

            var categoryExists = await _context.IncomeCategories.AnyAsync(c => c.Id == dto.CategoryId);
            if (!categoryExists)
                return BadRequest(new { message = $"Income category ID {dto.CategoryId} does not exist." });

            if (dto.FarmerId.HasValue)
            {
                var farmerExists = await _context.Farmers.AnyAsync(f => f.Id == dto.FarmerId.Value);
                if (!farmerExists)
                    return BadRequest(new { message = $"Farmer ID {dto.FarmerId.Value} does not exist." });
            }

            var scope = GetScope();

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
                        FarmerId = dto.FarmerId ?? scope.FarmerId,
                        OwnerUserId = scope.UserId,
                        TenantId = scope.TenantId,
                        Farm = dto.Farm,
                        Crop = dto.Crop,
                        Buyer = dto.Buyer,
                        GrossAmount = gross,
                        Discount = Math.Round(dto.Discount, 2, MidpointRounding.AwayFromZero),
                        OtherCharges = Math.Round(dto.OtherCharges, 2, MidpointRounding.AwayFromZero),
                        NetAmount = net,
                        Status = normalizedStatus,
                        Remarks = dto.Remarks,
                        IsDeleted = false,
                        CreatedAt = DateTime.UtcNow,
                        Items = new List<IncomeTransactionItem>
                        {
                            new()
                            {
                                ItemName = string.IsNullOrWhiteSpace(dto.Crop) ? "Income Item" : dto.Crop!,
                                Quantity = dto.Quantity,
                                Unit = dto.Unit,
                                Rate = Math.Round(dto.Rate, 2, MidpointRounding.AwayFromZero),
                                TotalAmount = gross
                            }
                        },
                        Payments = paymentAmount > 0m
                            ? new List<IncomePayment>
                            {
                                new()
                                {
                                    Amount = paymentAmount,
                                    PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : dto.PaymentMode,
                                    BankOrCash = dto.BankOrCash,
                                    ReferenceNumber = dto.ReferenceNumber,
                                    PaymentDate = dto.IncomeDate
                                }
                            }
                            : new List<IncomePayment>()
                    };

                    _context.IncomeTransactions.Add(tx);
                    await _context.SaveChangesAsync();

                    // Sync credit with linked Bank / Cash account AFTER SaveChangesAsync (runs in the same FarmDbContext ambient transaction)
                    if (paymentAmount > 0m && _bankAccountService != null && (dto.BankAccountId.HasValue || dto.CashAccountId.HasValue))
                    {
                        var kind = dto.CashAccountId.HasValue ? "Cash" : "Bank";
                        var accountId = dto.CashAccountId ?? dto.BankAccountId!.Value;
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
                                Mode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : dto.PaymentMode,
                                Description = $"Income {incomeNo} from {dto.Buyer}",
                                LinkedRef = incomeNo,
                                IdempotencyKey = $"INC-CREATE-{tx.Id}",
                                Remarks = dto.Remarks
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
        [HttpPut("{id:long}")]
        public async Task<IActionResult> UpdateIncome(long id, [FromBody] CreateIncomeTransactionDto dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var (isValid, errorMessage, gross, net, paymentAmount) = ValidateIncomeInput(dto);
            if (!isValid)
                return BadRequest(new { message = errorMessage });

            var categoryExists = await _context.IncomeCategories.AnyAsync(c => c.Id == dto.CategoryId);
            if (!categoryExists)
                return BadRequest(new { message = $"Income category ID {dto.CategoryId} does not exist." });

            if (dto.FarmerId.HasValue)
            {
                var farmerExists = await _context.Farmers.AnyAsync(f => f.Id == dto.FarmerId.Value);
                if (!farmerExists)
                    return BadRequest(new { message = $"Farmer ID {dto.FarmerId.Value} does not exist." });
            }

            var scope = GetScope();

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var tx = await ApplyIncomeScope(_context.IncomeTransactions, scope)
                    .Include(t => t.Items)
                    .Include(t => t.Payments)
                    .FirstOrDefaultAsync(t => t.Id == id);

                if (tx == null)
                    return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));

                var previousReceived = Math.Round(tx.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);

                tx.IncomeDate = dto.IncomeDate;
                tx.CategoryId = dto.CategoryId;
                tx.FarmerId = dto.FarmerId;
                tx.Farm = dto.Farm;
                tx.Crop = dto.Crop;
                tx.Buyer = dto.Buyer;
                tx.GrossAmount = gross;
                tx.Discount = Math.Round(dto.Discount, 2, MidpointRounding.AwayFromZero);
                tx.OtherCharges = Math.Round(dto.OtherCharges, 2, MidpointRounding.AwayFromZero);
                tx.NetAmount = net;
                tx.Status = string.IsNullOrWhiteSpace(dto.Status) ? "Completed" : dto.Status.Trim();
                tx.Remarks = dto.Remarks;

                // Update associated item
                var item = tx.Items.FirstOrDefault();
                if (item != null)
                {
                    item.ItemName = string.IsNullOrWhiteSpace(dto.Crop) ? "Income Item" : dto.Crop!;
                    item.Quantity = dto.Quantity;
                    item.Unit = dto.Unit;
                    item.Rate = Math.Round(dto.Rate, 2, MidpointRounding.AwayFromZero);
                    item.TotalAmount = gross;
                }
                else
                {
                    tx.Items.Add(new IncomeTransactionItem
                    {
                        ItemName = string.IsNullOrWhiteSpace(dto.Crop) ? "Income Item" : dto.Crop!,
                        Quantity = dto.Quantity,
                        Unit = dto.Unit,
                        Rate = Math.Round(dto.Rate, 2, MidpointRounding.AwayFromZero),
                        TotalAmount = gross
                    });
                }

                // Synchronize associated payment with status & payment amount
                var payment = tx.Payments.FirstOrDefault();
                if (paymentAmount > 0m)
                {
                    if (payment != null)
                    {
                        payment.Amount = paymentAmount;
                        payment.PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : dto.PaymentMode;
                        payment.BankOrCash = dto.BankOrCash;
                        payment.ReferenceNumber = dto.ReferenceNumber;
                        payment.PaymentDate = dto.IncomeDate;
                    }
                    else
                    {
                        tx.Payments.Add(new IncomePayment
                        {
                            Amount = paymentAmount,
                            PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : dto.PaymentMode,
                            BankOrCash = dto.BankOrCash,
                            ReferenceNumber = dto.ReferenceNumber,
                            PaymentDate = dto.IncomeDate
                        });
                    }
                }
                else if (tx.Payments.Count > 0)
                {
                    _context.IncomePayments.RemoveRange(tx.Payments);
                }

                await _context.SaveChangesAsync();

                // Sync balance delta with linked Bank/Cash account inside the same FarmDbContext ambient transaction
                var delta = Math.Round(paymentAmount - previousReceived, 2, MidpointRounding.AwayFromZero);
                if (delta != 0m && _bankAccountService != null && (dto.BankAccountId.HasValue || dto.CashAccountId.HasValue))
                {
                    var kind = dto.CashAccountId.HasValue ? "Cash" : "Bank";
                    var accountId = dto.CashAccountId ?? dto.BankAccountId!.Value;
                    var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                        kind,
                        accountId,
                        isWithdrawal: delta < 0m,
                        new CreateBankTransactionDto
                        {
                            TransactionDate = dto.IncomeDate,
                            Amount = Math.Abs(delta),
                            TransactionType = delta > 0m ? "Income Collection Adjustment" : "Income Reversal Adjustment",
                            Category = "Farm Income",
                            Mode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : dto.PaymentMode,
                            Description = $"Adjustment for Income {tx.IncomeNo}",
                            LinkedRef = tx.IncomeNo
                        });

                    if (error != null)
                    {
                        return (false, StatusCode(statusCode, new { message = error }));
                    }
                }

                return (true, NoContent());
            });
        }

        // DELETE: api/income/{id} (Soft-delete to preserve financial audit history)
        [HttpDelete("{id:long}")]
        public async Task<IActionResult> DeleteIncome(long id)
        {
            var scope = GetScope();

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var tx = await ApplyIncomeScope(_context.IncomeTransactions, scope)
                    .Include(t => t.Items)
                    .Include(t => t.Payments)
                    .FirstOrDefaultAsync(t => t.Id == id);
                if (tx == null)
                {
                    return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));
                }

                tx.IsDeleted = true;
                tx.DeletedAt = DateTime.UtcNow;
                tx.Status = "Cancelled";

                await _context.SaveChangesAsync();

                return (true, NoContent());
            });
        }
    }
}

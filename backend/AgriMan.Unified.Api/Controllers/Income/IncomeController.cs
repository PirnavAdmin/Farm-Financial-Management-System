using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;

namespace FarmManagementApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class IncomeController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public IncomeController(FarmDbContext context)
        {
            _context = context;
        }

        // GET: api/income/categories
        [HttpGet("categories")]
        public async Task<IActionResult> GetCategories()
        {
            var list = await _context.IncomeCategories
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

        // POST: api/income/categories
        [HttpPost("categories")]
        public async Task<IActionResult> CreateCategory([FromBody] IncomeCategory category)
        {
            if (string.IsNullOrWhiteSpace(category.Name))
                return BadRequest(new { message = "Category name is required." });

            var trimmedName = category.Name.Trim();
            var exists = await _context.IncomeCategories.AnyAsync(c => c.Name.ToLower() == trimmedName.ToLower());
            if (exists)
                return Conflict(new { message = $"Income category '{trimmedName}' already exists." });

            category.Name = trimmedName;
            if (string.IsNullOrWhiteSpace(category.Code))
            {
                var nextNum = (await _context.IncomeCategories.MaxAsync(c => (int?)c.Id) ?? 0) + 1;
                category.Code = $"INC-CAT-{nextNum:D3}";
            }
            if (string.IsNullOrWhiteSpace(category.Status))
            {
                category.Status = category.IsActive ? "Active" : "Inactive";
            }
            category.CreatedAt = DateTime.UtcNow;
            _context.IncomeCategories.Add(category);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetCategory), new { id = category.Id }, category);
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

            var inUse = await _context.IncomeTransactions.AnyAsync(t => t.CategoryId == id);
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
            var query = _context.IncomeTransactions
                .Include(t => t.Category)
                .Include(t => t.Farmer)
                .Include(t => t.Payments)
                .AsNoTracking()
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

            var list = await query
                .OrderByDescending(t => t.IncomeDate)
                .Select(t => new IncomeListDto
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
                    PaymentMode = t.Payments.Select(p => p.PaymentMode).FirstOrDefault() ?? "Unpaid",
                    Status = t.Status
                })
                .ToListAsync();

            return Ok(list);
        }

        // GET: api/income/{id}
        [HttpGet("{id:long}")]
        public async Task<ActionResult<IncomeDetailDto>> GetIncomeById(long id)
        {
            var tx = await _context.IncomeTransactions
                .Include(t => t.Category)
                .Include(t => t.Farmer)
                .Include(t => t.Items)
                .Include(t => t.Payments)
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Id == id);

            if (tx == null)
            {
                return NotFound(new { message = $"Income transaction with ID {id} was not found." });
            }

            var item = tx.Items.FirstOrDefault();
            var payment = tx.Payments.FirstOrDefault();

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

            decimal paymentAmount = 0m;
            if (!isPendingOrCancelled)
            {
                if (dto.AmountReceived.HasValue)
                {
                    if (dto.AmountReceived.Value < 0 || dto.AmountReceived.Value > net)
                        return (false, "Amount received must be between 0 and the net income amount.", 0m, 0m, 0m);
                    paymentAmount = Math.Round(dto.AmountReceived.Value, 2, MidpointRounding.AwayFromZero);
                }
                else if (status.Equals("Partially Paid", StringComparison.OrdinalIgnoreCase) || status.Equals("Partial", StringComparison.OrdinalIgnoreCase))
                {
                    paymentAmount = 0m;
                }
                else
                {
                    paymentAmount = net;
                }
            }

            return (true, null, gross, net, paymentAmount);
        }

        private async Task<string> GenerateNextIncomeNoAsync()
        {
            string datePrefix = $"INC-{DateTime.UtcNow:yyyyMMdd}-";
            var existingNos = await _context.IncomeTransactions
                .AsNoTracking()
                .Where(t => t.IncomeNo.StartsWith(datePrefix))
                .Select(t => t.IncomeNo)
                .ToListAsync();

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

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                string incomeNo = await GenerateNextIncomeNoAsync();
                string normalizedStatus = string.IsNullOrWhiteSpace(dto.Status) ? "Completed" : dto.Status.Trim();

                var tx = new IncomeTransaction
                {
                    IncomeNo = incomeNo,
                    IncomeDate = dto.IncomeDate,
                    CategoryId = dto.CategoryId,
                    FarmerId = dto.FarmerId,
                    Farm = dto.Farm,
                    Crop = dto.Crop,
                    Buyer = dto.Buyer,
                    GrossAmount = gross,
                    Discount = Math.Round(dto.Discount, 2, MidpointRounding.AwayFromZero),
                    OtherCharges = Math.Round(dto.OtherCharges, 2, MidpointRounding.AwayFromZero),
                    NetAmount = net,
                    Status = normalizedStatus,
                    Remarks = dto.Remarks,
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

                return (true, CreatedAtAction(nameof(GetIncomeById), new { id = tx.Id }, new { id = tx.Id, incomeNo = tx.IncomeNo }));
            });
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

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var tx = await _context.IncomeTransactions
                    .Include(t => t.Items)
                    .Include(t => t.Payments)
                    .FirstOrDefaultAsync(t => t.Id == id);

                if (tx == null)
                    return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));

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
                return (true, NoContent());
            });
        }

        // DELETE: api/income/{id}
        [HttpDelete("{id:long}")]
        public async Task<IActionResult> DeleteIncome(long id)
        {
            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var tx = await _context.IncomeTransactions
                    .Include(t => t.Items)
                    .Include(t => t.Payments)
                    .FirstOrDefaultAsync(t => t.Id == id);
                if (tx == null)
                {
                    return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));
                }

                _context.IncomeTransactions.Remove(tx);
                await _context.SaveChangesAsync();

                return (true, NoContent());
            });
        }
    }
}
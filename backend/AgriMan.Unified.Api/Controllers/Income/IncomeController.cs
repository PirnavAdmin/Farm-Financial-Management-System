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
    public class IncomeController : ControllerBase
    {
        private readonly FarmDbContext _context;
        private readonly IBankAccountService? _bankAccountService;
        private readonly IAuditService? _auditService;

        public IncomeController(
            FarmDbContext context,
            IBankAccountService? bankAccountService = null,
            IAuditService? auditService = null)
        {
            _context = context;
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

        private static bool IsFinanceReceiptLinked(IncomePayment p) =>
            !string.IsNullOrWhiteSpace(p.ReferenceNumber) &&
            p.ReferenceNumber.StartsWith("REC-", StringComparison.OrdinalIgnoreCase);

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

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        private IQueryable<IncomeTransaction> ApplyIncomeScope(IQueryable<IncomeTransaction> query, FinanceCallerScope scope)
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

        private static IQueryable<IncomeCategory> ApplyCategoryReadScope(IQueryable<IncomeCategory> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                return query.Where(c => c.TenantId == null || c.TenantId == tid);
            }
            return query.Where(c => c.TenantId == null);
        }

        // GET: api/income/categories
        [HttpGet("categories")]
        public async Task<IActionResult> GetCategories([FromQuery] bool? activeOnly = null)
        {
            var scope = GetScope();
            var query = ApplyCategoryReadScope(_context.IncomeCategories.AsNoTracking(), scope);
            if (activeOnly == true)
            {
                query = query.Where(c => c.IsActive);
            }

            var tenantId = scope.TenantId;
            var list = await query
                .OrderBy(c => c.Name)
                .Select(c => new
                {
                    c.Id,
                    Code = string.IsNullOrEmpty(c.Code) ? $"INC-CAT-{c.Id:D3}" : c.Code,
                    c.Name,
                    Source = c.Source ?? "Farm operations",
                    c.Description,
                    Status = string.IsNullOrEmpty(c.Status) ? (c.IsActive ? "Active" : "Inactive") : c.Status,
                    c.IsActive,
                    TransactionCount = !scope.IsAuthenticated
                        ? c.Transactions.Count(t => !t.IsDeleted)
                        : (tenantId != null
                            ? c.Transactions.Count(t => !t.IsDeleted && t.TenantId == tenantId)
                            : c.Transactions.Count(t => !t.IsDeleted && t.TenantId == null))
                })
                .ToListAsync();

            return Ok(list);
        }

        // GET: api/income/categories/{id}
        [HttpGet("categories/{id}")]
        public async Task<IActionResult> GetCategory(int id)
        {
            var scope = GetScope();
            var c = await ApplyCategoryReadScope(_context.IncomeCategories.AsNoTracking(), scope).FirstOrDefaultAsync(x => x.Id == id);
            if (c == null) return NotFound();

            var count = await ApplyIncomeScope(_context.IncomeTransactions.AsNoTracking(), scope).CountAsync(t => t.CategoryId == id);
            return Ok(new
            {
                c.Id,
                Code = string.IsNullOrEmpty(c.Code) ? $"INC-CAT-{c.Id:D3}" : c.Code,
                c.Name,
                Source = c.Source ?? "Farm operations",
                c.Description,
                Status = string.IsNullOrEmpty(c.Status) ? (c.IsActive ? "Active" : "Inactive") : c.Status,
                c.IsActive,
                TransactionCount = count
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
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("categories")]
        public async Task<IActionResult> CreateCategory([FromBody] IncomeCategory category)
        {
            if (string.IsNullOrWhiteSpace(category.Name))
                return BadRequest(new { message = "Category name is required." });

            if (!string.IsNullOrWhiteSpace(category.Status) && !AllowedCategoryStatuses.Contains(category.Status.Trim()))
                return BadRequest(new { message = $"Invalid category status '{category.Status}'. Allowed values: Active, Inactive." });

            var scope = GetScope();
            var trimmedName = Clamp(category.Name, 100);
            var autoGenerateCode = string.IsNullOrWhiteSpace(category.Code);

            IncomeCategory? createdCategory = null;
            var result = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var scopedCats = ApplyCategoryReadScope(_context.IncomeCategories.AsNoTracking(), scope);
                    var exists = await scopedCats.AnyAsync(c => c.Name.ToLower() == trimmedName.ToLower());
                    if (exists)
                        return (false, Conflict(new { message = $"Income category '{trimmedName}' already exists." }));

                    var code = autoGenerateCode
                        ? await GenerateNextCategoryCodeAsync(forUpdate: true)
                        : Clamp(category.Code, 50).ToUpperInvariant();

                    var dupCode = await scopedCats.AnyAsync(c => c.Code != null && c.Code.ToLower() == code.ToLower());
                    if (dupCode)
                    {
                        if (autoGenerateCode)
                            throw new DbUpdateException("Duplicate entry for generated income category code.");
                        return (false, Conflict(new { message = $"Income category code '{code}' already exists." }));
                    }

                    var normalizedStatus = (!category.IsActive && (string.IsNullOrWhiteSpace(category.Status) || string.Equals(category.Status.Trim(), "Active", StringComparison.OrdinalIgnoreCase)))
                        ? "Inactive"
                        : (string.IsNullOrWhiteSpace(category.Status) ? (category.IsActive ? "Active" : "Inactive") : category.Status.Trim());
                    var normalizedIsActive = string.Equals(normalizedStatus, "Active", StringComparison.OrdinalIgnoreCase);

                    var entity = new IncomeCategory
                    {
                        Name = trimmedName,
                        Code = code,
                        Source = string.IsNullOrWhiteSpace(category.Source) ? null : Clamp(category.Source, 100),
                        Description = string.IsNullOrWhiteSpace(category.Description) ? null : Clamp(category.Description, 500),
                        IsActive = normalizedIsActive,
                        Status = normalizedStatus,
                        OwnerUserId = scope.IsAuthenticated ? scope.UserId : null,
                        TenantId = scope.IsAuthenticated ? scope.TenantId : null,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.IncomeCategories.Add(entity);
                    await _context.SaveChangesAsync();
                    createdCategory = entity;

                    return (true, CreatedAtAction(nameof(GetCategory), new { id = entity.Id }, entity));
                },
                maxAttempts: autoGenerateCode ? 5 : 1,
                onConflictExhausted: () => Conflict(new { message = $"Income category '{trimmedName}' or code already exists." }));

            if (createdCategory != null)
            {
                await WriteAuditAsync("CREATE", "IncomeCategory", createdCategory.Id.ToString(), $"Created income category {createdCategory.Code} ({createdCategory.Name})");
            }

            return result;
        }

        // PUT: api/income/categories/{id}
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("categories/{id}")]
        public async Task<IActionResult> UpdateCategory(int id, [FromBody] IncomeCategory updated)
        {
            var scope = GetScope();
            var category = await _context.IncomeCategories.FindAsync(id);
            if (category == null) return NotFound();
            if (!scope.CanAccessRecord(category.OwnerUserId, null, category.TenantId, forWrite: true))
                return Forbid();

            if (string.IsNullOrWhiteSpace(updated.Name))
                return BadRequest(new { message = "Category name is required." });

            var scopedCats = ApplyCategoryReadScope(_context.IncomeCategories.AsNoTracking(), scope);
            var trimmedName = updated.Name.Trim();
            var duplicate = await scopedCats.AnyAsync(c => c.Id != id && c.Name.ToLower() == trimmedName.ToLower());
            if (duplicate)
                return Conflict(new { message = $"Income category '{trimmedName}' already exists." });

            if (!string.IsNullOrWhiteSpace(updated.Code))
            {
                var codeUpper = updated.Code.Trim().ToUpperInvariant();
                var dupCode = await scopedCats.AnyAsync(c => c.Id != id && c.Code != null && c.Code.ToLower() == codeUpper.ToLower());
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
            await WriteAuditAsync("UPDATE", "IncomeCategory", category.Id.ToString(), $"Updated income category {category.Code} ({category.Name}), Status={category.Status}");
            return Ok(category);
        }

        // DELETE: api/income/categories/{id}
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("categories/{id}")]
        public async Task<IActionResult> DeleteCategory(int id)
        {
            var scope = GetScope();
            var category = await _context.IncomeCategories.FindAsync(id);
            if (category == null) return NotFound();
            var canManageShared = string.IsNullOrWhiteSpace(category.TenantId) && (!scope.IsAuthenticated || scope.IsOrgPrivileged);
            if (!canManageShared && !scope.CanAccessRecord(category.OwnerUserId, null, category.TenantId, forWrite: true))
                return Forbid();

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
                await WriteAuditAsync("DEACTIVATE", "IncomeCategory", id.ToString(), $"Deactivated income category {category.Name} due to archived income history");
                return Conflict(new { message = "Category has archived income history and was deactivated instead of permanently deleted." });
            }

            var deletedName = category.Name;
            _context.IncomeCategories.Remove(category);
            await _context.SaveChangesAsync();
            await WriteAuditAsync("DELETE", "IncomeCategory", id.ToString(), $"Deleted income category {deletedName}");
            return NoContent();
        }

        private IQueryable<IncomeTransaction> ApplyIncomeQueryFilters(
            IQueryable<IncomeTransaction> query,
            string? search,
            int? categoryId,
            DateTime? fromDate,
            DateTime? toDate,
            string? status,
            string? farm,
            string? crop,
            int? farmerId,
            string? paymentMode)
        {
            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim().ToLower();
                query = query.Where(t => t.IncomeNo.ToLower().Contains(term) ||
                                         (t.Farmer != null && t.Farmer.FarmerName.ToLower().Contains(term)) ||
                                         t.Buyer.ToLower().Contains(term) ||
                                         t.Farm.ToLower().Contains(term) ||
                                         (t.Crop != null && t.Crop.ToLower().Contains(term)) ||
                                         (t.Category != null && t.Category.Name.ToLower().Contains(term)) ||
                                         (t.Remarks != null && t.Remarks.ToLower().Contains(term)) ||
                                         (t.Description != null && t.Description.ToLower().Contains(term)) ||
                                         (t.InvoiceNo != null && t.InvoiceNo.ToLower().Contains(term)));
            }

            if (categoryId.HasValue)
                query = query.Where(t => t.CategoryId == categoryId.Value);

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var st = status.Trim().ToLower();
                query = query.Where(t => t.Status.ToLower() == st);
            }

            if (!string.IsNullOrWhiteSpace(farm) && !farm.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var f = farm.Trim().ToLower();
                query = query.Where(t => t.Farm.ToLower().Contains(f));
            }

            if (!string.IsNullOrWhiteSpace(crop) && !crop.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var c = crop.Trim().ToLower();
                query = query.Where(t => t.Crop != null && t.Crop.ToLower().Contains(c));
            }

            if (farmerId.HasValue && farmerId.Value > 0)
                query = query.Where(t => t.FarmerId == farmerId.Value);

            if (!string.IsNullOrWhiteSpace(paymentMode) && !paymentMode.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var pm = paymentMode.Trim().ToLower();
                query = query.Where(t => t.Payments.Any(p => p.PaymentMode.ToLower() == pm));
            }

            if (fromDate.HasValue)
                query = query.Where(t => t.IncomeDate >= fromDate.Value.Date);

            if (toDate.HasValue)
            {
                var inclusiveEnd = toDate.Value.TimeOfDay == TimeSpan.Zero
                    ? toDate.Value.Date.AddDays(1).AddTicks(-1)
                    : toDate.Value;
                query = query.Where(t => t.IncomeDate <= inclusiveEnd);
            }

            return query;
        }

        // GET: api/income/next-number
        [HttpGet("next-number")]
        public async Task<IActionResult> GetNextIncomeNumber()
        {
            var nextNo = await GenerateNextIncomeNoAsync(forUpdate: false);
            return Ok(new { nextIncomeNo = nextNo });
        }

        // GET: api/income/summary
        [HttpGet("summary")]
        public async Task<ActionResult<IncomeSummaryDto>> GetIncomeSummary(
            [FromQuery] string? search = null,
            [FromQuery] int? categoryId = null,
            [FromQuery] DateTime? fromDate = null,
            [FromQuery] DateTime? toDate = null,
            [FromQuery] string? status = null,
            [FromQuery] string? farm = null,
            [FromQuery] string? crop = null,
            [FromQuery] int? farmerId = null,
            [FromQuery] string? paymentMode = null)
        {
            var scope = GetScope();
            var query = ApplyIncomeScope(_context.IncomeTransactions.AsNoTracking(), scope)
                .Include(t => t.Category)
                .Include(t => t.Farmer)
                .Include(t => t.Payments)
                .AsQueryable();

            query = ApplyIncomeQueryFilters(query, search, categoryId, fromDate, toDate, status, farm, crop, farmerId, paymentMode);
            var rows = await query.ToListAsync();

            var activeRows = rows.Where(t => !string.Equals(t.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)).ToList();
            var cancelledCount = rows.Count - activeRows.Count;

            decimal totalGross = 0m, totalNet = 0m, totalReceived = 0m, totalPending = 0m, overdueAmount = 0m, thisMonthAmount = 0m;
            var now = DateTime.UtcNow;

            foreach (var tx in activeRows)
            {
                var received = Math.Min(tx.NetAmount, Math.Max(0m, Math.Round(tx.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero)));
                var pending = Math.Max(0m, Math.Round(tx.NetAmount - received, 2, MidpointRounding.AwayFromZero));

                totalGross += tx.GrossAmount;
                totalNet += tx.NetAmount;
                totalReceived += received;
                totalPending += pending;

                if (string.Equals(tx.Status, "Overdue", StringComparison.OrdinalIgnoreCase) ||
                    (pending > 0m && tx.DueDate.HasValue && tx.DueDate.Value.Date < now.Date))
                {
                    overdueAmount += pending;
                }

                if (tx.IncomeDate.Year == now.Year && tx.IncomeDate.Month == now.Month)
                {
                    thisMonthAmount += tx.NetAmount;
                }
            }

            return Ok(new IncomeSummaryDto
            {
                TotalRecords = activeRows.Count,
                TotalGrossAmount = Math.Round(totalGross, 2, MidpointRounding.AwayFromZero),
                TotalNetAmount = Math.Round(totalNet, 2, MidpointRounding.AwayFromZero),
                TotalReceived = Math.Round(totalReceived, 2, MidpointRounding.AwayFromZero),
                TotalPending = Math.Round(totalPending, 2, MidpointRounding.AwayFromZero),
                OverdueAmount = Math.Round(overdueAmount, 2, MidpointRounding.AwayFromZero),
                ThisMonthAmount = Math.Round(thisMonthAmount, 2, MidpointRounding.AwayFromZero),
                CancelledCount = cancelledCount
            });
        }

        // GET: api/income/export/csv
        [HttpGet("export/csv")]
        public async Task<IActionResult> ExportIncomeCsv(
            [FromQuery] string? search = null,
            [FromQuery] int? categoryId = null,
            [FromQuery] DateTime? fromDate = null,
            [FromQuery] DateTime? toDate = null,
            [FromQuery] string? status = null,
            [FromQuery] string? farm = null,
            [FromQuery] string? crop = null,
            [FromQuery] int? farmerId = null,
            [FromQuery] string? paymentMode = null)
        {
            var scope = GetScope();
            var query = ApplyIncomeScope(_context.IncomeTransactions.AsNoTracking(), scope)
                .Include(t => t.Category)
                .Include(t => t.Farmer)
                .Include(t => t.Items)
                .Include(t => t.Payments)
                .AsQueryable();

            query = ApplyIncomeQueryFilters(query, search, categoryId, fromDate, toDate, status, farm, crop, farmerId, paymentMode);
            var rows = await query.OrderByDescending(t => t.IncomeDate).ThenByDescending(t => t.Id).ToListAsync();

            var sb = new StringBuilder();
            sb.AppendLine("Income Date,Income No,Farmer,Farm,Crop,Income Type,Buyer,Quantity,Unit,Rate,Gross Amount,Discount,Other Charges,Net Amount,Amount Received,Pending Amount,Payment Mode,Status,Remarks");

            foreach (var tx in rows)
            {
                var item = tx.Items.FirstOrDefault();
                var isCancelled = string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase);
                var received = isCancelled ? 0m : Math.Min(tx.NetAmount, Math.Max(0m, Math.Round(tx.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero)));
                var pending = isCancelled ? 0m : Math.Max(0m, Math.Round(tx.NetAmount - received, 2, MidpointRounding.AwayFromZero));

                sb.AppendLine(string.Join(",",
                    FinanceCsvHelper.EscapeQuoted(tx.IncomeDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
                    FinanceCsvHelper.EscapeQuoted(tx.IncomeNo),
                    FinanceCsvHelper.EscapeQuoted(tx.Farmer?.FarmerName ?? string.Empty),
                    FinanceCsvHelper.EscapeQuoted(tx.Farm),
                    FinanceCsvHelper.EscapeQuoted(tx.Crop ?? string.Empty),
                    FinanceCsvHelper.EscapeQuoted(tx.Category?.Name ?? string.Empty),
                    FinanceCsvHelper.EscapeQuoted(tx.Buyer),
                    (item?.Quantity ?? 0m).ToString("0.00", CultureInfo.InvariantCulture),
                    FinanceCsvHelper.EscapeQuoted(item?.Unit ?? string.Empty),
                    (item?.Rate ?? 0m).ToString("0.00", CultureInfo.InvariantCulture),
                    tx.GrossAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    tx.Discount.ToString("0.00", CultureInfo.InvariantCulture),
                    tx.OtherCharges.ToString("0.00", CultureInfo.InvariantCulture),
                    tx.NetAmount.ToString("0.00", CultureInfo.InvariantCulture),
                    received.ToString("0.00", CultureInfo.InvariantCulture),
                    pending.ToString("0.00", CultureInfo.InvariantCulture),
                    FinanceCsvHelper.EscapeQuoted(tx.Payments.Select(p => p.PaymentMode).FirstOrDefault() ?? string.Empty),
                    FinanceCsvHelper.EscapeQuoted(tx.Status),
                    FinanceCsvHelper.EscapeQuoted(tx.Remarks ?? string.Empty)));
            }

            var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
            return File(bytes, "text/csv", $"income_export_{DateTime.UtcNow:yyyyMMdd_HHmmss}.csv");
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
            [FromQuery] int? pageSize = null,
            [FromQuery] string? farm = null,
            [FromQuery] string? crop = null,
            [FromQuery] int? farmerId = null,
            [FromQuery] string? paymentMode = null)
        {
            var scope = GetScope();
            var query = ApplyIncomeScope(_context.IncomeTransactions.AsNoTracking(), scope)
                .Include(t => t.Category)
                .Include(t => t.Farmer)
                .Include(t => t.Items)
                .Include(t => t.Payments)
                .AsQueryable();

            query = ApplyIncomeQueryFilters(query, search, categoryId, fromDate, toDate, status, farm, crop, farmerId, paymentMode);

            var totalCount = await query.CountAsync();

            query = query
                .OrderByDescending(t => t.IncomeDate)
                .ThenByDescending(t => t.Id);

            if (page.HasValue || pageSize.HasValue)
            {
                var safePage = page.GetValueOrDefault(1) > 0 ? page.GetValueOrDefault(1) : 1;
                var safeSize = Math.Clamp(pageSize.GetValueOrDefault(50), 1, 500);
                query = query.Skip((safePage - 1) * safeSize).Take(safeSize);
                if (Response != null)
                {
                    Response.Headers["X-Total-Count"] = totalCount.ToString(CultureInfo.InvariantCulture);
                    Response.Headers["X-Page"] = safePage.ToString(CultureInfo.InvariantCulture);
                    Response.Headers["X-Page-Size"] = safeSize.ToString(CultureInfo.InvariantCulture);
                }
            }
            else if (Response != null)
            {
                Response.Headers["X-Total-Count"] = totalCount.ToString(CultureInfo.InvariantCulture);
            }

            var rawList = await query.ToListAsync();

            var list = rawList.Select(t =>
            {
                var item = t.Items.FirstOrDefault();
                var payment = t.Payments.FirstOrDefault();
                var isCancelled = string.Equals(t.Status, "Cancelled", StringComparison.OrdinalIgnoreCase);
                var received = isCancelled ? 0m : Math.Min(t.NetAmount, Math.Max(0m, Math.Round(t.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero)));
                var pending = isCancelled ? 0m : Math.Max(0m, Math.Round(t.NetAmount - received, 2, MidpointRounding.AwayFromZero));

                return new IncomeListDto
                {
                    Id = t.Id,
                    Date = t.IncomeDate,
                    IncomeNo = t.IncomeNo,
                    CategoryId = t.CategoryId,
                    FarmerId = t.FarmerId,
                    Farmer = t.Farmer != null ? t.Farmer.FarmerName : string.Empty,
                    Farm = t.Farm,
                    Crop = t.Crop,
                    IncomeType = t.Category != null ? t.Category.Name : string.Empty,
                    Buyer = t.Buyer,
                    Quantity = item?.Quantity ?? 0m,
                    Unit = item?.Unit ?? string.Empty,
                    Rate = item?.Rate ?? 0m,
                    GrossAmount = t.GrossAmount,
                    Discount = t.Discount,
                    OtherCharges = t.OtherCharges,
                    Amount = t.NetAmount,
                    AmountReceived = received,
                    PendingAmount = pending,
                    PaymentMode = payment?.PaymentMode ?? string.Empty,
                    BankAccountId = t.BankAccountId,
                    CashAccountId = t.CashAccountId,
                    BankOrCash = payment?.BankOrCash,
                    ReferenceNumber = payment?.ReferenceNumber,
                    Status = t.Status,
                    Remarks = t.Remarks,
                    Description = t.Description,
                    Season = t.Season,
                    InvoiceNo = t.InvoiceNo,
                    DueDate = t.DueDate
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
                Remarks = tx.Remarks,
                Description = tx.Description,
                IncomeSource = tx.IncomeSource,
                Season = tx.Season,
                FieldParcel = tx.FieldParcel,
                PaymentTerms = tx.PaymentTerms,
                DueDate = tx.DueDate,
                InvoiceNo = tx.InvoiceNo,
                CreatedAt = tx.CreatedAt,
                UpdatedAt = tx.UpdatedAt,
                Items = tx.Items.Select(i => new IncomeItemDto
                {
                    Id = i.Id,
                    ItemName = i.ItemName ?? string.Empty,
                    Quantity = i.Quantity,
                    Unit = i.Unit ?? string.Empty,
                    Rate = i.Rate,
                    TotalAmount = i.TotalAmount
                }).ToList(),
                Payments = tx.Payments.OrderBy(p => p.PaymentDate).ThenBy(p => p.Id).Select(p => new IncomePaymentDto
                {
                    Id = p.Id,
                    Amount = p.Amount,
                    PaymentMode = p.PaymentMode,
                    BankOrCash = p.BankOrCash,
                    ReferenceNumber = p.ReferenceNumber,
                    PaymentDate = p.PaymentDate
                }).ToList()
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
            if (dto.Items != null && dto.Items.Count > 0)
            {
                decimal itemsGross = 0m;
                foreach (var item in dto.Items)
                {
                    if (item.Quantity <= 0m)
                        return (false, "Each income line item must have Quantity greater than zero.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);
                    if (item.Rate < 0m || item.TotalAmount < 0m)
                        return (false, "Income line item rate and total cannot be negative.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);
                    var lineTotal = item.TotalAmount > 0m
                        ? Math.Round(item.TotalAmount, 2, MidpointRounding.AwayFromZero)
                        : Math.Round(item.Quantity * item.Rate, 2, MidpointRounding.AwayFromZero);
                    itemsGross = Math.Round(itemsGross + lineTotal, 2, MidpointRounding.AwayFromZero);
                }
                if (itemsGross <= 0m)
                    return (false, "Total of income line items must be greater than zero.", 0m, 0m, 0m, 0m, 0m, 0m, 0m);
                if (gross > 0m && Math.Abs(itemsGross - gross) > 0.05m)
                    return (false, $"Income line items total (₹{itemsGross:N2}) does not match Gross Amount (₹{gross:N2}).", 0m, 0m, 0m, 0m, 0m, 0m, 0m);
                gross = itemsGross;
            }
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
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<IActionResult> CreateIncome([FromBody] CreateIncomeTransactionDto dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var (isValid, errorMessage, qty, rate, discount, otherCharges, gross, net, paymentAmount) = ValidateIncomeInput(dto);
            if (!isValid)
                return BadRequest(new { message = errorMessage });

            var scope = GetScope();
            var category = await ApplyCategoryReadScope(_context.IncomeCategories.AsNoTracking(), scope)
                .FirstOrDefaultAsync(c => c.Id == dto.CategoryId);
            if (category == null)
                return BadRequest(new { message = $"Income category ID {dto.CategoryId} does not exist." });
            if (!category.IsActive)
                return BadRequest(new { message = $"Income category '{category.Name}' is inactive and cannot be used for new transactions." });

            var resolvedFarmerId = scope.RequiresOwnerFilter ? scope.FarmerId : (dto.FarmerId ?? scope.FarmerId);
            if (resolvedFarmerId.HasValue)
            {
                var farmerExists = await _context.Farmers.AnyAsync(f => f.Id == resolvedFarmerId.Value);
                if (!farmerExists)
                    return BadRequest(new { message = $"Farmer ID {resolvedFarmerId.Value} does not exist." });
            }

            IncomeTransaction? createdTx = null;
            var createResult = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    string incomeNo = await GenerateNextIncomeNoAsync(forUpdate: true);
                    string normalizedStatus = string.IsNullOrWhiteSpace(dto.Status) ? "Completed" : dto.Status.Trim();

                    var itemsList = (dto.Items != null && dto.Items.Count > 0)
                        ? dto.Items.Select(i => new IncomeTransactionItem
                        {
                            ItemName = string.IsNullOrWhiteSpace(i.ItemName) ? (string.IsNullOrWhiteSpace(dto.Crop) ? "Income Item" : Clamp(dto.Crop, 150)) : Clamp(i.ItemName, 150),
                            Quantity = Math.Round(i.Quantity > 0 ? i.Quantity : qty, 2, MidpointRounding.AwayFromZero),
                            Unit = string.IsNullOrWhiteSpace(i.Unit) ? Clamp(dto.Unit, 30) : Clamp(i.Unit, 30),
                            Rate = Math.Round(i.Rate >= 0 ? i.Rate : rate, 2, MidpointRounding.AwayFromZero),
                            TotalAmount = Math.Round(i.TotalAmount > 0 ? i.TotalAmount : (i.Quantity * i.Rate), 2, MidpointRounding.AwayFromZero)
                        }).ToList()
                        : new List<IncomeTransactionItem>
                        {
                            new()
                            {
                                ItemName = string.IsNullOrWhiteSpace(dto.Crop) ? "Income Item" : Clamp(dto.Crop, 150),
                                Quantity = qty,
                                Unit = Clamp(dto.Unit, 30),
                                Rate = rate,
                                TotalAmount = gross
                            }
                        };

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
                        Description = string.IsNullOrWhiteSpace(dto.Description) ? null : Clamp(dto.Description, 500),
                        IncomeSource = string.IsNullOrWhiteSpace(dto.IncomeSource) ? null : Clamp(dto.IncomeSource, 100),
                        Season = string.IsNullOrWhiteSpace(dto.Season) ? null : Clamp(dto.Season, 100),
                        FieldParcel = string.IsNullOrWhiteSpace(dto.FieldParcel) ? null : Clamp(dto.FieldParcel, 100),
                        PaymentTerms = string.IsNullOrWhiteSpace(dto.PaymentTerms) ? null : Clamp(dto.PaymentTerms, 50),
                        DueDate = dto.DueDate,
                        InvoiceNo = string.IsNullOrWhiteSpace(dto.InvoiceNo) ? null : Clamp(dto.InvoiceNo, 100),
                        IsDeleted = false,
                        RowVersion = 1,
                        CreatedAt = DateTime.UtcNow,
                        Items = itemsList,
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

                    createdTx = tx;
                    return (true, CreatedAtAction(nameof(GetIncomeById), new { id = tx.Id }, new { id = tx.Id, incomeNo = tx.IncomeNo }));
                },
                maxAttempts: 5,
                onConflictExhausted: () => Conflict(new { message = "Concurrent income voucher number conflict. Please retry." }));

            if (createdTx != null)
            {
                await WriteAuditAsync("CREATE", "IncomeTransaction", createdTx.Id.ToString(), $"Created income {createdTx.IncomeNo} net ₹{createdTx.NetAmount:N2} ({createdTx.Status})");
            }

            return createResult;
        }

        // PUT: api/income/{id}
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id:long}")]
        public async Task<IActionResult> UpdateIncome(long id, [FromBody] CreateIncomeTransactionDto dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var (isValid, errorMessage, qty, rate, discount, otherCharges, gross, net, paymentAmount) = ValidateIncomeInput(dto);
            if (!isValid)
                return BadRequest(new { message = errorMessage });

            var scope = GetScope();
            var category = await ApplyCategoryReadScope(_context.IncomeCategories.AsNoTracking(), scope)
                .FirstOrDefaultAsync(c => c.Id == dto.CategoryId);
            if (category == null)
                return BadRequest(new { message = $"Income category ID {dto.CategoryId} does not exist." });

            if (!scope.RequiresOwnerFilter && dto.FarmerId.HasValue)
            {
                var farmerExists = await _context.Farmers.AnyAsync(f => f.Id == dto.FarmerId.Value);
                if (!farmerExists)
                    return BadRequest(new { message = $"Farmer ID {dto.FarmerId.Value} does not exist." });
            }

            IncomeTransaction? updatedTx = null;
            var updateResult = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var tx = await LoadIncomeForUpdateAsync(id);
                    if (tx == null || !scope.CanAccessRecord(tx.OwnerUserId, tx.FarmerId, tx.TenantId, forWrite: true))
                        return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));

                    if (!category.IsActive && tx.CategoryId != dto.CategoryId)
                        return (false, BadRequest(new { message = $"Income category '{category.Name}' is inactive and cannot be assigned." }));

                    var directPaymentsBefore = tx.Payments.Where(p => !IsFinanceReceiptLinked(p)).ToList();
                    var receiptLinkedTotal = Math.Round(tx.Payments.Where(IsFinanceReceiptLinked).Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);
                    var directPaymentTarget = Math.Max(0m, Math.Round(paymentAmount - receiptLinkedTotal, 2, MidpointRounding.AwayFromZero));
                    var previousReceived = string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                        ? 0m
                        : Math.Round(directPaymentsBefore.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);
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
                    tx.Description = string.IsNullOrWhiteSpace(dto.Description) ? tx.Description : Clamp(dto.Description, 500);
                    tx.IncomeSource = string.IsNullOrWhiteSpace(dto.IncomeSource) ? tx.IncomeSource : Clamp(dto.IncomeSource, 100);
                    tx.Season = string.IsNullOrWhiteSpace(dto.Season) ? tx.Season : Clamp(dto.Season, 100);
                    tx.FieldParcel = string.IsNullOrWhiteSpace(dto.FieldParcel) ? tx.FieldParcel : Clamp(dto.FieldParcel, 100);
                    tx.PaymentTerms = string.IsNullOrWhiteSpace(dto.PaymentTerms) ? tx.PaymentTerms : Clamp(dto.PaymentTerms, 50);
                    tx.DueDate = dto.DueDate ?? tx.DueDate;
                    tx.InvoiceNo = string.IsNullOrWhiteSpace(dto.InvoiceNo) ? tx.InvoiceNo : Clamp(dto.InvoiceNo, 100);
                    tx.UpdatedAt = DateTime.UtcNow;
                    tx.RowVersion++;

                    // Synchronize associated items cleanly (handles both multi-item updates and switching back to single-item)
                    if (dto.Items != null && dto.Items.Count > 0)
                    {
                        _context.IncomeTransactionItems.RemoveRange(tx.Items);
                        tx.Items.Clear();
                        foreach (var srcItem in dto.Items)
                        {
                            var lineQty = Math.Round(srcItem.Quantity > 0 ? srcItem.Quantity : qty, 2, MidpointRounding.AwayFromZero);
                            var lineRate = Math.Round(srcItem.Rate >= 0 ? srcItem.Rate : rate, 2, MidpointRounding.AwayFromZero);
                            var lineTotal = srcItem.TotalAmount > 0m
                                ? Math.Round(srcItem.TotalAmount, 2, MidpointRounding.AwayFromZero)
                                : Math.Round(lineQty * lineRate, 2, MidpointRounding.AwayFromZero);
                            tx.Items.Add(new IncomeTransactionItem
                            {
                                ItemName = string.IsNullOrWhiteSpace(srcItem.ItemName) ? (string.IsNullOrWhiteSpace(dto.Crop) ? "Income Item" : Clamp(dto.Crop, 150)) : Clamp(srcItem.ItemName, 150),
                                Quantity = lineQty,
                                Unit = string.IsNullOrWhiteSpace(srcItem.Unit) ? Clamp(dto.Unit, 30) : Clamp(srcItem.Unit, 30),
                                Rate = lineRate,
                                TotalAmount = lineTotal
                            });
                        }
                    }
                    else
                    {
                        var orderedItems = tx.Items.OrderBy(i => i.Id).ToList();
                        if (orderedItems.Count > 1)
                        {
                            var extras = orderedItems.Skip(1).ToList();
                            _context.IncomeTransactionItems.RemoveRange(extras);
                            foreach (var extra in extras) tx.Items.Remove(extra);
                        }
                        var item = orderedItems.FirstOrDefault();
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
                    }

                    // Synchronize direct payments cleanly while preserving receipt-linked (REC-...) rows
                    var orderedDirectPayments = tx.Payments.Where(p => !IsFinanceReceiptLinked(p)).OrderBy(p => p.Id).ToList();
                    if (directPaymentTarget > 0m)
                    {
                        var primaryPayment = orderedDirectPayments.FirstOrDefault();
                        if (orderedDirectPayments.Count > 1)
                        {
                            var extras = orderedDirectPayments.Skip(1).ToList();
                            _context.IncomePayments.RemoveRange(extras);
                            foreach (var extra in extras) tx.Payments.Remove(extra);
                        }

                        if (primaryPayment != null)
                        {
                            primaryPayment.Amount = directPaymentTarget;
                            primaryPayment.PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 50);
                            primaryPayment.BankOrCash = string.IsNullOrWhiteSpace(dto.BankOrCash) ? null : Clamp(dto.BankOrCash, 100);
                            primaryPayment.ReferenceNumber = string.IsNullOrWhiteSpace(dto.ReferenceNumber) ? null : Clamp(dto.ReferenceNumber, 100);
                            primaryPayment.PaymentDate = dto.IncomeDate;
                        }
                        else
                        {
                            tx.Payments.Add(new IncomePayment
                            {
                                Amount = directPaymentTarget,
                                PaymentMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 50),
                                BankOrCash = string.IsNullOrWhiteSpace(dto.BankOrCash) ? null : Clamp(dto.BankOrCash, 100),
                                ReferenceNumber = string.IsNullOrWhiteSpace(dto.ReferenceNumber) ? null : Clamp(dto.ReferenceNumber, 100),
                                PaymentDate = dto.IncomeDate
                            });
                        }
                    }
                    else if (orderedDirectPayments.Count > 0)
                    {
                        _context.IncomePayments.RemoveRange(orderedDirectPayments);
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

                            if (newKind != null && newAccId.HasValue && directPaymentTarget > 0m)
                            {
                                var (_, _, addCode, addErr) = await _bankAccountService.RecordMovementAsync(
                                    newKind,
                                    newAccId.Value,
                                    isWithdrawal: false,
                                    new CreateBankTransactionDto
                                    {
                                        TransactionDate = dto.IncomeDate,
                                        Amount = directPaymentTarget,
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
                            var delta = Math.Round(directPaymentTarget - previousReceived, 2, MidpointRounding.AwayFromZero);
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

                    updatedTx = tx;
                    return (true, NoContent());
                },
                maxAttempts: 5);

            if (updatedTx != null)
            {
                await WriteAuditAsync("UPDATE", "IncomeTransaction", updatedTx.Id.ToString(), $"Updated income {updatedTx.IncomeNo} net ₹{updatedTx.NetAmount:N2} ({updatedTx.Status})");
            }

            return updateResult;
        }

        // POST: api/income/{id}/payments (Record incremental collection payment atomically)
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("{id:long}/payments")]
        public async Task<IActionResult> RecordIncomePayment(long id, [FromBody] RecordIncomePaymentDto dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var accErr = ValidateLinkedAccountPair(dto.BankAccountId, dto.CashAccountId);
            if (accErr != null)
                return BadRequest(new { message = accErr });

            var amount = Math.Round(dto.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return BadRequest(new { message = "Payment amount must be greater than zero." });

            var scope = GetScope();
            IncomePayment? createdPayment = null;
            string? incomeNoForAudit = null;

            var result = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var tx = await LoadIncomeForUpdateAsync(id);
                    if (tx == null || !scope.CanAccessRecord(tx.OwnerUserId, tx.FarmerId, tx.TenantId, forWrite: true))
                        return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));

                    if (string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                        return (false, BadRequest(new { message = "Cannot record a collection on a Cancelled income transaction." }));

                    var existingReceived = Math.Round(tx.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);
                    var remaining = Math.Max(0m, Math.Round(tx.NetAmount - existingReceived, 2, MidpointRounding.AwayFromZero));
                    if (amount > remaining + 0.01m)
                        return (false, BadRequest(new { message = $"Payment amount (₹{amount:N2}) exceeds remaining balance (₹{remaining:N2})." }));

                    // Prevent switching linked Bank/Cash account while active payments already exist on a different account
                    if (existingReceived > 0m && (dto.BankAccountId.HasValue || dto.CashAccountId.HasValue) &&
                        (tx.BankAccountId.HasValue || tx.CashAccountId.HasValue) &&
                        (dto.BankAccountId != tx.BankAccountId || dto.CashAccountId != tx.CashAccountId))
                    {
                        return (false, BadRequest(new { message = "Incremental collections must use the same linked Bank/Cash account as existing collections on this income record. Reverse prior collections first to switch accounts." }));
                    }

                    var payDate = dto.PaymentDate ?? DateTime.UtcNow;
                    var payMode = string.IsNullOrWhiteSpace(dto.PaymentMode) ? "Cash" : Clamp(dto.PaymentMode, 50);
                    var payment = new IncomePayment
                    {
                        TransactionId = tx.Id,
                        Amount = amount,
                        PaymentMode = payMode,
                        BankOrCash = string.IsNullOrWhiteSpace(dto.BankOrCash) ? null : Clamp(dto.BankOrCash, 100),
                        ReferenceNumber = string.IsNullOrWhiteSpace(dto.ReferenceNumber) ? null : Clamp(dto.ReferenceNumber, 100),
                        PaymentDate = payDate
                    };

                    tx.Payments.Add(payment);
                    var newTotalReceived = Math.Round(existingReceived + amount, 2, MidpointRounding.AwayFromZero);
                    tx.Status = newTotalReceived >= tx.NetAmount ? "Completed" : "Partially Paid";
                    tx.UpdatedAt = DateTime.UtcNow;
                    tx.RowVersion++;

                    if (dto.BankAccountId.HasValue || dto.CashAccountId.HasValue)
                    {
                        tx.BankAccountId = dto.BankAccountId;
                        tx.CashAccountId = dto.CashAccountId;
                    }

                    await _context.SaveChangesAsync();

                    var targetCashId = dto.CashAccountId ?? (!dto.BankAccountId.HasValue ? tx.CashAccountId : null);
                    var targetBankId = dto.BankAccountId ?? (!dto.CashAccountId.HasValue ? tx.BankAccountId : null);
                    if (_bankAccountService != null && (targetBankId.HasValue || targetCashId.HasValue))
                    {
                        var kind = targetCashId.HasValue ? "Cash" : "Bank";
                        var accountId = targetCashId ?? targetBankId!.Value;
                        var (_, _, statusCode, error) = await _bankAccountService.RecordMovementAsync(
                            kind,
                            accountId,
                            isWithdrawal: false,
                            new CreateBankTransactionDto
                            {
                                TransactionDate = payDate,
                                Amount = amount,
                                TransactionType = "Income Collection",
                                Category = "Farm Income",
                                Mode = Clamp(payMode, 60),
                                Description = Clamp($"Collection for Income {tx.IncomeNo} from {tx.Buyer}", 300),
                                LinkedRef = tx.IncomeNo,
                                ReferenceNo = payment.ReferenceNumber,
                                IdempotencyKey = Clamp($"INC-PAY-{tx.IncomeNo}-{payment.Id}", 120),
                                Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? tx.Remarks : Clamp(dto.Remarks, 500)
                            });

                        if (error != null)
                            return (false, StatusCode(statusCode, new { message = error }));
                    }

                    createdPayment = payment;
                    incomeNoForAudit = tx.IncomeNo;

                    return (true, CreatedAtAction(nameof(GetIncomeById), new { id = tx.Id }, new
                    {
                        payment = new IncomePaymentDto
                        {
                            Id = payment.Id,
                            Amount = payment.Amount,
                            PaymentMode = payment.PaymentMode,
                            BankOrCash = payment.BankOrCash,
                            ReferenceNumber = payment.ReferenceNumber,
                            PaymentDate = payment.PaymentDate
                        },
                        status = tx.Status,
                        amountReceived = newTotalReceived,
                        pendingAmount = Math.Max(0m, Math.Round(tx.NetAmount - newTotalReceived, 2, MidpointRounding.AwayFromZero))
                    }));
                },
                maxAttempts: 5);

            if (createdPayment != null)
            {
                await WriteAuditAsync("PAYMENT", "IncomeTransaction", id.ToString(), $"Recorded ₹{createdPayment.Amount:N2} collection on {incomeNoForAudit} (Payment #{createdPayment.Id})");
            }

            return result;
        }

        // DELETE: api/income/{id}/payments/{paymentId} (Reverse an individual collection payment atomically)
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id:long}/payments/{paymentId:long}")]
        public async Task<IActionResult> DeleteIncomePayment(long id, long paymentId)
        {
            var scope = GetScope();
            string? auditDetail = null;

            var result = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var tx = await LoadIncomeForUpdateAsync(id);
                    if (tx == null || !scope.CanAccessRecord(tx.OwnerUserId, tx.FarmerId, tx.TenantId, forWrite: true))
                        return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));

                    var payment = tx.Payments.FirstOrDefault(p => p.Id == paymentId);
                    if (payment == null)
                        return (false, NotFound(new { message = $"Income payment ID {paymentId} was not found." }));

                    if (IsFinanceReceiptLinked(payment))
                        return (false, BadRequest(new { message = $"Payment #{paymentId} is linked to Finance Receipt '{payment.ReferenceNumber}'. Cancel or delete that Finance Receipt instead to avoid duplicate ledger reversals." }));

                    var reversedAmount = payment.Amount;
                    _context.IncomePayments.Remove(payment);
                    tx.Payments.Remove(payment);

                    var remainingReceived = Math.Round(tx.Payments.Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);
                    if (!string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                    {
                        tx.Status = remainingReceived <= 0m ? "Pending" : (remainingReceived >= tx.NetAmount ? "Completed" : "Partially Paid");
                    }
                    tx.UpdatedAt = DateTime.UtcNow;
                    tx.RowVersion++;
                    await _context.SaveChangesAsync();

                    if (reversedAmount > 0m && _bankAccountService != null && (tx.BankAccountId.HasValue || tx.CashAccountId.HasValue))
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
                                Amount = reversedAmount,
                                TransactionType = "Income Reversal",
                                Category = "Farm Income",
                                Mode = "Reversal",
                                Description = Clamp($"Reversal of payment #{paymentId} on Income {tx.IncomeNo}", 300),
                                LinkedRef = tx.IncomeNo,
                                IdempotencyKey = Clamp($"INC-PAY-DEL-{tx.IncomeNo}-{paymentId}", 120)
                            });

                        if (error != null)
                            return (false, StatusCode(statusCode, new { message = error }));
                    }

                    auditDetail = $"Reversed payment #{paymentId} (₹{reversedAmount:N2}) on Income {tx.IncomeNo}; new status={tx.Status}";
                    return (true, Ok(new
                    {
                        message = "Income payment reversed successfully.",
                        status = tx.Status,
                        amountReceived = remainingReceived,
                        pendingAmount = Math.Max(0m, Math.Round(tx.NetAmount - remainingReceived, 2, MidpointRounding.AwayFromZero))
                    }));
                },
                maxAttempts: 5);

            if (auditDetail != null)
            {
                await WriteAuditAsync("PAYMENT_REVERSE", "IncomeTransaction", id.ToString(), auditDetail);
            }

            return result;
        }

        // DELETE: api/income/{id} (Soft-delete & reverse any linked Bank/Cash collection atomically)
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id:long}")]
        public async Task<IActionResult> DeleteIncome(long id)
        {
            var scope = GetScope();
            string? deletedNo = null;

            var result = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var tx = await LoadIncomeForUpdateAsync(id);
                    if (tx == null || !scope.CanAccessRecord(tx.OwnerUserId, tx.FarmerId, tx.TenantId, forWrite: true))
                    {
                        return (false, NotFound(new { message = $"Income transaction with ID {id} was not found." }));
                    }

                    // Exclude receipt-linked (REC-...) rows so cancelling the linked FinanceReceipt doesn't double-reverse
                    var amountToReverse = string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)
                        ? 0m
                        : Math.Round(tx.Payments.Where(p => !IsFinanceReceiptLinked(p)).Sum(p => p.Amount), 2, MidpointRounding.AwayFromZero);

                    tx.IsDeleted = true;
                    tx.DeletedAt = DateTime.UtcNow;
                    tx.Status = "Cancelled";
                    tx.UpdatedAt = DateTime.UtcNow;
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

                    deletedNo = tx.IncomeNo;
                    return (true, NoContent());
                },
                maxAttempts: 5);

            if (deletedNo != null)
            {
                await WriteAuditAsync("DELETE", "IncomeTransaction", id.ToString(), $"Archived (soft-deleted) income {deletedNo}");
            }

            return result;
        }
    }
}

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;

namespace FarmManagementApi.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    [Tags("05. Crop & Season Management (Module 5)")]
    public class CropActivitiesController : ControllerBase
    {
        private const long MaxAttachmentBytes = 10 * 1024 * 1024;
        private static readonly HashSet<string> AllowedAttachmentExts = new(StringComparer.OrdinalIgnoreCase)
        {
            ".pdf", ".jpg", ".jpeg", ".png", ".webp", ".doc", ".docx"
        };

        private readonly FarmDbContext _context;
        private readonly IWebHostEnvironment? _env;

        public CropActivitiesController(FarmDbContext context, IWebHostEnvironment? env = null)
        {
            _context = context;
            _env = env;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        private static IQueryable<CropActivity> ApplyActivityScope(IQueryable<CropActivity> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!scope.IsPlatformAdmin)
            {
                if (!string.IsNullOrWhiteSpace(scope.TenantId))
                {
                    var tid = scope.TenantId;
                    query = query.Where(a => a.TenantId == tid);
                }
                else
                {
                    query = query.Where(a => a.TenantId == null);
                }
            }
            if (scope.HasFarmRestriction)
            {
                var allowedIds = scope.AllowedFarmIds!.ToList();
                var allowedNames = (scope.AllowedFarmNames ?? new HashSet<string>(StringComparer.OrdinalIgnoreCase))
                    .Select(n => n.ToLowerInvariant())
                    .ToList();
                if (allowedIds.Count == 0 && allowedNames.Count == 0)
                    return query.Where(_ => false);
                return query.Where(a =>
                    (a.FarmId.HasValue && allowedIds.Contains(a.FarmId.Value)) ||
                    (!a.FarmId.HasValue && allowedNames.Contains(a.Farm.ToLower())));
            }
            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue)
                {
                    var u = scope.UserId.Value;
                    query = query.Where(a => a.OwnerUserId == u);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }
            return query;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<CropActivity>>> GetActivities(
            [FromQuery] string? farm,
            [FromQuery] string? crop,
            [FromQuery] string? season,
            [FromQuery] string? activityType,
            [FromQuery] string? status,
            [FromQuery] string? search)
        {
            var query = ApplyActivityScope(_context.CropActivities.Include(a => a.Attachments).AsNoTracking(), GetScope());

            if (!string.IsNullOrWhiteSpace(farm) && !farm.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(a => a.Farm.Contains(farm));

            if (!string.IsNullOrWhiteSpace(crop) && !crop.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(a => a.Crop.Contains(crop));

            if (!string.IsNullOrWhiteSpace(season) && !season.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(a => a.Season.Contains(season));

            if (!string.IsNullOrWhiteSpace(activityType) && !activityType.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(a => a.ActivityType.Contains(activityType));

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var st = status.Trim().ToLower();
                query = query.Where(a => a.Status.ToLower() == st);
            }

            if (!string.IsNullOrWhiteSpace(search))
                query = query.Where(a => a.ActivityCode.Contains(search) || a.ActivityType.Contains(search) || a.Supervisor.Contains(search) || a.Notes.Contains(search));

            return await query.OrderByDescending(a => a.ActivityDate).ToListAsync();
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<CropActivity>> GetActivity(int id)
        {
            var act = await ApplyActivityScope(_context.CropActivities.Include(a => a.Attachments).AsNoTracking(), GetScope())
                .FirstOrDefaultAsync(a => a.Id == id);
            if (act == null) return NotFound();
            return act;
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<ActionResult<CropActivity>> CreateActivity([FromBody] CropActivity activity)
        {
            var scope = GetScope();
            if (activity.FarmId.HasValue && activity.FarmId.Value > 0)
            {
                var farm = await _context.Farms.AsNoTracking().FirstOrDefaultAsync(f => f.Id == activity.FarmId.Value);
                if (farm == null || !scope.CanAccessRecord(farm.OwnerUserId, farm.FarmerId, farm.TenantId, forWrite: true))
                    return Forbid();
            }

            activity.Id = 0;
            activity.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            activity.TenantId = scope.IsAuthenticated ? scope.TenantId : null;

            if (string.IsNullOrWhiteSpace(activity.ActivityCode))
            {
                var year = DateTime.UtcNow.Year;
                var maxId = (await _context.CropActivities.AsNoTracking().MaxAsync(a => (int?)a.Id)) ?? 0;
                activity.ActivityCode = $"ACT-{year}-{(maxId + 1):D3}";
            }
            activity.CreatedAt = DateTime.UtcNow;

            var strategy = _context.Database.CreateExecutionStrategy();
            string? stockError = await strategy.ExecuteAsync<string?>(async () =>
            {
                _context.ChangeTracker.Clear();
                await using var tx = await _context.Database.BeginTransactionAsync();
                try
                {
                    var err = await ApplyActivityStockOutAsync(activity);
                    if (err != null)
                    {
                        await tx.RollbackAsync();
                        return err;
                    }

                    _context.CropActivities.Add(activity);
                    await _context.SaveChangesAsync();
                    await tx.CommitAsync();
                    return null;
                }
                catch
                {
                    await tx.RollbackAsync();
                    throw;
                }
            });

            if (stockError != null)
            {
                return BadRequest(new { error = "STOCK_OUT_FAILED", message = stockError });
            }

            return CreatedAtAction(nameof(GetActivity), new { id = activity.Id }, activity);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
        [HttpPut("{id:int}")]
        public async Task<IActionResult> UpdateActivity(int id, [FromBody] CropActivity activity)
        {
            if (activity.Id != 0 && id != activity.Id) return BadRequest(new { message = "Activity ID mismatch." });
            var scope = GetScope();

            var strategy = _context.Database.CreateExecutionStrategy();
            var outcome = await strategy.ExecuteAsync<(bool Found, string? Error, CropActivity? Updated)>(async () =>
            {
                _context.ChangeTracker.Clear();
                await using var tx = await _context.Database.BeginTransactionAsync();
                try
                {
                    var existing = await ApplyActivityScope(_context.CropActivities, scope).FirstOrDefaultAsync(a => a.Id == id);
                    if (existing == null)
                    {
                        await tx.RollbackAsync();
                        return (false, null, null);
                    }

                    await ReverseActivityStockOutAsync(existing);

                    existing.ActivityCode = string.IsNullOrWhiteSpace(activity.ActivityCode) ? existing.ActivityCode : activity.ActivityCode;
                    existing.FarmId = activity.FarmId;
                    existing.Farm = activity.Farm;
                    existing.CropId = activity.CropId;
                    existing.Crop = activity.Crop;
                    existing.SeasonId = activity.SeasonId;
                    existing.Season = activity.Season;
                    existing.ActivityType = activity.ActivityType;
                    existing.ActivityDate = activity.ActivityDate;
                    existing.LabourWorkers = activity.LabourWorkers;
                    existing.Machinery = activity.Machinery;
                    existing.MaterialsUsed = activity.MaterialsUsed;
                    existing.ProductId = activity.ProductId;
                    existing.MaterialQuantity = activity.MaterialQuantity;
                    existing.StorageLocation = activity.StorageLocation;
                    existing.TotalCost = activity.TotalCost;
                    existing.Status = activity.Status;
                    existing.Supervisor = activity.Supervisor;
                    existing.Notes = activity.Notes;

                    var err = await ApplyActivityStockOutAsync(existing);
                    if (err != null)
                    {
                        await tx.RollbackAsync();
                        return (true, err, null);
                    }

                    await _context.SaveChangesAsync();
                    await tx.CommitAsync();
                    return (true, null, existing);
                }
                catch
                {
                    await tx.RollbackAsync();
                    throw;
                }
            });

            if (!outcome.Found) return NotFound();
            if (outcome.Error != null) return BadRequest(new { error = "STOCK_OUT_FAILED", message = outcome.Error });

            return Ok(outcome.Updated);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteActivity(int id)
        {
            var scope = GetScope();
            var strategy = _context.Database.CreateExecutionStrategy();
            var deleted = await strategy.ExecuteAsync(async () =>
            {
                _context.ChangeTracker.Clear();
                await using var tx = await _context.Database.BeginTransactionAsync();
                try
                {
                    var act = await ApplyActivityScope(_context.CropActivities, scope).FirstOrDefaultAsync(a => a.Id == id);
                    if (act == null)
                    {
                        await tx.RollbackAsync();
                        return false;
                    }

                    await ReverseActivityStockOutAsync(act);
                    _context.CropActivities.Remove(act);
                    await _context.SaveChangesAsync();
                    await tx.CommitAsync();
                    return true;
                }
                catch
                {
                    await tx.RollbackAsync();
                    throw;
                }
            });

            if (!deleted) return NotFound();
            return NoContent();
        }

        private async Task<string?> ApplyActivityStockOutAsync(CropActivity activity)
        {
            activity.StockTransactionNo = null;

            if (string.Equals(activity.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                return null;

            if (!activity.ProductId.HasValue || activity.ProductId.Value <= 0 || activity.MaterialQuantity.GetValueOrDefault() <= 0)
                return null;

            var qty = activity.MaterialQuantity!.Value;
            var product = await _context.Products
                .Include(p => p.Units)
                .FirstOrDefaultAsync(p => p.Id == activity.ProductId.Value);

            if (product == null)
                return $"Product with ID {activity.ProductId.Value} was not found.";

            var loc = string.IsNullOrWhiteSpace(activity.StorageLocation) ? "Main Warehouse" : activity.StorageLocation.Trim();
            activity.StorageLocation = loc;

            var inv = await _context.Inventory.FirstOrDefaultAsync(
                i => i.ProductId == product.Id && i.StorageLocation.ToLower() == loc.ToLower());

            var available = inv != null ? Math.Max(0, inv.CurrentStock - inv.ReservedStock) : 0;
            if (inv == null || available < qty)
            {
                return $"Insufficient available stock for '{product.Name}' at '{loc}'. Available: {available}, Requested: {qty}.";
            }

            inv.CurrentStock -= qty;
            inv.RowVersion += 1;
            inv.LastUpdated = DateTime.UtcNow;

            var year = DateTime.UtcNow.Year;
            var prefix = $"SOUT-{year}-";
            var txNo = await GenerateNextStockOutRefAsync(prefix, 3);

            var notesParts = new List<string> { $"Ref:{activity.ActivityCode}" };
            if (!string.IsNullOrWhiteSpace(activity.Farm)) notesParts.Add($"Farm:{activity.Farm}");
            if (!string.IsNullOrWhiteSpace(activity.Crop)) notesParts.Add($"Crop:{activity.Crop}");
            notesParts.Add($"Purpose:{activity.ActivityType}");
            if (!string.IsNullOrWhiteSpace(activity.Supervisor)) notesParts.Add($"IssuedTo:{activity.Supervisor}");
            if (!string.IsNullOrWhiteSpace(activity.Notes)) notesParts.Add(activity.Notes);

            _context.InventoryTransactions.Add(new InventoryTransaction
            {
                ProductId = product.Id,
                TransactionDate = activity.ActivityDate,
                TransactionType = "StockOut",
                Quantity = -qty,
                UnitPrice = product.StandardCost,
                StorageLocation = loc,
                ReferenceType = "CropActivity",
                ReferenceNumber = txNo,
                FarmId = activity.FarmId,
                CropId = activity.CropId,
                Notes = string.Join(" | ", notesParts),
                BalanceAfterTransaction = inv.CurrentStock
            });

            activity.StockTransactionNo = txNo;
            if (string.IsNullOrWhiteSpace(activity.MaterialsUsed))
            {
                var unitCode = product.Units?.ShortCode ?? "Unit";
                activity.MaterialsUsed = $"{product.Name} ({qty} {unitCode})";
            }

            return null;
        }

        private async Task ReverseActivityStockOutAsync(CropActivity activity)
        {
            if (string.IsNullOrWhiteSpace(activity.StockTransactionNo))
                return;

            var linkedTxs = await _context.InventoryTransactions
                .Where(t => t.ReferenceType == "CropActivity" && t.ReferenceNumber == activity.StockTransactionNo)
                .ToListAsync();

            foreach (var tx in linkedTxs)
            {
                var restoreQty = Math.Abs(tx.Quantity);
                var inv = await _context.Inventory.FirstOrDefaultAsync(
                    i => i.ProductId == tx.ProductId && i.StorageLocation.ToLower() == tx.StorageLocation.ToLower());

                if (inv == null)
                {
                    inv = new Inventory
                    {
                        ProductId = tx.ProductId,
                        StorageLocation = tx.StorageLocation,
                        CurrentStock = restoreQty,
                        LastUpdated = DateTime.UtcNow
                    };
                    _context.Inventory.Add(inv);
                }
                else
                {
                    inv.CurrentStock += restoreQty;
                    inv.RowVersion += 1;
                    inv.LastUpdated = DateTime.UtcNow;
                }
            }

            if (linkedTxs.Count > 0)
            {
                _context.InventoryTransactions.RemoveRange(linkedTxs);
            }

            activity.StockTransactionNo = null;
        }

        private async Task<string> GenerateNextStockOutRefAsync(string prefix, int padWidth)
        {
            var existingRefs = await _context.InventoryTransactions
                .AsNoTracking()
                .Where(t => t.ReferenceNumber != null && t.ReferenceNumber.StartsWith(prefix))
                .Select(t => t.ReferenceNumber!)
                .ToListAsync();

            var maxSeq = 0;
            foreach (var r in existingRefs)
            {
                var suffix = r.Substring(prefix.Length);
                var dashIdx = suffix.IndexOf('-');
                if (dashIdx >= 0) suffix = suffix.Substring(0, dashIdx);
                if (int.TryParse(suffix, out var n) && n > maxSeq) maxSeq = n;
            }

            return $"{prefix}{(maxSeq + 1).ToString($"D{padWidth}")}";
        }

        // =========================================================================
        // CROP ACTIVITY ATTACHMENTS (UPLOAD / DOWNLOAD / DELETE)
        // =========================================================================
        [HttpPost("{id:int}/attachments")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(MaxAttachmentBytes + 1024 * 1024)]
        public async Task<IActionResult> UploadAttachment(int id, IFormFile file)
        {
            if (file == null || file.Length == 0) return BadRequest(new { message = "Attachment file is required." });
            if (file.Length > MaxAttachmentBytes) return BadRequest(new { message = "Attachment must be 10 MB or smaller." });

            var originalName = Path.GetFileName(file.FileName.Replace('\\', '/'));
            var ext = Path.GetExtension(originalName);
            if (!AllowedAttachmentExts.Contains(ext))
                return BadRequest(new { message = "Allowed formats: PDF, JPG, JPEG, PNG, WEBP, DOC, DOCX." });

            var exists = await ApplyActivityScope(_context.CropActivities.AsNoTracking(), GetScope()).AnyAsync(a => a.Id == id);
            if (!exists) return NotFound(new { message = $"Crop activity {id} not found." });

            var root = _env?.ContentRootPath ?? AppContext.BaseDirectory;
            var dir = Path.Combine(root, "App_Data", "crop-activity-attachments", id.ToString());
            Directory.CreateDirectory(dir);
            var stored = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
            var path = Path.Combine(dir, stored);

            await using (var fs = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                await file.CopyToAsync(fs);
            }

            var attachment = new CropActivityAttachment
            {
                CropActivityId = id,
                FileName = originalName,
                ContentType = string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
                FileSize = file.Length,
                StorageFileName = stored,
                UploadedAt = DateTime.UtcNow
            };
            _context.CropActivityAttachments.Add(attachment);
            await _context.SaveChangesAsync();

            return Ok(attachment);
        }

        [HttpGet("{id:int}/attachments/{attachmentId:int}/download")]
        public async Task<IActionResult> DownloadAttachment(int id, int attachmentId)
        {
            var exists = await ApplyActivityScope(_context.CropActivities.AsNoTracking(), GetScope()).AnyAsync(a => a.Id == id);
            if (!exists) return NotFound();

            var attachment = await _context.CropActivityAttachments.AsNoTracking()
                .FirstOrDefaultAsync(a => a.Id == attachmentId && a.CropActivityId == id);
            if (attachment == null) return NotFound();

            var root = _env?.ContentRootPath ?? AppContext.BaseDirectory;
            var path = Path.Combine(root, "App_Data", "crop-activity-attachments", id.ToString(), attachment.StorageFileName);
            if (!System.IO.File.Exists(path)) return NotFound();

            return PhysicalFile(path, "application/octet-stream", attachment.FileName);
        }

        [HttpDelete("{id:int}/attachments/{attachmentId:int}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        public async Task<IActionResult> DeleteAttachment(int id, int attachmentId)
        {
            var exists = await ApplyActivityScope(_context.CropActivities.AsNoTracking(), GetScope()).AnyAsync(a => a.Id == id);
            if (!exists) return NotFound();

            var attachment = await _context.CropActivityAttachments.FirstOrDefaultAsync(a => a.Id == attachmentId && a.CropActivityId == id);
            if (attachment == null) return NotFound();

            var root = _env?.ContentRootPath ?? AppContext.BaseDirectory;
            var path = Path.Combine(root, "App_Data", "crop-activity-attachments", id.ToString(), attachment.StorageFileName);
            _context.CropActivityAttachments.Remove(attachment);
            await _context.SaveChangesAsync();

            if (System.IO.File.Exists(path)) System.IO.File.Delete(path);
            return NoContent();
        }
    }
}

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
    public class CropController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public CropController(FarmDbContext context)
        {
            _context = context;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        private static IQueryable<Crop> ApplyCropReadScope(IQueryable<Crop> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!scope.IsPlatformAdmin)
            {
                if (!string.IsNullOrWhiteSpace(scope.TenantId))
                {
                    var tid = scope.TenantId;
                    query = query.Where(c => c.TenantId == null || c.TenantId == tid);
                }
                else
                {
                    query = query.Where(c => c.TenantId == null);
                }
            }
            if (scope.HasFarmRestriction)
            {
                var allowedIds = scope.AllowedFarmIds!.ToList();
                // Allow global unattached crop master catalog entries (FarmId == null && TenantId == null); strictly restrict farm-bound crops
                query = allowedIds.Count == 0
                    ? query.Where(c => c.FarmId == null && c.TenantId == null)
                    : query.Where(c => (c.FarmId == null && c.TenantId == null) || (c.FarmId.HasValue && allowedIds.Contains(c.FarmId.Value)));
            }
            return query;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Crop>>> GetCrops()
        {
            var scope = GetScope();
            return await ApplyCropReadScope(_context.Crops.Include(c => c.Category), scope).OrderBy(c => c.Id).ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Crop>> GetCrop(int id)
        {
            var scope = GetScope();
            var crop = await ApplyCropReadScope(_context.Crops.Include(c => c.Category), scope).FirstOrDefaultAsync(c => c.Id == id);
            if (crop == null) return NotFound();
            return crop;
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<ActionResult<Crop>> CreateCrop([FromBody] CropUpsertDto dto)
        {
            var cropName = (dto.CropName ?? dto.Name ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(cropName))
            {
                return BadRequest(new { message = "CropName is required." });
            }

            var scope = GetScope();
            var existingByName = await ApplyCropReadScope(_context.Crops.Include(c => c.Category), scope)
                .FirstOrDefaultAsync(c => c.CropName.ToLower() == cropName.ToLower());
            if (existingByName != null)
            {
                return Ok(existingByName);
            }

            var cropCode = await ResolveCropCodeAsync(dto.CropCode);
            var categoryId = await ResolveValidCategoryIdAsync(dto.CategoryId ?? dto.CropCategoryId);

            var crop = new Crop
            {
                CategoryId = categoryId,
                CropCode = cropCode,
                CropName = cropName,
                CropType = string.IsNullOrWhiteSpace(dto.CropType) ? "Kharif" : dto.CropType.Trim(),
                DefaultUnit = string.IsNullOrWhiteSpace(dto.DefaultUnit) ? "Bags" : dto.DefaultUnit.Trim(),
                DurationDays = dto.DurationDays ?? 120,
                Status = string.IsNullOrWhiteSpace(dto.Status) ? "Active" : dto.Status.Trim(),
                FarmId = dto.FarmId,
                CultivatedArea = dto.CultivatedArea,
                PlantingDate = dto.PlantingDate,
                ExpectedHarvestDate = dto.ExpectedHarvestDate,
                Description = dto.Description?.Trim(),
                OwnerUserId = scope.IsAuthenticated ? scope.UserId : null,
                TenantId = scope.IsAuthenticated ? scope.TenantId : null,
                CreatedAt = DateTime.UtcNow
            };

            _context.Crops.Add(crop);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetCrop), new { id = crop.Id }, crop);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateCrop(int id, [FromBody] CropUpsertDto dto)
        {
            var payloadId = dto.Id ?? dto.CropId;
            if (payloadId.HasValue && payloadId.Value != 0 && payloadId.Value != id)
            {
                return BadRequest(new { message = "Crop ID mismatch." });
            }

            var existing = await _context.Crops.FirstOrDefaultAsync(c => c.Id == id);
            if (existing == null) return NotFound();
            var scope = GetScope();
            if (!scope.CanAccessRecord(existing.OwnerUserId, null, existing.TenantId, forWrite: true))
                return Forbid();

            var cropName = (dto.CropName ?? dto.Name ?? existing.CropName).Trim();
            if (string.IsNullOrWhiteSpace(cropName))
            {
                return BadRequest(new { message = "CropName is required." });
            }

            if (!string.IsNullOrWhiteSpace(dto.CropCode))
            {
                var trimmedCode = dto.CropCode.Trim();
                var duplicateCode = await ApplyCropReadScope(_context.Crops.AsNoTracking(), scope)
                    .AnyAsync(c => c.Id != id && c.CropCode == trimmedCode);
                if (duplicateCode) return BadRequest(new { message = $"Crop code '{trimmedCode}' is already in use." });
                existing.CropCode = trimmedCode;
            }

            var requestedCatId = dto.CategoryId ?? dto.CropCategoryId;
            if (requestedCatId.HasValue)
            {
                existing.CategoryId = await ResolveValidCategoryIdAsync(requestedCatId) ?? existing.CategoryId;
            }

            existing.CropName = cropName;
            if (!string.IsNullOrWhiteSpace(dto.CropType)) existing.CropType = dto.CropType.Trim();
            if (!string.IsNullOrWhiteSpace(dto.DefaultUnit)) existing.DefaultUnit = dto.DefaultUnit.Trim();
            if (dto.DurationDays.HasValue) existing.DurationDays = dto.DurationDays;
            if (!string.IsNullOrWhiteSpace(dto.Status)) existing.Status = dto.Status.Trim();
            if (dto.FarmId.HasValue) existing.FarmId = dto.FarmId.Value > 0 ? dto.FarmId.Value : null;
            if (dto.CultivatedArea.HasValue) existing.CultivatedArea = dto.CultivatedArea;
            if (dto.PlantingDate.HasValue) existing.PlantingDate = dto.PlantingDate;
            if (dto.ExpectedHarvestDate.HasValue) existing.ExpectedHarvestDate = dto.ExpectedHarvestDate;
            if (dto.Description != null) existing.Description = dto.Description.Trim();

            await _context.SaveChangesAsync();
            return NoContent();
        }

        private async Task<string> ResolveCropCodeAsync(string? requestedCode)
        {
            if (!string.IsNullOrWhiteSpace(requestedCode))
            {
                var trimmed = requestedCode.Trim();
                var exists = await _context.Crops.AsNoTracking().AnyAsync(c => c.CropCode == trimmed);
                if (!exists) return trimmed;
            }

            var existingCodes = await _context.Crops
                .AsNoTracking()
                .Where(c => c.CropCode.StartsWith("CRP-"))
                .Select(c => c.CropCode)
                .ToListAsync();

            var maxSeq = 0;
            foreach (var code in existingCodes)
            {
                var suffix = code.Substring(4);
                if (int.TryParse(suffix, out var n) && n > maxSeq) maxSeq = n;
            }

            return $"CRP-{(maxSeq + 1):D3}";
        }

        private async Task<int?> ResolveValidCategoryIdAsync(int? candidateId)
        {
            if (!candidateId.HasValue || candidateId.Value <= 0) return null;
            var exists = await _context.CropCategories.AsNoTracking().AnyAsync(c => c.Id == candidateId.Value);
            return exists ? candidateId.Value : null;
        }

        public class CropUpsertDto
        {
            public int? Id { get; set; }
            public int? CropId { get; set; }
            public int? CategoryId { get; set; }
            public int? CropCategoryId { get; set; }
            public string? CropCode { get; set; }
            public string? CropName { get; set; }
            public string? Name { get; set; }
            public string? CropType { get; set; }
            public string? DefaultUnit { get; set; }
            public int? DurationDays { get; set; }
            public string? Status { get; set; }
            public int? FarmId { get; set; }
            public decimal? CultivatedArea { get; set; }
            public DateTime? PlantingDate { get; set; }
            public DateTime? ExpectedHarvestDate { get; set; }
            public string? Description { get; set; }
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteCrop(int id)
        {
            var crop = await _context.Crops.FindAsync(id);
            if (crop == null) return NotFound();
            var scope = GetScope();
            if (!scope.CanAccessRecord(crop.OwnerUserId, null, crop.TenantId, forWrite: true))
                return Forbid();

            _context.Crops.Remove(crop);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPatch("{id}/status")]
        public async Task<IActionResult> UpdateStatus(int id, [FromBody] string status)
        {
            var crop = await _context.Crops.FindAsync(id);
            if (crop == null) return NotFound();
            var scope = GetScope();
            if (!scope.CanAccessRecord(crop.OwnerUserId, null, crop.TenantId, forWrite: true))
                return Forbid();

            crop.Status = status;
            await _context.SaveChangesAsync();
            return Ok(crop);
        }
    }

    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class CropCategoryController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public CropCategoryController(FarmDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<CropCategory>>> GetCategories()
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var query = _context.CropCategories.AsNoTracking().AsQueryable();
            if (scope.IsAuthenticated)
            {
                if (!string.IsNullOrWhiteSpace(scope.TenantId))
                {
                    var tid = scope.TenantId;
                    query = query.Where(c => c.TenantId == null || c.TenantId == tid);
                }
                else
                {
                    query = query.Where(c => c.TenantId == null);
                }
            }
            return await query.ToListAsync();
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<CropCategory>> GetCategory(int id)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var cat = await _context.CropCategories.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id);
            if (cat == null) return NotFound();
            if (scope.IsAuthenticated && cat.TenantId != null && !string.Equals(cat.TenantId, scope.TenantId, StringComparison.OrdinalIgnoreCase))
                return NotFound();
            return Ok(cat);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost]
        public async Task<ActionResult<CropCategory>> CreateCategory([FromBody] CropCategory category)
        {
            if (string.IsNullOrWhiteSpace(category?.CategoryName))
                return BadRequest(new { message = "CategoryName is required." });
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            category.Id = 0;
            category.CategoryName = category.CategoryName.Trim();
            category.Status = string.IsNullOrWhiteSpace(category.Status) ? "Active" : category.Status.Trim();
            category.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            category.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            _context.CropCategories.Add(category);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetCategory), new { id = category.Id }, category);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id:int}")]
        public async Task<IActionResult> UpdateCategory(int id, [FromBody] CropCategory dto)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var existing = await _context.CropCategories.FirstOrDefaultAsync(c => c.Id == id);
            if (existing == null) return NotFound();
            if (!scope.CanAccessRecord(existing.OwnerUserId, null, existing.TenantId, forWrite: true))
                return Forbid();

            if (!string.IsNullOrWhiteSpace(dto.CategoryName)) existing.CategoryName = dto.CategoryName.Trim();
            if (dto.Description != null) existing.Description = dto.Description.Trim();
            if (!string.IsNullOrWhiteSpace(dto.Status)) existing.Status = dto.Status.Trim();

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteCategory(int id)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var existing = await _context.CropCategories.FirstOrDefaultAsync(c => c.Id == id);
            if (existing == null) return NotFound();
            if (!scope.CanAccessRecord(existing.OwnerUserId, null, existing.TenantId, forWrite: true))
                return Forbid();

            var inUse = await _context.Crops.AnyAsync(c => c.CategoryId == id);
            if (inUse) return BadRequest(new { message = "Category is in use by one or more crops." });

            _context.CropCategories.Remove(existing);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }

    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class CropSeasonController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public CropSeasonController(FarmDbContext context)
        {
            _context = context;
        }

        private static IQueryable<CropSeason> ApplySeasonScope(IQueryable<CropSeason> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(s => s.Farm != null && s.Farm.TenantId == tid);
            }
            else
            {
                query = query.Where(s => s.Farm != null && s.Farm.TenantId == null);
            }

            if (scope.RequiresOwnerFilter)
            {
                var uid = scope.UserId;
                var fid = scope.FarmerId;
                if (uid.HasValue && fid.HasValue)
                {
                    var u = uid.Value;
                    var f = fid.Value;
                    query = query.Where(s => s.Farm != null && (s.Farm.OwnerUserId == u || s.Farm.FarmerId == f));
                }
                else if (uid.HasValue)
                {
                    var u = uid.Value;
                    query = query.Where(s => s.Farm != null && s.Farm.OwnerUserId == u);
                }
                else if (fid.HasValue)
                {
                    var f = fid.Value;
                    query = query.Where(s => s.Farm != null && s.Farm.FarmerId == f);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }
            return query;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<CropSeason>>> GetSeasons()
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            return await ApplySeasonScope(_context.CropSeasons.Include(s => s.Farm).Include(s => s.Crop), scope)
                .OrderByDescending(s => s.Id)
                .ToListAsync();
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<CropSeason>> GetSeason(int id)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var season = await ApplySeasonScope(_context.CropSeasons.Include(s => s.Farm).Include(s => s.Crop).AsNoTracking(), scope)
                .FirstOrDefaultAsync(s => s.Id == id);
            if (season == null) return NotFound();
            return Ok(season);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<ActionResult<CropSeason>> CreateSeason([FromBody] CropSeason season)
        {
            if (season.AreaAcres <= 0) return BadRequest(new { message = "AreaAcres must be greater than zero." });
            if (season.ExpectedHarvestDate.HasValue && season.ExpectedHarvestDate.Value < season.SowingDate)
                return BadRequest(new { message = "ExpectedHarvestDate cannot be before SowingDate." });
            if ((season.ExpectedYield ?? 0) < 0 || (season.ActualYield ?? 0) < 0 || (season.ExpectedRevenue ?? 0) < 0 || (season.ActualRevenue ?? 0) < 0)
                return BadRequest(new { message = "Yield and revenue values cannot be negative." });

            if (season.FarmId <= 0)
                return BadRequest(new { message = "Please select a valid farm (FarmId must be greater than zero)." });

            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var farm = await _context.Farms.AsNoTracking().FirstOrDefaultAsync(f => f.Id == season.FarmId);
            if (farm == null)
                return BadRequest(new { message = $"Farm with ID {season.FarmId} does not exist." });
            if (!scope.CanAccessRecord(farm.OwnerUserId, farm.FarmerId, farm.TenantId, forWrite: true))
                return StatusCode(StatusCodes.Status403Forbidden, new { message = "You do not have permission to create a crop season for this farm." });

            if (season.CropId <= 0)
                return BadRequest(new { message = "Please select a valid crop (CropId must be greater than zero)." });
            var cropExists = await _context.Crops.AsNoTracking().AnyAsync(c => c.Id == season.CropId);
            if (!cropExists) return BadRequest(new { message = $"Crop with ID {season.CropId} does not exist." });

            season.Id = 0;
            if (string.IsNullOrWhiteSpace(season.SeasonCode))
            {
                var maxId = (await _context.CropSeasons.AsNoTracking().MaxAsync(s => (int?)s.Id)) ?? 0;
                season.SeasonCode = $"SEA-{DateTime.UtcNow.Year}-{(maxId + 1):D3}";
            }
            season.CreatedAt = DateTime.UtcNow;
            _context.CropSeasons.Add(season);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetSeason), new { id = season.Id }, season);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id:int}")]
        public async Task<IActionResult> UpdateSeason(int id, [FromBody] CropSeason season)
        {
            if (season.Id != 0 && id != season.Id) return BadRequest(new { message = "Season ID mismatch." });
            if (season.AreaAcres <= 0) return BadRequest(new { message = "AreaAcres must be greater than zero." });
            if (season.ExpectedHarvestDate.HasValue && season.ExpectedHarvestDate.Value < season.SowingDate)
                return BadRequest(new { message = "ExpectedHarvestDate cannot be before SowingDate." });
            if ((season.ExpectedYield ?? 0) < 0 || (season.ActualYield ?? 0) < 0 || (season.ExpectedRevenue ?? 0) < 0 || (season.ActualRevenue ?? 0) < 0)
                return BadRequest(new { message = "Yield and revenue values cannot be negative." });

            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var existing = await ApplySeasonScope(_context.CropSeasons.Include(s => s.Farm), scope)
                .FirstOrDefaultAsync(s => s.Id == id);
            if (existing == null) return NotFound();

            // Verify target FarmId also belongs to caller's scope (prevents cross-tenant reassignment IDOR)
            if (season.FarmId <= 0)
                return BadRequest(new { message = "Please select a valid farm (FarmId must be greater than zero)." });
            if (season.FarmId != existing.FarmId)
            {
                var targetFarm = await _context.Farms.AsNoTracking().FirstOrDefaultAsync(f => f.Id == season.FarmId);
                if (targetFarm == null)
                    return BadRequest(new { message = $"Farm with ID {season.FarmId} does not exist." });
                if (!scope.CanAccessRecord(targetFarm.OwnerUserId, targetFarm.FarmerId, targetFarm.TenantId, forWrite: true))
                    return StatusCode(StatusCodes.Status403Forbidden, new { message = "You do not have permission to assign this crop season to the selected farm." });
            }

            if (season.CropId <= 0)
                return BadRequest(new { message = "Please select a valid crop (CropId must be greater than zero)." });
            if (season.CropId != existing.CropId && !await _context.Crops.AsNoTracking().AnyAsync(c => c.Id == season.CropId))
                return BadRequest(new { message = $"Crop with ID {season.CropId} does not exist." });

            existing.FarmId = season.FarmId;
            existing.CropId = season.CropId;
            existing.VarietyId = season.VarietyId;
            existing.VarietyName = season.VarietyName?.Trim();
            if (!string.IsNullOrWhiteSpace(season.SeasonCode)) existing.SeasonCode = season.SeasonCode.Trim();
            existing.SeasonName = season.SeasonName.Trim();
            existing.SowingDate = season.SowingDate;
            existing.ExpectedHarvestDate = season.ExpectedHarvestDate;
            existing.ActualHarvestDate = season.ActualHarvestDate;
            existing.AreaAcres = season.AreaAcres;
            existing.ExpectedYield = season.ExpectedYield;
            existing.ExpectedRevenue = season.ExpectedRevenue;
            existing.ActualYield = season.ActualYield;
            existing.ActualRevenue = season.ActualRevenue;
            existing.YieldUnit = string.IsNullOrWhiteSpace(season.YieldUnit) ? existing.YieldUnit : season.YieldUnit.Trim();
            existing.Status = string.IsNullOrWhiteSpace(season.Status) ? existing.Status : season.Status.Trim();

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteSeason(int id)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var item = await ApplySeasonScope(_context.CropSeasons.Include(s => s.Farm), scope)
                .FirstOrDefaultAsync(s => s.Id == id);
            if (item == null) return NotFound();
            _context.CropSeasons.Remove(item);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}

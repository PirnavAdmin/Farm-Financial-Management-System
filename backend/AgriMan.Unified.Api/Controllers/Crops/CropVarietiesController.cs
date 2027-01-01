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
    public class CropVarietiesController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public CropVarietiesController(FarmDbContext context)
        {
            _context = context;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        private static IQueryable<CropVariety> ApplyVarietyScope(IQueryable<CropVariety> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                return query.Where(v => v.TenantId == null || v.TenantId == tid);
            }
            return query.Where(v => v.TenantId == null);
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<CropVariety>>> GetVarieties(
            [FromQuery] int? cropId,
            [FromQuery] string? search,
            [FromQuery] string? status)
        {
            var query = ApplyVarietyScope(_context.CropVarieties.Include(v => v.Crop).AsNoTracking(), GetScope());

            if (cropId.HasValue)
                query = query.Where(v => v.CropId == cropId.Value);

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var st = status.Trim().ToLower();
                query = query.Where(v => v.Status.ToLower() == st);
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(v => v.VarietyName.ToLower().Contains(s) || v.CropName.ToLower().Contains(s) || v.Code.ToLower().Contains(s));
            }

            return await query.OrderBy(v => v.Id).ToListAsync();
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<CropVariety>> GetVariety(int id)
        {
            var variety = await ApplyVarietyScope(_context.CropVarieties.Include(v => v.Crop).AsNoTracking(), GetScope())
                .FirstOrDefaultAsync(v => v.Id == id);
            if (variety == null) return NotFound();
            return variety;
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
        [HttpPost]
        public async Task<ActionResult<CropVariety>> CreateVariety([FromBody] CropVariety variety)
        {
            var scope = GetScope();
            if (string.IsNullOrWhiteSpace(variety.VarietyName))
                return BadRequest(new { message = "VarietyName is required." });

            if (variety.CropId.HasValue && variety.CropId.Value > 0)
            {
                var cropExists = await _context.Crops.AnyAsync(c => c.Id == variety.CropId.Value);
                if (!cropExists) return BadRequest(new { message = $"Crop with ID {variety.CropId} does not exist." });
            }

            if (string.IsNullOrWhiteSpace(variety.Code))
            {
                var existingCodes = await _context.CropVarieties.AsNoTracking()
                    .Where(v => v.Code.StartsWith("VAR-"))
                    .Select(v => v.Code)
                    .ToListAsync();
                int maxSeq = 0;
                foreach (var c in existingCodes)
                {
                    if (int.TryParse(c.Substring(4), out var n) && n > maxSeq) maxSeq = n;
                }
                variety.Code = $"VAR-{(maxSeq + 1):D3}";
            }

            variety.Id = 0;
            variety.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            variety.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            variety.CreatedAt = DateTime.UtcNow;

            _context.CropVarieties.Add(variety);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetVariety), new { id = variety.Id }, variety);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id:int}")]
        public async Task<IActionResult> UpdateVariety(int id, [FromBody] CropVariety variety)
        {
            if (variety.Id != 0 && id != variety.Id) return BadRequest(new { message = "Variety ID mismatch." });

            var scope = GetScope();
            var existing = await _context.CropVarieties.FirstOrDefaultAsync(v => v.Id == id);
            if (existing == null) return NotFound();
            if (!scope.CanAccessRecord(existing.OwnerUserId, null, existing.TenantId, forWrite: true))
                return Forbid();

            if (variety.CropId.HasValue && variety.CropId.Value > 0 && !await _context.Crops.AnyAsync(c => c.Id == variety.CropId.Value))
                return BadRequest(new { message = $"Crop with ID {variety.CropId} does not exist." });

            if (!string.IsNullOrWhiteSpace(variety.Code)) existing.Code = variety.Code.Trim();
            existing.CropId = variety.CropId;
            existing.CropName = variety.CropName?.Trim() ?? existing.CropName;
            existing.VarietyName = string.IsNullOrWhiteSpace(variety.VarietyName) ? existing.VarietyName : variety.VarietyName.Trim();
            existing.DurationDays = variety.DurationDays;
            existing.Season = variety.Season?.Trim() ?? existing.Season;
            existing.ExpectedYield = variety.ExpectedYield?.Trim() ?? existing.ExpectedYield;
            if (!string.IsNullOrWhiteSpace(variety.Status)) existing.Status = variety.Status.Trim();

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteVariety(int id)
        {
            var scope = GetScope();
            var variety = await _context.CropVarieties.FindAsync(id);
            if (variety == null) return NotFound();
            if (!scope.CanAccessRecord(variety.OwnerUserId, null, variety.TenantId, forWrite: true))
                return Forbid();

            _context.CropVarieties.Remove(variety);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}

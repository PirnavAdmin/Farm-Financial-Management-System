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

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromPrincipal(User);

        private static IQueryable<Crop> ApplyCropReadScope(IQueryable<Crop> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                return query.Where(c => c.TenantId == null || c.TenantId == tid);
            }
            return query.Where(c => c.TenantId == null);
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

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<ActionResult<Crop>> CreateCrop([FromBody] Crop crop)
        {
            var scope = GetScope();
            if (string.IsNullOrEmpty(crop.CropCode))
            {
                var count = await _context.Crops.CountAsync() + 1;
                crop.CropCode = $"CRP-{count:D3}";
            }
            crop.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            crop.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            crop.CreatedAt = DateTime.UtcNow;
            _context.Crops.Add(crop);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetCrop), new { id = crop.Id }, crop);
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateCrop(int id, [FromBody] Crop crop)
        {
            if (id != crop.Id) return BadRequest();
            var existing = await _context.Crops.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id);
            if (existing == null) return NotFound();
            var scope = GetScope();
            if (!scope.CanAccessRecord(existing.OwnerUserId, null, existing.TenantId, forWrite: true))
                return Forbid();

            crop.OwnerUserId = existing.OwnerUserId;
            crop.TenantId = existing.TenantId;
            _context.Entry(crop).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [Authorize(Roles = "Administrator,Admin,Manager")]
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

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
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
            var scope = FinanceScopeResolver.FromPrincipal(User);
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

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPost]
        public async Task<ActionResult<CropCategory>> CreateCategory([FromBody] CropCategory category)
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            category.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            category.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            _context.CropCategories.Add(category);
            await _context.SaveChangesAsync();
            return Ok(category);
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
            var scope = FinanceScopeResolver.FromPrincipal(User);
            return await ApplySeasonScope(_context.CropSeasons.Include(s => s.Farm).Include(s => s.Crop), scope)
                .OrderByDescending(s => s.Id)
                .ToListAsync();
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<ActionResult<CropSeason>> CreateSeason([FromBody] CropSeason season)
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            var farm = await _context.Farms.AsNoTracking().FirstOrDefaultAsync(f => f.Id == season.FarmId);
            if (farm == null || !scope.CanAccessRecord(farm.OwnerUserId, farm.FarmerId, farm.TenantId, forWrite: true))
                return Forbid();

            season.CreatedAt = DateTime.UtcNow;
            _context.CropSeasons.Add(season);
            await _context.SaveChangesAsync();
            return Ok(season);
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateSeason(int id, [FromBody] CropSeason season)
        {
            if (id != season.Id) return BadRequest();
            var scope = FinanceScopeResolver.FromPrincipal(User);
            var existing = await ApplySeasonScope(_context.CropSeasons.Include(s => s.Farm).AsNoTracking(), scope)
                .FirstOrDefaultAsync(s => s.Id == id);
            if (existing == null) return NotFound();

            _context.Entry(season).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [Authorize(Roles = "Administrator,Admin,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteSeason(int id)
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            var item = await ApplySeasonScope(_context.CropSeasons.Include(s => s.Farm), scope)
                .FirstOrDefaultAsync(s => s.Id == id);
            if (item == null) return NotFound();
            _context.CropSeasons.Remove(item);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}

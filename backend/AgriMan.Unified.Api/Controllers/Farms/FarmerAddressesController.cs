using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FarmManagementApi.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/[controller]")]
    public class FarmerAddressesController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public FarmerAddressesController(FarmDbContext context)
        {
            _context = context;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        private IQueryable<FarmerAddress> ScopedAddresses(FinanceCallerScope scope)
        {
            var query = _context.FarmerAddresses.Include(a => a.Farmer).AsQueryable();
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(a => a.Farmer != null && a.Farmer.TenantId == tid);
            }
            else
            {
                query = query.Where(a => a.Farmer != null && a.Farmer.TenantId == null);
            }
            if (scope.RequiresOwnerFilter)
            {
                if (scope.FarmerId.HasValue && scope.UserId.HasValue)
                    query = query.Where(a => a.FarmerId == scope.FarmerId.Value || (a.Farmer != null && a.Farmer.OwnerUserId == scope.UserId.Value));
                else if (scope.FarmerId.HasValue)
                    query = query.Where(a => a.FarmerId == scope.FarmerId.Value);
                else if (scope.UserId.HasValue)
                    query = query.Where(a => a.Farmer != null && a.Farmer.OwnerUserId == scope.UserId.Value);
                else
                    query = query.Where(_ => false);
            }
            return query;
        }

        // GET: /api/FarmerAddresses
        [HttpGet]
        public async Task<IActionResult> GetFarmerAddresses()
        {
            var addresses = await ScopedAddresses(GetScope())
                .AsNoTracking()
                .ToListAsync();

            return Ok(addresses);
        }

        // GET: /api/FarmerAddresses/farmer/{farmerId}
        [HttpGet("farmer/{farmerId:int}")]
        public async Task<IActionResult> GetByFarmer(int farmerId)
        {
            var address = await ScopedAddresses(GetScope())
                .AsNoTracking()
                .FirstOrDefaultAsync(a => a.FarmerId == farmerId);
            if (address == null) return NotFound();
            return Ok(address);
        }

        // POST: /api/FarmerAddresses
        [HttpPost]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> PostFarmerAddress([FromBody] CreateFarmerAddressDto dto)
        {
            var scope = GetScope();
            var farmer = await _context.Farmers.FindAsync(dto.FarmerId);
            if (farmer == null || !scope.CanAccessRecord(farmer.OwnerUserId, farmer.Id, farmer.TenantId, forWrite: true))
            {
                return BadRequest(new { message = $"Farmer with ID {dto.FarmerId} does not exist or is inaccessible." });
            }

            var existingAddress = await _context.FarmerAddresses.FirstOrDefaultAsync(a => a.FarmerId == dto.FarmerId);
            if (existingAddress != null)
            {
                return BadRequest(new { message = $"Address already exists for Farmer ID {dto.FarmerId}. Use PUT to update." });
            }

            var address = new FarmerAddress
            {
                FarmerId = dto.FarmerId,
                Address = dto.Address?.Trim(),
                Village = dto.Village.Trim(),
                Mandal = dto.Mandal.Trim(),
                District = dto.District.Trim(),
                State = dto.State.Trim(),
                PinCode = dto.PinCode.Trim()
            };

            _context.FarmerAddresses.Add(address);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetFarmerAddress), new { id = address.Id }, address);
        }

        // GET: /api/FarmerAddresses/{id}
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetFarmerAddress(int id)
        {
            var scoped = ScopedAddresses(GetScope()).AsNoTracking();
            var address = await scoped.FirstOrDefaultAsync(a => a.Id == id)
                ?? await scoped.FirstOrDefaultAsync(a => a.FarmerId == id);

            if (address == null) return NotFound();
            return Ok(address);
        }

        // PUT: /api/FarmerAddresses/{id}
        [HttpPut("{id:int}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> PutFarmerAddress(int id, [FromBody] CreateFarmerAddressDto dto)
        {
            var scoped = ScopedAddresses(GetScope());
            var address = await scoped.FirstOrDefaultAsync(a => a.Id == id)
                ?? await scoped.FirstOrDefaultAsync(a => a.FarmerId == id);
            if (address == null) return NotFound();

            address.Address = dto.Address?.Trim();
            address.Village = dto.Village.Trim();
            address.Mandal = dto.Mandal.Trim();
            address.District = dto.District.Trim();
            address.State = dto.State.Trim();
            address.PinCode = dto.PinCode.Trim();

            await _context.SaveChangesAsync();
            return NoContent();
        }

        // DELETE: /api/FarmerAddresses/{id}
        [HttpDelete("{id:int}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        public async Task<IActionResult> DeleteFarmerAddress(int id)
        {
            var scoped = ScopedAddresses(GetScope());
            var address = await scoped.FirstOrDefaultAsync(a => a.Id == id)
                ?? await scoped.FirstOrDefaultAsync(a => a.FarmerId == id);
            if (address == null) return NotFound();

            _context.FarmerAddresses.Remove(address);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}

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
    public class FarmerBankAccountsController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public FarmerBankAccountsController(FarmDbContext context)
        {
            _context = context;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        private IQueryable<FarmerBankAccount> ScopedBankAccounts(FinanceCallerScope scope)
        {
            var query = _context.FarmerBankAccounts.Include(b => b.Farmer).AsQueryable();
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(b => b.Farmer != null && b.Farmer.TenantId == tid);
            }
            else
            {
                query = query.Where(b => b.Farmer != null && b.Farmer.TenantId == null);
            }
            if (scope.RequiresOwnerFilter)
            {
                if (scope.FarmerId.HasValue && scope.UserId.HasValue)
                    query = query.Where(b => b.FarmerId == scope.FarmerId.Value || (b.Farmer != null && b.Farmer.OwnerUserId == scope.UserId.Value));
                else if (scope.FarmerId.HasValue)
                    query = query.Where(b => b.FarmerId == scope.FarmerId.Value);
                else if (scope.UserId.HasValue)
                    query = query.Where(b => b.Farmer != null && b.Farmer.OwnerUserId == scope.UserId.Value);
                else
                    query = query.Where(_ => false);
            }
            return query;
        }

        // GET: /api/FarmerBankAccounts
        [HttpGet]
        public async Task<IActionResult> GetFarmerBankAccounts()
        {
            var accounts = await ScopedBankAccounts(GetScope()).AsNoTracking().ToListAsync();
            return Ok(accounts);
        }

        // GET: /api/FarmerBankAccounts/farmer/{farmerId}
        [HttpGet("farmer/{farmerId:int}")]
        public async Task<IActionResult> GetByFarmer(int farmerId)
        {
            var bank = await ScopedBankAccounts(GetScope()).AsNoTracking().FirstOrDefaultAsync(b => b.FarmerId == farmerId);
            if (bank == null) return NotFound();
            return Ok(bank);
        }

        // POST: /api/FarmerBankAccounts
        [HttpPost]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> PostFarmerBankAccount([FromBody] CreateFarmerBankAccountDto dto)
        {
            var scope = GetScope();
            var farmer = await _context.Farmers.FindAsync(dto.FarmerId);
            if (farmer == null || !scope.CanAccessRecord(farmer.OwnerUserId, farmer.Id, farmer.TenantId, forWrite: true))
            {
                return BadRequest(new { message = $"Farmer with ID {dto.FarmerId} does not exist or is inaccessible." });
            }

            var existingBank = await _context.FarmerBankAccounts.FirstOrDefaultAsync(b => b.FarmerId == dto.FarmerId);
            if (existingBank != null)
            {
                return BadRequest(new { message = $"Bank account already exists for Farmer ID {dto.FarmerId}. Use PUT to update." });
            }

            var bank = new FarmerBankAccount
            {
                FarmerId = dto.FarmerId,
                BankName = dto.BankName.Trim(),
                AccountNumber = dto.AccountNumber.Trim(),
                IFSC = dto.IFSC.Trim().ToUpperInvariant(),
                BranchName = string.IsNullOrWhiteSpace(dto.BranchName) ? null : dto.BranchName.Trim(),
                PhoneNumber = string.IsNullOrWhiteSpace(dto.PhoneNumber) ? null : dto.PhoneNumber.Trim()
            };

            _context.FarmerBankAccounts.Add(bank);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetFarmerBankAccount), new { id = bank.Id }, bank);
        }

        // GET: /api/FarmerBankAccounts/{id}
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetFarmerBankAccount(int id)
        {
            var scoped = ScopedBankAccounts(GetScope()).AsNoTracking();
            var bank = await scoped.FirstOrDefaultAsync(b => b.Id == id)
                ?? await scoped.FirstOrDefaultAsync(b => b.FarmerId == id);
            if (bank == null) return NotFound();
            return Ok(bank);
        }

        // PUT: /api/FarmerBankAccounts/{id}
        [HttpPut("{id:int}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        public async Task<IActionResult> PutFarmerBankAccount(int id, [FromBody] CreateFarmerBankAccountDto dto)
        {
            var scoped = ScopedBankAccounts(GetScope());
            var bank = await scoped.FirstOrDefaultAsync(b => b.Id == id)
                ?? await scoped.FirstOrDefaultAsync(b => b.FarmerId == id);
            if (bank == null) return NotFound();

            bank.BankName = dto.BankName.Trim();
            bank.AccountNumber = dto.AccountNumber.Trim();
            bank.IFSC = dto.IFSC.Trim().ToUpperInvariant();
            if (dto.BranchName != null) bank.BranchName = string.IsNullOrWhiteSpace(dto.BranchName) ? null : dto.BranchName.Trim();
            if (dto.PhoneNumber != null) bank.PhoneNumber = string.IsNullOrWhiteSpace(dto.PhoneNumber) ? null : dto.PhoneNumber.Trim();

            await _context.SaveChangesAsync();
            return NoContent();
        }

        // DELETE: /api/FarmerBankAccounts/{id}
        [HttpDelete("{id:int}")]
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        public async Task<IActionResult> DeleteFarmerBankAccount(int id)
        {
            var scoped = ScopedBankAccounts(GetScope());
            var bank = await scoped.FirstOrDefaultAsync(b => b.Id == id)
                ?? await scoped.FirstOrDefaultAsync(b => b.FarmerId == id);
            if (bank == null) return NotFound();

            _context.FarmerBankAccounts.Remove(bank);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}

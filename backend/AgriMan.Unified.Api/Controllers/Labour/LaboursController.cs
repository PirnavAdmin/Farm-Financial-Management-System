using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FarmManagementApi.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class LaboursController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public LaboursController(FarmDbContext context)
        {
            _context = context;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromPrincipal(User);

        private static IQueryable<Labour> ApplyLabourScope(IQueryable<Labour> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(l => l.TenantId == tid);
            }
            else
            {
                query = query.Where(l => l.TenantId == null);
            }

            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue)
                {
                    var uid = scope.UserId.Value;
                    query = query.Where(l => l.OwnerUserId == uid);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }
            return query;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Labour>>> GetLabours()
        {
            var scope = GetScope();
            return await ApplyLabourScope(_context.Labours.AsNoTracking(), scope).OrderByDescending(l => l.Id).ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Labour>> GetLabour(ulong id)
        {
            var scope = GetScope();
            var labour = await ApplyLabourScope(_context.Labours.AsNoTracking(), scope).FirstOrDefaultAsync(l => l.Id == id);
            if (labour == null) return NotFound();
            return labour;
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<ActionResult<Labour>> CreateLabour([FromBody] Labour labour)
        {
            var scope = GetScope();
            if (string.IsNullOrEmpty(labour.LabourCode))
            {
                var count = await _context.Labours.CountAsync() + 1;
                labour.LabourCode = $"LBR-{count:D3}";
            }
            labour.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            labour.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            labour.CreatedAt = DateTime.UtcNow;
            _context.Labours.Add(labour);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetLabour), new { id = labour.Id }, labour);
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateLabour(ulong id, [FromBody] Labour labour)
        {
            if (id != labour.Id) return BadRequest();
            var scope = GetScope();
            var existing = await ApplyLabourScope(_context.Labours.AsNoTracking(), scope).FirstOrDefaultAsync(l => l.Id == id);
            if (existing == null) return NotFound();

            labour.OwnerUserId = existing.OwnerUserId;
            labour.TenantId = existing.TenantId;
            labour.UpdatedAt = DateTime.UtcNow;
            _context.Entry(labour).State = EntityState.Modified;
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!await _context.Labours.AnyAsync(e => e.Id == id)) return NotFound();
                throw;
            }
            return NoContent();
        }

        [Authorize(Roles = "Administrator,Admin,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteLabour(ulong id)
        {
            var scope = GetScope();
            var labour = await ApplyLabourScope(_context.Labours, scope).FirstOrDefaultAsync(l => l.Id == id);
            if (labour == null) return NotFound();
            _context.Labours.Remove(labour);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }

    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class LabourWorkTypesController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public LabourWorkTypesController(FarmDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<LabourWorkType>>> GetWorkTypes()
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            var query = _context.LabourWorkTypes.AsNoTracking().AsQueryable();
            if (scope.IsAuthenticated)
            {
                if (!string.IsNullOrWhiteSpace(scope.TenantId))
                {
                    var tid = scope.TenantId;
                    query = query.Where(w => w.TenantId == null || w.TenantId == tid);
                }
                else
                {
                    query = query.Where(w => w.TenantId == null);
                }
            }
            return await query.OrderBy(w => w.Id).ToListAsync();
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPost]
        public async Task<ActionResult<LabourWorkType>> CreateWorkType([FromBody] LabourWorkType workType)
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            if (string.IsNullOrEmpty(workType.Code))
            {
                var count = await _context.LabourWorkTypes.CountAsync() + 1;
                workType.Code = $"LWT-{count:D3}";
            }
            workType.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            workType.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            _context.LabourWorkTypes.Add(workType);
            await _context.SaveChangesAsync();
            return Ok(workType);
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateWorkType(ulong id, [FromBody] LabourWorkType workType)
        {
            if (id != workType.Id) return BadRequest();
            var existing = await _context.LabourWorkTypes.AsNoTracking().FirstOrDefaultAsync(w => w.Id == id);
            if (existing == null) return NotFound();
            var scope = FinanceScopeResolver.FromPrincipal(User);
            if (!scope.CanAccessRecord(existing.OwnerUserId, null, existing.TenantId, forWrite: true))
                return Forbid();

            workType.OwnerUserId = existing.OwnerUserId;
            workType.TenantId = existing.TenantId;
            _context.Entry(workType).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [Authorize(Roles = "Administrator,Admin,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteWorkType(ulong id)
        {
            var item = await _context.LabourWorkTypes.FindAsync(id);
            if (item == null) return NotFound();
            var scope = FinanceScopeResolver.FromPrincipal(User);
            if (!scope.CanAccessRecord(item.OwnerUserId, null, item.TenantId, forWrite: true))
                return Forbid();

            _context.LabourWorkTypes.Remove(item);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }

    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class LabourAttendanceController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public LabourAttendanceController(FarmDbContext context)
        {
            _context = context;
        }

        private static IQueryable<LabourAttendance> ApplyAttendanceScope(IQueryable<LabourAttendance> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(a => a.TenantId == tid);
            }
            else
            {
                query = query.Where(a => a.TenantId == null);
            }
            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue)
                {
                    var uid = scope.UserId.Value;
                    query = query.Where(a => a.OwnerUserId == uid);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }
            return query;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<LabourAttendance>>> GetAttendance()
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            return await ApplyAttendanceScope(_context.LabourAttendances.AsNoTracking(), scope)
                .OrderByDescending(a => a.AttendanceDate)
                .ToListAsync();
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<ActionResult<LabourAttendance>> CreateAttendance([FromBody] LabourAttendance attendance)
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            if (string.IsNullOrEmpty(attendance.AttendanceCode))
            {
                var count = await _context.LabourAttendances.CountAsync() + 1;
                attendance.AttendanceCode = $"ATT-{count:D3}";
            }
            attendance.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            attendance.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            _context.LabourAttendances.Add(attendance);
            await _context.SaveChangesAsync();
            return Ok(attendance);
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateAttendance(ulong id, [FromBody] LabourAttendance attendance)
        {
            if (id != attendance.Id) return BadRequest();
            var scope = FinanceScopeResolver.FromPrincipal(User);
            var existing = await ApplyAttendanceScope(_context.LabourAttendances.AsNoTracking(), scope)
                .FirstOrDefaultAsync(a => a.Id == id);
            if (existing == null) return NotFound();

            attendance.OwnerUserId = existing.OwnerUserId;
            attendance.TenantId = existing.TenantId;
            _context.Entry(attendance).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [Authorize(Roles = "Administrator,Admin,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteAttendance(ulong id)
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            var item = await ApplyAttendanceScope(_context.LabourAttendances, scope)
                .FirstOrDefaultAsync(a => a.Id == id);
            if (item == null) return NotFound();
            _context.LabourAttendances.Remove(item);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }

    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class LabourPaymentsController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public LabourPaymentsController(FarmDbContext context)
        {
            _context = context;
        }

        private static IQueryable<LabourPayment> ApplyLabourPaymentScope(IQueryable<LabourPayment> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(p => p.TenantId == tid);
            }
            else
            {
                query = query.Where(p => p.TenantId == null);
            }
            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue)
                {
                    var uid = scope.UserId.Value;
                    query = query.Where(p => p.OwnerUserId == uid);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }
            return query;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<LabourPayment>>> GetPayments()
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            return await ApplyLabourPaymentScope(_context.LabourPayments.AsNoTracking(), scope)
                .OrderByDescending(p => p.PaymentDate)
                .ToListAsync();
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPost]
        public async Task<ActionResult<LabourPayment>> CreatePayment([FromBody] LabourPayment payment)
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            if (string.IsNullOrEmpty(payment.PaymentCode))
            {
                var count = await _context.LabourPayments.CountAsync() + 1;
                payment.PaymentCode = $"LPY-{count:D3}";
            }
            payment.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            payment.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            _context.LabourPayments.Add(payment);
            await _context.SaveChangesAsync();
            return Ok(payment);
        }

        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdatePayment(ulong id, [FromBody] LabourPayment payment)
        {
            if (id != payment.Id) return BadRequest();
            var scope = FinanceScopeResolver.FromPrincipal(User);
            var existing = await ApplyLabourPaymentScope(_context.LabourPayments.AsNoTracking(), scope)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (existing == null) return NotFound();

            payment.OwnerUserId = existing.OwnerUserId;
            payment.TenantId = existing.TenantId;
            _context.Entry(payment).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [Authorize(Roles = "Administrator,Admin,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeletePayment(ulong id)
        {
            var scope = FinanceScopeResolver.FromPrincipal(User);
            var item = await ApplyLabourPaymentScope(_context.LabourPayments, scope)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (item == null) return NotFound();
            _context.LabourPayments.Remove(item);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}

using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services;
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

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        internal static IQueryable<Labour> ApplyLabourScope(IQueryable<Labour> query, FinanceCallerScope scope)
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

        /// <summary>
        /// Server-side worker wage balances (earned from Present/Half Day attendance minus payments).
        /// </summary>
        [HttpGet("balances")]
        public async Task<IActionResult> GetLabourBalances()
        {
            var scope = GetScope();
            var labours = await ApplyLabourScope(_context.Labours.AsNoTracking(), scope).OrderBy(l => l.LabourName).ToListAsync();
            var labourIds = labours.Select(l => l.Id).ToList();

            var earnedByLabour = await _context.LabourAttendances.AsNoTracking()
                .Where(a => labourIds.Contains(a.LabourId) && a.AttendanceStatus != "Absent" && a.AttendanceStatus != "Not Marked")
                .GroupBy(a => a.LabourId)
                .Select(g => new { LabourId = g.Key, Earned = g.Sum(x => x.Amount), DaysWorked = g.Sum(x => x.UnitsWorked) })
                .ToDictionaryAsync(x => x.LabourId);

            var paidByLabour = await _context.LabourPayments.AsNoTracking()
                .Where(p => labourIds.Contains(p.LabourId))
                .GroupBy(p => p.LabourId)
                .Select(g => new { LabourId = g.Key, Paid = g.Sum(x => x.AmountPaid) })
                .ToDictionaryAsync(x => x.LabourId);

            var result = labours.Select(l =>
            {
                var earned = earnedByLabour.TryGetValue(l.Id, out var e) ? e.Earned : 0m;
                var days = earnedByLabour.TryGetValue(l.Id, out var e2) ? e2.DaysWorked : 0m;
                var paid = paidByLabour.TryGetValue(l.Id, out var p) ? p.Paid : 0m;
                return new
                {
                    labourId = l.Id,
                    labourCode = l.LabourCode,
                    labourName = l.LabourName,
                    status = l.Status,
                    dailyRate = l.DailyRate,
                    totalDaysWorked = days,
                    totalEarned = earned,
                    totalPaid = paid,
                    pendingBalance = Math.Max(0m, earned - paid),
                    advanceBalance = Math.Max(0m, paid - earned)
                };
            }).ToList();

            return Ok(result);
        }

        /// <summary>
        /// Server-side labour module executive summary.
        /// </summary>
        [HttpGet("summary")]
        public async Task<IActionResult> GetLabourSummary()
        {
            var scope = GetScope();
            var labours = await ApplyLabourScope(_context.Labours.AsNoTracking(), scope).ToListAsync();
            var labourIds = labours.Select(l => l.Id).ToList();

            var totalEarned = await _context.LabourAttendances.AsNoTracking()
                .Where(a => labourIds.Contains(a.LabourId) && a.AttendanceStatus != "Absent" && a.AttendanceStatus != "Not Marked")
                .SumAsync(a => (decimal?)a.Amount) ?? 0m;

            var totalPaid = await _context.LabourPayments.AsNoTracking()
                .Where(p => labourIds.Contains(p.LabourId))
                .SumAsync(p => (decimal?)p.AmountPaid) ?? 0m;

            var today = DateTime.UtcNow.Date;
            var presentToday = await _context.LabourAttendances.AsNoTracking()
                .CountAsync(a => labourIds.Contains(a.LabourId)
                    && a.AttendanceDate >= today && a.AttendanceDate < today.AddDays(1)
                    && (a.AttendanceStatus == "Present" || a.AttendanceStatus == "Half Day"));

            return Ok(new
            {
                totalWorkers = labours.Count,
                activeWorkers = labours.Count(l => l.Status.Equals("Active", StringComparison.OrdinalIgnoreCase)),
                presentToday,
                totalWagesEarned = totalEarned,
                totalWagesPaid = totalPaid,
                pendingWages = Math.Max(0m, totalEarned - totalPaid)
            });
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<ActionResult<Labour>> CreateLabour([FromBody] Labour labour)
        {
            if (string.IsNullOrWhiteSpace(labour.LabourName))
                return BadRequest(new { message = "LabourName is required." });
            if (labour.DailyRate < 0)
                return BadRequest(new { message = "DailyRate cannot be negative." });
            if (labour.Photo != null && labour.Photo.Length > 2 * 1024 * 1024)
                return BadRequest(new { message = "Photo payload exceeds 2 MB limit." });

            var scope = GetScope();
            labour.Id = 0; // Prevent client-generated ID PK collisions
            if (string.IsNullOrWhiteSpace(labour.LabourCode))
            {
                var maxId = (await _context.Labours.AsNoTracking().MaxAsync(l => (ulong?)l.Id)) ?? 0UL;
                labour.LabourCode = $"LBR-{(maxId + 1):D3}";
            }
            labour.LabourName = labour.LabourName.Trim();
            labour.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            labour.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            labour.CreatedAt = DateTime.UtcNow;
            _context.Labours.Add(labour);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetLabour), new { id = labour.Id }, labour);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateLabour(ulong id, [FromBody] Labour labour)
        {
            if (labour.Id != 0 && id != labour.Id) return BadRequest(new { message = "Labour ID mismatch." });
            if (labour.DailyRate < 0) return BadRequest(new { message = "DailyRate cannot be negative." });

            var scope = GetScope();
            var existing = await ApplyLabourScope(_context.Labours, scope).FirstOrDefaultAsync(l => l.Id == id);
            if (existing == null) return NotFound();

            if (!string.IsNullOrWhiteSpace(labour.LabourCode)) existing.LabourCode = labour.LabourCode.Trim();
            if (!string.IsNullOrWhiteSpace(labour.LabourName)) existing.LabourName = labour.LabourName.Trim();
            existing.Mobile = labour.Mobile?.Trim() ?? existing.Mobile;
            existing.Gender = string.IsNullOrWhiteSpace(labour.Gender) ? existing.Gender : labour.Gender.Trim();
            existing.Village = labour.Village?.Trim() ?? existing.Village;
            existing.DailyRate = labour.DailyRate;
            existing.Status = string.IsNullOrWhiteSpace(labour.Status) ? existing.Status : labour.Status.Trim();
            if (labour.Photo != null) existing.Photo = labour.Photo;
            existing.Notes = labour.Notes;
            existing.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteLabour(ulong id)
        {
            var scope = GetScope();
            var labour = await ApplyLabourScope(_context.Labours, scope).FirstOrDefaultAsync(l => l.Id == id);
            if (labour == null) return NotFound();

            var hasHistory = await _context.LabourAttendances.AnyAsync(a => a.LabourId == id)
                || await _context.LabourPayments.AnyAsync(p => p.LabourId == id);
            if (hasHistory)
            {
                return BadRequest(new { message = "Cannot delete worker with existing attendance or wage payment records. Mark status as Inactive instead." });
            }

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
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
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

        [HttpGet("{id}")]
        public async Task<ActionResult<LabourWorkType>> GetWorkType(ulong id)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var item = await _context.LabourWorkTypes.AsNoTracking().FirstOrDefaultAsync(w => w.Id == id);
            if (item == null) return NotFound();
            if (scope.IsAuthenticated && item.TenantId != null && !string.Equals(item.TenantId, scope.TenantId, StringComparison.OrdinalIgnoreCase))
                return NotFound();
            return Ok(item);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost]
        public async Task<ActionResult<LabourWorkType>> CreateWorkType([FromBody] LabourWorkType workType)
        {
            if (string.IsNullOrWhiteSpace(workType.WorkTypeName))
                return BadRequest(new { message = "WorkTypeName is required." });
            if (workType.DefaultRate < 0)
                return BadRequest(new { message = "DefaultRate cannot be negative." });

            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            workType.Id = 0;
            if (string.IsNullOrWhiteSpace(workType.Code))
            {
                var maxId = (await _context.LabourWorkTypes.AsNoTracking().MaxAsync(w => (ulong?)w.Id)) ?? 0UL;
                workType.Code = $"LWT-{(maxId + 1):D3}";
            }
            workType.WorkTypeName = workType.WorkTypeName.Trim();
            workType.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            workType.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            workType.CreatedAt = DateTime.UtcNow;
            _context.LabourWorkTypes.Add(workType);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetWorkType), new { id = workType.Id }, workType);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateWorkType(ulong id, [FromBody] LabourWorkType workType)
        {
            if (workType.Id != 0 && id != workType.Id) return BadRequest(new { message = "WorkType ID mismatch." });
            if (workType.DefaultRate < 0) return BadRequest(new { message = "DefaultRate cannot be negative." });

            var existing = await _context.LabourWorkTypes.FirstOrDefaultAsync(w => w.Id == id);
            if (existing == null) return NotFound();
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            if (!scope.CanAccessRecord(existing.OwnerUserId, null, existing.TenantId, forWrite: true))
                return Forbid();

            if (!string.IsNullOrWhiteSpace(workType.Code)) existing.Code = workType.Code.Trim();
            if (!string.IsNullOrWhiteSpace(workType.WorkTypeName)) existing.WorkTypeName = workType.WorkTypeName.Trim();
            existing.DefaultRate = workType.DefaultRate;
            existing.Unit = string.IsNullOrWhiteSpace(workType.Unit) ? existing.Unit : workType.Unit.Trim();
            existing.Description = workType.Description;
            existing.Status = string.IsNullOrWhiteSpace(workType.Status) ? existing.Status : workType.Status.Trim();

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteWorkType(ulong id)
        {
            var item = await _context.LabourWorkTypes.FindAsync(id);
            if (item == null) return NotFound();
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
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

        private static void NormalizeAttendanceFinancials(LabourAttendance attendance)
        {
            var status = string.IsNullOrWhiteSpace(attendance.AttendanceStatus) ? "Present" : attendance.AttendanceStatus.Trim();
            attendance.AttendanceStatus = status;

            if (status.Equals("Absent", StringComparison.OrdinalIgnoreCase) ||
                status.Equals("Not Marked", StringComparison.OrdinalIgnoreCase))
            {
                attendance.UnitsWorked = 0m;
                attendance.CalculatedAmount = 0m;
                attendance.Amount = 0m;
            }
            else
            {
                if (status.Equals("Half Day", StringComparison.OrdinalIgnoreCase) && attendance.UnitsWorked <= 0)
                    attendance.UnitsWorked = 0.5m;
                attendance.CalculatedAmount = decimal.Round(attendance.UnitsWorked * attendance.Rate, 2, MidpointRounding.AwayFromZero);
                if (attendance.Amount <= 0) attendance.Amount = attendance.CalculatedAmount;
            }
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<LabourAttendance>>> GetAttendance([FromQuery] DateTime? date = null, [FromQuery] ulong? labourId = null)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var query = ApplyAttendanceScope(_context.LabourAttendances.AsNoTracking(), scope);
            if (date.HasValue)
            {
                var d = date.Value.Date;
                query = query.Where(a => a.AttendanceDate >= d && a.AttendanceDate < d.AddDays(1));
            }
            if (labourId.HasValue) query = query.Where(a => a.LabourId == labourId.Value);

            var rows = await query.OrderByDescending(a => a.AttendanceDate).ThenByDescending(a => a.Id).ToListAsync();
            var labourNames = await LaboursController.ApplyLabourScope(_context.Labours.AsNoTracking(), scope)
                .ToDictionaryAsync(l => l.Id, l => l.LabourName);
            foreach (var r in rows)
            {
                if (labourNames.TryGetValue(r.LabourId, out var name)) r.LabourName = name;
            }
            return Ok(rows);
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<LabourAttendance>> GetAttendanceById(ulong id)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var row = await ApplyAttendanceScope(_context.LabourAttendances.AsNoTracking(), scope)
                .FirstOrDefaultAsync(a => a.Id == id);
            if (row == null) return NotFound();
            var labour = await _context.Labours.AsNoTracking().FirstOrDefaultAsync(l => l.Id == row.LabourId);
            row.LabourName = labour?.LabourName;
            return Ok(row);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<ActionResult<LabourAttendance>> CreateAttendance([FromBody] LabourAttendance attendance)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            if (attendance.AttendanceDate == default)
                return BadRequest(new { message = "AttendanceDate (or date) is required." });
            if (attendance.UnitsWorked < 0 || attendance.Rate < 0 || attendance.Amount < 0)
                return BadRequest(new { message = "UnitsWorked, Rate, and Amount cannot be negative." });

            // Prevent cross-tenant LabourId IDOR
            var labour = await LaboursController.ApplyLabourScope(_context.Labours.AsNoTracking(), scope)
                .FirstOrDefaultAsync(l => l.Id == attendance.LabourId);
            if (labour == null)
                return BadRequest(new { message = $"Labour worker with ID {attendance.LabourId} was not found or is inaccessible." });

            var attDate = attendance.AttendanceDate.Date;
            var dup = await ApplyAttendanceScope(_context.LabourAttendances.AsNoTracking(), scope)
                .AnyAsync(a => a.LabourId == attendance.LabourId && a.AttendanceDate >= attDate && a.AttendanceDate < attDate.AddDays(1));
            if (dup)
                return Conflict(new { message = $"Attendance for '{labour.LabourName}' on {attDate:yyyy-MM-dd} already exists." });

            attendance.Id = 0;
            attendance.AttendanceDate = attDate;
            NormalizeAttendanceFinancials(attendance);

            if (string.IsNullOrWhiteSpace(attendance.AttendanceCode))
            {
                var maxId = (await _context.LabourAttendances.AsNoTracking().MaxAsync(a => (ulong?)a.Id)) ?? 0UL;
                attendance.AttendanceCode = $"ATT-{(maxId + 1):D3}";
            }
            attendance.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            attendance.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            attendance.CreatedAt = DateTime.UtcNow;

            _context.LabourAttendances.Add(attendance);
            await _context.SaveChangesAsync();
            attendance.LabourName = labour.LabourName;
            return CreatedAtAction(nameof(GetAttendanceById), new { id = attendance.Id }, attendance);
        }

        /// <summary>
        /// Atomic daily attendance batch upsert enforcing (TenantId, LabourId, AttendanceDate) uniqueness.
        /// </summary>
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost("batch")]
        public async Task<IActionResult> UpsertBatch([FromBody] List<LabourAttendance> items)
        {
            if (items == null || items.Count == 0)
                return BadRequest(new { message = "At least one attendance entry is required." });

            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var allowedLabours = await LaboursController.ApplyLabourScope(_context.Labours.AsNoTracking(), scope)
                .ToDictionaryAsync(l => l.Id, l => l.LabourName);

            foreach (var item in items)
            {
                if (item.AttendanceDate == default)
                    return BadRequest(new { message = "Every batch entry must have a valid date." });
                if (!allowedLabours.ContainsKey(item.LabourId))
                    return BadRequest(new { message = $"Labour worker with ID {item.LabourId} was not found or is inaccessible." });
                if (item.UnitsWorked < 0 || item.Rate < 0 || item.Amount < 0)
                    return BadRequest(new { message = "UnitsWorked, Rate, and Amount cannot be negative." });
            }

            var saved = await EfTransactionHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                var results = new List<LabourAttendance>();
                var maxId = (await _context.LabourAttendances.AsNoTracking().MaxAsync(a => (ulong?)a.Id)) ?? 0UL;

                foreach (var item in items)
                {
                    var d = item.AttendanceDate.Date;
                    var existing = await ApplyAttendanceScope(_context.LabourAttendances, scope)
                        .FirstOrDefaultAsync(a => a.LabourId == item.LabourId && a.AttendanceDate >= d && a.AttendanceDate < d.AddDays(1));

                    NormalizeAttendanceFinancials(item);

                    if (existing != null)
                    {
                        existing.AttendanceStatus = item.AttendanceStatus;
                        existing.FarmName = item.FarmName ?? existing.FarmName;
                        existing.CropName = item.CropName ?? existing.CropName;
                        existing.WorkType = item.WorkType ?? existing.WorkType;
                        existing.WorkBasis = string.IsNullOrWhiteSpace(item.WorkBasis) ? existing.WorkBasis : item.WorkBasis;
                        existing.UnitsWorked = item.UnitsWorked;
                        existing.Rate = item.Rate;
                        existing.CalculatedAmount = item.CalculatedAmount;
                        existing.Amount = item.Amount;
                        existing.Notes = item.Notes;
                        existing.LabourName = allowedLabours[item.LabourId];
                        results.Add(existing);
                    }
                    else
                    {
                        maxId++;
                        item.Id = 0;
                        item.AttendanceDate = d;
                        item.AttendanceCode = string.IsNullOrWhiteSpace(item.AttendanceCode) ? $"ATT-{maxId:D3}" : item.AttendanceCode.Trim();
                        item.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
                        item.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
                        item.CreatedAt = DateTime.UtcNow;
                        _context.LabourAttendances.Add(item);
                        item.LabourName = allowedLabours[item.LabourId];
                        results.Add(item);
                    }
                }

                await _context.SaveChangesAsync();
                return results;
            });

            return Ok(new { success = true, count = saved.Count, items = saved });
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateAttendance(ulong id, [FromBody] LabourAttendance attendance)
        {
            if (attendance.Id != 0 && id != attendance.Id) return BadRequest(new { message = "Attendance ID mismatch." });
            if (attendance.UnitsWorked < 0 || attendance.Rate < 0 || attendance.Amount < 0)
                return BadRequest(new { message = "UnitsWorked, Rate, and Amount cannot be negative." });

            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var existing = await ApplyAttendanceScope(_context.LabourAttendances, scope)
                .FirstOrDefaultAsync(a => a.Id == id);
            if (existing == null) return NotFound();

            if (attendance.LabourId != existing.LabourId)
            {
                var labourExists = await LaboursController.ApplyLabourScope(_context.Labours.AsNoTracking(), scope)
                    .AnyAsync(l => l.Id == attendance.LabourId);
                if (!labourExists) return BadRequest(new { message = $"Labour worker {attendance.LabourId} not found or inaccessible." });
            }

            if (attendance.AttendanceDate != default) existing.AttendanceDate = attendance.AttendanceDate.Date;
            existing.LabourId = attendance.LabourId;
            existing.AttendanceStatus = string.IsNullOrWhiteSpace(attendance.AttendanceStatus) ? existing.AttendanceStatus : attendance.AttendanceStatus.Trim();
            existing.FarmName = attendance.FarmName ?? existing.FarmName;
            existing.CropName = attendance.CropName ?? existing.CropName;
            existing.WorkType = attendance.WorkType ?? existing.WorkType;
            existing.WorkBasis = string.IsNullOrWhiteSpace(attendance.WorkBasis) ? existing.WorkBasis : attendance.WorkBasis.Trim();
            existing.UnitsWorked = attendance.UnitsWorked;
            existing.Rate = attendance.Rate;
            existing.Amount = attendance.Amount;
            existing.Notes = attendance.Notes;
            NormalizeAttendanceFinancials(existing);

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteAttendance(ulong id)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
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
        private readonly IBankAccountService? _bankAccountService;

        public LabourPaymentsController(FarmDbContext context, IBankAccountService? bankAccountService = null)
        {
            _context = context;
            _bankAccountService = bankAccountService;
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
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var rows = await ApplyLabourPaymentScope(_context.LabourPayments.AsNoTracking(), scope)
                .OrderByDescending(p => p.PaymentDate)
                .ThenByDescending(p => p.Id)
                .ToListAsync();
            var labourNames = await LaboursController.ApplyLabourScope(_context.Labours.AsNoTracking(), scope)
                .ToDictionaryAsync(l => l.Id, l => l.LabourName);
            foreach (var r in rows)
            {
                if (labourNames.TryGetValue(r.LabourId, out var name)) r.LabourName = name;
            }
            return Ok(rows);
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<LabourPayment>> GetPaymentById(ulong id)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var row = await ApplyLabourPaymentScope(_context.LabourPayments.AsNoTracking(), scope)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (row == null) return NotFound();
            var labour = await _context.Labours.AsNoTracking().FirstOrDefaultAsync(l => l.Id == row.LabourId);
            row.LabourName = labour?.LabourName;
            return Ok(row);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost]
        public async Task<ActionResult<LabourPayment>> CreatePayment([FromBody] LabourPayment payment)
        {
            if (payment.AmountPaid <= 0)
                return BadRequest(new { message = "AmountPaid must be greater than zero." });
            if (payment.PeriodStart.HasValue && payment.PeriodEnd.HasValue && payment.PeriodStart.Value > payment.PeriodEnd.Value)
                return BadRequest(new { message = "PeriodStart cannot be after PeriodEnd." });

            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var labour = await LaboursController.ApplyLabourScope(_context.Labours.AsNoTracking(), scope)
                .FirstOrDefaultAsync(l => l.Id == payment.LabourId);
            if (labour == null)
                return BadRequest(new { message = $"Labour worker with ID {payment.LabourId} was not found or is inaccessible." });

            payment.Id = 0;
            if (payment.PaymentDate == default) payment.PaymentDate = DateTime.UtcNow;
            if (string.IsNullOrWhiteSpace(payment.PaymentCode))
            {
                var maxId = (await _context.LabourPayments.AsNoTracking().MaxAsync(p => (ulong?)p.Id)) ?? 0UL;
                payment.PaymentCode = $"LPY-{(maxId + 1):D3}";
            }
            payment.OwnerUserId = scope.IsAuthenticated ? scope.UserId : null;
            payment.TenantId = scope.IsAuthenticated ? scope.TenantId : null;
            payment.CreatedAt = DateTime.UtcNow;

            var created = await EfTransactionHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                _context.LabourPayments.Add(payment);
                await _context.SaveChangesAsync();

                // Debit Bank or Cash account when specified
                if (_bankAccountService != null && payment.BankAccountId.HasValue && payment.BankAccountId.Value > 0)
                {
                    await _bankAccountService.RecordMovementAsync("bank", payment.BankAccountId.Value, isWithdrawal: true, new FarmManagementApi.DTOs.CreateBankTransactionDto
                    {
                        Amount = payment.AmountPaid,
                        TransactionDate = payment.PaymentDate,
                        TransactionType = "LabourPayment",
                        Mode = payment.PaymentMode,
                        ReferenceNo = payment.PaymentCode,
                        Remarks = $"Labour wage payment to {labour.LabourName}"
                    });
                }
                else if (_bankAccountService != null && payment.CashAccountId.HasValue && payment.CashAccountId.Value > 0)
                {
                    await _bankAccountService.RecordMovementAsync("cash", payment.CashAccountId.Value, isWithdrawal: true, new FarmManagementApi.DTOs.CreateBankTransactionDto
                    {
                        Amount = payment.AmountPaid,
                        TransactionDate = payment.PaymentDate,
                        TransactionType = "LabourPayment",
                        Mode = payment.PaymentMode,
                        ReferenceNo = payment.PaymentCode,
                        Remarks = $"Labour wage payment to {labour.LabourName}"
                    });
                }

                return payment;
            });

            created.LabourName = labour.LabourName;
            return CreatedAtAction(nameof(GetPaymentById), new { id = created.Id }, created);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdatePayment(ulong id, [FromBody] LabourPayment payment)
        {
            if (payment.Id != 0 && id != payment.Id) return BadRequest(new { message = "Payment ID mismatch." });
            if (payment.AmountPaid <= 0) return BadRequest(new { message = "AmountPaid must be greater than zero." });
            if (payment.PeriodStart.HasValue && payment.PeriodEnd.HasValue && payment.PeriodStart.Value > payment.PeriodEnd.Value)
                return BadRequest(new { message = "PeriodStart cannot be after PeriodEnd." });

            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var existing = await ApplyLabourPaymentScope(_context.LabourPayments, scope)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (existing == null) return NotFound();

            if (payment.LabourId != existing.LabourId)
            {
                var labourExists = await LaboursController.ApplyLabourScope(_context.Labours.AsNoTracking(), scope)
                    .AnyAsync(l => l.Id == payment.LabourId);
                if (!labourExists) return BadRequest(new { message = $"Labour worker {payment.LabourId} not found or inaccessible." });
            }

            await EfTransactionHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                // Reverse previous treasury account impact if linked
                if (_bankAccountService != null && existing.BankAccountId.HasValue && existing.BankAccountId.Value > 0)
                {
                    await _bankAccountService.RecordMovementAsync("bank", existing.BankAccountId.Value, isWithdrawal: false, new FarmManagementApi.DTOs.CreateBankTransactionDto
                    {
                        Amount = existing.AmountPaid,
                        TransactionDate = DateTime.UtcNow,
                        TransactionType = "LabourPaymentReversal",
                        Mode = existing.PaymentMode,
                        ReferenceNo = existing.PaymentCode,
                        Remarks = "Reversal before wage payment update"
                    });
                }
                else if (_bankAccountService != null && existing.CashAccountId.HasValue && existing.CashAccountId.Value > 0)
                {
                    await _bankAccountService.RecordMovementAsync("cash", existing.CashAccountId.Value, isWithdrawal: false, new FarmManagementApi.DTOs.CreateBankTransactionDto
                    {
                        Amount = existing.AmountPaid,
                        TransactionDate = DateTime.UtcNow,
                        TransactionType = "LabourPaymentReversal",
                        Mode = existing.PaymentMode,
                        ReferenceNo = existing.PaymentCode,
                        Remarks = "Reversal before wage payment update"
                    });
                }

                existing.LabourId = payment.LabourId;
                if (payment.PaymentDate != default) existing.PaymentDate = payment.PaymentDate;
                existing.AmountPaid = payment.AmountPaid;
                existing.PaymentMode = string.IsNullOrWhiteSpace(payment.PaymentMode) ? existing.PaymentMode : payment.PaymentMode.Trim();
                existing.BankAccountId = payment.BankAccountId;
                existing.CashAccountId = payment.CashAccountId;
                existing.ReferenceNo = payment.ReferenceNo;
                existing.PeriodStart = payment.PeriodStart;
                existing.PeriodEnd = payment.PeriodEnd;
                existing.Notes = payment.Notes;

                if (_bankAccountService != null && existing.BankAccountId.HasValue && existing.BankAccountId.Value > 0)
                {
                    await _bankAccountService.RecordMovementAsync("bank", existing.BankAccountId.Value, isWithdrawal: true, new FarmManagementApi.DTOs.CreateBankTransactionDto
                    {
                        Amount = existing.AmountPaid,
                        TransactionDate = existing.PaymentDate,
                        TransactionType = "LabourPayment",
                        Mode = existing.PaymentMode,
                        ReferenceNo = existing.PaymentCode,
                        Remarks = "Updated labour wage payment"
                    });
                }
                else if (_bankAccountService != null && existing.CashAccountId.HasValue && existing.CashAccountId.Value > 0)
                {
                    await _bankAccountService.RecordMovementAsync("cash", existing.CashAccountId.Value, isWithdrawal: true, new FarmManagementApi.DTOs.CreateBankTransactionDto
                    {
                        Amount = existing.AmountPaid,
                        TransactionDate = existing.PaymentDate,
                        TransactionType = "LabourPayment",
                        Mode = existing.PaymentMode,
                        ReferenceNo = existing.PaymentCode,
                        Remarks = "Updated labour wage payment"
                    });
                }

                await _context.SaveChangesAsync();
                return existing;
            });

            return Ok(existing);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeletePayment(ulong id)
        {
            var scope = FinanceScopeResolver.FromHttpContext(HttpContext);
            var item = await ApplyLabourPaymentScope(_context.LabourPayments, scope)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (item == null) return NotFound();

            if (item.FinancePaymentId.HasValue || (item.ReferenceNo != null && item.ReferenceNo.StartsWith("PAY-", StringComparison.OrdinalIgnoreCase)))
            {
                return BadRequest(new { message = "This labour payment is linked to a Finance Payment voucher. Cancel or delete it from Finance > Payments instead." });
            }

            await EfTransactionHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                if (_bankAccountService != null && item.BankAccountId.HasValue && item.BankAccountId.Value > 0)
                {
                    await _bankAccountService.RecordMovementAsync("bank", item.BankAccountId.Value, isWithdrawal: false, new FarmManagementApi.DTOs.CreateBankTransactionDto
                    {
                        Amount = item.AmountPaid,
                        TransactionDate = DateTime.UtcNow,
                        TransactionType = "LabourPaymentReversal",
                        Mode = item.PaymentMode,
                        ReferenceNo = item.PaymentCode,
                        Remarks = "Reversal of deleted labour wage payment"
                    });
                }
                else if (_bankAccountService != null && item.CashAccountId.HasValue && item.CashAccountId.Value > 0)
                {
                    await _bankAccountService.RecordMovementAsync("cash", item.CashAccountId.Value, isWithdrawal: false, new FarmManagementApi.DTOs.CreateBankTransactionDto
                    {
                        Amount = item.AmountPaid,
                        TransactionDate = DateTime.UtcNow,
                        TransactionType = "LabourPaymentReversal",
                        Mode = item.PaymentMode,
                        ReferenceNo = item.PaymentCode,
                        Remarks = "Reversal of deleted labour wage payment"
                    });
                }

                _context.LabourPayments.Remove(item);
                await _context.SaveChangesAsync();
                return true;
            });

            return NoContent();
        }
    }
}

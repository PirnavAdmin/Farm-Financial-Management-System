using Agriman.Machinery.Api.Data;
using Agriman.Machinery.Api.Models;
using FarmManagementApi.DTOs;
using FarmManagementApi.Services;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Agriman.Machinery.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/machinery-rentals")]
[Tags("13. Machinery & Equipment (Module 13)")]
public class MachineryRentalsController : ControllerBase
{
    private readonly MachineryDbContext _db;
    private readonly IBankAccountService? _bankAccountService;

    public MachineryRentalsController(MachineryDbContext db, IBankAccountService? bankAccountService = null)
    {
        _db = db;
        _bankAccountService = bankAccountService;
    }

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

    private IQueryable<MachineryRental> ScopedRentals(FinanceCallerScope scope)
    {
        var query = _db.MachineryRentals.AsQueryable();
        if (!scope.IsAuthenticated) return query;
        if (!string.IsNullOrWhiteSpace(scope.TenantId))
        {
            var tid = scope.TenantId;
            query = query.Where(r => r.TenantId == tid);
        }
        else
        {
            query = query.Where(r => r.TenantId == null);
        }
        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue && scope.FarmerId.HasValue)
                query = query.Where(r => r.OwnerUserId == scope.UserId.Value || r.FarmerId == scope.FarmerId.Value);
            else if (scope.UserId.HasValue)
                query = query.Where(r => r.OwnerUserId == scope.UserId.Value);
            else if (scope.FarmerId.HasValue)
                query = query.Where(r => r.FarmerId == scope.FarmerId.Value);
            else
                query = query.Where(_ => false);
        }
        return query;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll(
        [FromQuery] int? machineryId = null,
        [FromQuery] int? farmerId = null,
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        CancellationToken ct = default)
    {
        var query = ScopedRentals(GetScope()).AsNoTracking();
        if (machineryId.HasValue) query = query.Where(r => r.MachineryId == machineryId.Value);
        if (farmerId.HasValue) query = query.Where(r => r.FarmerId == farmerId.Value);
        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var st = status.Trim().ToLower();
            query = query.Where(r => r.Status.ToLower() == st);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(r => r.RentalCode.ToLower().Contains(s) || r.MachineName.ToLower().Contains(s) || r.FarmerName.ToLower().Contains(s));
        }

        var items = await query.OrderByDescending(r => r.StartDateTime).ThenByDescending(r => r.Id).ToListAsync(ct);
        return Ok(new
        {
            totalCount = items.Count,
            totalRevenue = items.Where(r => r.Status != "Cancelled").Sum(r => r.TotalCharge),
            items
        });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id, CancellationToken ct)
    {
        var item = await ScopedRentals(GetScope()).AsNoTracking().FirstOrDefaultAsync(r => r.Id == id, ct);
        if (item == null) return NotFound(new { message = $"Machinery rental {id} not found." });
        return Ok(item);
    }

    internal static bool IsNonRentableStatus(string? status)
    {
        if (string.IsNullOrWhiteSpace(status)) return false;
        var s = status.Trim();
        return s.Equals("Under Repair", StringComparison.OrdinalIgnoreCase)
            || s.Equals("Under Maintenance", StringComparison.OrdinalIgnoreCase)
            || s.Equals("Retired", StringComparison.OrdinalIgnoreCase)
            || s.Equals("Inactive", StringComparison.OrdinalIgnoreCase)
            || s.Equals("Out of Service", StringComparison.OrdinalIgnoreCase)
            || s.Equals("Sold", StringComparison.OrdinalIgnoreCase);
    }

    [HttpGet("availability")]
    public async Task<IActionResult> CheckAvailability(
        [FromQuery] int machineryId,
        [FromQuery] DateTime startDateTime,
        [FromQuery] DateTime endDateTime,
        [FromQuery] int? excludeRentalId = null,
        CancellationToken ct = default)
    {
        if (endDateTime <= startDateTime)
            return BadRequest(new { message = "EndDateTime must be after StartDateTime." });

        var scope = GetScope();
        var machine = await MachineryController.ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope)
            .FirstOrDefaultAsync(m => m.Id == machineryId, ct);
        if (machine != null && IsNonRentableStatus(machine.Status))
        {
            return Ok(new
            {
                available = false,
                reason = $"Machine is currently '{machine.Status}' and unavailable for rentals.",
                conflicts = Array.Empty<object>()
            });
        }

        var conflicts = await ScopedRentals(scope).AsNoTracking()
            .Where(r => r.MachineryId == machineryId
                && r.Status != "Cancelled" && r.Status != "Completed"
                && (!excludeRentalId.HasValue || r.Id != excludeRentalId.Value)
                && r.StartDateTime < endDateTime && r.EndDateTime > startDateTime)
            .Select(r => new { r.Id, r.RentalCode, r.FarmerName, r.StartDateTime, r.EndDateTime, r.Status })
            .ToListAsync(ct);

        return Ok(new { available = conflicts.Count == 0, conflicts });
    }

    [HttpPost]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<IActionResult> Create([FromBody] MachineryRental model, CancellationToken ct)
    {
        var scope = GetScope();
        if (model == null || model.MachineryId <= 0)
            return BadRequest(new { message = "MachineryId is required." });
        if (string.IsNullOrWhiteSpace(model.FarmerName))
            return BadRequest(new { message = "FarmerName is required." });
        if (model.EndDateTime <= model.StartDateTime)
            return BadRequest(new { message = "EndDateTime must be after StartDateTime." });
        if (model.Rate < 0)
            return BadRequest(new { message = "Rate cannot be negative." });

        var machine = await MachineryController.ApplyMachineryScope(_db.Machineries, scope)
            .FirstOrDefaultAsync(m => m.Id == model.MachineryId, ct);
        if (machine == null)
            return BadRequest(new { message = $"Machinery {model.MachineryId} not found or inaccessible." });

        var requestedStatus = string.IsNullOrWhiteSpace(model.Status) ? "Active" : model.Status.Trim();
        var isTerminal = requestedStatus.Equals("Cancelled", StringComparison.OrdinalIgnoreCase)
            || requestedStatus.Equals("Completed", StringComparison.OrdinalIgnoreCase);
        if (!isTerminal && IsNonRentableStatus(machine.Status))
            return BadRequest(new { message = $"'{machine.MachineName}' is currently '{machine.Status}' and cannot be rented." });

        var hasConflict = !isTerminal && await ScopedRentals(scope).AsNoTracking()
            .AnyAsync(r => r.MachineryId == model.MachineryId
                && r.Status != "Cancelled" && r.Status != "Completed"
                && r.StartDateTime < model.EndDateTime && r.EndDateTime > model.StartDateTime, ct);
        if (hasConflict)
            return Conflict(new { message = $"'{machine.MachineName}' already has an overlapping booking in the selected time window." });

        var maxId = (await _db.MachineryRentals.AsNoTracking().MaxAsync(r => (int?)r.Id, ct)) ?? 0;
        var spanHours = decimal.Round((decimal)(model.EndDateTime - model.StartDateTime).TotalHours, 2, MidpointRounding.AwayFromZero);
        var hours = model.HourlyDuration > 0 ? model.HourlyDuration : spanHours;

        var totalCharge = ComputeCharge(model.UsageBasis, hours, spanHours, model.LandArea, model.Rate, model.TotalCharge);

        var rental = new MachineryRental
        {
            RentalCode = string.IsNullOrWhiteSpace(model.RentalCode) ? $"RNT-{DateTime.UtcNow:yyyy}-{(maxId + 1):D4}" : model.RentalCode.Trim(),
            MachineryId = machine.Id,
            MachineName = machine.MachineName,
            FarmerId = model.FarmerId,
            FarmerName = model.FarmerName.Trim(),
            FarmerContact = model.FarmerContact?.Trim(),
            LandArea = model.LandArea,
            LandUnit = string.IsNullOrWhiteSpace(model.LandUnit) ? "Acres" : model.LandUnit.Trim(),
            StartDateTime = model.StartDateTime,
            EndDateTime = model.EndDateTime,
            UsageBasis = string.IsNullOrWhiteSpace(model.UsageBasis) ? "Hourly" : model.UsageBasis.Trim(),
            HourlyDuration = hours,
            Rate = model.Rate,
            TotalCharge = totalCharge,
            Purpose = model.Purpose?.Trim(),
            PhotosJson = model.PhotosJson,
            Notes = model.Notes?.Trim(),
            Status = string.IsNullOrWhiteSpace(model.Status) ? "Active" : model.Status.Trim(),
            PaymentStatus = string.IsNullOrWhiteSpace(model.PaymentStatus) ? "Pending" : model.PaymentStatus.Trim(),
            BankAccountId = model.BankAccountId,
            CashAccountId = model.CashAccountId,
            OwnerUserId = scope.IsAuthenticated ? scope.UserId : null,
            TenantId = scope.IsAuthenticated ? scope.TenantId : null,
            CreatedAt = DateTime.UtcNow
        };

        _db.MachineryRentals.Add(rental);
        if (rental.Status.Equals("Active", StringComparison.OrdinalIgnoreCase))
        {
            machine.Status = "Rented/In Use";
            machine.UpdatedAt = DateTime.UtcNow;
        }
        await _db.SaveChangesAsync(ct);

        await SyncRentalReceiptAsync(rental, isReversal: false, ct);
        return CreatedAtAction(nameof(GetById), new { id = rental.Id }, rental);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<IActionResult> Update(int id, [FromBody] MachineryRental model, CancellationToken ct)
    {
        var scope = GetScope();
        var existing = await ScopedRentals(scope).FirstOrDefaultAsync(r => r.Id == id, ct);
        if (existing == null) return NotFound(new { message = $"Machinery rental {id} not found." });

        if (model.EndDateTime <= model.StartDateTime)
            return BadRequest(new { message = "EndDateTime must be after StartDateTime." });
        if (model.Rate < 0)
            return BadRequest(new { message = "Rate cannot be negative." });

        var machine = await MachineryController.ApplyMachineryScope(_db.Machineries, scope)
            .FirstOrDefaultAsync(m => m.Id == (model.MachineryId > 0 ? model.MachineryId : existing.MachineryId), ct);
        if (machine == null) return BadRequest(new { message = "Machinery not found or inaccessible." });

        var nextStatus = string.IsNullOrWhiteSpace(model.Status) ? existing.Status : model.Status.Trim();
        if (!nextStatus.Equals("Cancelled", StringComparison.OrdinalIgnoreCase) && !nextStatus.Equals("Completed", StringComparison.OrdinalIgnoreCase))
        {
            if (IsNonRentableStatus(machine.Status))
                return BadRequest(new { message = $"'{machine.MachineName}' is currently '{machine.Status}' and cannot be rented." });

            var hasConflict = await ScopedRentals(scope).AsNoTracking()
                .AnyAsync(r => r.Id != id && r.MachineryId == machine.Id
                    && r.Status != "Cancelled" && r.Status != "Completed"
                    && r.StartDateTime < model.EndDateTime && r.EndDateTime > model.StartDateTime, ct);
            if (hasConflict)
                return Conflict(new { message = $"'{machine.MachineName}' has an overlapping booking in the selected time window." });
        }

        await SyncRentalReceiptAsync(existing, isReversal: true, ct);

        existing.MachineryId = machine.Id;
        existing.MachineName = machine.MachineName;
        existing.FarmerId = model.FarmerId;
        if (!string.IsNullOrWhiteSpace(model.FarmerName)) existing.FarmerName = model.FarmerName.Trim();
        existing.FarmerContact = model.FarmerContact?.Trim();
        existing.LandArea = model.LandArea;
        existing.LandUnit = string.IsNullOrWhiteSpace(model.LandUnit) ? existing.LandUnit : model.LandUnit.Trim();
        existing.StartDateTime = model.StartDateTime;
        existing.EndDateTime = model.EndDateTime;
        existing.UsageBasis = string.IsNullOrWhiteSpace(model.UsageBasis) ? existing.UsageBasis : model.UsageBasis.Trim();
        var spanHours = decimal.Round((decimal)(model.EndDateTime - model.StartDateTime).TotalHours, 2, MidpointRounding.AwayFromZero);
        existing.HourlyDuration = model.HourlyDuration > 0 ? model.HourlyDuration : spanHours;
        existing.Rate = model.Rate;
        existing.TotalCharge = ComputeCharge(existing.UsageBasis, existing.HourlyDuration, spanHours, existing.LandArea, existing.Rate, model.TotalCharge);
        existing.Purpose = model.Purpose?.Trim();
        if (model.PhotosJson != null) existing.PhotosJson = model.PhotosJson;
        existing.Notes = model.Notes?.Trim();
        existing.Status = nextStatus;
        existing.PaymentStatus = string.IsNullOrWhiteSpace(model.PaymentStatus) ? existing.PaymentStatus : model.PaymentStatus.Trim();
        existing.BankAccountId = model.BankAccountId;
        existing.CashAccountId = model.CashAccountId;
        existing.UpdatedAt = DateTime.UtcNow;

        await SyncMachineStatusAsync(machine, id, nextStatus, ct);
        await _db.SaveChangesAsync(ct);
        await SyncRentalReceiptAsync(existing, isReversal: false, ct);

        return Ok(existing);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var scope = GetScope();
        var existing = await ScopedRentals(scope).FirstOrDefaultAsync(r => r.Id == id, ct);
        if (existing == null) return NotFound(new { message = $"Machinery rental {id} not found." });

        await SyncRentalReceiptAsync(existing, isReversal: true, ct);
        var machine = await _db.Machineries.FirstOrDefaultAsync(m => m.Id == existing.MachineryId, ct);
        _db.MachineryRentals.Remove(existing);
        if (machine != null) await SyncMachineStatusAsync(machine, id, "Cancelled", ct);
        await _db.SaveChangesAsync(ct);

        return NoContent();
    }

    private async Task SyncMachineStatusAsync(Models.Machinery machine, int currentRentalId, string currentStatus, CancellationToken ct)
    {
        if (currentStatus.Equals("Active", StringComparison.OrdinalIgnoreCase))
        {
            machine.Status = "Rented/In Use";
            machine.UpdatedAt = DateTime.UtcNow;
            return;
        }

        var otherActive = await _db.MachineryRentals.AsNoTracking()
            .AnyAsync(r => r.Id != currentRentalId && r.MachineryId == machine.Id && r.Status == "Active", ct);
        if (!otherActive && machine.Status.Equals("Rented/In Use", StringComparison.OrdinalIgnoreCase))
        {
            machine.Status = "Available";
            machine.UpdatedAt = DateTime.UtcNow;
        }
    }

    private async Task SyncRentalReceiptAsync(MachineryRental rental, bool isReversal, CancellationToken ct)
    {
        if (_bankAccountService == null || !rental.PaymentStatus.Equals("Paid", StringComparison.OrdinalIgnoreCase) || rental.TotalCharge <= 0)
            return;

        var txType = isReversal ? "MachineryRentalReversal" : "MachineryRentalIncome";
        var notes = isReversal ? $"Reversal of machinery rental {rental.RentalCode}" : $"Machinery rental {rental.RentalCode} ({rental.FarmerName})";

        if (rental.BankAccountId.HasValue && rental.BankAccountId.Value > 0)
        {
            await _bankAccountService.RecordMovementAsync("bank", rental.BankAccountId.Value, isWithdrawal: isReversal, new CreateBankTransactionDto
            {
                Amount = rental.TotalCharge,
                TransactionDate = isReversal ? DateTime.UtcNow : rental.StartDateTime,
                TransactionType = txType,
                Mode = "Bank Transfer",
                ReferenceNo = rental.RentalCode,
                Remarks = notes
            }, ct);
        }
        else if (rental.CashAccountId.HasValue && rental.CashAccountId.Value > 0)
        {
            await _bankAccountService.RecordMovementAsync("cash", rental.CashAccountId.Value, isWithdrawal: isReversal, new CreateBankTransactionDto
            {
                Amount = rental.TotalCharge,
                TransactionDate = isReversal ? DateTime.UtcNow : rental.StartDateTime,
                TransactionType = txType,
                Mode = "Cash",
                ReferenceNo = rental.RentalCode,
                Remarks = notes
            }, ct);
        }
    }

    private static decimal ComputeCharge(string? basis, decimal hours, decimal spanHours, decimal? landArea, decimal rate, decimal providedTotal)
    {
        if (rate <= 0) return Math.Max(0m, providedTotal);
        var b = (basis ?? "Hourly").Trim().ToLowerInvariant();
        if (b.Contains("fixed"))
            return decimal.Round(rate, 2, MidpointRounding.AwayFromZero);
        if (b.Contains("acre") && landArea.HasValue && landArea.Value > 0)
            return decimal.Round(landArea.Value * rate, 2, MidpointRounding.AwayFromZero);
        if (b.Contains("day"))
            return decimal.Round(Math.Max(1m, Math.Ceiling(spanHours / 24m)) * rate, 2, MidpointRounding.AwayFromZero);
        return decimal.Round(hours * rate, 2, MidpointRounding.AwayFromZero);
    }
}

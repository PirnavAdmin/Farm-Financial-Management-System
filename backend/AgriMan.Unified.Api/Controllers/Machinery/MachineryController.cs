using Agriman.Machinery.Api.Data;
using Agriman.Machinery.Api.DTOs;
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
[Route("api/[controller]")]
[Tags("13. Machinery & Equipment (Module 13)")]
public class MachineryController : ControllerBase
{
    private readonly MachineryDbContext _db;
    private readonly IBankAccountService? _bankAccountService;

    private static readonly List<string> DefaultMachineTypes =
    [
        "Tractor",
        "Harvester",
        "Rotavator",
        "Cultivator",
        "Plough",
        "Seeder",
        "Sprayer",
        "Drone",
        "Drone Spraying Machine",
        "Thresher",
        "Water Pump",
        "Trailer",
        "Other"
    ];

    private static readonly List<string> DefaultFuelTypes =
    [
        "Diesel", "Petrol", "Electric", "CNG", "Hybrid", "None"
    ];

    private static readonly List<string> DefaultStatuses =
    [
        "Available", "Active", "Rented/In Use", "Under Maintenance", "Under Repair",
        "Idle", "Out of Service", "Retired", "Sold"
    ];

    public MachineryController(MachineryDbContext db, IBankAccountService? bankAccountService = null)
    {
        _db = db;
        _bankAccountService = bankAccountService;
    }

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

    internal static IQueryable<Models.Machinery> ApplyMachineryScope(IQueryable<Models.Machinery> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        if (!string.IsNullOrWhiteSpace(scope.TenantId))
        {
            var tid = scope.TenantId;
            query = query.Where(m => m.TenantId == tid);
        }
        else
        {
            query = query.Where(m => m.TenantId == null);
        }
        if (scope.RequiresOwnerFilter)
        {
            query = scope.UserId.HasValue
                ? query.Where(m => m.OwnerUserId == scope.UserId.Value)
                : query.Where(_ => false);
        }
        return query;
    }

    [HttpGet]
    public async Task<ActionResult<MachineryListResponse>> GetAll(
        [FromQuery] string? search,
        [FromQuery] string? machineType,
        [FromQuery] string? fuelType,
        [FromQuery] string? status,
        CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var baseQuery = ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope);
        var totalMachines = await baseQuery.CountAsync(cancellationToken);
        var expenseTypesCount = await _db.MachineryExpenseTypes.CountAsync(t => t.IsActive, cancellationToken);

        var query = baseQuery;

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(m =>
                m.MachineName.ToLower().Contains(term) ||
                m.MachineType.ToLower().Contains(term) ||
                (m.MachineCode != null && m.MachineCode.ToLower().Contains(term)) ||
                (m.RegistrationNo != null && m.RegistrationNo.ToLower().Contains(term)) ||
                (m.SerialNumber != null && m.SerialNumber.ToLower().Contains(term)) ||
                (m.FuelType != null && m.FuelType.ToLower().Contains(term)) ||
                (m.Manufacturer != null && m.Manufacturer.ToLower().Contains(term)) ||
                m.Status.ToLower().Contains(term));
        }

        if (!string.IsNullOrWhiteSpace(machineType))
        {
            var typeFilter = machineType.Trim();
            query = query.Where(m => m.MachineType == typeFilter);
        }

        if (!string.IsNullOrWhiteSpace(fuelType))
        {
            var fuelFilter = fuelType.Trim();
            query = query.Where(m => m.FuelType == fuelFilter);
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            var statusFilter = status.Trim();
            query = query.Where(m => m.Status == statusFilter);
        }

        var items = await query
            .OrderByDescending(m => m.CreatedAt)
            .ThenByDescending(m => m.Id)
            .Select(m => new MachineryDto
            {
                Id = m.Id,
                MachineCode = m.MachineCode ?? $"MCH-{m.Id:D3}",
                MachineName = m.MachineName,
                MachineType = m.MachineType,
                RegistrationNo = m.RegistrationNo,
                PurchaseDate = m.PurchaseDate,
                PurchaseCost = m.PurchaseCost,
                CurrentValue = m.CurrentValue,
                FuelType = m.FuelType,
                Status = m.Status,
                ModelNumber = m.ModelNumber,
                Manufacturer = m.Manufacturer,
                Notes = m.Notes,
                RentalRate = m.RentalRate,
                RentalBasis = m.RentalBasis,
                PhotosJson = m.PhotosJson,
                SerialNumber = m.SerialNumber,
                TankCapacityLitres = m.TankCapacityLitres,
                BatteryCapacity = m.BatteryCapacity,
                NumberOfBatteries = m.NumberOfBatteries,
                WarrantyExpiryDate = m.WarrantyExpiryDate,
                EquipmentPhoto = m.EquipmentPhoto,
                CreatedAt = m.CreatedAt,
                UpdatedAt = m.UpdatedAt,
                ExpenseCount = m.Expenses.Count,
                TotalExpenses = m.Expenses.Sum(e => (decimal?)e.Amount) ?? 0m
            })
            .ToListAsync(cancellationToken);

        return Ok(new MachineryListResponse
        {
            TotalMachines = totalMachines,
            RowsShown = items.Count,
            ExpenseTypesCount = expenseTypesCount,
            Items = items
        });
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<MachineryDto>> GetById(int id, CancellationToken cancellationToken)
    {
        var machine = await ApplyMachineryScope(_db.Machineries.AsNoTracking(), GetScope())
            .Where(m => m.Id == id)
            .Select(m => new MachineryDto
            {
                Id = m.Id,
                MachineCode = m.MachineCode ?? $"MCH-{m.Id:D3}",
                MachineName = m.MachineName,
                MachineType = m.MachineType,
                RegistrationNo = m.RegistrationNo,
                PurchaseDate = m.PurchaseDate,
                PurchaseCost = m.PurchaseCost,
                CurrentValue = m.CurrentValue,
                FuelType = m.FuelType,
                Status = m.Status,
                ModelNumber = m.ModelNumber,
                Manufacturer = m.Manufacturer,
                Notes = m.Notes,
                RentalRate = m.RentalRate,
                RentalBasis = m.RentalBasis,
                PhotosJson = m.PhotosJson,
                SerialNumber = m.SerialNumber,
                TankCapacityLitres = m.TankCapacityLitres,
                BatteryCapacity = m.BatteryCapacity,
                NumberOfBatteries = m.NumberOfBatteries,
                WarrantyExpiryDate = m.WarrantyExpiryDate,
                EquipmentPhoto = m.EquipmentPhoto,
                CreatedAt = m.CreatedAt,
                UpdatedAt = m.UpdatedAt,
                ExpenseCount = m.Expenses.Count,
                TotalExpenses = m.Expenses.Sum(e => (decimal?)e.Amount) ?? 0m
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (machine is null) return NotFound(new { message = $"Machinery record with ID {id} was not found." });
        return Ok(machine);
    }

    [HttpPost]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<ActionResult<MachineryDto>> Create(
        [FromBody] CreateMachineryRequest request,
        CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var registrationNo = string.IsNullOrWhiteSpace(request.RegistrationNo) ? null : request.RegistrationNo.Trim();

        if (registrationNo is not null)
        {
            var exists = await ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope)
                .AnyAsync(m => m.RegistrationNo == registrationNo, cancellationToken);
            if (exists)
                return Conflict(new { message = $"A machine with registration number '{registrationNo}' already exists." });
        }

        var maxId = (await _db.Machineries.AsNoTracking().MaxAsync(m => (int?)m.Id, cancellationToken)) ?? 0;
        var entity = new Models.Machinery
        {
            MachineCode = string.IsNullOrWhiteSpace(request.MachineCode) ? $"MCH-{(maxId + 1):D3}" : request.MachineCode.Trim(),
            MachineName = request.MachineName.Trim(),
            MachineType = request.MachineType.Trim(),
            RegistrationNo = registrationNo,
            PurchaseDate = request.PurchaseDate,
            PurchaseCost = request.PurchaseCost ?? 0m,
            CurrentValue = request.CurrentValue ?? 0m,
            FuelType = string.IsNullOrWhiteSpace(request.FuelType) ? null : request.FuelType.Trim(),
            Status = string.IsNullOrWhiteSpace(request.Status) ? "Available" : request.Status.Trim(),
            ModelNumber = string.IsNullOrWhiteSpace(request.ModelNumber) ? null : request.ModelNumber.Trim(),
            Manufacturer = string.IsNullOrWhiteSpace(request.Manufacturer) ? null : request.Manufacturer.Trim(),
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            RentalRate = request.RentalRate,
            RentalBasis = string.IsNullOrWhiteSpace(request.RentalBasis) ? null : request.RentalBasis.Trim(),
            PhotosJson = request.PhotosJson,
            SerialNumber = string.IsNullOrWhiteSpace(request.SerialNumber) ? null : request.SerialNumber.Trim(),
            TankCapacityLitres = request.TankCapacityLitres,
            BatteryCapacity = string.IsNullOrWhiteSpace(request.BatteryCapacity) ? null : request.BatteryCapacity.Trim(),
            NumberOfBatteries = request.NumberOfBatteries,
            WarrantyExpiryDate = request.WarrantyExpiryDate,
            EquipmentPhoto = request.EquipmentPhoto,
            OwnerUserId = scope.IsAuthenticated ? scope.UserId : null,
            TenantId = scope.IsAuthenticated ? scope.TenantId : null,
            CreatedAt = DateTime.UtcNow
        };

        _db.Machineries.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(nameof(GetById), new { id = entity.Id }, ToDto(entity));
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<ActionResult<MachineryDto>> Update(
        int id,
        [FromBody] UpdateMachineryRequest request,
        CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var entity = await ApplyMachineryScope(_db.Machineries, scope).FirstOrDefaultAsync(m => m.Id == id, cancellationToken);
        if (entity is null) return NotFound(new { message = $"Machinery record with ID {id} was not found." });

        var registrationNo = string.IsNullOrWhiteSpace(request.RegistrationNo) ? null : request.RegistrationNo.Trim();
        if (registrationNo is not null)
        {
            var duplicate = await ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope)
                .AnyAsync(m => m.Id != id && m.RegistrationNo == registrationNo, cancellationToken);
            if (duplicate)
                return Conflict(new { message = $"Another machine with registration number '{registrationNo}' already exists." });
        }

        var previousName = entity.MachineName;
        var newName = request.MachineName.Trim();

        if (!string.IsNullOrWhiteSpace(request.MachineCode)) entity.MachineCode = request.MachineCode.Trim();
        entity.MachineName = newName;
        entity.MachineType = request.MachineType.Trim();
        entity.RegistrationNo = registrationNo;
        entity.PurchaseDate = request.PurchaseDate;
        entity.PurchaseCost = request.PurchaseCost ?? 0m;
        entity.CurrentValue = request.CurrentValue ?? 0m;
        entity.FuelType = string.IsNullOrWhiteSpace(request.FuelType) ? null : request.FuelType.Trim();
        entity.Status = string.IsNullOrWhiteSpace(request.Status) ? entity.Status : request.Status.Trim();
        entity.ModelNumber = string.IsNullOrWhiteSpace(request.ModelNumber) ? null : request.ModelNumber.Trim();
        entity.Manufacturer = string.IsNullOrWhiteSpace(request.Manufacturer) ? null : request.Manufacturer.Trim();
        entity.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        entity.RentalRate = request.RentalRate;
        entity.RentalBasis = string.IsNullOrWhiteSpace(request.RentalBasis) ? null : request.RentalBasis.Trim();
        if (request.PhotosJson != null) entity.PhotosJson = request.PhotosJson;
        entity.SerialNumber = string.IsNullOrWhiteSpace(request.SerialNumber) ? null : request.SerialNumber.Trim();
        entity.TankCapacityLitres = request.TankCapacityLitres;
        entity.BatteryCapacity = string.IsNullOrWhiteSpace(request.BatteryCapacity) ? null : request.BatteryCapacity.Trim();
        entity.NumberOfBatteries = request.NumberOfBatteries;
        entity.WarrantyExpiryDate = request.WarrantyExpiryDate;
        entity.EquipmentPhoto = request.EquipmentPhoto;
        entity.UpdatedAt = DateTime.UtcNow;

        if (!string.Equals(previousName, newName, StringComparison.Ordinal))
        {
            var linkedExpenses = await _db.MachineryExpenses.Where(e => e.MachineryId == id).ToListAsync(cancellationToken);
            foreach (var expense in linkedExpenses)
            {
                expense.MachineName = newName;
                expense.UpdatedAt = DateTime.UtcNow;
            }

            var linkedRentals = await _db.MachineryRentals.Where(r => r.MachineryId == id).ToListAsync(cancellationToken);
            foreach (var rental in linkedRentals)
            {
                rental.MachineName = newName;
                rental.UpdatedAt = DateTime.UtcNow;
            }
        }

        await _db.SaveChangesAsync(cancellationToken);

        var expenseStats = await _db.MachineryExpenses
            .Where(e => e.MachineryId == id)
            .GroupBy(e => e.MachineryId)
            .Select(g => new { Count = g.Count(), Total = g.Sum(x => x.Amount) })
            .FirstOrDefaultAsync(cancellationToken);

        return Ok(ToDto(entity, expenseStats?.Count ?? 0, expenseStats?.Total ?? 0m));
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        var entity = await ApplyMachineryScope(_db.Machineries, GetScope()).FirstOrDefaultAsync(m => m.Id == id, cancellationToken);
        if (entity is null) return NotFound(new { message = $"Machinery record with ID {id} was not found." });

        var hasActiveRentals = await _db.MachineryRentals.AnyAsync(r => r.MachineryId == id && (r.Status == "Active" || r.Status == "Scheduled"), cancellationToken);
        if (hasActiveRentals)
            return BadRequest(new { message = "Cannot delete machinery with active or scheduled rentals." });

        _db.Machineries.Remove(entity);
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpGet("summary")]
    public async Task<ActionResult<MachinerySummaryDto>> GetSummary(CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var machines = await ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope).ToListAsync(cancellationToken);
        var expensesQuery = MachineryExpensesController.ApplyExpenseScope(_db.MachineryExpenses.AsNoTracking(), scope);
        var expenseCount = await expensesQuery.CountAsync(cancellationToken);
        var totalExpenseAmount = await expensesQuery.SumAsync(e => (decimal?)e.Amount, cancellationToken) ?? 0m;
        var expenseTypesCount = await _db.MachineryExpenseTypes.CountAsync(t => t.IsActive, cancellationToken);

        var rentalsQuery = _db.MachineryRentals.AsNoTracking().Where(r => r.Status != "Cancelled");
        if (scope.IsAuthenticated)
        {
            rentalsQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                ? rentalsQuery.Where(r => r.TenantId == scope.TenantId)
                : rentalsQuery.Where(r => r.TenantId == null);

            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue && scope.FarmerId.HasValue)
                    rentalsQuery = rentalsQuery.Where(r => r.OwnerUserId == scope.UserId.Value || r.FarmerId == scope.FarmerId.Value);
                else if (scope.UserId.HasValue)
                    rentalsQuery = rentalsQuery.Where(r => r.OwnerUserId == scope.UserId.Value);
                else if (scope.FarmerId.HasValue)
                    rentalsQuery = rentalsQuery.Where(r => r.FarmerId == scope.FarmerId.Value);
                else
                    rentalsQuery = rentalsQuery.Where(_ => false);
            }
        }
        var totalRentalRevenue = await rentalsQuery.SumAsync(r => (decimal?)r.TotalCharge, cancellationToken) ?? 0m;

        static bool IsAvailable(string s) => s.Equals("Available", StringComparison.OrdinalIgnoreCase) || s.Equals("Active", StringComparison.OrdinalIgnoreCase);
        static bool IsRented(string s) => s.Equals("Rented/In Use", StringComparison.OrdinalIgnoreCase) || s.Equals("Rented", StringComparison.OrdinalIgnoreCase) || s.Equals("In Use", StringComparison.OrdinalIgnoreCase);
        static bool IsMaintenance(string s) => s.Equals("Under Maintenance", StringComparison.OrdinalIgnoreCase) || s.Equals("Under Repair", StringComparison.OrdinalIgnoreCase);

        var available = machines.Count(m => IsAvailable(m.Status));
        var rented = machines.Count(m => IsRented(m.Status));
        var maintenance = machines.Count(m => IsMaintenance(m.Status));
        var activeCount = available + rented;

        return Ok(new MachinerySummaryDto
        {
            TotalMachines = machines.Count,
            ActiveMachines = activeCount,
            AvailableMachines = available,
            RentedMachines = rented,
            UnderMaintenanceMachines = maintenance,
            InactiveMachines = Math.Max(0, machines.Count - activeCount - maintenance),
            TotalPurchaseCost = machines.Sum(m => m.PurchaseCost),
            TotalCurrentValue = machines.Sum(m => m.CurrentValue),
            TotalExpenseRecords = expenseCount,
            TotalExpenseAmount = totalExpenseAmount,
            TotalRentalRevenue = totalRentalRevenue,
            ExpenseTypesCount = expenseTypesCount
        });
    }

    [HttpGet("lookups")]
    public async Task<ActionResult<MachineryLookupsDto>> GetLookups(CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var customTypes = await ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope)
            .Select(m => m.MachineType)
            .Distinct()
            .ToListAsync(cancellationToken);

        var machineTypes = DefaultMachineTypes.Concat(customTypes).Distinct(StringComparer.OrdinalIgnoreCase).ToList();

        var expenseTypes = await _db.MachineryExpenseTypes
            .AsNoTracking()
            .Where(t => t.IsActive)
            .OrderBy(t => t.Id)
            .Select(t => new MachineryExpenseTypeDto
            {
                Id = t.Id,
                Code = t.Code,
                Name = t.Name,
                Description = t.Description,
                IsActive = t.IsActive
            })
            .ToListAsync(cancellationToken);

        return Ok(new MachineryLookupsDto
        {
            MachineTypes = machineTypes,
            FuelTypes = DefaultFuelTypes,
            Statuses = DefaultStatuses,
            ExpenseTypes = expenseTypes
        });
    }

    [HttpGet("{machineryId:int}/expenses")]
    public async Task<ActionResult<MachineryExpenseListResponse>> GetExpensesForMachine(
        int machineryId,
        CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var machineExists = await ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope).AnyAsync(m => m.Id == machineryId, cancellationToken);
        if (!machineExists) return NotFound(new { message = $"Machinery record with ID {machineryId} was not found." });

        var expenseTypesCount = await _db.MachineryExpenseTypes.CountAsync(t => t.IsActive, cancellationToken);
        var items = await MachineryExpensesController.ApplyExpenseScope(_db.MachineryExpenses.AsNoTracking(), scope)
            .Where(e => e.MachineryId == machineryId)
            .OrderByDescending(e => e.Date)
            .ThenByDescending(e => e.Id)
            .Select(e => new MachineryExpenseDto
            {
                Id = e.Id,
                ExpenseCode = e.ExpenseCode,
                MachineryId = e.MachineryId,
                MachineName = e.MachineName,
                ExpenseType = e.ExpenseType,
                Date = e.Date,
                Amount = e.Amount,
                Quantity = e.Quantity,
                Unit = e.Unit,
                Supplier = e.Supplier,
                Description = e.Description,
                Notes = e.Notes,
                ReceiptAttachmentUrl = e.ReceiptAttachmentUrl,
                PaymentMode = e.PaymentMode,
                BankAccountId = e.BankAccountId,
                CashAccountId = e.CashAccountId,
                PaymentStatus = e.PaymentStatus,
                ReferenceNo = e.ReferenceNo,
                Operator = e.Operator,
                FarmerId = e.FarmerId,
                FarmId = e.FarmId,
                FarmName = e.FarmName,
                CropId = e.CropId,
                CropName = e.CropName,
                Remarks = e.Remarks,
                CreatedAt = e.CreatedAt,
                UpdatedAt = e.UpdatedAt
            })
            .ToListAsync(cancellationToken);

        return Ok(new MachineryExpenseListResponse
        {
            TotalExpenseRecords = items.Count,
            RowsShown = items.Count,
            ExpenseTypesCount = expenseTypesCount,
            TotalAmount = items.Sum(x => x.Amount),
            Items = items
        });
    }

    [HttpPost("{machineryId:int}/expenses")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<ActionResult<MachineryExpenseDto>> AddExpenseForMachine(
        int machineryId,
        [FromBody] CreateMachineryExpenseRequest request,
        CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var machine = await ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope)
            .FirstOrDefaultAsync(m => m.Id == machineryId, cancellationToken);

        if (machine is null) return NotFound(new { message = $"Machinery record with ID {machineryId} was not found." });

        var maxId = (await _db.MachineryExpenses.AsNoTracking().MaxAsync(e => (int?)e.Id, cancellationToken)) ?? 0;
        var entity = new MachineryExpense
        {
            ExpenseCode = string.IsNullOrWhiteSpace(request.ExpenseCode) ? $"MEXP-{(maxId + 1):D4}" : request.ExpenseCode.Trim(),
            MachineryId = machine.Id,
            MachineName = string.IsNullOrWhiteSpace(request.MachineName) ? machine.MachineName : request.MachineName.Trim(),
            ExpenseType = request.ExpenseType.Trim(),
            Date = request.Date!.Value,
            Amount = request.Amount!.Value,
            Quantity = request.Quantity,
            Unit = request.Unit?.Trim(),
            Supplier = request.Supplier?.Trim(),
            Description = request.Description?.Trim(),
            Notes = request.Notes?.Trim(),
            ReceiptAttachmentUrl = request.ReceiptAttachmentUrl?.Trim(),
            PaymentMode = request.PaymentMode?.Trim(),
            BankAccountId = request.BankAccountId,
            CashAccountId = request.CashAccountId,
            PaymentStatus = string.IsNullOrWhiteSpace(request.PaymentStatus) ? "Paid" : request.PaymentStatus.Trim(),
            ReferenceNo = request.ReferenceNo?.Trim(),
            Operator = string.IsNullOrWhiteSpace(request.Operator) ? null : request.Operator.Trim(),
            FarmerId = request.FarmerId,
            FarmId = request.FarmId,
            FarmName = string.IsNullOrWhiteSpace(request.FarmName) ? null : request.FarmName.Trim(),
            CropId = request.CropId,
            CropName = string.IsNullOrWhiteSpace(request.CropName) ? null : request.CropName.Trim(),
            Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim(),
            OwnerUserId = scope.IsAuthenticated ? scope.UserId : null,
            TenantId = scope.IsAuthenticated ? scope.TenantId : null,
            CreatedAt = DateTime.UtcNow
        };

        _db.MachineryExpenses.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);

        if (_bankAccountService != null && string.Equals(entity.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
        {
            if (entity.BankAccountId.HasValue && entity.BankAccountId.Value > 0)
            {
                await _bankAccountService.RecordMovementAsync("bank", entity.BankAccountId.Value, isWithdrawal: true, new CreateBankTransactionDto
                {
                    Amount = entity.Amount,
                    TransactionDate = entity.Date,
                    TransactionType = "MachineryExpense",
                    Mode = entity.PaymentMode ?? "Bank Transfer",
                    ReferenceNo = entity.ExpenseCode,
                    Remarks = $"{entity.MachineName} - {entity.ExpenseType}"
                }, cancellationToken);
            }
            else if (entity.CashAccountId.HasValue && entity.CashAccountId.Value > 0)
            {
                await _bankAccountService.RecordMovementAsync("cash", entity.CashAccountId.Value, isWithdrawal: true, new CreateBankTransactionDto
                {
                    Amount = entity.Amount,
                    TransactionDate = entity.Date,
                    TransactionType = "MachineryExpense",
                    Mode = entity.PaymentMode ?? "Cash",
                    ReferenceNo = entity.ExpenseCode,
                    Remarks = $"{entity.MachineName} - {entity.ExpenseType}"
                }, cancellationToken);
            }
        }

        return CreatedAtAction(nameof(MachineryExpensesController.GetById), "MachineryExpenses", new { id = entity.Id }, MachineryExpensesController.ToDto(entity));
    }

    [HttpGet("roi")]
    public async Task<IActionResult> GetFleetRoi(CancellationToken cancellationToken)
    {
        var machines = await ApplyMachineryScope(_db.Machineries.AsNoTracking(), GetScope())
            .Select(m => new
            {
                m.Id,
                MachineCode = m.MachineCode ?? $"MCH-{m.Id:D3}",
                m.MachineName,
                m.MachineType,
                m.PurchaseCost,
                m.CurrentValue,
                m.Status,
                TotalMaintenanceCost = m.Expenses.Sum(e => (decimal?)e.Amount) ?? 0m,
                TotalRentalRevenue = m.Rentals.Where(r => r.Status != "Cancelled").Sum(r => (decimal?)r.TotalCharge) ?? 0m,
                ExpenseCount = m.Expenses.Count
            })
            .ToListAsync(cancellationToken);

        var report = machines.Select(m => new
        {
            m.Id,
            m.MachineCode,
            m.MachineName,
            m.MachineType,
            m.PurchaseCost,
            m.CurrentValue,
            m.Status,
            m.TotalMaintenanceCost,
            m.TotalRentalRevenue,
            m.ExpenseCount,
            MaintenanceToCostRatio = m.PurchaseCost > 0 ? Math.Round((m.TotalMaintenanceCost / m.PurchaseCost) * 100, 2) : 0,
            EstimatedNetValue = Math.Max(0, m.CurrentValue + m.TotalRentalRevenue - m.TotalMaintenanceCost)
        });

        return Ok(new
        {
            success = true,
            message = "Machinery Fleet ROI & Maintenance analysis retrieved successfully.",
            data = report
        });
    }

    private static MachineryDto ToDto(Models.Machinery entity, int expenseCount = 0, decimal totalExpenses = 0m) => new()
    {
        Id = entity.Id,
        MachineCode = entity.MachineCode ?? $"MCH-{entity.Id:D3}",
        MachineName = entity.MachineName,
        MachineType = entity.MachineType,
        RegistrationNo = entity.RegistrationNo,
        PurchaseDate = entity.PurchaseDate,
        PurchaseCost = entity.PurchaseCost,
        CurrentValue = entity.CurrentValue,
        FuelType = entity.FuelType,
        Status = entity.Status,
        ModelNumber = entity.ModelNumber,
        Manufacturer = entity.Manufacturer,
        Notes = entity.Notes,
        RentalRate = entity.RentalRate,
        RentalBasis = entity.RentalBasis,
        PhotosJson = entity.PhotosJson,
        SerialNumber = entity.SerialNumber,
        TankCapacityLitres = entity.TankCapacityLitres,
        BatteryCapacity = entity.BatteryCapacity,
        NumberOfBatteries = entity.NumberOfBatteries,
        WarrantyExpiryDate = entity.WarrantyExpiryDate,
        EquipmentPhoto = entity.EquipmentPhoto,
        CreatedAt = entity.CreatedAt,
        UpdatedAt = entity.UpdatedAt,
        ExpenseCount = expenseCount,
        TotalExpenses = totalExpenses
    };
}

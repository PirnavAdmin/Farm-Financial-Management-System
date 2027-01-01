using Agriman.Machinery.Api.Data;
using Agriman.Machinery.Api.DTOs;
using Agriman.Machinery.Api.Models;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Services;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Agriman.Machinery.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/machinery-expenses")]
[Tags("13. Machinery & Equipment (Module 13)")]
public class MachineryExpensesController : ControllerBase
{
    private readonly MachineryDbContext _db;
    private readonly FarmDbContext? _farmDb;
    private readonly IBankAccountService? _bankAccountService;

    public MachineryExpensesController(
        MachineryDbContext db,
        FarmDbContext? farmDb = null,
        IBankAccountService? bankAccountService = null)
    {
        _db = db;
        _farmDb = farmDb;
        _bankAccountService = bankAccountService;
    }

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

    internal static IQueryable<MachineryExpense> ApplyExpenseScope(IQueryable<MachineryExpense> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        if (!scope.IsPlatformAdmin)
        {
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(e => e.TenantId == tid);
            }
            else
            {
                query = query.Where(e => e.TenantId == null);
            }
        }
        if (scope.HasFarmRestriction)
        {
            var allowedIds = scope.AllowedFarmIds!.ToList();
            return allowedIds.Count == 0
                ? query.Where(_ => false)
                : query.Where(e => e.FarmId.HasValue && allowedIds.Contains(e.FarmId.Value));
        }
        if (scope.RequiresOwnerFilter)
        {
            query = scope.UserId.HasValue
                ? query.Where(e => e.OwnerUserId == scope.UserId.Value)
                : query.Where(_ => false);
        }
        return query;
    }

    [HttpGet]
    public async Task<ActionResult<MachineryExpenseListResponse>> GetAll(
        [FromQuery] string? search,
        [FromQuery] string? expenseType,
        [FromQuery] int? machineryId,
        [FromQuery] int? cropId,
        [FromQuery] int? farmId,
        [FromQuery] int? farmerId,
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var baseQuery = ApplyExpenseScope(_db.MachineryExpenses.AsNoTracking(), scope);
        var totalRecords = await baseQuery.CountAsync(cancellationToken);
        var expenseTypesCount = await _db.MachineryExpenseTypes.CountAsync(t => t.IsActive, cancellationToken);

        var query = baseQuery;

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(e =>
                e.MachineName.ToLower().Contains(term) ||
                e.ExpenseType.ToLower().Contains(term) ||
                (e.ExpenseCode != null && e.ExpenseCode.ToLower().Contains(term)) ||
                (e.Operator != null && e.Operator.ToLower().Contains(term)) ||
                (e.Supplier != null && e.Supplier.ToLower().Contains(term)) ||
                (e.CropName != null && e.CropName.ToLower().Contains(term)) ||
                (e.FarmName != null && e.FarmName.ToLower().Contains(term)) ||
                (e.Remarks != null && e.Remarks.ToLower().Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(expenseType)) query = query.Where(e => e.ExpenseType == expenseType.Trim());
        if (machineryId.HasValue) query = query.Where(e => e.MachineryId == machineryId.Value);
        if (cropId.HasValue) query = query.Where(e => e.CropId == cropId.Value);
        if (farmId.HasValue) query = query.Where(e => e.FarmId == farmId.Value);
        if (farmerId.HasValue) query = query.Where(e => e.FarmerId == farmerId.Value);
        if (fromDate.HasValue) query = query.Where(e => e.Date >= fromDate.Value.Date);
        if (toDate.HasValue) query = query.Where(e => e.Date <= toDate.Value.Date.AddDays(1).AddTicks(-1));

        var rawItems = await query.OrderByDescending(e => e.Date).ThenByDescending(e => e.Id).ToListAsync(cancellationToken);
        var items = rawItems.Select(ToDto).ToList();

        return Ok(new MachineryExpenseListResponse
        {
            TotalExpenseRecords = totalRecords,
            RowsShown = items.Count,
            ExpenseTypesCount = expenseTypesCount,
            TotalAmount = items.Sum(x => x.Amount),
            Items = items
        });
    }

    [HttpGet("types")]
    public async Task<ActionResult<List<MachineryExpenseTypeDto>>> GetExpenseTypes(CancellationToken cancellationToken)
    {
        var types = await _db.MachineryExpenseTypes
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

        return Ok(types);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<MachineryExpenseDto>> GetById(int id, CancellationToken cancellationToken)
    {
        var expense = await ApplyExpenseScope(_db.MachineryExpenses.AsNoTracking(), GetScope())
            .FirstOrDefaultAsync(e => e.Id == id, cancellationToken);

        if (expense is null) return NotFound(new { message = $"Machinery expense record with ID {id} was not found." });
        return Ok(ToDto(expense));
    }

    [HttpPost]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<ActionResult<MachineryExpenseDto>> Create(
        [FromBody] CreateMachineryExpenseRequest request,
        CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var (resolvedMachineId, resolvedMachineName, errorMessage) =
            await ResolveMachineAsync(request.MachineryId, request.MachineName, scope, cancellationToken);
        if (errorMessage is not null) return BadRequest(new { message = errorMessage });

        var fkError = await ValidateCrossModuleRefsAsync(request.FarmerId, request.FarmId, request.CropId, scope, cancellationToken);
        if (fkError is not null) return BadRequest(new { message = fkError });

        var maxId = (await _db.MachineryExpenses.AsNoTracking().MaxAsync(e => (int?)e.Id, cancellationToken)) ?? 0;
        var entity = new MachineryExpense
        {
            ExpenseCode = string.IsNullOrWhiteSpace(request.ExpenseCode) ? $"MEXP-{(maxId + 1):D4}" : request.ExpenseCode.Trim(),
            MachineryId = resolvedMachineId,
            MachineName = resolvedMachineName!,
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

        await ApplyTreasuryMovementAsync(entity, isReversal: false, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = entity.Id }, ToDto(entity));
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<ActionResult<MachineryExpenseDto>> Update(
        int id,
        [FromBody] UpdateMachineryExpenseRequest request,
        CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var entity = await ApplyExpenseScope(_db.MachineryExpenses, scope).FirstOrDefaultAsync(e => e.Id == id, cancellationToken);
        if (entity is null) return NotFound(new { message = $"Machinery expense record with ID {id} was not found." });

        var (resolvedMachineId, resolvedMachineName, errorMessage) =
            await ResolveMachineAsync(request.MachineryId, request.MachineName, scope, cancellationToken);
        if (errorMessage is not null) return BadRequest(new { message = errorMessage });

        var fkError = await ValidateCrossModuleRefsAsync(request.FarmerId, request.FarmId, request.CropId, scope, cancellationToken);
        if (fkError is not null) return BadRequest(new { message = fkError });

        await ApplyTreasuryMovementAsync(entity, isReversal: true, cancellationToken);

        if (!string.IsNullOrWhiteSpace(request.ExpenseCode)) entity.ExpenseCode = request.ExpenseCode.Trim();
        entity.MachineryId = resolvedMachineId;
        entity.MachineName = resolvedMachineName!;
        entity.ExpenseType = request.ExpenseType.Trim();
        entity.Date = request.Date!.Value;
        entity.Amount = request.Amount!.Value;
        entity.Quantity = request.Quantity;
        entity.Unit = request.Unit?.Trim();
        entity.Supplier = request.Supplier?.Trim();
        entity.Description = request.Description?.Trim();
        entity.Notes = request.Notes?.Trim();
        entity.ReceiptAttachmentUrl = request.ReceiptAttachmentUrl?.Trim();
        entity.PaymentMode = request.PaymentMode?.Trim();
        entity.BankAccountId = request.BankAccountId;
        entity.CashAccountId = request.CashAccountId;
        entity.PaymentStatus = string.IsNullOrWhiteSpace(request.PaymentStatus) ? entity.PaymentStatus : request.PaymentStatus.Trim();
        entity.ReferenceNo = request.ReferenceNo?.Trim();
        entity.Operator = string.IsNullOrWhiteSpace(request.Operator) ? null : request.Operator.Trim();
        entity.FarmerId = request.FarmerId;
        entity.FarmId = request.FarmId;
        entity.FarmName = string.IsNullOrWhiteSpace(request.FarmName) ? null : request.FarmName.Trim();
        entity.CropId = request.CropId;
        entity.CropName = string.IsNullOrWhiteSpace(request.CropName) ? null : request.CropName.Trim();
        entity.Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim();
        entity.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
        await ApplyTreasuryMovementAsync(entity, isReversal: false, cancellationToken);

        return Ok(ToDto(entity));
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        var entity = await ApplyExpenseScope(_db.MachineryExpenses, GetScope()).FirstOrDefaultAsync(e => e.Id == id, cancellationToken);
        if (entity is null) return NotFound(new { message = $"Machinery expense record with ID {id} was not found." });

        await ApplyTreasuryMovementAsync(entity, isReversal: true, cancellationToken);
        _db.MachineryExpenses.Remove(entity);
        await _db.SaveChangesAsync(cancellationToken);

        return NoContent();
    }

    private async Task ApplyTreasuryMovementAsync(MachineryExpense entity, bool isReversal, CancellationToken ct)
    {
        if (_bankAccountService == null || !string.Equals(entity.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
            return;

        var txType = isReversal ? "MachineryExpenseReversal" : "MachineryExpense";
        var notes = isReversal ? $"Reversal: {entity.MachineName} - {entity.ExpenseType}" : $"{entity.MachineName} - {entity.ExpenseType}";

        if (entity.BankAccountId.HasValue && entity.BankAccountId.Value > 0)
        {
            await _bankAccountService.RecordMovementAsync("bank", entity.BankAccountId.Value, isWithdrawal: !isReversal, new CreateBankTransactionDto
            {
                Amount = entity.Amount,
                TransactionDate = isReversal ? DateTime.UtcNow : entity.Date,
                TransactionType = txType,
                Mode = entity.PaymentMode ?? "Bank Transfer",
                ReferenceNo = entity.ExpenseCode,
                Remarks = notes
            }, ct);
        }
        else if (entity.CashAccountId.HasValue && entity.CashAccountId.Value > 0)
        {
            await _bankAccountService.RecordMovementAsync("cash", entity.CashAccountId.Value, isWithdrawal: !isReversal, new CreateBankTransactionDto
            {
                Amount = entity.Amount,
                TransactionDate = isReversal ? DateTime.UtcNow : entity.Date,
                TransactionType = txType,
                Mode = entity.PaymentMode ?? "Cash",
                ReferenceNo = entity.ExpenseCode,
                Remarks = notes
            }, ct);
        }
    }

    private async Task<string?> ValidateCrossModuleRefsAsync(int? farmerId, int? farmId, int? cropId, FinanceCallerScope scope, CancellationToken ct)
    {
        if (_farmDb == null) return null;
        if (farmerId.HasValue && farmerId.Value > 0)
        {
            var f = await _farmDb.Farmers.AsNoTracking().FirstOrDefaultAsync(x => x.Id == farmerId.Value, ct);
            if (f == null || !scope.CanAccessRecord(f.OwnerUserId, f.Id, f.TenantId))
                return $"Farmer with ID {farmerId.Value} was not found or is inaccessible.";
        }
        if (farmId.HasValue && farmId.Value > 0)
        {
            var fm = await _farmDb.Farms.AsNoTracking().FirstOrDefaultAsync(x => x.Id == farmId.Value, ct);
            if (fm == null || !scope.CanAccessRecord(fm.OwnerUserId, fm.FarmerId, fm.TenantId))
                return $"Farm with ID {farmId.Value} was not found or is inaccessible.";
        }
        if (cropId.HasValue && cropId.Value > 0)
        {
            var c = await _farmDb.Crops.AsNoTracking().FirstOrDefaultAsync(x => x.Id == cropId.Value, ct);
            if (c == null) return $"Crop with ID {cropId.Value} was not found.";
        }
        return null;
    }

    private async Task<(int? MachineId, string? MachineName, string? ErrorMessage)> ResolveMachineAsync(
        int? requestedMachineryId,
        string? requestedMachineName,
        FinanceCallerScope scope,
        CancellationToken cancellationToken)
    {
        var trimmedName = string.IsNullOrWhiteSpace(requestedMachineName) ? null : requestedMachineName.Trim();

        if (requestedMachineryId.HasValue)
        {
            var machine = await MachineryController.ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope)
                .FirstOrDefaultAsync(m => m.Id == requestedMachineryId.Value, cancellationToken);

            if (machine is null)
                return (null, null, $"Machinery record with ID {requestedMachineryId.Value} was not found.");

            return (machine.Id, trimmedName ?? machine.MachineName, null);
        }

        if (trimmedName is null) return (null, null, "MachineName or MachineryId is required.");

        var matchedMachine = await MachineryController.ApplyMachineryScope(_db.Machineries.AsNoTracking(), scope)
            .FirstOrDefaultAsync(m => m.MachineName.ToLower() == trimmedName.ToLower(), cancellationToken);

        return (matchedMachine?.Id, trimmedName, null);
    }

    internal static MachineryExpenseDto ToDto(MachineryExpense entity) => new()
    {
        Id = entity.Id,
        ExpenseCode = entity.ExpenseCode,
        MachineryId = entity.MachineryId,
        MachineName = entity.MachineName,
        ExpenseType = entity.ExpenseType,
        Date = entity.Date,
        Amount = entity.Amount,
        Quantity = entity.Quantity,
        Unit = entity.Unit,
        Supplier = entity.Supplier,
        Description = entity.Description,
        Notes = entity.Notes,
        ReceiptAttachmentUrl = entity.ReceiptAttachmentUrl,
        PaymentMode = entity.PaymentMode,
        BankAccountId = entity.BankAccountId,
        CashAccountId = entity.CashAccountId,
        PaymentStatus = entity.PaymentStatus,
        ReferenceNo = entity.ReferenceNo,
        Operator = entity.Operator,
        FarmerId = entity.FarmerId,
        FarmId = entity.FarmId,
        FarmName = entity.FarmName,
        CropId = entity.CropId,
        CropName = entity.CropName,
        Remarks = entity.Remarks,
        CreatedAt = entity.CreatedAt,
        UpdatedAt = entity.UpdatedAt
    };
}

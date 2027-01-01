using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.DTOs;
using AgriMan.Expenses.Api.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Expenses.Api.Controllers;

/// <summary>
/// API endpoints for managing Farm Expense Categories (Fertilizers, Labour, Seeds, Machinery, Fuel, etc.).
/// </summary>
[Authorize]
[ApiController]
[Route("api/expense-categories")]
[Route("api/v1/expense-categories")]
[Route("api/v1/categories")]
[Produces("application/json")]
public class ExpenseCategoriesController : ControllerBase
{
    private readonly ExpenseDbContext _context;
    private readonly IAuditService? _auditService;

    public ExpenseCategoriesController(ExpenseDbContext context, IAuditService? auditService = null)
    {
        _context = context;
        _auditService = auditService;
    }

    private async Task WriteAuditAsync(string action, string entityId, string details)
    {
        if (_auditService == null) return;
        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext?.Connection?.RemoteIpAddress?.ToString();
        await _auditService.LogActionAsync(actorId, actorName, action, "ExpenseCategory", entityId, details, ip);
    }

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

    private static IQueryable<ExpenseCategory> ApplyCategoryReadScope(IQueryable<ExpenseCategory> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        if (!string.IsNullOrWhiteSpace(scope.TenantId))
        {
            var tid = scope.TenantId;
            return query.Where(c => c.TenantId == null || c.TenantId == tid);
        }
        return query.Where(c => c.TenantId == null);
    }

    private async Task<string> GenerateNextCategoryCodeAsync()
    {
        List<string> existingCodes;
        if (_context.Database.IsRelational() && _context.Database.CurrentTransaction != null)
        {
            existingCodes = await _context.Database
                .SqlQuery<string>($"SELECT COALESCE(`Code`, '') AS `Value` FROM `expense_categories` FOR UPDATE")
                .ToListAsync();
        }
        else
        {
            existingCodes = await _context.ExpenseCategories
                .AsNoTracking()
                .Select(c => c.Code)
                .ToListAsync();
        }

        int maxNum = 0;
        foreach (var code in existingCodes)
        {
            if (string.IsNullOrWhiteSpace(code)) continue;
            var idx = code.LastIndexOf('-');
            var tail = idx >= 0 ? code[(idx + 1)..] : code;
            if (int.TryParse(tail, out int parsed) && parsed > maxNum)
                maxNum = parsed;
        }

        var maxId = (await _context.ExpenseCategories.MaxAsync(c => (int?)c.Id)) ?? 0;
        var nextNum = Math.Max(maxNum, maxId) + 1;
        return $"EXP-CAT-{nextNum:D3}";
    }

    /// <summary>
    /// Get expense categories (optionally filtered by activeOnly) with active (non-deleted) usage counts.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(List<ExpenseCategoryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<ExpenseCategoryDto>>> GetAll([FromQuery] bool? activeOnly = null)
    {
        var scope = GetScope();
        var query = ApplyCategoryReadScope(_context.ExpenseCategories.AsNoTracking(), scope);
        if (activeOnly.HasValue)
        {
            query = query.Where(c => c.IsActive == activeOnly.Value);
        }

        var tenantId = scope.TenantId;
        var categories = await query
            .OrderBy(c => c.Name)
            .Select(c => new ExpenseCategoryDto
            {
                Id = c.Id,
                Code = c.Code,
                Name = c.Name,
                Description = c.Description,
                Group = c.Group,
                IsActive = c.IsActive,
                ExpenseCount = !scope.IsAuthenticated
                    ? c.Expenses.Count(e => !e.IsDeleted)
                    : (tenantId != null
                        ? c.Expenses.Count(e => !e.IsDeleted && e.TenantId == tenantId)
                        : c.Expenses.Count(e => !e.IsDeleted && e.TenantId == null))
            })
            .ToListAsync();

        return Ok(categories);
    }

    /// <summary>
    /// Get expense category by ID.
    /// </summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(ExpenseCategoryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ExpenseCategoryDto>> GetById(int id)
    {
        var scope = GetScope();
        var tenantId = scope.TenantId;
        var dto = await ApplyCategoryReadScope(_context.ExpenseCategories.AsNoTracking(), scope)
            .Where(x => x.Id == id)
            .Select(c => new ExpenseCategoryDto
            {
                Id = c.Id,
                Code = c.Code,
                Name = c.Name,
                Description = c.Description,
                Group = c.Group,
                IsActive = c.IsActive,
                ExpenseCount = !scope.IsAuthenticated
                    ? c.Expenses.Count(e => !e.IsDeleted)
                    : (tenantId != null
                        ? c.Expenses.Count(e => !e.IsDeleted && e.TenantId == tenantId)
                        : c.Expenses.Count(e => !e.IsDeleted && e.TenantId == null))
            })
            .FirstOrDefaultAsync();

        if (dto == null)
        {
            return NotFound(new { message = $"Expense category with ID {id} was not found." });
        }

        return Ok(dto);
    }

    /// <summary>
    /// Create a new expense category.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [HttpPost]
    [ProducesResponseType(typeof(ExpenseCategoryDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ExpenseCategoryDto>> Create([FromBody] ExpenseCategoryCreateRequest request)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var scope = GetScope();
        var autoGenerateCode = string.IsNullOrWhiteSpace(request.Code);
        var trimmedName = request.Name.Trim();

        ExpenseCategory? createdEntity = null;
        var result = await EfTransactionHelper.ExecuteWithRetryAsync<ExpenseCategoryDto>(
            _context,
            async _ =>
            {
                var codeUpper = autoGenerateCode
                    ? await GenerateNextCategoryCodeAsync()
                    : request.Code!.Trim().ToUpperInvariant();

                var scopedCats = ApplyCategoryReadScope(_context.ExpenseCategories.AsNoTracking(), scope);
                var exists = await scopedCats.AnyAsync(c =>
                    c.Code.ToUpper() == codeUpper || c.Name.ToLower() == trimmedName.ToLower());
                if (exists)
                {
                    return (false, Conflict(new { message = $"Category code '{codeUpper}' or name '{trimmedName}' already exists." }));
                }

                var entity = new ExpenseCategory
                {
                    Code = codeUpper,
                    Name = trimmedName,
                    Description = request.Description?.Trim(),
                    Group = string.IsNullOrWhiteSpace(request.Group) ? null : request.Group.Trim(),
                    IsActive = request.IsActive,
                    OwnerUserId = scope.IsAuthenticated ? scope.UserId : null,
                    TenantId = scope.IsAuthenticated ? scope.TenantId : null,
                    CreatedAt = DateTime.UtcNow
                };

                _context.ExpenseCategories.Add(entity);
                await _context.SaveChangesAsync();
                createdEntity = entity;

                return (true, CreatedAtAction(nameof(GetById), new { id = entity.Id }, new ExpenseCategoryDto
                {
                    Id = entity.Id,
                    Code = entity.Code,
                    Name = entity.Name,
                    Description = entity.Description,
                    Group = entity.Group,
                    IsActive = entity.IsActive,
                    ExpenseCount = 0
                }));
            },
            maxAttempts: autoGenerateCode ? 5 : 1,
            onConflictExhausted: () => Conflict(new { message = $"Category code '{request.Code}' or name '{trimmedName}' already exists." }));

        if (createdEntity != null)
        {
            await WriteAuditAsync("CREATE", createdEntity.Id.ToString(), $"Created expense category {createdEntity.Code} ({createdEntity.Name})");
        }

        return result;
    }

    /// <summary>
    /// Update an existing expense category and synchronize denormalized category names on expenses.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [HttpPut("{id:int}")]
    [ProducesResponseType(typeof(ExpenseCategoryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ExpenseCategoryDto>> Update(int id, [FromBody] ExpenseCategoryUpdateRequest request)
    {
        var trimmedName = request.Name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedName))
        {
            return BadRequest(new { message = "Category name is required." });
        }

        var scope = GetScope();
        ExpenseCategory? updatedEntity = null;
        var result = await EfTransactionHelper.ExecuteAsync<ExpenseCategoryDto>(_context, async () =>
        {
            var entity = await _context.ExpenseCategories.FindAsync(id);
            if (entity == null)
            {
                return (false, NotFound(new { message = $"Expense category with ID {id} was not found." }));
            }

            if (!scope.CanAccessRecord(entity.OwnerUserId, null, entity.TenantId, forWrite: true))
            {
                return (false, Forbid());
            }

            var scopedCats = ApplyCategoryReadScope(_context.ExpenseCategories.AsNoTracking(), scope);
            var duplicateName = await scopedCats.AnyAsync(c => c.Id != id && c.Name.ToLower() == trimmedName.ToLower());
            if (duplicateName)
            {
                return (false, Conflict(new { message = $"Category name '{trimmedName}' already exists." }));
            }

            if (!string.IsNullOrWhiteSpace(request.Code))
            {
                var codeUpper = request.Code.Trim().ToUpperInvariant();
                var duplicateCode = await scopedCats.AnyAsync(c => c.Id != id && c.Code.ToUpper() == codeUpper);
                if (duplicateCode)
                {
                    return (false, Conflict(new { message = $"Category code '{codeUpper}' already exists." }));
                }
                entity.Code = codeUpper;
            }

            var oldName = entity.Name;
            entity.Name = trimmedName;
            entity.Description = request.Description?.Trim();
            entity.Group = string.IsNullOrWhiteSpace(request.Group) ? entity.Group : request.Group.Trim();
            entity.IsActive = request.IsActive;

            if (!string.Equals(oldName, trimmedName, StringComparison.Ordinal))
            {
                var linkedQuery = _context.ExpenseTransactions
                    .Where(t => t.CategoryId == id || t.ExpenseCategory.ToLower() == oldName.ToLower());
                if (!string.IsNullOrWhiteSpace(entity.TenantId))
                {
                    var tid = entity.TenantId;
                    linkedQuery = linkedQuery.Where(t => t.TenantId == tid);
                }
                else if (scope.IsAuthenticated && !string.IsNullOrWhiteSpace(scope.TenantId))
                {
                    var tid = scope.TenantId;
                    linkedQuery = linkedQuery.Where(t => t.TenantId == tid);
                }
                var linkedExpenses = await linkedQuery.ToListAsync();
                foreach (var exp in linkedExpenses)
                {
                    exp.ExpenseCategory = trimmedName;
                    exp.CategoryId = id;
                }
            }

            await _context.SaveChangesAsync();
            updatedEntity = entity;

            var activeCountQuery = _context.ExpenseTransactions.Where(t => t.CategoryId == id && !t.IsDeleted);
            if (!string.IsNullOrWhiteSpace(entity.TenantId))
            {
                var tid = entity.TenantId;
                activeCountQuery = activeCountQuery.Where(t => t.TenantId == tid);
            }
            var activeCount = await activeCountQuery.CountAsync();
            return (true, Ok(new ExpenseCategoryDto
            {
                Id = entity.Id,
                Code = entity.Code,
                Name = entity.Name,
                Description = entity.Description,
                Group = entity.Group,
                IsActive = entity.IsActive,
                ExpenseCount = activeCount
            }));
        });

        if (updatedEntity != null)
        {
            await WriteAuditAsync("UPDATE", updatedEntity.Id.ToString(), $"Updated expense category {updatedEntity.Code} ({updatedEntity.Name}), Active={updatedEntity.IsActive}");
        }

        return result;
    }

    public sealed class ExpenseCategoryStatusRequest
    {
        public bool IsActive { get; set; }
    }

    /// <summary>
    /// Toggle active/inactive status of an expense category.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [HttpPatch("{id:int}/status")]
    [ProducesResponseType(typeof(ExpenseCategoryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ExpenseCategoryDto>> UpdateStatus(int id, [FromBody] ExpenseCategoryStatusRequest request)
    {
        var scope = GetScope();
        var entity = await _context.ExpenseCategories.FindAsync(id);
        if (entity == null)
        {
            return NotFound(new { message = $"Expense category with ID {id} was not found." });
        }

        if (!scope.CanAccessRecord(entity.OwnerUserId, null, entity.TenantId, forWrite: true))
        {
            return Forbid();
        }

        entity.IsActive = request.IsActive;
        await _context.SaveChangesAsync();
        await WriteAuditAsync("STATUS_CHANGE", entity.Id.ToString(), $"Changed expense category {entity.Code} ({entity.Name}) IsActive={entity.IsActive}");

        var activeCount = await _context.ExpenseTransactions
            .CountAsync(t => t.CategoryId == id && !t.IsDeleted);

        return Ok(new ExpenseCategoryDto
        {
            Id = entity.Id,
            Code = entity.Code,
            Name = entity.Name,
            Description = entity.Description,
            Group = entity.Group,
            IsActive = entity.IsActive,
            ExpenseCount = activeCount
        });
    }

    /// <summary>
    /// Delete an expense category (blocks deletion if any active expenses reference it).
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> Delete(int id)
    {
        var scope = GetScope();
        string? deletedName = null;
        var result = await EfTransactionHelper.ExecuteActionResultAsync(_context, async () =>
        {
            var entity = await _context.ExpenseCategories.FindAsync(id);
            if (entity == null)
            {
                return (false, NotFound(new { message = $"Expense category with ID {id} was not found." }));
            }

            if (!scope.CanAccessRecord(entity.OwnerUserId, null, entity.TenantId, forWrite: true))
            {
                return (false, Forbid());
            }

            var inUseQuery = _context.ExpenseTransactions.Where(t =>
                !t.IsDeleted && (t.CategoryId == id || t.ExpenseCategory.ToLower() == entity.Name.ToLower()));
            if (!string.IsNullOrWhiteSpace(entity.TenantId))
            {
                var tid = entity.TenantId;
                inUseQuery = inUseQuery.Where(t => t.TenantId == tid);
            }
            var inUse = await inUseQuery.AnyAsync();
            if (inUse)
            {
                return (false, BadRequest(new { message = $"Cannot delete category '{entity.Name}' because active expenses reference it." }));
            }

            // Clear CategoryId on soft-deleted expenses before removal (also backed by ON DELETE SET NULL)
            var softDeletedQuery = _context.ExpenseTransactions.Where(t => t.IsDeleted && t.CategoryId == id);
            if (!string.IsNullOrWhiteSpace(entity.TenantId))
            {
                var tid = entity.TenantId;
                softDeletedQuery = softDeletedQuery.Where(t => t.TenantId == tid);
            }
            var softDeletedLinked = await softDeletedQuery.ToListAsync();
            foreach (var sd in softDeletedLinked)
            {
                sd.CategoryId = null;
            }

            deletedName = entity.Name;
            _context.ExpenseCategories.Remove(entity);
            await _context.SaveChangesAsync();

            return (true, Ok(new { message = $"Category '{entity.Name}' deleted successfully." }));
        });

        if (deletedName != null)
        {
            await WriteAuditAsync("DELETE", id.ToString(), $"Deleted expense category {deletedName}");
        }

        return result;
    }
}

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

    /// <summary>
    /// Get all active expense categories with active (non-deleted) usage counts.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(List<ExpenseCategoryDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<ExpenseCategoryDto>>> GetAll([FromQuery] bool activeOnly = true)
    {
        var query = _context.ExpenseCategories.AsNoTracking().AsQueryable();
        if (activeOnly)
        {
            query = query.Where(c => c.IsActive);
        }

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
                ExpenseCount = c.Expenses.Count(e => !e.IsDeleted)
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
        var dto = await _context.ExpenseCategories
            .AsNoTracking()
            .Where(x => x.Id == id)
            .Select(c => new ExpenseCategoryDto
            {
                Id = c.Id,
                Code = c.Code,
                Name = c.Name,
                Description = c.Description,
                Group = c.Group,
                IsActive = c.IsActive,
                ExpenseCount = c.Expenses.Count(e => !e.IsDeleted)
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
    [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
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

        var codeUpper = request.Code.Trim().ToUpperInvariant();
        var trimmedName = request.Name.Trim();

        ExpenseCategory? createdEntity = null;
        var result = await EfTransactionHelper.ExecuteWithRetryAsync<ExpenseCategoryDto>(
            _context,
            async _ =>
            {
                var exists = await _context.ExpenseCategories.AnyAsync(c =>
                    c.Code.ToUpper() == codeUpper || c.Name.ToLower() == trimmedName.ToLower());
                if (exists)
                {
                    return (false, Conflict(new { message = $"Category code '{request.Code}' or name '{trimmedName}' already exists." }));
                }

                var entity = new ExpenseCategory
                {
                    Code = codeUpper,
                    Name = trimmedName,
                    Description = request.Description?.Trim(),
                    Group = string.IsNullOrWhiteSpace(request.Group) ? null : request.Group.Trim(),
                    IsActive = request.IsActive,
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
            maxAttempts: 1,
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
    [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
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

        ExpenseCategory? updatedEntity = null;
        var result = await EfTransactionHelper.ExecuteAsync<ExpenseCategoryDto>(_context, async () =>
        {
            var entity = await _context.ExpenseCategories.FindAsync(id);
            if (entity == null)
            {
                return (false, NotFound(new { message = $"Expense category with ID {id} was not found." }));
            }

            var duplicateName = await _context.ExpenseCategories.AnyAsync(c => c.Id != id && c.Name.ToLower() == trimmedName.ToLower());
            if (duplicateName)
            {
                return (false, Conflict(new { message = $"Category name '{trimmedName}' already exists." }));
            }

            var oldName = entity.Name;
            entity.Name = trimmedName;
            entity.Description = request.Description?.Trim();
            entity.Group = string.IsNullOrWhiteSpace(request.Group) ? entity.Group : request.Group.Trim();
            entity.IsActive = request.IsActive;

            if (!string.Equals(oldName, trimmedName, StringComparison.Ordinal))
            {
                var linkedExpenses = await _context.ExpenseTransactions
                    .Where(t => t.CategoryId == id || t.ExpenseCategory.ToLower() == oldName.ToLower())
                    .ToListAsync();
                foreach (var exp in linkedExpenses)
                {
                    exp.ExpenseCategory = trimmedName;
                    exp.CategoryId = id;
                }
            }

            await _context.SaveChangesAsync();
            updatedEntity = entity;

            var activeCount = await _context.ExpenseTransactions.CountAsync(t => t.CategoryId == id && !t.IsDeleted);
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

    /// <summary>
    /// Delete an expense category (blocks deletion if any active expenses reference it).
    /// </summary>
    [Authorize(Roles = "Administrator,Admin,Manager")]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> Delete(int id)
    {
        string? deletedName = null;
        var result = await EfTransactionHelper.ExecuteActionResultAsync(_context, async () =>
        {
            var entity = await _context.ExpenseCategories.FindAsync(id);
            if (entity == null)
            {
                return (false, NotFound(new { message = $"Expense category with ID {id} was not found." }));
            }

            var inUse = await _context.ExpenseTransactions.AnyAsync(t =>
                !t.IsDeleted && (t.CategoryId == id || t.ExpenseCategory.ToLower() == entity.Name.ToLower()));
            if (inUse)
            {
                return (false, BadRequest(new { message = $"Cannot delete category '{entity.Name}' because active expenses reference it." }));
            }

            // Clear CategoryId on soft-deleted expenses before removal (also backed by ON DELETE SET NULL)
            var softDeletedLinked = await _context.ExpenseTransactions
                .Where(t => t.IsDeleted && t.CategoryId == id)
                .ToListAsync();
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

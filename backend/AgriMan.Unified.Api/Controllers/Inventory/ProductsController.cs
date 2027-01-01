using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Http;
using FarmManagementApi.DTOs;
using FarmManagementApi.Services;
using AgriMan.Api.Services;

namespace FarmManagementApi.Controllers;

/// <summary>
/// API endpoints for managing Products, Agricultural Inputs, and Inventory Master.
/// </summary>
[Authorize]
[ApiController]
[Route("api/[controller]")]
[Route("api/v1/[controller]")]
[Produces("application/json")]
public class ProductsController : ControllerBase
{
    private readonly IInventoryService _inventoryService;
    private readonly IAuditService _auditService;

    public ProductsController(
        IInventoryService inventoryService,
        IAuditService auditService)
    {
        _inventoryService = inventoryService;
        _auditService = auditService;
    }

    /// <summary>
    /// Get paginated list of products with optional category, unit, active status, and search filters.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(PaginatedProductsResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAll(
        [FromQuery] int? categoryId,
        [FromQuery] int? unitId,
        [FromQuery] bool? isActive,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var result = await _inventoryService.GetProductsAsync(categoryId, unitId, isActive, search, page, pageSize);
        return Ok(result.Data);
    }

    /// <summary>
    /// Get next available collision-free sequential product code (PRD-NNN).
    /// </summary>
    [HttpGet("next-code")]
    [ProducesResponseType(typeof(object), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetNextCode()
    {
        var code = await _inventoryService.GenerateNextProductCodeAsync();
        return Ok(new { nextCode = code, code });
    }

    /// <summary>
    /// Get active product categories for dropdown selection.
    /// </summary>
    [HttpGet("categories")]
    [ProducesResponseType(typeof(object), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetCategories()
    {
        var result = await _inventoryService.GetCategoriesAsync(isActive: true);
        return Ok(result.Data);
    }

    /// <summary>
    /// Get active units of measurement for dropdown selection.
    /// </summary>
    [HttpGet("units")]
    [ProducesResponseType(typeof(object), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetUnits()
    {
        var result = await _inventoryService.GetUnitsAsync(isActive: true);
        return Ok(result.Data);
    }

    /// <summary>
    /// Get product by ID with category details and current stock.
    /// </summary>
    [HttpGet("{id}")]
    [ProducesResponseType(typeof(ProductDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(int id)
    {
        var result = await _inventoryService.GetProductByIdAsync(id);
        if (!result.Success)
        {
            return NotFound(new { message = result.Message });
        }
        return Ok(result.Data);
    }

    /// <summary>
    /// Create a new product. If Code is omitted, automatically assigns sequential PRD-NNN.
    /// Validates CategoryId and UnitId existence, and ensures ReorderLevel and StandardCost are non-negative.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
    [HttpPost]
    [ProducesResponseType(typeof(ProductDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Create([FromBody] CreateProductDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString();

        var result = await _inventoryService.CreateProductAsync(dto, actorId, actorName, ip);
        if (!result.Success)
        {
            return BadRequest(new { message = result.Message });
        }

        return CreatedAtAction(nameof(GetById), new { id = result.Data!.Id }, result.Data);
    }

    /// <summary>
    /// Update an existing product. Validates CategoryId and UnitId, and ensures non-negative numbers.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
    [HttpPut("{id}")]
    [ProducesResponseType(typeof(ProductDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateProductDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString();

        var result = await _inventoryService.UpdateProductAsync(id, dto, actorId, actorName, ip);
        if (!result.Success)
        {
            if (result.StatusCode == 404)
            {
                return NotFound(new { message = result.Message });
            }
            return BadRequest(new { message = result.Message });
        }

        return Ok(result.Data);
    }

    /// <summary>
    /// Update active status of a product (activate / deactivate).
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpPatch("{id}/status")]
    [ProducesResponseType(typeof(ProductDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateProductStatusDto dto)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString();

        var result = await _inventoryService.UpdateProductStatusAsync(id, dto.IsActive, actorId, actorName, ip);
        if (!result.Success)
        {
            if (result.StatusCode == 404)
            {
                return NotFound(new { message = result.Message });
            }
            return BadRequest(new { message = result.Message });
        }

        return Ok(result.Data);
    }

    /// <summary>
    /// Soft delete (deactivate) or permanently delete an unused product.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int id, [FromQuery] bool permanent = false)
    {
        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString();

        var result = await _inventoryService.DeleteProductAsync(id, actorId, actorName, ip, permanent);
        if (!result.Success)
        {
            if (result.StatusCode == 404)
            {
                return NotFound(new { message = result.Message });
            }
            return BadRequest(new { message = result.Message });
        }

        var deletedPermanently = (result.Message ?? string.Empty).Contains("permanently deleted", StringComparison.OrdinalIgnoreCase);
        return Ok(new { success = true, deactivated = !deletedPermanently, deleted = deletedPermanently, message = result.Message });
    }
}

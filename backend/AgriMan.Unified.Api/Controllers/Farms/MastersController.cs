using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;

namespace FarmManagementApi.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class MastersController : ControllerBase
{
    private readonly FarmDbContext _context;

    public MastersController(FarmDbContext context)
    {
        _context = context;
    }

    [HttpGet("irrigation-sources")]
    public async Task<ActionResult<IEnumerable<LookupItemDto>>> GetIrrigationSources([FromQuery] bool includeInactive = false)
    {
        var query = _context.IrrigationSources.AsQueryable();
        if (!includeInactive) query = query.Where(s => s.IsActive);

        var sources = await query
            .OrderBy(s => s.Name)
            .Select(s => new LookupItemDto
            {
                Id = s.Id,
                Name = s.Name,
                Description = s.Description
            })
            .ToListAsync();

        return Ok(sources);
    }

    [HttpPost("irrigation-sources")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin")]
    public async Task<IActionResult> CreateIrrigationSource([FromBody] MasterLookupUpsertDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto?.Name)) return BadRequest(new { message = "Name is required." });
        var item = new IrrigationSource { Name = dto.Name.Trim(), Description = dto.Description?.Trim(), IsActive = dto.IsActive ?? true };
        _context.IrrigationSources.Add(item);
        await _context.SaveChangesAsync();
        return StatusCode(StatusCodes.Status201Created, item);
    }

    [HttpPut("irrigation-sources/{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin")]
    public async Task<IActionResult> UpdateIrrigationSource(int id, [FromBody] MasterLookupUpsertDto dto)
    {
        var item = await _context.IrrigationSources.FindAsync(id);
        if (item == null) return NotFound();
        if (!string.IsNullOrWhiteSpace(dto.Name)) item.Name = dto.Name.Trim();
        if (dto.Description != null) item.Description = dto.Description.Trim();
        if (dto.IsActive.HasValue) item.IsActive = dto.IsActive.Value;
        await _context.SaveChangesAsync();
        return Ok(item);
    }

    [HttpGet("soil-types")]
    public async Task<ActionResult<IEnumerable<LookupItemDto>>> GetSoilTypes([FromQuery] bool includeInactive = false)
    {
        var query = _context.SoilTypes.AsQueryable();
        if (!includeInactive) query = query.Where(s => s.IsActive);

        var soils = await query
            .OrderBy(s => s.Name)
            .Select(s => new LookupItemDto
            {
                Id = s.Id,
                Name = s.Name,
                Description = s.Description
            })
            .ToListAsync();

        return Ok(soils);
    }

    [HttpPost("soil-types")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin")]
    public async Task<IActionResult> CreateSoilType([FromBody] MasterLookupUpsertDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto?.Name)) return BadRequest(new { message = "Name is required." });
        var item = new SoilType { Name = dto.Name.Trim(), Description = dto.Description?.Trim(), IsActive = dto.IsActive ?? true };
        _context.SoilTypes.Add(item);
        await _context.SaveChangesAsync();
        return StatusCode(StatusCodes.Status201Created, item);
    }

    [HttpPut("soil-types/{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin")]
    public async Task<IActionResult> UpdateSoilType(int id, [FromBody] MasterLookupUpsertDto dto)
    {
        var item = await _context.SoilTypes.FindAsync(id);
        if (item == null) return NotFound();
        if (!string.IsNullOrWhiteSpace(dto.Name)) item.Name = dto.Name.Trim();
        if (dto.Description != null) item.Description = dto.Description.Trim();
        if (dto.IsActive.HasValue) item.IsActive = dto.IsActive.Value;
        await _context.SaveChangesAsync();
        return Ok(item);
    }

    [HttpGet("area-units")]
    public ActionResult<IEnumerable<string>> GetAreaUnits()
    {
        var units = new[] { "Acres", "Hectares", "Cents", "Square Feet", "Gunthas" };
        return Ok(units);
    }

    [HttpGet("ownership-types")]
    public ActionResult<IEnumerable<string>> GetOwnershipTypes()
    {
        var types = new[] { "Owned", "Leased", "Shared" };
        return Ok(types);
    }

    [HttpGet("land-types")]
    public ActionResult<IEnumerable<string>> GetLandTypes()
    {
        var types = new[] { "Agricultural", "Wet Land", "Dry Land", "Commercial" };
        return Ok(types);
    }

    [HttpGet("statuses")]
    public ActionResult<IEnumerable<string>> GetStatuses()
    {
        var statuses = new[] { "Active", "Inactive" };
        return Ok(statuses);
    }
}

public class MasterLookupUpsertDto
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool? IsActive { get; set; }
}

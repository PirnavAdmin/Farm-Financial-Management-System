using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;

namespace FarmManagementApi.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class FarmLandDetailsController : ControllerBase
{
    private readonly FarmDbContext _context;

    public FarmLandDetailsController(FarmDbContext context)
    {
        _context = context;
    }

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

    private IQueryable<FarmLandDetail> ScopedLands(FinanceCallerScope scope)
    {
        var query = _context.FarmLandDetails
            .Include(ld => ld.Farm)
            .Include(ld => ld.IrrigationSource)
            .Include(ld => ld.SoilType)
            .AsQueryable();

        if (!scope.IsAuthenticated) return query;
        if (!scope.IsPlatformAdmin)
        {
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(ld => ld.Farm != null && ld.Farm.TenantId == tid);
            }
            else
            {
                query = query.Where(ld => ld.Farm != null && ld.Farm.TenantId == null);
            }
        }
        if (scope.HasFarmRestriction)
        {
            var allowedIds = scope.AllowedFarmIds!.ToList();
            return allowedIds.Count == 0
                ? query.Where(_ => false)
                : query.Where(ld => allowedIds.Contains(ld.FarmId));
        }
        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue && scope.FarmerId.HasValue)
                query = query.Where(ld => ld.Farm != null && (ld.Farm.OwnerUserId == scope.UserId.Value || ld.Farm.FarmerId == scope.FarmerId.Value));
            else if (scope.UserId.HasValue)
                query = query.Where(ld => ld.Farm != null && ld.Farm.OwnerUserId == scope.UserId.Value);
            else if (scope.FarmerId.HasValue)
                query = query.Where(ld => ld.Farm != null && ld.Farm.FarmerId == scope.FarmerId.Value);
            else
                query = query.Where(_ => false);
        }
        return query;
    }

    [HttpGet]
    public async Task<ActionResult<IEnumerable<LandDetailDto>>> GetAllLandDetails(
        [FromQuery] int? farmId = null,
        [FromQuery] int? farmerId = null,
        [FromQuery] string? landType = null)
    {
        var query = ScopedLands(GetScope()).AsNoTracking();

        if (farmId.HasValue && farmId.Value > 0)
        {
            query = query.Where(ld => ld.FarmId == farmId.Value);
        }

        if (farmerId.HasValue && farmerId.Value > 0)
        {
            query = query.Where(ld => ld.Farm != null && ld.Farm.FarmerId == farmerId.Value);
        }

        if (!string.IsNullOrWhiteSpace(landType))
        {
            query = query.Where(ld => ld.LandType.ToLower() == landType.Trim().ToLower());
        }

        var lands = await query.ToListAsync();

        var result = lands.Select(ld => new LandDetailDto
        {
            Id = ld.Id,
            FarmId = ld.FarmId,
            FarmName = ld.Farm?.FarmName ?? "",
            SurveyNumber = ld.SurveyNumber,
            LandArea = ld.LandArea,
            AreaUnit = ld.AreaUnit,
            LandType = ld.LandType,
            IrrigationSourceId = ld.IrrigationSourceId,
            IrrigationSourceName = ld.IrrigationSource?.Name ?? "N/A",
            SoilTypeId = ld.SoilTypeId,
            SoilTypeName = ld.SoilType?.Name ?? "N/A",
            BoundariesNorth = ld.BoundariesNorth,
            BoundariesSouth = ld.BoundariesSouth,
            BoundariesEast = ld.BoundariesEast,
            BoundariesWest = ld.BoundariesWest,
            Remarks = ld.Remarks,
            CropName = ld.CropName,
            CreatedAt = ld.CreatedAt,
            UpdatedAt = ld.UpdatedAt
        }).ToList();

        return Ok(result);
    }

    [HttpGet("farm/{farmId:int}")]
    public async Task<ActionResult<IEnumerable<LandDetailDto>>> GetLandDetailsByFarm(int farmId)
    {
        var lands = await ScopedLands(GetScope())
            .Where(ld => ld.FarmId == farmId)
            .AsNoTracking()
            .ToListAsync();

        var result = lands.Select(ld => new LandDetailDto
        {
            Id = ld.Id,
            FarmId = ld.FarmId,
            FarmName = ld.Farm?.FarmName ?? "",
            SurveyNumber = ld.SurveyNumber,
            LandArea = ld.LandArea,
            AreaUnit = ld.AreaUnit,
            LandType = ld.LandType,
            IrrigationSourceId = ld.IrrigationSourceId,
            IrrigationSourceName = ld.IrrigationSource?.Name ?? "N/A",
            SoilTypeId = ld.SoilTypeId,
            SoilTypeName = ld.SoilType?.Name ?? "N/A",
            BoundariesNorth = ld.BoundariesNorth,
            BoundariesSouth = ld.BoundariesSouth,
            BoundariesEast = ld.BoundariesEast,
            BoundariesWest = ld.BoundariesWest,
            Remarks = ld.Remarks,
            CropName = ld.CropName,
            CreatedAt = ld.CreatedAt,
            UpdatedAt = ld.UpdatedAt
        }).ToList();

        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<LandDetailDto>> GetLandDetailById(int id)
    {
        var ld = await ScopedLands(GetScope())
            .AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == id);

        if (ld == null)
        {
            return NotFound(new { message = $"Land detail with ID {id} not found." });
        }

        var dto = new LandDetailDto
        {
            Id = ld.Id,
            FarmId = ld.FarmId,
            FarmName = ld.Farm?.FarmName ?? "",
            SurveyNumber = ld.SurveyNumber,
            LandArea = ld.LandArea,
            AreaUnit = ld.AreaUnit,
            LandType = ld.LandType,
            IrrigationSourceId = ld.IrrigationSourceId,
            IrrigationSourceName = ld.IrrigationSource?.Name ?? "N/A",
            SoilTypeId = ld.SoilTypeId,
            SoilTypeName = ld.SoilType?.Name ?? "N/A",
            BoundariesNorth = ld.BoundariesNorth,
            BoundariesSouth = ld.BoundariesSouth,
            BoundariesEast = ld.BoundariesEast,
            BoundariesWest = ld.BoundariesWest,
            Remarks = ld.Remarks,
            CropName = ld.CropName,
            CreatedAt = ld.CreatedAt,
            UpdatedAt = ld.UpdatedAt
        };

        return Ok(dto);
    }

    [HttpPost]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<ActionResult<LandDetailDto>> AddLandDetail([FromBody] CreateLandDetailRequest request)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var scope = GetScope();
        var farm = await _context.Farms.FindAsync(request.FarmId);
        if (farm == null || !scope.CanAccessRecord(farm.OwnerUserId, farm.FarmerId, farm.TenantId, forWrite: true))
        {
            return BadRequest(new { message = $"Farm with ID {request.FarmId} does not exist or is inaccessible." });
        }
        if (request.IrrigationSourceId.HasValue && request.IrrigationSourceId.Value > 0 && !await _context.IrrigationSources.AnyAsync(s => s.Id == request.IrrigationSourceId.Value))
            return BadRequest(new { message = $"Irrigation source {request.IrrigationSourceId} does not exist." });
        if (request.SoilTypeId.HasValue && request.SoilTypeId.Value > 0 && !await _context.SoilTypes.AnyAsync(s => s.Id == request.SoilTypeId.Value))
            return BadRequest(new { message = $"Soil type {request.SoilTypeId} does not exist." });

        var land = new FarmLandDetail
        {
            FarmId = request.FarmId,
            SurveyNumber = request.SurveyNumber.Trim(),
            LandArea = request.LandArea,
            AreaUnit = request.AreaUnit.Trim(),
            LandType = request.LandType.Trim(),
            IrrigationSourceId = (request.IrrigationSourceId.HasValue && request.IrrigationSourceId.Value > 0) ? request.IrrigationSourceId : null,
            SoilTypeId = (request.SoilTypeId.HasValue && request.SoilTypeId.Value > 0) ? request.SoilTypeId : null,
            BoundariesNorth = string.IsNullOrWhiteSpace(request.BoundariesNorth) ? null : request.BoundariesNorth.Trim(),
            BoundariesSouth = string.IsNullOrWhiteSpace(request.BoundariesSouth) ? null : request.BoundariesSouth.Trim(),
            BoundariesEast = string.IsNullOrWhiteSpace(request.BoundariesEast) ? null : request.BoundariesEast.Trim(),
            BoundariesWest = string.IsNullOrWhiteSpace(request.BoundariesWest) ? null : request.BoundariesWest.Trim(),
            Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim(),
            CropName = string.IsNullOrWhiteSpace(request.CropName) ? null : request.CropName.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _context.FarmLandDetails.Add(land);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetLandDetailById), new { id = land.Id }, new LandDetailDto
        {
            Id = land.Id,
            FarmId = land.FarmId,
            FarmName = farm.FarmName,
            SurveyNumber = land.SurveyNumber,
            LandArea = land.LandArea,
            AreaUnit = land.AreaUnit,
            LandType = land.LandType,
            IrrigationSourceId = land.IrrigationSourceId,
            SoilTypeId = land.SoilTypeId,
            BoundariesNorth = land.BoundariesNorth,
            BoundariesSouth = land.BoundariesSouth,
            BoundariesEast = land.BoundariesEast,
            BoundariesWest = land.BoundariesWest,
            Remarks = land.Remarks,
            CropName = land.CropName,
            CreatedAt = land.CreatedAt
        });
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<IActionResult> UpdateLandDetail(int id, [FromBody] UpdateLandDetailRequest request)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var land = await ScopedLands(GetScope()).FirstOrDefaultAsync(l => l.Id == id);
        if (land == null)
        {
            return NotFound(new { message = $"Land detail with ID {id} not found." });
        }
        if (request.IrrigationSourceId.HasValue && request.IrrigationSourceId.Value > 0 && !await _context.IrrigationSources.AnyAsync(s => s.Id == request.IrrigationSourceId.Value))
            return BadRequest(new { message = $"Irrigation source {request.IrrigationSourceId} does not exist." });
        if (request.SoilTypeId.HasValue && request.SoilTypeId.Value > 0 && !await _context.SoilTypes.AnyAsync(s => s.Id == request.SoilTypeId.Value))
            return BadRequest(new { message = $"Soil type {request.SoilTypeId} does not exist." });

        land.SurveyNumber = request.SurveyNumber.Trim();
        land.LandArea = request.LandArea;
        land.AreaUnit = request.AreaUnit.Trim();
        land.LandType = request.LandType.Trim();
        land.IrrigationSourceId = (request.IrrigationSourceId.HasValue && request.IrrigationSourceId.Value > 0) ? request.IrrigationSourceId : null;
        land.SoilTypeId = (request.SoilTypeId.HasValue && request.SoilTypeId.Value > 0) ? request.SoilTypeId : null;
        land.BoundariesNorth = request.BoundariesNorth?.Trim();
        land.BoundariesSouth = request.BoundariesSouth?.Trim();
        land.BoundariesEast = request.BoundariesEast?.Trim();
        land.BoundariesWest = request.BoundariesWest?.Trim();
        land.Remarks = request.Remarks?.Trim();
        land.CropName = request.CropName?.Trim();
        land.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return NoContent();
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    public async Task<IActionResult> DeleteLandDetail(int id)
    {
        var land = await ScopedLands(GetScope()).FirstOrDefaultAsync(l => l.Id == id);
        if (land == null)
        {
            return NotFound(new { message = $"Land detail with ID {id} not found." });
        }

        _context.FarmLandDetails.Remove(land);
        await _context.SaveChangesAsync();

        return Ok(new { message = $"Survey {land.SurveyNumber} removed successfully." });
    }
}

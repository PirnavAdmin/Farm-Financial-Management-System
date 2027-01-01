using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FarmManagementApi.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
[Route("api/RentalLand")]
public class RentalLandsController : ControllerBase
{
    private const long MaxDocumentSize = 10 * 1024 * 1024;
    private const int MaxDocumentsPerRental = 5;
    private static readonly HashSet<string> AllowedDocumentExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png"
    };

    private readonly FarmDbContext _context;
    private readonly IWebHostEnvironment _environment;

    public RentalLandsController(FarmDbContext context, IWebHostEnvironment environment)
    {
        _context = context;
        _environment = environment;
    }

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

    private IQueryable<RentalLandRecord> ScopedRentals(FinanceCallerScope scope)
    {
        var query = _context.RentalLands.AsQueryable();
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
    public async Task<ActionResult<IEnumerable<RentalLandRecord>>> GetAll([FromQuery] int? farmerId = null)
    {
        var query = ScopedRentals(GetScope())
            .Include(r => r.Documents)
            .Include(r => r.CropAllocations)
            .AsNoTracking();

        if (farmerId.HasValue && farmerId.Value > 0)
            query = query.Where(r => r.FarmerId == farmerId.Value);

        var records = await query.OrderByDescending(r => r.Id).ToListAsync();
        return Ok(records);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<RentalLandRecord>> GetById(int id)
    {
        var record = await ScopedRentals(GetScope())
            .Include(r => r.Documents)
            .Include(r => r.CropAllocations)
            .AsNoTracking()
            .FirstOrDefaultAsync(r => r.Id == id);

        if (record == null) return NotFound(new { message = $"Rental land record with ID {id} not found." });
        return Ok(record);
    }

    [HttpGet("farmer/{farmerId:int}")]
    public async Task<ActionResult<IEnumerable<RentalLandRecord>>> GetByFarmer(int farmerId)
    {
        var list = await ScopedRentals(GetScope())
            .Include(r => r.Documents)
            .Include(r => r.CropAllocations)
            .AsNoTracking()
            .Where(r => r.FarmerId == farmerId)
            .OrderByDescending(r => r.Id)
            .ToListAsync();

        return Ok(list);
    }

    [HttpPost]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<ActionResult<RentalLandRecord>> Create([FromBody] RentalLandRecord model)
    {
        var scope = GetScope();
        NormalizeAliases(model);
        var allocationError = await ValidateRentalAllocationAsync(model, excludedRecordId: null, scope);
        if (allocationError != null) return BadRequest(new { message = allocationError });

        var record = new RentalLandRecord
        {
            FarmerId = model.FarmerId,
            TenantName = model.TenantName.Trim(),
            TenantCountryCode = string.IsNullOrWhiteSpace(model.TenantCountryCode) ? "+91" : model.TenantCountryCode.Trim(),
            TenantMobile = model.TenantMobile?.Trim() ?? string.Empty,
            SurveyNumber = model.SurveyNumber?.Trim() ?? string.Empty,
            LandArea = model.LandArea,
            AreaUnit = string.IsNullOrWhiteSpace(model.AreaUnit) ? "Acres" : model.AreaUnit.Trim(),
            Village = model.Village?.Trim() ?? string.Empty,
            Mandal = model.Mandal?.Trim() ?? string.Empty,
            District = model.District?.Trim() ?? string.Empty,
            State = model.State?.Trim() ?? string.Empty,
            PinCode = model.PinCode?.Trim() ?? string.Empty,
            RentAmount = model.RentAmount,
            RentFrequency = string.IsNullOrWhiteSpace(model.RentFrequency) ? "Monthly" : model.RentFrequency.Trim(),
            LeaseStartDate = model.LeaseStartDate ?? string.Empty,
            LeaseEndDate = model.LeaseEndDate ?? string.Empty,
            LeasePeriod = model.LeasePeriod ?? string.Empty,
            Status = string.IsNullOrWhiteSpace(model.Status) ? "Active" : model.Status.Trim(),
            Remarks = model.Remarks?.Trim(),
            OwnerUserId = scope.IsAuthenticated ? scope.UserId : null,
            TenantId = scope.IsAuthenticated ? scope.TenantId : null,
            CreatedAt = DateTime.UtcNow
        };

        _context.RentalLands.Add(record);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = record.Id }, record);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<ActionResult<RentalLandRecord>> Update(int id, [FromBody] RentalLandRecord model)
    {
        var scope = GetScope();
        var existingRecord = await ScopedRentals(scope)
            .Include(r => r.Documents)
            .Include(r => r.CropAllocations)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (existingRecord == null) return NotFound(new { message = $"Rental land record with ID {id} not found." });

        NormalizeAliases(model);
        model.FarmerId ??= existingRecord.FarmerId;
        var allocationError = await ValidateRentalAllocationAsync(model, excludedRecordId: id, scope);
        if (allocationError != null) return BadRequest(new { message = allocationError });

        existingRecord.FarmerId = model.FarmerId;
        existingRecord.TenantName = model.TenantName.Trim();
        existingRecord.TenantCountryCode = model.TenantCountryCode;
        existingRecord.TenantMobile = model.TenantMobile;
        existingRecord.SurveyNumber = model.SurveyNumber;
        existingRecord.LandArea = model.LandArea;
        existingRecord.AreaUnit = model.AreaUnit;
        existingRecord.Village = model.Village;
        existingRecord.Mandal = model.Mandal;
        existingRecord.District = model.District;
        existingRecord.State = model.State;
        existingRecord.PinCode = model.PinCode;
        existingRecord.RentAmount = model.RentAmount;
        existingRecord.RentFrequency = model.RentFrequency;
        existingRecord.LeaseStartDate = model.LeaseStartDate;
        existingRecord.LeaseEndDate = model.LeaseEndDate;
        existingRecord.LeasePeriod = model.LeasePeriod;
        existingRecord.Status = model.Status;
        existingRecord.Remarks = model.Remarks;

        await _context.SaveChangesAsync();
        return Ok(existingRecord);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    public async Task<IActionResult> Delete(int id)
    {
        var record = await ScopedRentals(GetScope())
            .Include(r => r.Documents)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (record == null) return NotFound(new { message = $"Rental land record with ID {id} not found." });

        var docPaths = record.Documents.Select(d => GetDocumentPath(id, d)).ToList();
        _context.RentalLands.Remove(record);
        await _context.SaveChangesAsync();

        // Delete physical files only AFTER DB deletion commits
        foreach (var filePath in docPaths)
        {
            if (System.IO.File.Exists(filePath)) System.IO.File.Delete(filePath);
        }

        return Ok(new { message = "Rental land record deleted successfully." });
    }

    // =========================================================================
    // RENTAL LAND CROP ALLOCATIONS CRUD
    // =========================================================================
    [HttpGet("{id:int}/crop-allocations")]
    public async Task<IActionResult> GetCropAllocations(int id)
    {
        var exists = await ScopedRentals(GetScope()).AnyAsync(r => r.Id == id);
        if (!exists) return NotFound(new { message = $"Rental land record with ID {id} not found." });

        var list = await _context.RentalLandCropAllocations
            .AsNoTracking()
            .Where(a => a.RentalLandId == id)
            .OrderByDescending(a => a.Id)
            .ToListAsync();
        return Ok(list);
    }

    [HttpPost("{id:int}/crop-allocations")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<IActionResult> CreateCropAllocation(int id, [FromBody] RentalLandCropAllocation dto)
    {
        var rental = await ScopedRentals(GetScope()).AsNoTracking().FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { message = $"Rental land record with ID {id} not found." });
        if (string.IsNullOrWhiteSpace(dto.CropName)) return BadRequest(new { message = "CropName is required." });
        if (dto.AllocatedArea <= 0) return BadRequest(new { message = "AllocatedArea must be greater than zero." });

        var allocation = new RentalLandCropAllocation
        {
            RentalLandId = id,
            CropId = dto.CropId,
            CropName = dto.CropName.Trim(),
            SeasonName = dto.SeasonName?.Trim(),
            AllocatedArea = dto.AllocatedArea,
            AreaUnit = string.IsNullOrWhiteSpace(dto.AreaUnit) ? rental.AreaUnit : dto.AreaUnit.Trim(),
            Remarks = dto.Remarks?.Trim(),
            CreatedAt = DateTime.UtcNow
        };
        _context.RentalLandCropAllocations.Add(allocation);
        await _context.SaveChangesAsync();
        return StatusCode(StatusCodes.Status201Created, allocation);
    }

    [HttpDelete("{id:int}/crop-allocations/{allocationId:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    public async Task<IActionResult> DeleteCropAllocation(int id, int allocationId)
    {
        var exists = await ScopedRentals(GetScope()).AnyAsync(r => r.Id == id);
        if (!exists) return NotFound(new { message = $"Rental land record with ID {id} not found." });

        var alloc = await _context.RentalLandCropAllocations.FirstOrDefaultAsync(a => a.Id == allocationId && a.RentalLandId == id);
        if (alloc == null) return NotFound(new { message = "Crop allocation not found." });

        _context.RentalLandCropAllocations.Remove(alloc);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    // =========================================================================
    // RENTAL LAND DOCUMENTS
    // =========================================================================
    [HttpPost("{id:int}/documents")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxDocumentSize + 1024 * 1024)]
    public async Task<ActionResult<RentalLandDocument>> UploadDocument([FromRoute] int id, IFormFile file)
    {
        if (file == null || file.Length == 0)
            return BadRequest(new { message = "Choose a non-empty agreement file to upload." });
        if (file.Length > MaxDocumentSize)
            return BadRequest(new { message = "Each agreement file must be 10 MB or smaller." });

        var originalFileName = Path.GetFileName(file.FileName.Replace('\\', '/'));
        var extension = Path.GetExtension(originalFileName);
        if (!AllowedDocumentExtensions.Contains(extension))
            return BadRequest(new { message = "Agreement files must be PDF, Word, JPG, or PNG files." });

        var rental = await ScopedRentals(GetScope()).Include(r => r.Documents).FirstOrDefaultAsync(r => r.Id == id);
        if (rental == null) return NotFound(new { message = $"Rental land record with ID {id} not found." });
        if (rental.Documents.Count >= MaxDocumentsPerRental)
            return BadRequest(new { message = $"Maximum of {MaxDocumentsPerRental} agreement documents allowed per rental record." });

        var document = new RentalLandDocument
        {
            Id = Guid.NewGuid(),
            RentalLandId = id,
            FileName = originalFileName,
            FileSize = file.Length,
            UploadedAt = DateTime.UtcNow,
            StorageFileName = $"{Guid.NewGuid():N}{extension.ToLowerInvariant()}"
        };

        var filePath = GetDocumentPath(id, document);
        Directory.CreateDirectory(Path.GetDirectoryName(filePath)!);

        await using (var stream = new FileStream(filePath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            await file.CopyToAsync(stream);
        }

        _context.RentalLandDocuments.Add(document);
        await _context.SaveChangesAsync();

        return Ok(document);
    }

    [HttpGet("{id:int}/documents/{documentId:guid}")]
    public async Task<IActionResult> DownloadDocument(int id, Guid documentId)
    {
        var rentalExists = await ScopedRentals(GetScope()).AsNoTracking().AnyAsync(r => r.Id == id);
        if (!rentalExists) return NotFound(new { message = "Rental agreement document was not found." });

        var document = await _context.RentalLandDocuments
            .AsNoTracking()
            .FirstOrDefaultAsync(d => d.RentalLandId == id && d.Id == documentId);

        if (document == null) return NotFound(new { message = "Rental agreement document was not found." });

        var filePath = GetDocumentPath(id, document);
        if (!System.IO.File.Exists(filePath))
            return NotFound(new { message = "The stored rental agreement file could not be found." });

        return PhysicalFile(filePath, "application/octet-stream", document.FileName);
    }

    [HttpDelete("{id:int}/documents/{documentId:guid}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    public async Task<IActionResult> DeleteDocument(int id, Guid documentId)
    {
        var rentalExists = await ScopedRentals(GetScope()).AsNoTracking().AnyAsync(r => r.Id == id);
        if (!rentalExists) return NotFound(new { message = "Rental agreement document was not found." });

        var document = await _context.RentalLandDocuments.FirstOrDefaultAsync(d => d.RentalLandId == id && d.Id == documentId);
        if (document == null) return NotFound(new { message = "Rental agreement document was not found." });

        var filePath = GetDocumentPath(id, document);
        _context.RentalLandDocuments.Remove(document);
        await _context.SaveChangesAsync();

        if (System.IO.File.Exists(filePath)) System.IO.File.Delete(filePath);
        return Ok(new { message = "Rental agreement document deleted." });
    }

    private static void NormalizeAliases(RentalLandRecord model)
    {
        if (string.IsNullOrWhiteSpace(model.TenantMobile) && !string.IsNullOrWhiteSpace(model.Mobile))
            model.TenantMobile = model.Mobile;
        if (string.IsNullOrWhiteSpace(model.SurveyNumber) && !string.IsNullOrWhiteSpace(model.SurveyNo))
            model.SurveyNumber = model.SurveyNo;
        if (model.RentAmount <= 0 && model.Rent > 0)
            model.RentAmount = model.Rent;
    }

    private async Task<string?> ValidateRentalAllocationAsync(RentalLandRecord model, int? excludedRecordId, FinanceCallerScope scope)
    {
        if (!model.FarmerId.HasValue || model.FarmerId.Value <= 0)
            return "A valid farmer is required to record rental land.";

        if (model.RentAmount < 0)
            return "Rent amount cannot be negative.";

        if (DateTime.TryParse(model.LeaseStartDate, out var start) && DateTime.TryParse(model.LeaseEndDate, out var end) && start > end)
            return "Lease start date cannot be after lease end date.";

        var farmer = await _context.Farmers.AsNoTracking().FirstOrDefaultAsync(f => f.Id == model.FarmerId.Value);
        if (farmer == null || !scope.CanAccessRecord(farmer.OwnerUserId, farmer.Id, farmer.TenantId, forWrite: true))
            return "The selected farmer was not found. Refresh the farmer profile and try again.";

        var landArea = decimal.Round(model.LandArea, 2, MidpointRounding.AwayFromZero);
        if (landArea <= 0) return "Rental land area must be greater than zero.";

        var existingRecords = await _context.RentalLands
            .AsNoTracking()
            .Where(record => record.FarmerId == model.FarmerId.Value
                && (!excludedRecordId.HasValue || record.Id != excludedRecordId.Value))
            .Select(record => new { record.LandArea, record.AreaUnit })
            .ToListAsync();

        var alreadyAllocatedAcres = existingRecords.Sum(record => ToAcres(record.LandArea, record.AreaUnit));
        var requestedAcres = ToAcres(landArea, model.AreaUnit);
        if (alreadyAllocatedAcres + requestedAcres > farmer.TotalLand)
        {
            var availableAcres = Math.Max(0, farmer.TotalLand - alreadyAllocatedAcres);
            return $"Rental land cannot exceed the remaining {availableAcres:0.##} acres of this farmer’s {farmer.TotalLand:0.##} acres.";
        }

        model.LandArea = landArea;
        return null;
    }

    private static decimal ToAcres(decimal area, string? unit)
    {
        var conversion = (unit ?? "Acres").Trim().ToLowerInvariant() switch
        {
            "acres" => 1m,
            "hectares" => 2.47105m,
            "cents" => 0.01m,
            "square feet" => 1m / 43560m,
            "gunthas" => 0.025m,
            _ => 1m
        };
        return area * conversion;
    }

    private string GetDocumentPath(int rentalLandId, RentalLandDocument document)
    {
        return Path.Combine(
            _environment.ContentRootPath,
            "App_Data",
            "rental-agreements",
            rentalLandId.ToString(),
            document.StorageFileName);
    }
}

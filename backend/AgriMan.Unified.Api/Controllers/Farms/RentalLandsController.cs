using FarmManagementApi.Data;
using FarmManagementApi.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FarmManagementApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Route("api/RentalLand")]
public class RentalLandsController : ControllerBase
{
    private const long MaxDocumentSize = 10 * 1024 * 1024;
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

    [HttpGet]
    public async Task<ActionResult<IEnumerable<RentalLandRecord>>> GetAll([FromQuery] int? farmerId = null)
    {
        var query = _context.RentalLands
            .Include(r => r.Documents)
            .AsNoTracking()
            .AsQueryable();

        if (farmerId.HasValue && farmerId.Value > 0)
        {
            query = query.Where(r => r.FarmerId == farmerId.Value);
        }

        var records = await query.OrderByDescending(r => r.Id).ToListAsync();
        return Ok(records);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<RentalLandRecord>> GetById(int id)
    {
        var record = await _context.RentalLands
            .Include(r => r.Documents)
            .AsNoTracking()
            .FirstOrDefaultAsync(r => r.Id == id);

        if (record == null)
        {
            return NotFound(new { message = $"Rental land record with ID {id} not found." });
        }

        return Ok(record);
    }

    [HttpGet("farmer/{farmerId:int}")]
    public async Task<ActionResult<IEnumerable<RentalLandRecord>>> GetByFarmer(int farmerId)
    {
        var list = await _context.RentalLands
            .Include(r => r.Documents)
            .AsNoTracking()
            .Where(r => r.FarmerId == farmerId)
            .OrderByDescending(r => r.Id)
            .ToListAsync();

        return Ok(list);
    }

    [HttpPost]
    public async Task<ActionResult<RentalLandRecord>> Create([FromBody] RentalLandRecord model)
    {
        NormalizeAliases(model);
        var allocationError = await ValidateRentalAllocationAsync(model, excludedRecordId: null);
        if (allocationError != null)
        {
            return BadRequest(new { message = allocationError });
        }

        model.Id = 0;
        model.CreatedAt = DateTime.UtcNow;
        model.Documents = new List<RentalLandDocument>();

        _context.RentalLands.Add(model);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = model.Id }, model);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<RentalLandRecord>> Update(int id, [FromBody] RentalLandRecord model)
    {
        var existingRecord = await _context.RentalLands
            .Include(r => r.Documents)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (existingRecord == null)
        {
            return NotFound(new { message = $"Rental land record with ID {id} not found." });
        }

        NormalizeAliases(model);
        model.FarmerId ??= existingRecord.FarmerId;
        var allocationError = await ValidateRentalAllocationAsync(model, excludedRecordId: id);
        if (allocationError != null)
        {
            return BadRequest(new { message = allocationError });
        }

        existingRecord.FarmerId = model.FarmerId;
        existingRecord.TenantName = model.TenantName;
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
    public async Task<IActionResult> Delete(int id)
    {
        var record = await _context.RentalLands
            .Include(r => r.Documents)
            .FirstOrDefaultAsync(r => r.Id == id);

        if (record == null)
        {
            return NotFound(new { message = $"Rental land record with ID {id} not found." });
        }

        foreach (var document in record.Documents)
        {
            var filePath = GetDocumentPath(id, document);
            if (System.IO.File.Exists(filePath))
            {
                System.IO.File.Delete(filePath);
            }
        }

        _context.RentalLands.Remove(record);
        await _context.SaveChangesAsync();
        return Ok(new { message = "Rental land record deleted successfully." });
    }

    [Authorize]
    [HttpPost("{id:int}/documents")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxDocumentSize + 1024 * 1024)]
    public async Task<ActionResult<RentalLandDocument>> UploadDocument([FromRoute] int id, IFormFile file)
    {
        if (file == null || file.Length == 0)
        {
            return BadRequest(new { message = "Choose a non-empty agreement file to upload." });
        }

        if (file.Length > MaxDocumentSize)
        {
            return BadRequest(new { message = "Each agreement file must be 10 MB or smaller." });
        }

        var originalFileName = Path.GetFileName(file.FileName.Replace('\\', '/'));
        var extension = Path.GetExtension(originalFileName);
        if (!AllowedDocumentExtensions.Contains(extension))
        {
            return BadRequest(new { message = "Agreement files must be PDF, Word, JPG, or PNG files." });
        }

        var exists = await _context.RentalLands.AnyAsync(r => r.Id == id);
        if (!exists)
        {
            return NotFound(new { message = $"Rental land record with ID {id} not found." });
        }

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

    [Authorize]
    [HttpGet("{id:int}/documents/{documentId:guid}")]
    public async Task<IActionResult> DownloadDocument(int id, Guid documentId)
    {
        var document = await _context.RentalLandDocuments
            .AsNoTracking()
            .FirstOrDefaultAsync(d => d.RentalLandId == id && d.Id == documentId);

        if (document == null)
        {
            return NotFound(new { message = "Rental agreement document was not found." });
        }

        var filePath = GetDocumentPath(id, document);
        if (!System.IO.File.Exists(filePath))
        {
            return NotFound(new { message = "The stored rental agreement file could not be found." });
        }

        return PhysicalFile(filePath, "application/octet-stream", document.FileName);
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

    private async Task<string?> ValidateRentalAllocationAsync(RentalLandRecord model, int? excludedRecordId)
    {
        if (!model.FarmerId.HasValue || model.FarmerId.Value <= 0)
        {
            return "A valid farmer is required to record rental land.";
        }

        var farmerTotalAcres = await _context.Farmers
            .Where(farmer => farmer.Id == model.FarmerId.Value)
            .Select(farmer => (decimal?)farmer.TotalLand)
            .FirstOrDefaultAsync();
        if (!farmerTotalAcres.HasValue)
        {
            return "The selected farmer was not found. Refresh the farmer profile and try again.";
        }

        var landArea = decimal.Round(model.LandArea, 2, MidpointRounding.AwayFromZero);
        if (landArea <= 0)
        {
            return "Rental land area must be greater than zero.";
        }

        var existingRecords = await _context.RentalLands
            .AsNoTracking()
            .Where(record => record.FarmerId == model.FarmerId.Value
                && (!excludedRecordId.HasValue || record.Id != excludedRecordId.Value))
            .Select(record => new { record.LandArea, record.AreaUnit })
            .ToListAsync();
        var alreadyAllocatedAcres = existingRecords.Sum(record => ToAcres(record.LandArea, record.AreaUnit));
        var requestedAcres = ToAcres(landArea, model.AreaUnit);
        if (alreadyAllocatedAcres + requestedAcres > farmerTotalAcres.Value)
        {
            var availableAcres = Math.Max(0, farmerTotalAcres.Value - alreadyAllocatedAcres);
            return $"Rental land cannot exceed the remaining {availableAcres:0.##} acres of this farmer’s {farmerTotalAcres.Value:0.##} acres.";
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

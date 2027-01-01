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
public class FarmDocumentsController : ControllerBase
{
    private const long MaxDocumentSizeBytes = 10 * 1024 * 1024;
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png", ".webp"
    };

    private readonly FarmDbContext _context;
    private readonly IWebHostEnvironment _env;

    public FarmDocumentsController(FarmDbContext context, IWebHostEnvironment env)
    {
        _context = context;
        _env = env;
    }

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

    private async Task<Farm?> GetAuthorizedFarmAsync(int farmId, bool forWrite)
    {
        var scope = GetScope();
        var farm = await _context.Farms.AsNoTracking().FirstOrDefaultAsync(f => f.Id == farmId);
        if (farm == null) return null;
        return scope.CanAccessFarmRecord(farm.Id, farm.OwnerUserId, farm.FarmerId, farm.TenantId, forWrite: forWrite) ? farm : null;
    }

    private string GetSecureStorageDir()
        => Path.Combine(_env.ContentRootPath, "App_Data", "farm-documents");

    [HttpGet("farm/{farmId:int}")]
    public async Task<ActionResult<IEnumerable<FarmDocumentDto>>> GetDocumentsByFarm(int farmId)
    {
        if (await GetAuthorizedFarmAsync(farmId, forWrite: false) == null)
            return NotFound(new { message = $"Farm with ID {farmId} was not found." });

        var documents = await _context.FarmDocuments
            .Where(d => d.FarmId == farmId)
            .OrderByDescending(d => d.UploadedAt)
            .AsNoTracking()
            .ToListAsync();

        var result = documents.Select(d => new FarmDocumentDto
        {
            Id = d.Id,
            FarmId = d.FarmId,
            DocumentType = d.DocumentType,
            DocumentNumber = d.DocumentNumber,
            FileName = d.FileName,
            FileUrl = $"/api/FarmDocuments/{d.Id}/download",
            FileSize = d.FileSize,
            UploadedAt = d.UploadedAt
        }).ToList();

        return Ok(result);
    }

    [HttpGet("{id:int}/download")]
    public async Task<IActionResult> DownloadDocument(int id)
    {
        var doc = await _context.FarmDocuments.AsNoTracking().FirstOrDefaultAsync(d => d.Id == id);
        if (doc == null) return NotFound(new { message = $"Document with ID {id} not found." });

        if (await GetAuthorizedFarmAsync(doc.FarmId, forWrite: false) == null)
            return Forbid();

        var fileName = Path.GetFileName(doc.FileUrl ?? string.Empty);
        if (string.IsNullOrWhiteSpace(fileName))
            return NotFound(new { message = "Stored file reference is missing." });

        var securePath = Path.Combine(GetSecureStorageDir(), fileName);
        if (!System.IO.File.Exists(securePath))
        {
            // Fallback for legacy pre-migration files in wwwroot/uploads/documents
            var webRoot = _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot");
            var legacyPath = Path.Combine(webRoot, "uploads", "documents", fileName);
            if (!System.IO.File.Exists(legacyPath))
                return NotFound(new { message = "Stored document file could not be found." });
            securePath = legacyPath;
        }

        return PhysicalFile(securePath, "application/octet-stream", doc.FileName);
    }

    [HttpPost]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    public async Task<ActionResult<FarmDocumentDto>> AddDocumentMetadata([FromBody] CreateFarmDocumentRequest request)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        if (await GetAuthorizedFarmAsync(request.FarmId, forWrite: true) == null)
            return BadRequest(new { message = $"Farm with ID {request.FarmId} does not exist or is inaccessible." });

        var cleanUrl = request.FileUrl?.Trim();
        if (!string.IsNullOrWhiteSpace(cleanUrl) &&
            (cleanUrl.StartsWith("javascript:", StringComparison.OrdinalIgnoreCase) ||
             cleanUrl.StartsWith("data:text/html", StringComparison.OrdinalIgnoreCase)))
        {
            return BadRequest(new { message = "Invalid document URL." });
        }

        var doc = new FarmDocument
        {
            FarmId = request.FarmId,
            DocumentType = (request.DocumentType ?? "Other").Trim(),
            DocumentNumber = request.DocumentNumber?.Trim(),
            FileName = Path.GetFileName((request.FileName ?? "document").Trim()),
            FileUrl = cleanUrl,
            FileSize = request.FileSize,
            UploadedAt = DateTime.UtcNow
        };

        _context.FarmDocuments.Add(doc);
        await _context.SaveChangesAsync();

        return Ok(new FarmDocumentDto
        {
            Id = doc.Id,
            FarmId = doc.FarmId,
            DocumentType = doc.DocumentType,
            DocumentNumber = doc.DocumentNumber,
            FileName = doc.FileName,
            FileUrl = doc.FileUrl,
            FileSize = doc.FileSize,
            UploadedAt = doc.UploadedAt
        });
    }

    [HttpPost("upload")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxDocumentSizeBytes + 1024 * 1024)]
    public async Task<ActionResult<FarmDocumentDto>> UploadDocument(
        [FromForm] int farmId,
        [FromForm] string? documentType,
        [FromForm] string? documentNumber,
        IFormFile file)
    {
        if (file == null || file.Length == 0)
            return BadRequest(new { message = "No file was uploaded." });
        if (file.Length > MaxDocumentSizeBytes)
            return BadRequest(new { message = "Document size must be 10 MB or smaller." });

        var originalFileName = Path.GetFileName(file.FileName.Replace('\\', '/'));
        var ext = Path.GetExtension(originalFileName).ToLowerInvariant();
        if (!AllowedExtensions.Contains(ext))
            return BadRequest(new { message = "Allowed document formats: PDF, DOC, DOCX, JPG, JPEG, PNG, WEBP." });

        if (await GetAuthorizedFarmAsync(farmId, forWrite: true) == null)
            return BadRequest(new { message = $"Farm with ID {farmId} does not exist or is inaccessible." });

        var uploadDir = GetSecureStorageDir();
        Directory.CreateDirectory(uploadDir);

        var storedFileName = $"{Guid.NewGuid():N}{ext}";
        var filePath = Path.Combine(uploadDir, storedFileName);

        await using (var stream = new FileStream(filePath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            await file.CopyToAsync(stream);
        }

        var doc = new FarmDocument
        {
            FarmId = farmId,
            DocumentType = string.IsNullOrWhiteSpace(documentType) ? "Land Document" : documentType.Trim(),
            DocumentNumber = documentNumber?.Trim(),
            FileName = originalFileName,
            FileUrl = storedFileName,
            FileSize = file.Length,
            UploadedAt = DateTime.UtcNow
        };

        _context.FarmDocuments.Add(doc);
        await _context.SaveChangesAsync();

        return Ok(new FarmDocumentDto
        {
            Id = doc.Id,
            FarmId = doc.FarmId,
            DocumentType = doc.DocumentType,
            DocumentNumber = doc.DocumentNumber,
            FileName = doc.FileName,
            FileUrl = $"/api/FarmDocuments/{doc.Id}/download",
            FileSize = doc.FileSize,
            UploadedAt = doc.UploadedAt
        });
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    public async Task<IActionResult> DeleteDocument(int id)
    {
        var doc = await _context.FarmDocuments.FindAsync(id);
        if (doc == null) return NotFound(new { message = $"Document with ID {id} not found." });

        if (await GetAuthorizedFarmAsync(doc.FarmId, forWrite: true) == null)
            return Forbid();

        var storedName = Path.GetFileName(doc.FileUrl ?? string.Empty);
        _context.FarmDocuments.Remove(doc);
        await _context.SaveChangesAsync();

        if (!string.IsNullOrWhiteSpace(storedName))
        {
            var securePath = Path.Combine(GetSecureStorageDir(), storedName);
            if (System.IO.File.Exists(securePath)) System.IO.File.Delete(securePath);
        }

        return Ok(new { message = "Document removed successfully." });
    }
}

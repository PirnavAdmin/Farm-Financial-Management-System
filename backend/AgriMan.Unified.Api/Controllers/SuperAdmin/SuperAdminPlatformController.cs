using System.Diagnostics;
using System.Text;
using AgriMan.Api.Data;
using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Data;
using Agriman.Machinery.Api.Data;
using AgriMan.Unified.Api.Data.SuperAdmin;
using AgriMan.Unified.Api.DTOs.SuperAdmin;
using AgriMan.Unified.Api.Models.SuperAdmin;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SalesApi.Data;

namespace AgriMan.Unified.Api.Controllers.SuperAdmin;

// ─── 1. Platform Modules ─────────────────────────────────────────────────────

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/modules")]
[Route("api/v1/super-admin/modules")]
[Produces("application/json")]
public class SuperAdminModulesController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly IAuditService _auditService;

    public SuperAdminModulesController(ApplicationDbContext context, IAuditService auditService)
    {
        _context = context;
        _auditService = auditService;
    }

    [HttpGet]
    public async Task<IActionResult> GetModules(
        [FromQuery] int? companyId = null,
        CancellationToken cancellationToken = default)
    {
        var modules = await _context.PlatformModules
            .AsNoTracking()
            .OrderBy(m => m.SortOrder)
            .ThenBy(m => m.Id)
            .ToListAsync(cancellationToken);

        var companies = await _context.TenantCompanies
            .AsNoTracking()
            .Where(c => !c.IsDeleted)
            .OrderBy(c => c.Code)
            .Select(c => new { c.Id, c.Code, c.Name, c.Status })
            .ToListAsync(cancellationToken);

        if (companyId.HasValue && !companies.Any(c => c.Id == companyId.Value))
        {
            return NotFound(new { message = $"Company with ID {companyId.Value} was not found." });
        }

        var companyModules = await _context.CompanyModules
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var cmLookup = companyModules
            .GroupBy(cm => $"{cm.CompanyId}:{cm.ModuleKey.ToLowerInvariant()}", StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First().IsEnabled, StringComparer.OrdinalIgnoreCase);

        var items = modules.Select(m => BuildModuleDto(m, companies, cmLookup, companyId)).ToList();
        return Ok(items);
    }

    [HttpPatch("{key}")]
    public async Task<IActionResult> ToggleModule(
        string key,
        [FromBody] TogglePlatformModuleRequestDto request,
        CancellationToken cancellationToken)
    {
        var normKey = key.Trim().ToLowerInvariant();
        var module = await _context.PlatformModules
            .FirstOrDefaultAsync(m => m.Key.ToLower() == normKey, cancellationToken);

        if (module == null)
        {
            return NotFound(new { message = $"Platform module '{key}' not found." });
        }

        if (SuperAdminModuleCatalog.IsProtectedModule(module.Key) && !request.Enabled)
        {
            return BadRequest(new
            {
                message = $"Core module '{module.Name}' is protected by system policy and cannot be disabled globally."
            });
        }

        var previousStatus = module.IsEnabled ? "Enabled" : "Disabled";
        var updatedStatus = request.Enabled ? "Enabled" : "Disabled";

        module.IsEnabled = request.Enabled;
        module.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "UPDATE",
            "PlatformModule",
            module.Key,
            $"Scope: Global Platform | Module: {module.Name} | Status: {previousStatus} -> {updatedStatus} | Result: Success",
            ip);

        var companies = await _context.TenantCompanies
            .AsNoTracking()
            .Where(c => !c.IsDeleted)
            .OrderBy(c => c.Code)
            .Select(c => new { c.Id, c.Code, c.Name, c.Status })
            .ToListAsync(cancellationToken);

        var companyModules = await _context.CompanyModules
            .AsNoTracking()
            .Where(cm => cm.ModuleKey.ToLower() == normKey)
            .ToListAsync(cancellationToken);

        var cmLookup = companyModules
            .GroupBy(cm => $"{cm.CompanyId}:{cm.ModuleKey.ToLowerInvariant()}", StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First().IsEnabled, StringComparer.OrdinalIgnoreCase);

        return Ok(BuildModuleDto(module, companies, cmLookup, companyId: null));
    }

    private static SuperAdminModuleDto BuildModuleDto<TCompany>(
        PlatformModule module,
        IEnumerable<TCompany> companies,
        IReadOnlyDictionary<string, bool> cmLookup,
        int? companyId)
    {
        var def = SuperAdminModuleCatalog.GetDefinition(module.Key);
        var keyLower = module.Key.ToLowerInvariant();
        var companyList = companies.Select(c =>
        {
            dynamic dyn = c!;
            int cid = dyn.Id;
            string code = dyn.Code;
            string name = dyn.Name;
            string status = dyn.Status;
            bool assigned = cmLookup.TryGetValue($"{cid}:{keyLower}", out var explicitEnabled)
                ? explicitEnabled
                : module.IsEnabled;
            return new ModuleCompanyAccessDto
            {
                CompanyId = cid,
                Code = code,
                Name = name,
                Status = status,
                Assigned = assigned,
                EffectiveEnabled = module.IsEnabled && assigned
            };
        }).ToList();

        var effectiveCount = module.IsEnabled ? companyList.Count(c => c.EffectiveEnabled) : 0;
        var selectedCompany = companyId.HasValue
            ? companyList.FirstOrDefault(c => c.CompanyId == companyId.Value)
            : null;

        return new SuperAdminModuleDto
        {
            Key = module.Key,
            Name = module.Name,
            Description = module.Description ?? string.Empty,
            Enabled = module.IsEnabled,
            Tenants = effectiveCount,
            TotalCompanies = companyList.Count,
            CompanyAssigned = selectedCompany?.Assigned,
            CompanyEnabled = selectedCompany?.EffectiveEnabled,
            IsProtected = SuperAdminModuleCatalog.IsProtectedModule(module.Key),
            SortOrder = module.SortOrder,
            UpdatedAt = module.UpdatedAt,
            Submodules = def?.Submodules.ToList() ?? new List<string>(),
            Dependencies = def?.Dependencies.ToList() ?? new List<string>(),
            Dependents = SuperAdminModuleCatalog.GetDirectDependents(module.Key).Select(d => d.Key).ToList(),
            AssignedCompanies = companyList
        };
    }
}

// ─── 2. Shared Agricultural Master Data (reuses existing FarmDbContext) ──────

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/agri-data")]
[Route("api/v1/super-admin/agri-data")]
[Produces("application/json")]
public class SuperAdminAgriDataController : ControllerBase
{
    private readonly FarmDbContext _farmDb;
    private readonly IAuditService _auditService;

    public SuperAdminAgriDataController(FarmDbContext farmDb, IAuditService auditService)
    {
        _farmDb = farmDb;
        _auditService = auditService;
    }

    [HttpGet("{category}")]
    public async Task<IActionResult> GetItems(
        string category,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        var q = (search ?? string.Empty).Trim().ToLowerInvariant();
        List<AgriDataItemDto> items;

        switch (category.Trim().ToLowerInvariant())
        {
            case "crops":
                items = (await _farmDb.Crops.AsNoTracking().OrderBy(c => c.CropName).ToListAsync(cancellationToken))
                    .Select(c => new AgriDataItemDto
                    {
                        Id = c.Id,
                        Code = string.IsNullOrWhiteSpace(c.CropCode) ? $"CRP-{c.Id:D2}" : c.CropCode,
                        Name = c.CropName,
                        Details = string.Join(" • ", new[] { c.CropType, c.DefaultUnit }.Where(s => !string.IsNullOrWhiteSpace(s))),
                        Status = string.Equals(c.Status, "Inactive", StringComparison.OrdinalIgnoreCase) ? "Inactive" : "Active"
                    }).ToList();
                break;

            case "units":
                items = (await _farmDb.Units.AsNoTracking().OrderBy(u => u.Name).ToListAsync(cancellationToken))
                    .Select(u => new AgriDataItemDto
                    {
                        Id = u.Id,
                        Code = string.IsNullOrWhiteSpace(u.ShortCode) ? $"UNT-{u.Id:D2}" : u.ShortCode,
                        Name = u.Name,
                        Details = $"Unit code: {u.ShortCode}",
                        Status = u.IsActive ? "Active" : "Inactive"
                    }).ToList();
                break;

            case "soiltypes":
            case "soil-types":
                items = (await _farmDb.SoilTypes.AsNoTracking().OrderBy(s => s.Name).ToListAsync(cancellationToken))
                    .Select(s => new AgriDataItemDto
                    {
                        Id = s.Id,
                        Code = $"SOIL-{s.Id:D2}",
                        Name = s.Name,
                        Details = s.Description ?? string.Empty,
                        Status = s.IsActive ? "Active" : "Inactive"
                    }).ToList();
                break;

            case "irrigation":
            case "irrigationsources":
                items = (await _farmDb.IrrigationSources.AsNoTracking().OrderBy(i => i.Name).ToListAsync(cancellationToken))
                    .Select(i => new AgriDataItemDto
                    {
                        Id = i.Id,
                        Code = $"IRR-{i.Id:D2}",
                        Name = i.Name,
                        Details = i.Description ?? string.Empty,
                        Status = i.IsActive ? "Active" : "Inactive"
                    }).ToList();
                break;

            default:
                return BadRequest(new { message = $"Unknown category '{category}'. Allowed: crops, units, soilTypes, irrigation." });
        }

        if (!string.IsNullOrEmpty(q))
        {
            items = items.Where(i =>
                i.Code.ToLowerInvariant().Contains(q) ||
                i.Name.ToLowerInvariant().Contains(q) ||
                i.Details.ToLowerInvariant().Contains(q)).ToList();
        }

        return Ok(items);
    }

    [HttpPost("{category}")]
    public async Task<IActionResult> CreateItem(
        string category,
        [FromBody] SaveAgriDataItemRequestDto request,
        CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        var code = request.Code.Trim();
        var name = request.Name.Trim();
        var details = request.Details?.Trim();
        AgriDataItemDto created;

        switch (category.Trim().ToLowerInvariant())
        {
            case "crops":
                var parts = (details ?? string.Empty).Split('•', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
                var crop = new Crop
                {
                    CropCode = code,
                    CropName = name,
                    CropType = parts.Length > 0 ? parts[0] : "Kharif",
                    DefaultUnit = parts.Length > 1 ? parts[1] : "Quintal",
                    Status = "Active",
                    CreatedAt = DateTime.UtcNow
                };
                _farmDb.Crops.Add(crop);
                await _farmDb.SaveChangesAsync(cancellationToken);
                created = new AgriDataItemDto
                {
                    Id = crop.Id,
                    Code = crop.CropCode,
                    Name = crop.CropName,
                    Details = $"{crop.CropType} • {crop.DefaultUnit}",
                    Status = crop.Status
                };
                break;

            case "units":
                var unit = new Units { ShortCode = code, Name = name, IsActive = true };
                _farmDb.Units.Add(unit);
                await _farmDb.SaveChangesAsync(cancellationToken);
                created = new AgriDataItemDto
                {
                    Id = unit.Id,
                    Code = unit.ShortCode,
                    Name = unit.Name,
                    Details = string.IsNullOrWhiteSpace(details) ? $"Unit code: {unit.ShortCode}" : details,
                    Status = "Active"
                };
                break;

            case "soiltypes":
            case "soil-types":
                var soil = new SoilType { Name = name, Description = details, IsActive = true };
                _farmDb.SoilTypes.Add(soil);
                await _farmDb.SaveChangesAsync(cancellationToken);
                created = new AgriDataItemDto
                {
                    Id = soil.Id,
                    Code = $"SOIL-{soil.Id:D2}",
                    Name = soil.Name,
                    Details = soil.Description ?? string.Empty,
                    Status = "Active"
                };
                break;

            case "irrigation":
            case "irrigationsources":
                var irr = new IrrigationSource { Name = name, Description = details, IsActive = true };
                _farmDb.IrrigationSources.Add(irr);
                await _farmDb.SaveChangesAsync(cancellationToken);
                created = new AgriDataItemDto
                {
                    Id = irr.Id,
                    Code = $"IRR-{irr.Id:D2}",
                    Name = irr.Name,
                    Details = irr.Description ?? string.Empty,
                    Status = "Active"
                };
                break;

            default:
                return BadRequest(new { message = $"Unknown category '{category}'." });
        }

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(actorId, actorName, "CREATE", $"AgriData:{category}", created.Id.ToString(), $"Added '{created.Name}' to {category}.", ip);

        return StatusCode(StatusCodes.Status201Created, created);
    }

    [HttpPut("{category}/{id:int}")]
    public async Task<IActionResult> UpdateItem(
        string category,
        int id,
        [FromBody] SaveAgriDataItemRequestDto request,
        CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        var code = request.Code.Trim();
        var name = request.Name.Trim();
        var details = request.Details?.Trim();
        AgriDataItemDto result;

        switch (category.Trim().ToLowerInvariant())
        {
            case "crops":
                var crop = await _farmDb.Crops.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
                if (crop == null) return NotFound();
                var parts = (details ?? string.Empty).Split('•', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
                crop.CropCode = code;
                crop.CropName = name;
                if (parts.Length > 0) crop.CropType = parts[0];
                if (parts.Length > 1) crop.DefaultUnit = parts[1];
                await _farmDb.SaveChangesAsync(cancellationToken);
                result = new AgriDataItemDto { Id = crop.Id, Code = crop.CropCode, Name = crop.CropName, Details = $"{crop.CropType} • {crop.DefaultUnit}", Status = crop.Status };
                break;

            case "units":
                var unit = await _farmDb.Units.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
                if (unit == null) return NotFound();
                unit.ShortCode = code;
                unit.Name = name;
                await _farmDb.SaveChangesAsync(cancellationToken);
                result = new AgriDataItemDto { Id = unit.Id, Code = unit.ShortCode, Name = unit.Name, Details = $"Unit code: {unit.ShortCode}", Status = unit.IsActive ? "Active" : "Inactive" };
                break;

            case "soiltypes":
            case "soil-types":
                var soil = await _farmDb.SoilTypes.FirstOrDefaultAsync(s => s.Id == id, cancellationToken);
                if (soil == null) return NotFound();
                soil.Name = name;
                soil.Description = details;
                await _farmDb.SaveChangesAsync(cancellationToken);
                result = new AgriDataItemDto { Id = soil.Id, Code = $"SOIL-{soil.Id:D2}", Name = soil.Name, Details = soil.Description ?? string.Empty, Status = soil.IsActive ? "Active" : "Inactive" };
                break;

            case "irrigation":
            case "irrigationsources":
                var irr = await _farmDb.IrrigationSources.FirstOrDefaultAsync(i => i.Id == id, cancellationToken);
                if (irr == null) return NotFound();
                irr.Name = name;
                irr.Description = details;
                await _farmDb.SaveChangesAsync(cancellationToken);
                result = new AgriDataItemDto { Id = irr.Id, Code = $"IRR-{irr.Id:D2}", Name = irr.Name, Details = irr.Description ?? string.Empty, Status = irr.IsActive ? "Active" : "Inactive" };
                break;

            default:
                return BadRequest(new { message = $"Unknown category '{category}'." });
        }

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(actorId, actorName, "UPDATE", $"AgriData:{category}", id.ToString(), $"Updated '{result.Name}' in {category}.", ip);

        return Ok(result);
    }

    [HttpPatch("{category}/{id:int}/status")]
    public async Task<IActionResult> ToggleStatus(
        string category,
        int id,
        [FromBody] ToggleAgriDataStatusRequestDto request,
        CancellationToken cancellationToken)
    {
        switch (category.Trim().ToLowerInvariant())
        {
            case "crops":
                var crop = await _farmDb.Crops.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
                if (crop == null) return NotFound();
                crop.Status = request.IsActive ? "Active" : "Inactive";
                break;

            case "units":
                var unit = await _farmDb.Units.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
                if (unit == null) return NotFound();
                unit.IsActive = request.IsActive;
                break;

            case "soiltypes":
            case "soil-types":
                var soil = await _farmDb.SoilTypes.FirstOrDefaultAsync(s => s.Id == id, cancellationToken);
                if (soil == null) return NotFound();
                soil.IsActive = request.IsActive;
                break;

            case "irrigation":
            case "irrigationsources":
                var irr = await _farmDb.IrrigationSources.FirstOrDefaultAsync(i => i.Id == id, cancellationToken);
                if (irr == null) return NotFound();
                irr.IsActive = request.IsActive;
                break;

            default:
                return BadRequest(new { message = $"Unknown category '{category}'." });
        }

        await _farmDb.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(actorId, actorName, request.IsActive ? "ACTIVATE" : "DEACTIVATE", $"AgriData:{category}", id.ToString(), $"Set item #{id} in {category} to {(request.IsActive ? "Active" : "Inactive")}.", ip);

        return Ok(new { id, status = request.IsActive ? "Active" : "Inactive" });
    }
}

// ─── 3. Platform Integrations (never exposes secrets) ────────────────────────

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/integrations")]
[Route("api/v1/super-admin/integrations")]
[Produces("application/json")]
public class SuperAdminIntegrationsController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly IConfiguration _configuration;
    private readonly IAuditService _auditService;

    public SuperAdminIntegrationsController(
        ApplicationDbContext context,
        IConfiguration configuration,
        IAuditService auditService)
    {
        _context = context;
        _configuration = configuration;
        _auditService = auditService;
    }

    [HttpGet]
    public async Task<IActionResult> GetIntegrations(CancellationToken cancellationToken)
    {
        var items = await _context.PlatformIntegrations
            .AsNoTracking()
            .OrderBy(i => i.Id)
            .ToListAsync(cancellationToken);

        var smtpHost = _configuration["SmtpSettings:Server"];
        var smtpPass = _configuration["SmtpSettings:Password"];
        var hasSmtpCreds = !string.IsNullOrWhiteSpace(smtpHost) && !string.IsNullOrWhiteSpace(smtpPass);

        var result = items.Select(i =>
        {
            var computedStatus = i.Status;
            var computedProvider = i.Provider;
            if (i.Key.Equals("smtp", StringComparison.OrdinalIgnoreCase))
            {
                computedStatus = hasSmtpCreds ? "Connected" : "Pending";
                computedProvider = !string.IsNullOrWhiteSpace(smtpHost) ? smtpHost! : i.Provider;
            }
            return new SuperAdminIntegrationDto
            {
                Key = i.Key,
                Name = i.Name,
                Provider = computedProvider,
                Status = computedStatus,
                Description = i.Description ?? string.Empty,
                IsEnabled = i.Key.Equals("smtp", StringComparison.OrdinalIgnoreCase) ? hasSmtpCreds : i.IsEnabled,
                LastCheckedAt = i.LastCheckedAt ?? DateTime.UtcNow
            };
        }).ToList();

        return Ok(result);
    }

    [HttpPatch("{key}")]
    public async Task<IActionResult> UpdateIntegration(
        string key,
        [FromBody] UpdateIntegrationRequestDto request,
        CancellationToken cancellationToken)
    {
        var normKey = key.Trim().ToLowerInvariant();
        var item = await _context.PlatformIntegrations
            .FirstOrDefaultAsync(i => i.Key.ToLower() == normKey, cancellationToken);

        if (item == null) return NotFound(new { message = $"Integration '{key}' not found." });

        if (!string.IsNullOrWhiteSpace(request.Provider))
        {
            item.Provider = request.Provider.Trim();
        }
        if (request.IsEnabled.HasValue)
        {
            item.IsEnabled = request.IsEnabled.Value;
            item.Status = request.IsEnabled.Value ? "Connected" : "Not Configured";
        }
        item.UpdatedAt = DateTime.UtcNow;
        item.LastCheckedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(actorId, actorName, "UPDATE", "PlatformIntegration", item.Key, $"Updated integration '{item.Name}'.", ip);

        return Ok(new SuperAdminIntegrationDto
        {
            Key = item.Key,
            Name = item.Name,
            Provider = item.Provider,
            Status = item.Status,
            Description = item.Description ?? string.Empty,
            IsEnabled = item.IsEnabled,
            LastCheckedAt = item.LastCheckedAt
        });
    }
}

// ─── 4. System Monitoring ────────────────────────────────────────────────────

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/monitoring")]
[Route("api/v1/super-admin/monitoring")]
[Produces("application/json")]
public class SuperAdminMonitoringController : ControllerBase
{
    private static readonly DateTime StartedAtUtc = DateTime.UtcNow;
    private readonly ApplicationDbContext _authDb;
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly IWebHostEnvironment _env;

    public SuperAdminMonitoringController(
        ApplicationDbContext authDb,
        FarmDbContext farmDb,
        ExpenseDbContext expenseDb,
        SalesDbContext salesDb,
        MachineryDbContext machineryDb,
        IWebHostEnvironment env)
    {
        _authDb = authDb;
        _farmDb = farmDb;
        _expenseDb = expenseDb;
        _salesDb = salesDb;
        _machineryDb = machineryDb;
        _env = env;
    }

    [HttpGet]
    public async Task<IActionResult> GetMonitoring(CancellationToken cancellationToken)
    {
        var sw = Stopwatch.StartNew();
        var canConnect = await _authDb.Database.CanConnectAsync(cancellationToken);
        sw.Stop();

        if (!canConnect)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new SystemMonitoringDto
            {
                Status = "Unhealthy",
                DbResponseTimeMs = sw.ElapsedMilliseconds,
                Environment = _env.EnvironmentName
            });
        }

        var now = DateTime.UtcNow;
        var activeSessions = await _authDb.RefreshTokens
            .AsNoTracking()
            .Where(rt => !rt.IsRevoked && rt.ExpiresAt > now)
            .Select(rt => rt.UserId)
            .Distinct()
            .CountAsync(cancellationToken);

        var totalCompanies = await _authDb.TenantCompanies.AsNoTracking().CountAsync(cancellationToken);
        var activeCompanies = await _authDb.TenantCompanies.AsNoTracking().CountAsync(c => c.Status == "Active", cancellationToken);
        var totalUsers = await _authDb.Users.AsNoTracking().CountAsync(cancellationToken);

        var appliedMigrations = new Dictionary<string, IEnumerable<string>>();
        if (_authDb.Database.IsRelational())
        {
            appliedMigrations["auth"] = await _authDb.Database.GetAppliedMigrationsAsync(cancellationToken);
            appliedMigrations["farms"] = await _farmDb.Database.GetAppliedMigrationsAsync(cancellationToken);
            appliedMigrations["expenses"] = await _expenseDb.Database.GetAppliedMigrationsAsync(cancellationToken);
            appliedMigrations["sales"] = await _salesDb.Database.GetAppliedMigrationsAsync(cancellationToken);
            appliedMigrations["machinery"] = await _machineryDb.Database.GetAppliedMigrationsAsync(cancellationToken);
        }

        var recordCounts = new Dictionary<string, int>
        {
            ["companies"] = totalCompanies,
            ["users"] = totalUsers,
            ["farmers"] = await _farmDb.Farmers.AsNoTracking().CountAsync(cancellationToken),
            ["farms"] = await _farmDb.Farms.AsNoTracking().CountAsync(cancellationToken),
            ["crops"] = await _farmDb.Crops.AsNoTracking().CountAsync(cancellationToken),
            ["expenses"] = await _expenseDb.ExpenseTransactions.AsNoTracking().CountAsync(cancellationToken),
            ["sales"] = await _salesDb.Sales.AsNoTracking().CountAsync(cancellationToken),
            ["machinery"] = await _machineryDb.Machineries.AsNoTracking().CountAsync(cancellationToken)
        };

        var process = Process.GetCurrentProcess();
        return Ok(new SystemMonitoringDto
        {
            Status = "Healthy",
            Timestamp = DateTime.UtcNow,
            Database = _authDb.Database.IsRelational() ? (_authDb.Database.GetDbConnection().Database ?? "agriman_db") : "InMemory",
            Engine = _authDb.Database.IsRelational() ? "MySQL 8" : "InMemory",
            DbResponseTimeMs = sw.ElapsedMilliseconds,
            ActiveUsersOnline = activeSessions,
            TotalCompanies = totalCompanies,
            ActiveCompanies = activeCompanies,
            TotalUsers = totalUsers,
            MemoryUsageMb = Math.Round(process.WorkingSet64 / (1024.0 * 1024.0), 1),
            UptimeSeconds = (long)(DateTime.UtcNow - StartedAtUtc).TotalSeconds,
            Environment = _env.EnvironmentName,
            AppliedMigrations = appliedMigrations,
            RecordCounts = recordCounts
        });
    }
}

// ─── 5. Audit Logs & Login History (with CSV export) ─────────────────────────

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/audit-logs")]
[Route("api/v1/super-admin/audit-logs")]
[Produces("application/json")]
public class SuperAdminAuditLogsController : ControllerBase
{
    private readonly ApplicationDbContext _context;

    public SuperAdminAuditLogsController(ApplicationDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> GetAuditLogs(
        [FromQuery] string? search = null,
        [FromQuery] string? action = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var (userTenantMap, tenantNameMap) = await BuildTenantLookupsAsync(cancellationToken);

        var query = _context.AuditLogs.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(action) && !action.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var act = action.Trim().ToLower();
            query = query.Where(a => a.Action.ToLower() == act);
        }

        var rows = await query.OrderByDescending(a => a.CreatedAt).Take(1000).ToListAsync(cancellationToken);
        var projected = rows.Select(a =>
        {
            var tenant = "Global";
            if (a.ActorUserId.HasValue && userTenantMap.TryGetValue(a.ActorUserId.Value, out var tid) &&
                !string.IsNullOrWhiteSpace(tid) && tenantNameMap.TryGetValue(tid, out var tName))
            {
                tenant = tName;
            }
            return new SuperAdminAuditLogDto
            {
                Id = a.Id,
                Timestamp = a.CreatedAt.ToString("yyyy-MM-dd HH:mm"),
                CreatedAt = a.CreatedAt,
                ActorUserId = a.ActorUserId,
                Actor = string.IsNullOrWhiteSpace(a.ActorName) ? "System" : a.ActorName!,
                Tenant = tenant,
                Action = a.Action,
                Target = string.IsNullOrWhiteSpace(a.EntityId) ? a.EntityType : $"{a.EntityType}: {a.EntityId}",
                Details = a.Details,
                Ip = a.IpAddress ?? "—"
            };
        }).ToList();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLowerInvariant();
            projected = projected.Where(r =>
                r.Actor.ToLowerInvariant().Contains(s) ||
                r.Tenant.ToLowerInvariant().Contains(s) ||
                r.Action.ToLowerInvariant().Contains(s) ||
                r.Target.ToLowerInvariant().Contains(s) ||
                (r.Details?.ToLowerInvariant().Contains(s) ?? false)).ToList();
        }

        return Ok(new SuperAdminPagedResultDto<SuperAdminAuditLogDto>
        {
            Items = projected.Skip((page - 1) * pageSize).Take(pageSize).ToList(),
            TotalCount = projected.Count,
            Page = page,
            PageSize = pageSize
        });
    }

    [HttpGet("login-history")]
    public async Task<IActionResult> GetLoginHistory(
        [FromQuery] string? search = null,
        [FromQuery] string? status = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var (userTenantMap, tenantNameMap) = await BuildTenantLookupsAsync(cancellationToken);

        var query = _context.LoginHistories.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var st = status.Trim().ToLower();
            query = query.Where(l => l.Status.ToLower() == st);
        }

        var rows = await query.OrderByDescending(l => l.LoginAt).Take(1000).ToListAsync(cancellationToken);
        var projected = rows.Select(l =>
        {
            var tenant = "—";
            if (l.UserId.HasValue && userTenantMap.TryGetValue(l.UserId.Value, out var tid) &&
                !string.IsNullOrWhiteSpace(tid) && tenantNameMap.TryGetValue(tid, out var tName))
            {
                tenant = tName;
            }
            return new SuperAdminLoginHistoryDto
            {
                Id = l.Id,
                Timestamp = l.LoginAt.ToString("yyyy-MM-dd HH:mm"),
                LoginAt = l.LoginAt,
                UserId = l.UserId,
                User = l.Email ?? l.Identifier ?? "Unknown",
                Tenant = tenant,
                Status = l.Status,
                Ip = l.IpAddress ?? "—",
                Note = l.FailureReason ?? (l.Status == "Success" ? "Sign-in successful" : "—")
            };
        }).ToList();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLowerInvariant();
            projected = projected.Where(r =>
                r.User.ToLowerInvariant().Contains(s) ||
                r.Tenant.ToLowerInvariant().Contains(s) ||
                r.Status.ToLowerInvariant().Contains(s) ||
                r.Note.ToLowerInvariant().Contains(s)).ToList();
        }

        return Ok(new SuperAdminPagedResultDto<SuperAdminLoginHistoryDto>
        {
            Items = projected.Skip((page - 1) * pageSize).Take(pageSize).ToList(),
            TotalCount = projected.Count,
            Page = page,
            PageSize = pageSize
        });
    }

    [HttpGet("export/csv")]
    [Produces("text/csv")]
    public async Task<IActionResult> ExportCsv(
        [FromQuery] string tab = "audit",
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        var sb = new StringBuilder();
        var (userTenantMap, tenantNameMap) = await BuildTenantLookupsAsync(cancellationToken);

        if (tab.Equals("logins", StringComparison.OrdinalIgnoreCase))
        {
            sb.AppendLine("Timestamp,User,Company,Status,IpAddress,Details");
            var rows = await _context.LoginHistories.AsNoTracking().OrderByDescending(l => l.LoginAt).Take(5000).ToListAsync(cancellationToken);
            foreach (var l in rows)
            {
                var tenant = l.UserId.HasValue && userTenantMap.TryGetValue(l.UserId.Value, out var tid) &&
                    !string.IsNullOrWhiteSpace(tid) && tenantNameMap.TryGetValue(tid, out var tName) ? tName : "—";
                var userStr = l.Email ?? l.Identifier ?? "Unknown";
                if (!string.IsNullOrWhiteSpace(search) &&
                    !userStr.Contains(search, StringComparison.OrdinalIgnoreCase) &&
                    !tenant.Contains(search, StringComparison.OrdinalIgnoreCase)) continue;

                sb.AppendLine(string.Join(",",
                    Csv(l.LoginAt.ToString("yyyy-MM-dd HH:mm:ss")),
                    Csv(userStr),
                    Csv(tenant),
                    Csv(l.Status),
                    Csv(l.IpAddress),
                    Csv(l.FailureReason ?? "")));
            }
            return File(Encoding.UTF8.GetBytes(sb.ToString()), "text/csv", "superadmin-login-history.csv");
        }

        sb.AppendLine("Timestamp,Actor,Company,Action,Target,Details,IpAddress");
        var logs = await _context.AuditLogs.AsNoTracking().OrderByDescending(a => a.CreatedAt).Take(5000).ToListAsync(cancellationToken);
        foreach (var a in logs)
        {
            var tenant = a.ActorUserId.HasValue && userTenantMap.TryGetValue(a.ActorUserId.Value, out var tid) &&
                !string.IsNullOrWhiteSpace(tid) && tenantNameMap.TryGetValue(tid, out var tName) ? tName : "Global";
            var actor = a.ActorName ?? "System";
            var target = string.IsNullOrWhiteSpace(a.EntityId) ? a.EntityType : $"{a.EntityType}: {a.EntityId}";
            if (!string.IsNullOrWhiteSpace(search) &&
                !actor.Contains(search, StringComparison.OrdinalIgnoreCase) &&
                !tenant.Contains(search, StringComparison.OrdinalIgnoreCase) &&
                !a.Action.Contains(search, StringComparison.OrdinalIgnoreCase) &&
                !target.Contains(search, StringComparison.OrdinalIgnoreCase)) continue;

            sb.AppendLine(string.Join(",",
                Csv(a.CreatedAt.ToString("yyyy-MM-dd HH:mm:ss")),
                Csv(actor),
                Csv(tenant),
                Csv(a.Action),
                Csv(target),
                Csv(a.Details),
                Csv(a.IpAddress)));
        }
        return File(Encoding.UTF8.GetBytes(sb.ToString()), "text/csv", "superadmin-audit-logs.csv");
    }

    private async Task<(Dictionary<int, string?> UserTenant, Dictionary<string, string> TenantNames)> BuildTenantLookupsAsync(CancellationToken cancellationToken)
    {
        var userTenant = await _context.Users.IgnoreQueryFilters()
            .AsNoTracking()
            .ToDictionaryAsync(u => u.Id, u => u.TenantId, cancellationToken);

        var tenantNames = await _context.TenantCompanies.IgnoreQueryFilters()
            .AsNoTracking()
            .ToDictionaryAsync(c => c.TenantId, c => c.Name, StringComparer.OrdinalIgnoreCase, cancellationToken);

        return (userTenant, tenantNames);
    }

    private static string Csv(string? value)
    {
        var s = (value ?? string.Empty).Replace("\"", "\"\"");
        return $"\"{s}\"";
    }
}

// ─── 6. Platform Settings (Singleton) ────────────────────────────────────────

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/settings")]
[Route("api/v1/super-admin/settings")]
[Produces("application/json")]
public class SuperAdminSettingsController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly IAuditService _auditService;

    public SuperAdminSettingsController(ApplicationDbContext context, IAuditService auditService)
    {
        _context = context;
        _auditService = auditService;
    }

    [HttpGet]
    public async Task<IActionResult> GetSettings(CancellationToken cancellationToken)
    {
        var s = await _context.PlatformSettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken)
            ?? new PlatformSetting();

        return Ok(new PlatformSettingsDto
        {
            OtpChannel = s.OtpChannel,
            OtpExpiryMinutes = s.OtpExpiryMinutes,
            SessionTimeoutHours = s.SessionTimeoutHours,
            DefaultLanguage = s.DefaultLanguage,
            AllowSelfRegistration = s.AllowSelfRegistration,
            RequireCompanyApproval = s.RequireCompanyApproval,
            MaintenanceMode = s.MaintenanceMode,
            UpdatedAt = s.UpdatedAt
        });
    }

    [HttpPut]
    public async Task<IActionResult> UpdateSettings([FromBody] PlatformSettingsDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        var allowedChannels = new[] { "sms-email", "email", "sms" };
        if (!allowedChannels.Contains(request.OtpChannel.Trim().ToLowerInvariant()))
        {
            return BadRequest(new { message = "OtpChannel must be one of: sms-email, email, sms." });
        }

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var settings = await _context.PlatformSettings.FirstOrDefaultAsync(cancellationToken);
        if (settings == null)
        {
            settings = new PlatformSetting { SingletonKey = 1 };
            _context.PlatformSettings.Add(settings);
        }

        settings.OtpChannel = request.OtpChannel.Trim().ToLowerInvariant();
        settings.OtpExpiryMinutes = request.OtpExpiryMinutes;
        settings.SessionTimeoutHours = request.SessionTimeoutHours;
        settings.DefaultLanguage = request.DefaultLanguage.Trim();
        settings.AllowSelfRegistration = request.AllowSelfRegistration;
        settings.RequireCompanyApproval = request.RequireCompanyApproval;
        settings.MaintenanceMode = request.MaintenanceMode;
        settings.UpdatedAt = DateTime.UtcNow;
        settings.UpdatedByUserId = actorId;

        await _context.SaveChangesAsync(cancellationToken);

        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(actorId, actorName, "UPDATE", "PlatformSettings", "1", "Updated global platform settings.", ip);

        return Ok(new PlatformSettingsDto
        {
            OtpChannel = settings.OtpChannel,
            OtpExpiryMinutes = settings.OtpExpiryMinutes,
            SessionTimeoutHours = settings.SessionTimeoutHours,
            DefaultLanguage = settings.DefaultLanguage,
            AllowSelfRegistration = settings.AllowSelfRegistration,
            RequireCompanyApproval = settings.RequireCompanyApproval,
            MaintenanceMode = settings.MaintenanceMode,
            UpdatedAt = settings.UpdatedAt
        });
    }
}

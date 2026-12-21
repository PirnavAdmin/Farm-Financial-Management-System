using System.Security.Cryptography;
using AgriMan.Api.Data;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using AgriMan.Unified.Api.DTOs.SuperAdmin;
using AgriMan.Unified.Api.Models.SuperAdmin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Unified.Api.Controllers.SuperAdmin;

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/companies")]
[Route("api/v1/super-admin/companies")]
[Produces("application/json")]
public class SuperAdminCompaniesController : ControllerBase
{
    private static readonly HashSet<string> ValidStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "Pending Approval",
        "Active",
        "Suspended"
    };

    private readonly ApplicationDbContext _context;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IAuditService _auditService;

    public SuperAdminCompaniesController(
        ApplicationDbContext context,
        IPasswordHasher passwordHasher,
        IAuditService auditService)
    {
        _context = context;
        _passwordHasher = passwordHasher;
        _auditService = auditService;
    }

    [HttpGet]
    public async Task<IActionResult> GetCompanies(
        [FromQuery] string? search = null,
        [FromQuery] string? status = null,
        [FromQuery] string? type = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var query = _context.TenantCompanies.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var normStatus = status.Trim().ToLower();
            query = query.Where(c => c.Status.ToLower() == normStatus);
        }

        if (!string.IsNullOrWhiteSpace(type) && !type.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var normType = type.Trim().ToLower();
            query = query.Where(c => c.Type.ToLower() == normType);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(c =>
                c.Name.ToLower().Contains(s) ||
                c.Code.ToLower().Contains(s) ||
                c.OwnerName.ToLower().Contains(s) ||
                c.Email.ToLower().Contains(s) ||
                c.Phone.ToLower().Contains(s));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var companies = await query
            .OrderByDescending(c => c.RegistrationDate)
            .ThenByDescending(c => c.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var tenantIds = companies.Select(c => c.TenantId).ToList();
        var userCounts = await _context.Users
            .AsNoTracking()
            .Where(u => u.TenantId != null && tenantIds.Contains(u.TenantId))
            .GroupBy(u => u.TenantId!)
            .Select(g => new { TenantId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TenantId, x => x.Count, StringComparer.OrdinalIgnoreCase, cancellationToken);

        var items = companies.Select(c => MapCompany(c, userCounts.TryGetValue(c.TenantId, out var cnt) ? cnt : 0)).ToList();

        return Ok(new SuperAdminPagedResultDto<SuperAdminCompanyDto>
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetCompany(int id, CancellationToken cancellationToken)
    {
        var company = await _context.TenantCompanies
            .AsNoTracking()
            .Include(c => c.CompanyModules)
            .FirstOrDefaultAsync(c => c.Id == id, cancellationToken);

        if (company == null)
        {
            return NotFound(new { message = "Company not found." });
        }

        var userCount = await _context.Users
            .AsNoTracking()
            .CountAsync(u => u.TenantId == company.TenantId, cancellationToken);

        var dto = MapCompany(company, userCount);
        dto.EnabledModuleKeys = company.CompanyModules
            .Where(cm => cm.IsEnabled)
            .Select(cm => cm.ModuleKey)
            .ToList();

        return Ok(dto);
    }

    [HttpPost]
    public async Task<IActionResult> CreateCompany([FromBody] CreateSuperAdminCompanyRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var isIndividual = request.RegistrationType.Equals("individual", StringComparison.OrdinalIgnoreCase);

        string companyName;
        string companyType;
        string? regNumber = null;
        string companyEmail;
        string companyPhone;
        string? altContact = null;
        string address;
        string? photoName = null;
        string ownerName;
        string ownerEmail;
        string ownerMobile;
        string? suppliedPassword;

        if (isIndividual)
        {
            if (request.Individual == null)
            {
                return BadRequest(new { message = "Individual registration details are required." });
            }
            companyName = request.Individual.Name.Trim();
            companyType = "Individual";
            companyEmail = request.Individual.Email.Trim();
            companyPhone = request.Individual.Mobile.Trim();
            altContact = string.IsNullOrWhiteSpace(request.Individual.AltContact) ? null : request.Individual.AltContact.Trim();
            address = request.Individual.Address.Trim();
            photoName = string.IsNullOrWhiteSpace(request.Individual.PhotoName) ? null : request.Individual.PhotoName.Trim();
            ownerName = companyName;
            ownerEmail = companyEmail;
            ownerMobile = companyPhone;
            suppliedPassword = request.Individual.Password;
        }
        else
        {
            if (request.Company == null || request.Owner == null)
            {
                return BadRequest(new { message = "Company and primary Farm Owner details are required." });
            }
            companyName = request.Company.Name.Trim();
            companyType = "Organization";
            regNumber = string.IsNullOrWhiteSpace(request.Company.RegistrationNumber) ? null : request.Company.RegistrationNumber.Trim();
            companyEmail = request.Company.Email.Trim();
            companyPhone = request.Company.Phone.Trim();
            address = request.Company.Address.Trim();
            ownerName = request.Owner.Name.Trim();
            ownerEmail = request.Owner.Email.Trim();
            ownerMobile = request.Owner.Mobile.Trim();
            suppliedPassword = request.Owner.Password;
        }

        var normOwnerEmail = ownerEmail.ToLower();
        if (await _context.Users.IgnoreQueryFilters().AnyAsync(u => u.Email.ToLower() == normOwnerEmail, cancellationToken))
        {
            return Conflict(new { message = $"A user account with email '{ownerEmail}' already exists." });
        }

        var farmOwnerRole = await _context.Roles
            .FirstOrDefaultAsync(r => r.IsActive && r.Name.ToLower() == "farm owner", cancellationToken);
        if (farmOwnerRole == null)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new
            {
                message = "The 'Farm Owner' role is not configured yet. Restart the API to run role seeding."
            });
        }

        var code = await GenerateNextCompanyCodeAsync(cancellationToken);
        var tenantId = $"tenant-{code.ToLowerInvariant()}-{Guid.NewGuid().ToString("N")[..8]}";
        var userCode = await GenerateNextUserCodeAsync(cancellationToken);
        var tempPasswordIssued = string.IsNullOrWhiteSpace(suppliedPassword);
        var rawPassword = tempPasswordIssued ? GenerateTempPassword() : suppliedPassword!;

        var platformSettings = await _context.PlatformSettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        var autoApprove = request.AutoApprove || (platformSettings != null && !platformSettings.RequireCompanyApproval);
        var initialStatus = autoApprove ? "Active" : "Pending Approval";
        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";

        var ownerUser = new User
        {
            UserCode = userCode,
            Name = ownerName,
            Email = ownerEmail,
            MobileNumber = ownerMobile,
            AltContact = altContact,
            PasswordHash = _passwordHasher.HashPassword(rawPassword),
            TenantId = tenantId,
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };
        _context.Users.Add(ownerUser);
        await _context.SaveChangesAsync(cancellationToken);

        _context.UserRoles.Add(new UserRole { UserId = ownerUser.Id, RoleId = farmOwnerRole.Id });

        var company = new TenantCompany
        {
            Code = code,
            TenantId = tenantId,
            Name = companyName,
            Type = companyType,
            RegistrationNumber = regNumber,
            OwnerUserId = ownerUser.Id,
            OwnerName = ownerName,
            Email = companyEmail,
            Phone = companyPhone,
            AltContact = altContact,
            Address = address,
            PhotoName = photoName,
            Status = initialStatus,
            RegistrationDate = DateTime.UtcNow,
            ApprovedAt = autoApprove ? DateTime.UtcNow : null,
            ApprovedByUserId = autoApprove ? actorId : null,
            CreatedAt = DateTime.UtcNow
        };
        _context.TenantCompanies.Add(company);
        await _context.SaveChangesAsync(cancellationToken);

        // Enable all globally enabled platform modules for the new company
        var enabledModules = await _context.PlatformModules
            .AsNoTracking()
            .Where(m => m.IsEnabled)
            .Select(m => m.Key)
            .ToListAsync(cancellationToken);

        if (enabledModules.Count > 0)
        {
            _context.CompanyModules.AddRange(enabledModules.Select(key => new CompanyModule
            {
                CompanyId = company.Id,
                ModuleKey = key,
                IsEnabled = true,
                UpdatedAt = DateTime.UtcNow
            }));
            await _context.SaveChangesAsync(cancellationToken);
        }

        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "CREATE",
            "TenantCompany",
            company.Code,
            $"Onboarded {company.Type} company '{company.Name}' ({company.Code}) with primary Farm Owner '{ownerUser.Name}'.",
            ip);

        var companyDto = MapCompany(company, 1);
        companyDto.EnabledModuleKeys = enabledModules;

        return StatusCode(StatusCodes.Status201Created, new CreateCompanyResultDto
        {
            Company = companyDto,
            OwnerUser = new SuperAdminUserDto
            {
                Id = ownerUser.Id,
                UserCode = ownerUser.UserCode,
                AccountType = isIndividual ? "Individual" : "Company",
                CompanyId = company.Id,
                TenantId = tenantId,
                CompanyName = company.Name,
                Name = ownerUser.Name,
                Email = ownerUser.Email,
                Mobile = ownerUser.MobileNumber ?? string.Empty,
                AltContact = ownerUser.AltContact,
                Role = farmOwnerRole.Name,
                IsPrimaryOwner = true,
                Status = ownerUser.IsActive ? "Active" : "Inactive",
                LastLogin = "Never",
                CreatedAt = ownerUser.CreatedAt
            },
            TempPasswordIssued = tempPasswordIssued
        });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateCompany(int id, [FromBody] UpdateSuperAdminCompanyRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var company = await _context.TenantCompanies.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (company == null)
        {
            return NotFound(new { message = "Company not found." });
        }

        company.Name = request.Name.Trim();
        if (!string.IsNullOrWhiteSpace(request.Type))
        {
            company.Type = request.Type.Trim();
        }
        company.RegistrationNumber = string.IsNullOrWhiteSpace(request.RegistrationNumber) ? null : request.RegistrationNumber.Trim();
        company.OwnerName = request.OwnerName.Trim();
        company.Email = request.Email.Trim();
        company.Phone = request.Phone.Trim();
        company.AltContact = string.IsNullOrWhiteSpace(request.AltContact) ? null : request.AltContact.Trim();
        company.Address = request.Address.Trim();
        company.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "UPDATE",
            "TenantCompany",
            company.Code,
            $"Updated company '{company.Name}' ({company.Code}).",
            ip);

        var userCount = await _context.Users.CountAsync(u => u.TenantId == company.TenantId, cancellationToken);
        return Ok(MapCompany(company, userCount));
    }

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> UpdateCompanyStatus(int id, [FromBody] UpdateCompanyStatusRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid || !ValidStatuses.Contains(request.Status.Trim()))
        {
            return BadRequest(new { message = "Status must be one of: Pending Approval, Active, Suspended." });
        }

        var company = await _context.TenantCompanies.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (company == null)
        {
            return NotFound(new { message = "Company not found." });
        }

        var normalizedStatus = ValidStatuses.First(s => s.Equals(request.Status.Trim(), StringComparison.OrdinalIgnoreCase));
        var previousStatus = company.Status;
        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";

        company.Status = normalizedStatus;
        company.StatusReason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim();
        company.UpdatedAt = DateTime.UtcNow;

        if (normalizedStatus == "Active")
        {
            company.ApprovedAt ??= DateTime.UtcNow;
            company.ApprovedByUserId ??= actorId;
        }

        // Revoke active refresh tokens for all users of a suspended company
        if (normalizedStatus == "Suspended")
        {
            var tenantUserIds = await _context.Users
                .Where(u => u.TenantId == company.TenantId)
                .Select(u => u.Id)
                .ToListAsync(cancellationToken);

            if (tenantUserIds.Count > 0)
            {
                var tokens = await _context.RefreshTokens
                    .Where(rt => tenantUserIds.Contains(rt.UserId) && !rt.IsRevoked)
                    .ToListAsync(cancellationToken);
                foreach (var t in tokens) t.IsRevoked = true;
            }
        }

        await _context.SaveChangesAsync(cancellationToken);

        await _auditService.LogActionAsync(
            actorId,
            actorName,
            normalizedStatus == "Suspended" ? "SUSPEND" : (normalizedStatus == "Active" ? "APPROVE" : "UPDATE"),
            "TenantCompany",
            company.Code,
            $"Changed company '{company.Name}' ({company.Code}) status from '{previousStatus}' to '{normalizedStatus}'.",
            ip);

        var userCount = await _context.Users.CountAsync(u => u.TenantId == company.TenantId, cancellationToken);
        return Ok(MapCompany(company, userCount));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteCompany(int id, CancellationToken cancellationToken)
    {
        var company = await _context.TenantCompanies.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (company == null)
        {
            return NotFound(new { message = "Company not found." });
        }

        company.IsDeleted = true;
        company.Status = "Suspended";
        company.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "DELETE",
            "TenantCompany",
            company.Code,
            $"Archived company '{company.Name}' ({company.Code}).",
            ip);

        return NoContent();
    }

    [HttpGet("{id:int}/users")]
    public async Task<IActionResult> GetCompanyUsers(int id, CancellationToken cancellationToken)
    {
        var company = await _context.TenantCompanies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (company == null)
        {
            return NotFound(new { message = "Company not found." });
        }

        var users = await _context.Users
            .AsNoTracking()
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .Where(u => u.TenantId == company.TenantId)
            .OrderByDescending(u => u.CreatedAt)
            .ToListAsync(cancellationToken);

        var items = users.Select(u =>
        {
            var roleName = u.UserRoles.Select(ur => ur.Role?.Name).FirstOrDefault(n => !string.IsNullOrWhiteSpace(n)) ?? "Viewer";
            return new SuperAdminUserDto
            {
                Id = u.Id,
                UserCode = u.UserCode,
                AccountType = company.Type == "Individual" ? "Individual" : "Company",
                CompanyId = company.Id,
                TenantId = u.TenantId,
                CompanyName = company.Name,
                Name = u.Name,
                Email = u.Email,
                Mobile = u.MobileNumber ?? string.Empty,
                AltContact = u.AltContact,
                Role = roleName,
                IsPrimaryOwner = roleName.Equals("Farm Owner", StringComparison.OrdinalIgnoreCase) || company.OwnerUserId == u.Id,
                Status = u.IsActive ? "Active" : "Inactive",
                LastLogin = u.LastLoginAt?.ToString("yyyy-MM-dd HH:mm") ?? "Never",
                CreatedAt = u.CreatedAt
            };
        }).ToList();

        return Ok(items);
    }

    [HttpPut("{id:int}/modules/{moduleKey}")]
    public async Task<IActionResult> ToggleCompanyModule(
        int id,
        string moduleKey,
        [FromBody] ToggleCompanyModuleRequestDto request,
        CancellationToken cancellationToken)
    {
        var company = await _context.TenantCompanies.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);
        if (company == null)
        {
            return NotFound(new { message = "Company not found." });
        }

        var normKey = moduleKey.Trim();
        var exists = await _context.PlatformModules.AnyAsync(m => m.Key.ToLower() == normKey.ToLower(), cancellationToken);
        if (!exists)
        {
            return NotFound(new { message = $"Module '{normKey}' does not exist." });
        }

        var entry = await _context.CompanyModules
            .FirstOrDefaultAsync(cm => cm.CompanyId == id && cm.ModuleKey.ToLower() == normKey.ToLower(), cancellationToken);

        if (entry == null)
        {
            entry = new CompanyModule
            {
                CompanyId = id,
                ModuleKey = normKey,
                IsEnabled = request.IsEnabled,
                UpdatedAt = DateTime.UtcNow
            };
            _context.CompanyModules.Add(entry);
        }
        else
        {
            entry.IsEnabled = request.IsEnabled;
            entry.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "UPDATE",
            "CompanyModule",
            $"{company.Code}:{normKey}",
            $"{(request.IsEnabled ? "Enabled" : "Disabled")} module '{normKey}' for company '{company.Name}'.",
            ip);

        return Ok(new { companyId = id, moduleKey = normKey, isEnabled = request.IsEnabled });
    }

    private async Task<string> GenerateNextCompanyCodeAsync(CancellationToken cancellationToken)
    {
        var codes = await _context.TenantCompanies.IgnoreQueryFilters()
            .Select(c => c.Code)
            .ToListAsync(cancellationToken);

        var maxNum = 0;
        foreach (var code in codes)
        {
            var digits = new string(code.Where(char.IsDigit).ToArray());
            if (int.TryParse(digits, out var n) && n > maxNum) maxNum = n;
        }
        return $"CMP-{maxNum + 1:D3}";
    }

    private async Task<string> GenerateNextUserCodeAsync(CancellationToken cancellationToken)
    {
        var codes = await _context.Users.IgnoreQueryFilters()
            .Select(u => u.UserCode)
            .ToListAsync(cancellationToken);

        var maxNum = 0;
        foreach (var code in codes)
        {
            var digits = new string(code.Where(char.IsDigit).ToArray());
            if (int.TryParse(digits, out var n) && n > maxNum) maxNum = n;
        }
        return $"USR-{maxNum + 1:D3}";
    }

    private static string GenerateTempPassword()
    {
        var bytes = RandomNumberGenerator.GetBytes(12);
        return $"Agri@{Convert.ToBase64String(bytes).Replace("+", "x").Replace("/", "y")[..10]}";
    }

    private static SuperAdminCompanyDto MapCompany(TenantCompany c, int userCount) => new()
    {
        Id = c.Id,
        Code = c.Code,
        TenantId = c.TenantId,
        Name = c.Name,
        Type = c.Type,
        RegistrationNumber = c.RegistrationNumber,
        OwnerUserId = c.OwnerUserId,
        OwnerName = c.OwnerName,
        Email = c.Email,
        Phone = c.Phone,
        AltContact = c.AltContact,
        Address = c.Address,
        PhotoName = c.PhotoName,
        RegistrationDate = c.RegistrationDate.ToString("yyyy-MM-dd"),
        Status = c.Status,
        StatusReason = c.StatusReason,
        ApprovedAt = c.ApprovedAt,
        UserCount = userCount
    };
}

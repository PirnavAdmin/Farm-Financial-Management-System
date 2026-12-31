using System.Security.Cryptography;
using AgriMan.Api.Data;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using AgriMan.Unified.Api.Data.SuperAdmin;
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
        "Inactive",
        "Suspended"
    };

    private static bool IsCompanyOrganizationType(string? rawType)
    {
        if (string.IsNullOrWhiteSpace(rawType)) return false;
        var t = rawType.Trim();
        return t.Equals("Organization", StringComparison.OrdinalIgnoreCase)
            || t.Equals("Company", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsValidEmailFormat(string? email)
    {
        if (string.IsNullOrWhiteSpace(email)) return false;
        try
        {
            var addr = new global::System.Net.Mail.MailAddress(email.Trim());
            return string.Equals(addr.Address, email.Trim(), StringComparison.OrdinalIgnoreCase)
                && addr.Host.Contains('.');
        }
        catch
        {
            return false;
        }
    }

    private static string DigitsOnly(string? value) =>
        string.IsNullOrEmpty(value) ? string.Empty : new string(value.Where(char.IsDigit).ToArray());

    private static bool IsValidPhoneFormat(string? phone)
    {
        var digits = DigitsOnly(phone);
        return digits.Length >= 10 && digits.Length <= 15;
    }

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
            if (normStatus == "inactive_or_suspended")
            {
                query = query.Where(c => c.Status.ToLower() == "inactive" || c.Status.ToLower() == "suspended");
            }
            else
            {
                query = query.Where(c => c.Status.ToLower() == normStatus);
            }
        }

        if (!string.IsNullOrWhiteSpace(type) && !type.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var normType = type.Trim().ToLower();
            if (normType == "company" || normType == "organization")
            {
                query = query.Where(c => c.Type.ToLower() == "organization" || c.Type.ToLower() == "company");
            }
            else
            {
                query = query.Where(c => c.Type.ToLower() == normType);
            }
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

        var allCompanySummaries = await _context.TenantCompanies
            .AsNoTracking()
            .Select(c => new { c.Id, c.Status, c.OwnerUserId })
            .ToListAsync(cancellationToken);

        var farmOwnerRoleIds = await _context.Roles
            .AsNoTracking()
            .Where(r => r.Name.ToLower() == "farm owner")
            .Select(r => r.Id)
            .ToListAsync(cancellationToken);

        var farmOwnerUserCount = farmOwnerRoleIds.Count > 0
            ? await _context.UserRoles
                .AsNoTracking()
                .Where(ur => farmOwnerRoleIds.Contains(ur.RoleId) && ur.User != null && !ur.User.IsDeleted)
                .Select(ur => ur.UserId)
                .Distinct()
                .CountAsync(cancellationToken)
            : allCompanySummaries.Count(c => c.OwnerUserId.HasValue);

        var summary = new SuperAdminCompaniesSummaryDto
        {
            TotalRegisteredAccounts = allCompanySummaries.Count,
            ActiveAccounts = allCompanySummaries.Count(c => c.Status.Equals("Active", StringComparison.OrdinalIgnoreCase)),
            InactiveAccounts = allCompanySummaries.Count(c => c.Status.Equals("Inactive", StringComparison.OrdinalIgnoreCase)),
            SuspendedAccounts = allCompanySummaries.Count(c => c.Status.Equals("Suspended", StringComparison.OrdinalIgnoreCase)),
            InactiveOrSuspendedAccounts = allCompanySummaries.Count(c =>
                c.Status.Equals("Inactive", StringComparison.OrdinalIgnoreCase) ||
                c.Status.Equals("Suspended", StringComparison.OrdinalIgnoreCase)),
            PendingApprovalAccounts = allCompanySummaries.Count(c => c.Status.Equals("Pending Approval", StringComparison.OrdinalIgnoreCase)),
            TotalFarmOwners = farmOwnerUserCount
        };

        var totalCount = await query.CountAsync(cancellationToken);
        var companies = await query
            .OrderByDescending(c => c.RegistrationDate)
            .ThenByDescending(c => c.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var tenantIds = companies.Select(c => c.TenantId).ToList();
        var companyIds = companies.Select(c => c.Id).ToList();

        var tenantUsers = await _context.Users
            .AsNoTracking()
            .Where(u => (u.TenantId != null && tenantIds.Contains(u.TenantId)) ||
                        (u.CompanyId.HasValue && companyIds.Contains(u.CompanyId.Value)))
            .Select(u => new { u.Id, u.TenantId, u.CompanyId })
            .ToListAsync(cancellationToken);

        var userCountsByCompanyId = companies.ToDictionary(
            c => c.Id,
            c => tenantUsers.Count(u =>
                u.CompanyId == c.Id ||
                (!string.IsNullOrWhiteSpace(u.TenantId) &&
                 u.TenantId.Equals(c.TenantId, StringComparison.OrdinalIgnoreCase))));

        var globallyEnabledKeys = await _context.PlatformModules
            .AsNoTracking()
            .Where(m => m.IsEnabled)
            .Select(m => m.Key)
            .ToListAsync(cancellationToken);
        var globalEnabledSet = new HashSet<string>(globallyEnabledKeys, StringComparer.OrdinalIgnoreCase);

        var companyModuleRows = await _context.CompanyModules
            .AsNoTracking()
            .Where(cm => companyIds.Contains(cm.CompanyId))
            .Select(cm => new { cm.CompanyId, cm.ModuleKey, cm.IsEnabled })
            .ToListAsync(cancellationToken);

        var enabledModCounts = companyIds.ToDictionary(
            cid => cid,
            cid =>
            {
                var rows = companyModuleRows.Where(cm => cm.CompanyId == cid).ToList();
                if (rows.Count == 0) return globalEnabledSet.Count;
                return rows.Count(r => r.IsEnabled && globalEnabledSet.Contains(r.ModuleKey));
            });

        var items = companies.Select(c => MapCompany(
            c,
            userCountsByCompanyId.TryGetValue(c.Id, out var cnt) ? cnt : 0,
            enabledModCounts.TryGetValue(c.Id, out var mcnt) ? mcnt : globalEnabledSet.Count)).ToList();

        return Ok(new SuperAdminPagedResultDto<SuperAdminCompanyDto>
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize,
            Summary = summary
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
            .CountAsync(u => u.CompanyId == company.Id || u.TenantId == company.TenantId, cancellationToken);

        var globalEnabledKeys = await _context.PlatformModules
            .AsNoTracking()
            .Where(m => m.IsEnabled)
            .Select(m => m.Key)
            .ToListAsync(cancellationToken);
        var globalSet = new HashSet<string>(globalEnabledKeys, StringComparer.OrdinalIgnoreCase);

        var effectiveKeys = company.CompanyModules.Count == 0
            ? globalEnabledKeys
            : company.CompanyModules
                .Where(cm => cm.IsEnabled && globalSet.Contains(cm.ModuleKey))
                .Select(cm => cm.ModuleKey)
                .ToList();

        var dto = MapCompany(company, userCount, effectiveKeys.Count);
        dto.EnabledModuleKeys = effectiveKeys;

        return Ok(dto);
    }

    [HttpPost]
    public async Task<IActionResult> CreateCompany([FromBody] CreateSuperAdminCompanyRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var normRegType = request.RegistrationType?.Trim() ?? string.Empty;
        if (!normRegType.Equals("individual", StringComparison.OrdinalIgnoreCase) &&
            !normRegType.Equals("company", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { message = "RegistrationType must be 'individual' or 'company'." });
        }

        var isIndividual = normRegType.Equals("individual", StringComparison.OrdinalIgnoreCase);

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
            altContact = string.IsNullOrWhiteSpace(request.Owner.AltContact) ? null : request.Owner.AltContact.Trim();
            address = request.Company.Address.Trim();
            photoName = string.IsNullOrWhiteSpace(request.Owner.PhotoName) ? null : request.Owner.PhotoName.Trim();
            ownerName = request.Owner.Name.Trim();
            ownerEmail = request.Owner.Email.Trim();
            ownerMobile = request.Owner.Mobile.Trim();
            suppliedPassword = request.Owner.Password;
        }

        if (!IsValidEmailFormat(companyEmail) || !IsValidEmailFormat(ownerEmail))
        {
            return BadRequest(new { message = "Please enter a valid email address." });
        }

        if (!IsValidPhoneFormat(companyPhone) || !IsValidPhoneFormat(ownerMobile))
        {
            return BadRequest(new { message = "Please enter a valid 10-to-15 digit contact/mobile number." });
        }

        if (string.IsNullOrWhiteSpace(address) || address.Length < 5)
        {
            return BadRequest(new { message = "Complete address details are required." });
        }

        var normOwnerEmail = ownerEmail.ToLower();
        var normCompanyEmail = companyEmail.ToLower();
        if (await _context.Users.IgnoreQueryFilters().AnyAsync(u => u.Email.ToLower() == normOwnerEmail, cancellationToken))
        {
            return Conflict(new { message = $"A user account with email '{ownerEmail}' already exists." });
        }

        if (await _context.TenantCompanies.IgnoreQueryFilters().AnyAsync(c => !c.IsDeleted && c.Email.ToLower() == normCompanyEmail, cancellationToken))
        {
            return Conflict(new { message = $"A company account with email '{companyEmail}' already exists." });
        }

        var cleanOwnerDigits = DigitsOnly(ownerMobile);
        var existingUserPhones = await _context.Users.IgnoreQueryFilters()
            .Where(u => u.MobileNumber != null && !u.IsDeleted)
            .Select(u => u.MobileNumber!)
            .ToListAsync(cancellationToken);
        if (existingUserPhones.Any(p => DigitsOnly(p) == cleanOwnerDigits))
        {
            return Conflict(new { message = $"A user account with mobile number '{ownerMobile}' already exists." });
        }

        if (!string.IsNullOrWhiteSpace(regNumber))
        {
            var normReg = regNumber.ToLower();
            var dupReg = await _context.TenantCompanies.IgnoreQueryFilters()
                .AnyAsync(c => !c.IsDeleted && c.RegistrationNumber != null && c.RegistrationNumber.ToLower() == normReg, cancellationToken);
            if (dupReg)
            {
                return Conflict(new { message = $"A company with registration number '{regNumber}' is already registered." });
            }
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

        User? ownerUser = null;
        TenantCompany? company = null;
        var enabledModules = new List<string>();
        string tenantId = string.Empty;
        string rawPassword = string.Empty;
        var tempPasswordIssued = string.IsNullOrWhiteSpace(suppliedPassword);
        var platformSettings = await _context.PlatformSettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        var autoApprove = request.AutoApprove || (platformSettings != null && !platformSettings.RequireCompanyApproval);
        var initialStatus = autoApprove ? "Active" : "Pending Approval";
        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";

        var strategy = _context.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            _context.ChangeTracker.Clear();

            await using var transaction = _context.Database.IsRelational()
                ? await _context.Database.BeginTransactionAsync(cancellationToken)
                : null;

            var code = await GenerateNextCompanyCodeAsync(cancellationToken);
            tenantId = $"tenant-{code.ToLowerInvariant()}-{Guid.NewGuid().ToString("N")[..8]}";
            var userCode = await GenerateNextUserCodeAsync(cancellationToken);
            rawPassword = tempPasswordIssued ? GenerateTempPassword() : suppliedPassword!;

            ownerUser = new User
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

            company = new TenantCompany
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

            ownerUser.CompanyId = company.Id;
            await _context.SaveChangesAsync(cancellationToken);

            // Enable all globally enabled platform modules for the new company
            enabledModules = await _context.PlatformModules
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

            if (transaction != null)
            {
                await transaction.CommitAsync(cancellationToken);
            }
        });

        var createdCompany = company!;
        var createdOwner = ownerUser!;

        var displayRegType = IsCompanyOrganizationType(createdCompany.Type) ? "Company" : "Individual";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "CREATE",
            "TenantCompany",
            createdCompany.Code,
            $"Company ID: {createdCompany.Code} | Name: {createdCompany.Name} | Type: {displayRegType} | Primary Owner: {createdOwner.Name} | Status: {createdCompany.Status} | Default Modules: {enabledModules.Count} | Result: Success",
            ip);

        var companyDto = MapCompany(createdCompany, 1, enabledModules.Count);
        companyDto.EnabledModuleKeys = enabledModules;

        return StatusCode(StatusCodes.Status201Created, new CreateCompanyResultDto
        {
            Company = companyDto,
            OwnerUser = new SuperAdminUserDto
            {
                Id = createdOwner.Id,
                UserCode = createdOwner.UserCode,
                AccountType = isIndividual ? "Individual" : "Company",
                CompanyId = createdCompany.Id,
                TenantId = tenantId,
                CompanyName = createdCompany.Name,
                Name = createdOwner.Name,
                Email = createdOwner.Email,
                Mobile = createdOwner.MobileNumber ?? string.Empty,
                AltContact = createdOwner.AltContact,
                Role = farmOwnerRole.Name,
                IsPrimaryOwner = true,
                Status = createdOwner.IsActive ? "Active" : "Inactive",
                LastLogin = "Never",
                CreatedAt = createdOwner.CreatedAt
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

        var nextEmail = request.Email.Trim();
        var nextPhone = request.Phone.Trim();
        var nextRegNumber = string.IsNullOrWhiteSpace(request.RegistrationNumber) ? null : request.RegistrationNumber.Trim();

        if (!IsValidEmailFormat(nextEmail))
        {
            return BadRequest(new { message = "Please enter a valid email address." });
        }

        if (!IsValidPhoneFormat(nextPhone))
        {
            return BadRequest(new { message = "Please enter a valid 10-to-15 digit contact number." });
        }

        if (!string.IsNullOrWhiteSpace(request.Type))
        {
            var currentIsOrg = IsCompanyOrganizationType(company.Type);
            var incomingIsOrg = IsCompanyOrganizationType(request.Type);
            if (currentIsOrg != incomingIsOrg)
            {
                return BadRequest(new { message = "Registration type cannot be changed after account creation." });
            }
        }

        var normEmail = nextEmail.ToLower();
        if (await _context.TenantCompanies.IgnoreQueryFilters().AnyAsync(c => c.Id != id && !c.IsDeleted && c.Email.ToLower() == normEmail, cancellationToken))
        {
            return Conflict(new { message = $"Another company account is already using email '{nextEmail}'." });
        }

        if (!string.IsNullOrWhiteSpace(nextRegNumber))
        {
            var normReg = nextRegNumber.ToLower();
            if (await _context.TenantCompanies.IgnoreQueryFilters().AnyAsync(c => c.Id != id && !c.IsDeleted && c.RegistrationNumber != null && c.RegistrationNumber.ToLower() == normReg, cancellationToken))
            {
                return Conflict(new { message = $"Another company account is already using registration number '{nextRegNumber}'." });
            }
        }

        var prevName = company.Name;
        var prevEmail = company.Email;
        var prevPhone = company.Phone;

        company.Name = request.Name.Trim();
        company.RegistrationNumber = nextRegNumber;
        company.OwnerName = request.OwnerName.Trim();
        company.Email = nextEmail;
        company.Phone = nextPhone;
        company.AltContact = string.IsNullOrWhiteSpace(request.AltContact) ? null : request.AltContact.Trim();
        company.Address = request.Address.Trim();
        company.UpdatedAt = DateTime.UtcNow;

        if (company.OwnerUserId.HasValue)
        {
            var ownerUser = await _context.Users.FirstOrDefaultAsync(u => u.Id == company.OwnerUserId.Value, cancellationToken);
            if (ownerUser != null)
            {
                ownerUser.Name = company.OwnerName;
                ownerUser.AltContact = company.AltContact;
            }
        }

        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        var displayType = IsCompanyOrganizationType(company.Type) ? "Company" : "Individual";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "UPDATE",
            "TenantCompany",
            company.Code,
            $"Company ID: {company.Code} | Type: {displayType} | Name: '{prevName}' -> '{company.Name}' | Email: '{prevEmail}' -> '{company.Email}' | Phone: '{prevPhone}' -> '{company.Phone}' | Result: Success",
            ip);

        var userCount = await _context.Users.CountAsync(u => u.CompanyId == company.Id || u.TenantId == company.TenantId, cancellationToken);
        var enabledModCount = await GetEnabledModuleCountForCompanyAsync(company.Id, cancellationToken);
        return Ok(MapCompany(company, userCount, enabledModCount));
    }

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> UpdateCompanyStatus(int id, [FromBody] UpdateCompanyStatusRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid || !ValidStatuses.Contains(request.Status.Trim()))
        {
            return BadRequest(new { message = "Status must be one of: Pending Approval, Active, Inactive, Suspended." });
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

        // Revoke active refresh tokens for all users of an inactive or suspended company
        if (normalizedStatus is "Suspended" or "Inactive")
        {
            var tenantUserIds = await _context.Users
                .Where(u => u.CompanyId == company.Id || u.TenantId == company.TenantId)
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

        var auditAction = normalizedStatus switch
        {
            "Suspended" => "SUSPEND",
            "Inactive" => "DEACTIVATE",
            "Active" => previousStatus == "Pending Approval" ? "APPROVE" : "ACTIVATE",
            _ => "UPDATE"
        };
        var displayType = IsCompanyOrganizationType(company.Type) ? "Company" : "Individual";

        await _auditService.LogActionAsync(
            actorId,
            actorName,
            auditAction,
            "TenantCompany",
            company.Code,
            $"Company ID: {company.Code} | Name: {company.Name} | Type: {displayType} | Status: {previousStatus} -> {normalizedStatus} | Result: Success",
            ip);

        var userCount = await _context.Users.CountAsync(u => u.CompanyId == company.Id || u.TenantId == company.TenantId, cancellationToken);
        var enabledModCount = await GetEnabledModuleCountForCompanyAsync(company.Id, cancellationToken);
        return Ok(MapCompany(company, userCount, enabledModCount));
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

        var tenantUserIds = await _context.Users
            .Where(u => u.CompanyId == company.Id || u.TenantId == company.TenantId)
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

        if (tenantUserIds.Count > 0)
        {
            var tokens = await _context.RefreshTokens
                .Where(rt => tenantUserIds.Contains(rt.UserId) && !rt.IsRevoked)
                .ToListAsync(cancellationToken);
            foreach (var t in tokens) t.IsRevoked = true;
        }

        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        var displayType = IsCompanyOrganizationType(company.Type) ? "Company" : "Individual";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "DELETE",
            "TenantCompany",
            company.Code,
            $"Company ID: {company.Code} | Name: {company.Name} | Type: {displayType} | Action: Archived / Soft Deleted | Result: Success",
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
            .Where(u => u.CompanyId == company.Id || u.TenantId == company.TenantId)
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
        var platformModule = await _context.PlatformModules
            .FirstOrDefaultAsync(m => m.Key.ToLower() == normKey.ToLower(), cancellationToken);
        if (platformModule == null)
        {
            return NotFound(new { message = $"Module '{normKey}' does not exist." });
        }

        if (SuperAdminModuleCatalog.IsProtectedModule(platformModule.Key) && !request.IsEnabled)
        {
            return BadRequest(new
            {
                message = $"Core module '{platformModule.Name}' is protected by system policy and cannot be disabled for companies."
            });
        }

        if (!platformModule.IsEnabled && request.IsEnabled)
        {
            return BadRequest(new
            {
                message = $"Module '{platformModule.Name}' is currently disabled platform-wide. Enable it globally before granting company access."
            });
        }

        // Server-side hard dependency validation (never silently enables/disables related modules)
        var allPlatformModules = await _context.PlatformModules
            .AsNoTracking()
            .ToListAsync(cancellationToken);
        var platformByKey = allPlatformModules
            .ToDictionary(m => m.Key, StringComparer.OrdinalIgnoreCase);

        var companyModuleRows = await _context.CompanyModules
            .AsNoTracking()
            .Where(cm => cm.CompanyId == id)
            .ToListAsync(cancellationToken);
        var companyStateByKey = companyModuleRows
            .GroupBy(cm => cm.ModuleKey, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First().IsEnabled, StringComparer.OrdinalIgnoreCase);

        bool IsEffectiveForCompany(string keyToCheck)
        {
            if (!platformByKey.TryGetValue(keyToCheck, out var pm) || !pm.IsEnabled)
                return false;
            return companyStateByKey.TryGetValue(pm.Key, out var compEnabled)
                ? compEnabled
                : pm.IsEnabled;
        }

        var moduleDef = SuperAdminModuleCatalog.GetDefinition(platformModule.Key);
        if (!request.IsEnabled)
        {
            var activeDependents = SuperAdminModuleCatalog.GetDirectDependents(platformModule.Key)
                .Where(dep => IsEffectiveForCompany(dep.Key))
                .Select(dep => platformByKey.TryGetValue(dep.Key, out var pm) ? pm.Name : dep.Name)
                .ToList();

            if (activeDependents.Count > 0)
            {
                var verb = activeDependents.Count == 1 ? "depends" : "depend";
                var noun = activeDependents.Count == 1 ? "module" : "modules";
                return BadRequest(new
                {
                    message = $"{platformModule.Name} cannot be disabled because {string.Join(", ", activeDependents)} {verb} on it. Disable the dependent {noun} first."
                });
            }
        }
        else if (moduleDef != null && moduleDef.Dependencies.Length > 0)
        {
            var missingDependencies = moduleDef.Dependencies
                .Where(reqKey => !IsEffectiveForCompany(reqKey))
                .Select(reqKey =>
                    platformByKey.TryGetValue(reqKey, out var pm)
                        ? pm.Name
                        : SuperAdminModuleCatalog.GetDefinition(reqKey)?.Name ?? reqKey)
                .ToList();

            if (missingDependencies.Count > 0)
            {
                var noun = missingDependencies.Count == 1 ? "module" : "modules";
                return BadRequest(new
                {
                    message = $"{platformModule.Name} cannot be enabled because it depends on {string.Join(", ", missingDependencies)}. Enable the required {noun} first."
                });
            }
        }

        var entry = await _context.CompanyModules
            .FirstOrDefaultAsync(cm => cm.CompanyId == id && cm.ModuleKey.ToLower() == normKey.ToLower(), cancellationToken);

        var previousEnabled = entry?.IsEnabled ?? platformModule.IsEnabled;
        var previousStatus = previousEnabled ? "Enabled" : "Disabled";
        var updatedStatus = request.IsEnabled ? "Enabled" : "Disabled";

        if (entry == null)
        {
            entry = new CompanyModule
            {
                CompanyId = id,
                ModuleKey = platformModule.Key,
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
            $"{company.Code}:{platformModule.Key}",
            $"Scope: Company {company.Name} ({company.Code}) | Module: {platformModule.Name} | Status: {previousStatus} -> {updatedStatus} | Result: Success",
            ip);

        return Ok(new
        {
            companyId = id,
            moduleKey = platformModule.Key,
            name = platformModule.Name,
            isEnabled = request.IsEnabled,
            globalEnabled = platformModule.IsEnabled,
            effectiveEnabled = platformModule.IsEnabled && request.IsEnabled,
            updatedAt = entry.UpdatedAt
        });
    }

    private async Task<string> GenerateNextCompanyCodeAsync(CancellationToken cancellationToken)
    {
        var codes = await _context.TenantCompanies.IgnoreQueryFilters()
            .Select(c => c.Code)
            .ToListAsync(cancellationToken);

        var maxNum = 0;
        foreach (var code in codes)
        {
            if (string.IsNullOrWhiteSpace(code)) continue;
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
            if (string.IsNullOrWhiteSpace(code)) continue;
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

    private async Task<int> GetEnabledModuleCountForCompanyAsync(int companyId, CancellationToken cancellationToken)
    {
        var globalEnabledKeys = await _context.PlatformModules
            .AsNoTracking()
            .Where(m => m.IsEnabled)
            .Select(m => m.Key)
            .ToListAsync(cancellationToken);
        var globalSet = new HashSet<string>(globalEnabledKeys, StringComparer.OrdinalIgnoreCase);

        var companyRows = await _context.CompanyModules
            .AsNoTracking()
            .Where(cm => cm.CompanyId == companyId)
            .ToListAsync(cancellationToken);

        if (companyRows.Count == 0) return globalSet.Count;
        return companyRows.Count(cm => cm.IsEnabled && globalSet.Contains(cm.ModuleKey));
    }

    private static SuperAdminCompanyDto MapCompany(TenantCompany c, int userCount, int enabledModuleCount = 0) => new()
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
        UserCount = userCount,
        EnabledModuleCount = enabledModuleCount
    };
}

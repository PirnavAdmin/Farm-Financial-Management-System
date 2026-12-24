using System.Security.Claims;
using System.Security.Cryptography;
using AgriMan.Api.Data;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using AgriMan.Unified.Api.DTOs.SuperAdmin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Unified.Api.Controllers.SuperAdmin;

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/users")]
[Route("api/v1/super-admin/users")]
[Produces("application/json")]
public class SuperAdminUsersController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IAuditService _auditService;

    public SuperAdminUsersController(
        ApplicationDbContext context,
        IPasswordHasher passwordHasher,
        IAuditService auditService)
    {
        _context = context;
        _passwordHasher = passwordHasher;
        _auditService = auditService;
    }

    [HttpGet]
    public async Task<IActionResult> GetUsers(
        [FromQuery] string? search = null,
        [FromQuery] int? companyId = null,
        [FromQuery] string? role = null,
        [FromQuery] string? status = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var companies = await _context.TenantCompanies.AsNoTracking().ToListAsync(cancellationToken);
        var companiesByTenant = companies.ToDictionary(c => c.TenantId, c => c, StringComparer.OrdinalIgnoreCase);

        var users = await _context.Users
            .AsNoTracking()
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .OrderByDescending(u => u.CreatedAt)
            .ToListAsync(cancellationToken);

        var projected = users.Select(u => MapUser(u, companiesByTenant)).AsQueryable();

        if (companyId.HasValue)
        {
            projected = projected.Where(u => u.CompanyId == companyId.Value);
        }

        if (!string.IsNullOrWhiteSpace(role) && !role.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var r = role.Trim();
            projected = projected.Where(u => u.Role.Equals(r, StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var st = status.Trim();
            projected = projected.Where(u => u.Status.Equals(st, StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            projected = projected.Where(u =>
                u.Name.ToLower().Contains(s) ||
                u.CompanyName.ToLower().Contains(s) ||
                u.Email.ToLower().Contains(s) ||
                u.Mobile.ToLower().Contains(s) ||
                u.UserCode.ToLower().Contains(s));
        }

        var list = projected.ToList();
        var items = list.Skip((page - 1) * pageSize).Take(pageSize).ToList();

        return Ok(new SuperAdminPagedResultDto<SuperAdminUserDto>
        {
            Items = items,
            TotalCount = list.Count,
            Page = page,
            PageSize = pageSize
        });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetUser(int id, CancellationToken cancellationToken)
    {
        var user = await _context.Users
            .AsNoTracking()
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.Id == id, cancellationToken);

        if (user == null)
        {
            return NotFound(new { message = "User not found." });
        }

        var companies = await _context.TenantCompanies.AsNoTracking().ToListAsync(cancellationToken);
        var companiesByTenant = companies.ToDictionary(c => c.TenantId, c => c, StringComparer.OrdinalIgnoreCase);

        return Ok(MapUser(user, companiesByTenant));
    }

    [HttpPost]
    public async Task<IActionResult> CreateUser([FromBody] CreateSuperAdminUserRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var normEmail = request.Email.Trim().ToLower();
        if (await _context.Users.IgnoreQueryFilters().AnyAsync(u => u.Email.ToLower() == normEmail, cancellationToken))
        {
            return Conflict(new { message = $"An account with email '{request.Email}' already exists." });
        }

        var isIndividual = request.AccountType.Equals("individual", StringComparison.OrdinalIgnoreCase);
        Models.SuperAdmin.TenantCompany? matchedCompany = null;
        if (!isIndividual)
        {
            if (!request.CompanyId.HasValue || request.CompanyId.Value <= 0)
            {
                return BadRequest(new { message = "Please select a company for company-type users." });
            }
            matchedCompany = await _context.TenantCompanies.AsNoTracking()
                .FirstOrDefaultAsync(c => c.Id == request.CompanyId.Value, cancellationToken);
            if (matchedCompany == null)
            {
                return NotFound(new { message = "Selected company was not found." });
            }
        }

        var roleName = request.Role.Trim();
        var roleEntity = await _context.Roles
            .FirstOrDefaultAsync(r => r.IsActive && r.Name.ToLower() == roleName.ToLower(), cancellationToken);
        if (roleEntity == null)
        {
            return BadRequest(new { message = $"Role '{roleName}' does not exist or is inactive." });
        }

        var userCode = await GenerateNextUserCodeAsync(cancellationToken);
        var rawPassword = string.IsNullOrWhiteSpace(request.Password)
            ? $"Agri@{Convert.ToBase64String(RandomNumberGenerator.GetBytes(12)).Replace("+", "x").Replace("/", "y")[..10]}"
            : request.Password!;

        var user = new User
        {
            UserCode = userCode,
            Name = request.Name.Trim(),
            Email = request.Email.Trim(),
            MobileNumber = request.Mobile.Trim(),
            AltContact = string.IsNullOrWhiteSpace(request.AltContact) ? null : request.AltContact.Trim(),
            PasswordHash = _passwordHasher.HashPassword(rawPassword),
            CompanyId = matchedCompany?.Id,
            TenantId = matchedCompany?.TenantId,
            IsActive = !request.Status.Equals("Inactive", StringComparison.OrdinalIgnoreCase),
            CreatedAt = DateTime.UtcNow
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync(cancellationToken);

        _context.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = roleEntity.Id });
        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "CREATE",
            "User",
            user.UserCode,
            $"Created user '{user.Name}' ({user.Email}) with role '{roleEntity.Name}'{(matchedCompany != null ? $" for '{matchedCompany.Name}'" : " (Individual)")}.",
            ip);

        return StatusCode(StatusCodes.Status201Created, new SuperAdminUserDto
        {
            Id = user.Id,
            UserCode = user.UserCode,
            AccountType = matchedCompany != null ? "Company" : "Individual",
            CompanyId = matchedCompany?.Id,
            TenantId = user.TenantId,
            CompanyName = matchedCompany?.Name ?? "Individual (Personal)",
            Name = user.Name,
            Email = user.Email,
            Mobile = user.MobileNumber ?? string.Empty,
            AltContact = user.AltContact,
            Role = roleEntity.Name,
            IsPrimaryOwner = roleEntity.Name.Equals("Farm Owner", StringComparison.OrdinalIgnoreCase),
            Status = user.IsActive ? "Active" : "Inactive",
            LastLogin = "Never",
            CreatedAt = user.CreatedAt
        });
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateUser(int id, [FromBody] UpdateSuperAdminUserRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var user = await _context.Users
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.Id == id, cancellationToken);

        if (user == null)
        {
            return NotFound(new { message = "User not found." });
        }

        var normEmail = request.Email.Trim().ToLower();
        if (await _context.Users.IgnoreQueryFilters().AnyAsync(u => u.Id != id && u.Email.ToLower() == normEmail, cancellationToken))
        {
            return Conflict(new { message = $"Another account with email '{request.Email}' already exists." });
        }

        var roleEntity = await _context.Roles
            .FirstOrDefaultAsync(r => r.IsActive && r.Name.ToLower() == request.Role.Trim().ToLower(), cancellationToken);
        if (roleEntity == null)
        {
            return BadRequest(new { message = $"Role '{request.Role}' does not exist or is inactive." });
        }

        Models.SuperAdmin.TenantCompany? matchedCompany = null;
        if (request.CompanyId.HasValue && request.CompanyId.Value > 0)
        {
            matchedCompany = await _context.TenantCompanies.AsNoTracking()
                .FirstOrDefaultAsync(c => c.Id == request.CompanyId.Value, cancellationToken);
            if (matchedCompany == null)
            {
                return NotFound(new { message = "Selected company was not found." });
            }
            user.TenantId = matchedCompany.TenantId;
        }
        else if (!string.IsNullOrWhiteSpace(user.TenantId))
        {
            matchedCompany = await _context.TenantCompanies.AsNoTracking()
                .FirstOrDefaultAsync(c => c.TenantId == user.TenantId, cancellationToken);
        }

        user.Name = request.Name.Trim();
        user.Email = request.Email.Trim();
        user.MobileNumber = request.Mobile.Trim();
        if (request.AltContact != null)
        {
            user.AltContact = string.IsNullOrWhiteSpace(request.AltContact) ? null : request.AltContact.Trim();
        }
        user.UpdatedAt = DateTime.UtcNow;

        // Replace user's role cleanly
        if (user.UserRoles.Count > 0)
        {
            _context.UserRoles.RemoveRange(user.UserRoles);
        }
        _context.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = roleEntity.Id });

        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "UPDATE",
            "User",
            user.UserCode,
            $"Updated user '{user.Name}' ({user.Email}) — role '{roleEntity.Name}'.",
            ip);

        return Ok(new SuperAdminUserDto
        {
            Id = user.Id,
            UserCode = user.UserCode,
            AccountType = matchedCompany != null ? "Company" : "Individual",
            CompanyId = matchedCompany?.Id,
            TenantId = user.TenantId,
            CompanyName = matchedCompany?.Name ?? "Individual (Personal)",
            Name = user.Name,
            Email = user.Email,
            Mobile = user.MobileNumber ?? string.Empty,
            AltContact = user.AltContact,
            Role = roleEntity.Name,
            IsPrimaryOwner = roleEntity.Name.Equals("Farm Owner", StringComparison.OrdinalIgnoreCase),
            Status = user.IsActive ? "Active" : "Inactive",
            LastLogin = user.LastLoginAt?.ToString("yyyy-MM-dd HH:mm") ?? "Never",
            CreatedAt = user.CreatedAt
        });
    }

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> UpdateUserStatus(int id, [FromBody] UpdateUserStatusRequestDto request, CancellationToken cancellationToken)
    {
        var currentUserId = GetCurrentUserId();
        if (!request.IsActive && currentUserId == id)
        {
            return BadRequest(new { message = "You cannot deactivate your own active administrator account." });
        }

        var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
        if (user == null)
        {
            return NotFound(new { message = "User not found." });
        }

        user.IsActive = request.IsActive;
        user.UpdatedAt = DateTime.UtcNow;

        if (!request.IsActive)
        {
            var tokens = await _context.RefreshTokens
                .Where(rt => rt.UserId == user.Id && !rt.IsRevoked)
                .ToListAsync(cancellationToken);
            foreach (var t in tokens) t.IsRevoked = true;
        }

        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            request.IsActive ? "ACTIVATE" : "SUSPEND",
            "User",
            user.UserCode,
            $"{(request.IsActive ? "Activated" : "Suspended")} user '{user.Name}' ({user.Email}).",
            ip);

        return Ok(new { id = user.Id, status = user.IsActive ? "Active" : "Inactive", isActive = user.IsActive });
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteUser(int id, CancellationToken cancellationToken)
    {
        var currentUserId = GetCurrentUserId();
        if (currentUserId == id)
        {
            return BadRequest(new { message = "You cannot delete your own active administrator account." });
        }

        var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);
        if (user == null)
        {
            return NotFound(new { message = "User not found." });
        }

        user.IsDeleted = true;
        user.IsActive = false;
        user.UpdatedAt = DateTime.UtcNow;

        var tokens = await _context.RefreshTokens
            .Where(rt => rt.UserId == user.Id && !rt.IsRevoked)
            .ToListAsync(cancellationToken);
        foreach (var t in tokens) t.IsRevoked = true;

        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "DELETE",
            "User",
            user.UserCode,
            $"Soft-deleted user '{user.Name}' ({user.Email}).",
            ip);

        return NoContent();
    }

    private int? GetCurrentUserId()
    {
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(claim, out var uid) ? uid : null;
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

    private static SuperAdminUserDto MapUser(User u, Dictionary<string, Models.SuperAdmin.TenantCompany> companiesByTenant)
    {
        Models.SuperAdmin.TenantCompany? company = null;
        if (!string.IsNullOrWhiteSpace(u.TenantId))
        {
            companiesByTenant.TryGetValue(u.TenantId, out company);
        }
        if (company == null && u.CompanyId.HasValue)
        {
            company = companiesByTenant.Values.FirstOrDefault(c => c.Id == u.CompanyId.Value);
        }

        var roleName = u.UserRoles
            .Select(ur => ur.Role?.Name)
            .FirstOrDefault(n => !string.IsNullOrWhiteSpace(n)) ?? "Viewer";

        return new SuperAdminUserDto
        {
            Id = u.Id,
            UserCode = u.UserCode,
            AccountType = company != null && !company.Type.Equals("Individual", StringComparison.OrdinalIgnoreCase) ? "Company" : "Individual",
            CompanyId = company?.Id ?? u.CompanyId,
            TenantId = u.TenantId,
            CompanyName = company?.Name ?? "Individual (Personal)",
            Name = u.Name,
            Email = u.Email,
            Mobile = u.MobileNumber ?? string.Empty,
            AltContact = u.AltContact,
            Role = roleName,
            IsPrimaryOwner = roleName.Equals("Farm Owner", StringComparison.OrdinalIgnoreCase) || (company != null && company.OwnerUserId == u.Id),
            Status = u.IsActive ? "Active" : "Inactive",
            LastLogin = u.LastLoginAt?.ToString("yyyy-MM-dd HH:mm") ?? "Never",
            CreatedAt = u.CreatedAt
        };
    }
}

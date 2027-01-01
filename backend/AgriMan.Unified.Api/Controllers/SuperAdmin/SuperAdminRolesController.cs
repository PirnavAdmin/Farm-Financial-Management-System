using AgriMan.Api.Data;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using AgriMan.Unified.Api.Data.SuperAdmin;
using AgriMan.Unified.Api.DTOs.SuperAdmin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Unified.Api.Controllers.SuperAdmin;

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/roles")]
[Route("api/v1/super-admin/roles")]
[Produces("application/json")]
public class SuperAdminRolesController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly IAuditService _auditService;

    public SuperAdminRolesController(ApplicationDbContext context, IAuditService auditService)
    {
        _context = context;
        _auditService = auditService;
    }

    [HttpGet]
    public async Task<IActionResult> GetRoles(CancellationToken cancellationToken)
    {
        var roles = await _context.Roles
            .AsNoTracking()
            .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
            .Include(r => r.UserRoles)
            .OrderBy(r => r.Id)
            .ToListAsync(cancellationToken);

        var modules = SuperAdminDbInitializer.PermissionModules
            .Select(m => new PermissionModuleMetaDto { Key = m.Key, Label = m.Label })
            .ToList();

        var roleDtos = roles.Select(r =>
        {
            var permNames = new HashSet<string>(
                r.RolePermissions
                    .Where(rp => rp.Permission != null && !string.IsNullOrWhiteSpace(rp.Permission.Name))
                    .Select(rp => rp.Permission.Name),
                StringComparer.OrdinalIgnoreCase);

            var matrix = new Dictionary<string, RoleModuleActionsDto>(StringComparer.OrdinalIgnoreCase);
            foreach (var mod in SuperAdminDbInitializer.PermissionModules)
            {
                matrix[mod.Key] = new RoleModuleActionsDto
                {
                    View = HasPermission(permNames, mod.Key, "view"),
                    Create = HasPermission(permNames, mod.Key, "create"),
                    Edit = HasPermission(permNames, mod.Key, "edit"),
                    Delete = HasPermission(permNames, mod.Key, "delete")
                };
            }

            var desc = !string.IsNullOrWhiteSpace(r.Description)
                ? r.Description!
                : (SuperAdminDbInitializer.RoleDescriptions.TryGetValue(r.Name, out var fallback) ? fallback : "Standard access role.");

            return new SuperAdminRoleDto
            {
                Id = r.Id,
                Name = r.Name,
                Description = desc,
                IsActive = r.IsActive,
                UserCount = r.UserRoles.Count,
                Permissions = matrix
            };
        }).ToList();

        return Ok(new SuperAdminRolesResponseDto
        {
            Modules = modules,
            Roles = roleDtos
        });
    }

    [HttpPatch("{roleName}/permissions")]
    public async Task<IActionResult> TogglePermission(
        string roleName,
        [FromBody] UpdateRolePermissionToggleDto request,
        CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var moduleKey = request.ModuleKey.Trim().ToLowerInvariant();
        var action = request.Action.Trim().ToLowerInvariant();

        if (!SuperAdminDbInitializer.PermissionModules.Any(m => m.Key.Equals(moduleKey, StringComparison.OrdinalIgnoreCase)))
        {
            return BadRequest(new { message = $"Unknown module key '{request.ModuleKey}'." });
        }

        if (!SuperAdminDbInitializer.PermissionActions.Contains(action))
        {
            return BadRequest(new { message = $"Unknown action '{request.Action}'. Allowed: view, create, edit, delete." });
        }

        var decodedRole = Uri.UnescapeDataString(roleName).Trim();
        var role = await _context.Roles
            .OrderBy(r => r.TenantId != null)
            .FirstOrDefaultAsync(r => r.TenantId == null && r.Name.ToLower() == decodedRole.ToLower(), cancellationToken)
            ?? await _context.Roles.FirstOrDefaultAsync(r => r.Name.ToLower() == decodedRole.ToLower(), cancellationToken);
        if (role == null)
        {
            return NotFound(new { message = $"Role '{decodedRole}' not found." });
        }

        var permName = $"{moduleKey}.{action}";
        var perm = await _context.Permissions.FirstOrDefaultAsync(p => p.Name.ToLower() == permName, cancellationToken);
        if (perm == null)
        {
            perm = new Permission
            {
                Name = permName,
                Module = moduleKey,
                Description = $"{char.ToUpperInvariant(action[0])}{action[1..]} access for {moduleKey}"
            };
            _context.Permissions.Add(perm);
            await _context.SaveChangesAsync(cancellationToken);
        }

        var existing = await _context.RolePermissions
            .FirstOrDefaultAsync(rp => rp.RoleId == role.Id && rp.PermissionId == perm.Id, cancellationToken);

        if (request.Allowed && existing == null)
        {
            _context.RolePermissions.Add(new RolePermission { RoleId = role.Id, PermissionId = perm.Id });
            await _context.SaveChangesAsync(cancellationToken);
        }
        else if (!request.Allowed && existing != null)
        {
            _context.RolePermissions.Remove(existing);
            await _context.SaveChangesAsync(cancellationToken);
        }

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "UPDATE",
            "RolePermission",
            role.Name,
            $"{(request.Allowed ? "Granted" : "Revoked")} '{permName}' on role '{role.Name}'.",
            ip);

        return Ok(new { role = role.Name, moduleKey, action, allowed = request.Allowed });
    }

    [HttpPut("{roleName}/permissions")]
    public async Task<IActionResult> ReplaceRoleMatrix(
        string roleName,
        [FromBody] UpdateRolePermissionsMatrixDto request,
        CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var decodedRole = Uri.UnescapeDataString(roleName).Trim();
        var role = await _context.Roles
            .OrderBy(r => r.TenantId != null)
            .FirstOrDefaultAsync(r => r.TenantId == null && r.Name.ToLower() == decodedRole.ToLower(), cancellationToken)
            ?? await _context.Roles.FirstOrDefaultAsync(r => r.Name.ToLower() == decodedRole.ToLower(), cancellationToken);
        if (role == null)
        {
            return NotFound(new { message = $"Role '{decodedRole}' not found." });
        }

        var modulePermKeys = new HashSet<string>(
            SuperAdminDbInitializer.PermissionModules.SelectMany(m =>
                SuperAdminDbInitializer.PermissionActions.Select(a => $"{m.Key}.{a}")),
            StringComparer.OrdinalIgnoreCase);

        var allModulePerms = await _context.Permissions
            .Where(p => modulePermKeys.Contains(p.Name))
            .ToListAsync(cancellationToken);
        var permByName = allModulePerms.ToDictionary(p => p.Name, p => p, StringComparer.OrdinalIgnoreCase);

        var existingModuleRolePerms = await _context.RolePermissions
            .Include(rp => rp.Permission)
            .Where(rp => rp.RoleId == role.Id && rp.Permission != null && modulePermKeys.Contains(rp.Permission.Name))
            .ToListAsync(cancellationToken);

        _context.RolePermissions.RemoveRange(existingModuleRolePerms);

        foreach (var (modKey, actions) in request.Permissions)
        {
            var flags = new Dictionary<string, bool>
            {
                ["view"] = actions.View,
                ["create"] = actions.Create,
                ["edit"] = actions.Edit,
                ["delete"] = actions.Delete
            };
            foreach (var (act, allowed) in flags)
            {
                if (!allowed) continue;
                var key = $"{modKey.ToLowerInvariant()}.{act}";
                if (permByName.TryGetValue(key, out var perm))
                {
                    _context.RolePermissions.Add(new RolePermission { RoleId = role.Id, PermissionId = perm.Id });
                }
            }
        }

        await _context.SaveChangesAsync(cancellationToken);

        var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
        await _auditService.LogActionAsync(
            actorId,
            actorName,
            "UPDATE",
            "RolePermission",
            role.Name,
            $"Updated module permission matrix for role '{role.Name}'.",
            ip);

        return Ok(new { role = role.Name, updated = true });
    }

    private static bool HasPermission(HashSet<string> permNames, string moduleKey, string action)
    {
        if (permNames.Contains($"{moduleKey}.{action}")) return true;

        // Backwards compatibility with legacy dot-Pascal permissions seeded in DbInitializer
        if (moduleKey == "dashboard" && action == "view" && permNames.Contains("Dashboard.View")) return true;
        if (moduleKey == "reports" && action == "view" && permNames.Contains("Reports.View")) return true;
        if (moduleKey == "masters" && (permNames.Contains("Farmers.Manage") || permNames.Contains("Farms.Manage"))) return true;
        if (moduleKey == "agriculture" && permNames.Contains("Crops.Manage")) return true;
        if (moduleKey == "agriculture" && action == "view" && permNames.Contains("Agriculture.View")) return true;
        if (moduleKey == "finance" && (permNames.Contains("Income.Manage") || permNames.Contains("Expenses.Manage"))) return true;
        if (moduleKey == "finance" && action == "view" && permNames.Contains("Finance.View")) return true;
        if (moduleKey == "inventory" && (permNames.Contains("Inventory.Manage") || permNames.Contains("Purchases.Manage"))) return true;
        if (moduleKey == "sales" && permNames.Contains("Sales.Manage")) return true;
        if (moduleKey == "settings" && (permNames.Contains("Roles.Manage") || permNames.Contains("Company.Manage"))) return true;
        return false;
    }
}

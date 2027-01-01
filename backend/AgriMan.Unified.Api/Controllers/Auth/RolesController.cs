using AgriMan.Api.Data;
using AgriMan.Api.DTOs;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Api.Controllers
{
    [ApiController]
    [Authorize(Policy = "SettingsLookupsRead")]
    [Route("api/[controller]")]
    [Route("api/v1/[controller]")]
    [Produces("application/json")]
    public class RolesController : ControllerBase
    {
        private static readonly HashSet<string> ReservedPrivilegedRoleNames = new(StringComparer.OrdinalIgnoreCase)
        {
            "Super Admin", "SuperAdmin", "Administrator", "Admin"
        };

        private readonly ApplicationDbContext _context;
        private readonly IAuditService _auditService;

        public RolesController(ApplicationDbContext context, IAuditService auditService)
        {
            _context = context;
            _auditService = auditService;
        }

        private bool IsCallerSuperAdmin()
            => User?.IsInRole("Super Admin") == true || User?.IsInRole("SuperAdmin") == true;

        private bool IsCallerPlatformAdmin()
            => IsCallerSuperAdmin() ||
               ((User?.IsInRole("Administrator") == true || User?.IsInRole("Admin") == true) && string.IsNullOrWhiteSpace(GetRawCallerTenantId()));

        private string? GetRawCallerTenantId()
        {
            var tenantId = User?.FindFirst("TenantId")?.Value ?? User?.FindFirst("tenant_id")?.Value;
            return string.IsNullOrWhiteSpace(tenantId) ? null : tenantId.Trim();
        }

        private string? GetCallerTenantId()
            => IsCallerSuperAdmin() ? null : GetRawCallerTenantId();

        private bool CanManageRole(Role role)
        {
            if (IsCallerPlatformAdmin()) return true;
            var callerTenant = GetCallerTenantId();
            if (string.IsNullOrWhiteSpace(callerTenant)) return false;
            if (role.IsSystemRole || string.IsNullOrWhiteSpace(role.TenantId)) return false;
            return string.Equals(role.TenantId, callerTenant, StringComparison.OrdinalIgnoreCase);
        }

        private RoleResponseDto MapRoleResponse(Role r, string? callerTenant, bool isPlatformAdmin)
        {
            var userCount = r.UserRoles == null
                ? 0
                : (isPlatformAdmin || string.IsNullOrWhiteSpace(callerTenant)
                    ? r.UserRoles.Count
                    : r.UserRoles.Count(ur => ur.User != null && string.Equals(ur.User.TenantId, callerTenant, StringComparison.OrdinalIgnoreCase)));

            return new RoleResponseDto
            {
                Id = r.Id,
                Name = r.Name,
                Description = r.Description,
                IsActive = r.IsActive,
                TenantId = r.TenantId,
                IsSystemRole = r.IsSystemRole || string.IsNullOrWhiteSpace(r.TenantId),
                IsEditable = isPlatformAdmin || (!r.IsSystemRole && !string.IsNullOrWhiteSpace(callerTenant) && string.Equals(r.TenantId, callerTenant, StringComparison.OrdinalIgnoreCase)),
                UserCount = userCount,
                CreatedAt = r.CreatedAt,
                Permissions = r.RolePermissions
                    .Where(rp => rp.Permission != null)
                    .Select(rp => rp.Permission.Name)
                    .OrderBy(p => p)
                    .ToList()
            };
        }

        /// <summary>
        /// Get all roles visible to caller (platform admins see all; tenant accounts see system templates + their own custom roles)
        /// </summary>
        [HttpGet]
        [ProducesResponseType(typeof(List<RoleResponseDto>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetRoles([FromQuery] string? tenantId = null)
        {
            var isPlatformAdmin = IsCallerPlatformAdmin();
            var callerTenant = GetCallerTenantId();

            var query = _context.Roles
                .AsNoTracking()
                .Include(r => r.UserRoles).ThenInclude(ur => ur.User)
                .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
                .AsQueryable();

            if (isPlatformAdmin)
            {
                if (!string.IsNullOrWhiteSpace(tenantId))
                {
                    var tid = tenantId.Trim();
                    query = query.Where(r => r.TenantId == null || r.TenantId == tid);
                }
            }
            else if (!string.IsNullOrWhiteSpace(callerTenant))
            {
                query = query.Where(r => r.TenantId == null || r.TenantId == callerTenant);
            }
            else
            {
                // Fail-closed: non-admin without tenant sees only system template roles
                query = query.Where(r => r.TenantId == null);
            }

            var roles = await query.OrderBy(r => r.TenantId != null).ThenBy(r => r.Id).ToListAsync();
            var result = roles.Select(r => MapRoleResponse(r, callerTenant, isPlatformAdmin)).ToList();

            return Ok(result);
        }

        /// <summary>
        /// Get role details by ID including assigned permissions
        /// </summary>
        [HttpGet("{id:int}")]
        [ProducesResponseType(typeof(RoleResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetRoleById(int id)
        {
            var isPlatformAdmin = IsCallerPlatformAdmin();
            var callerTenant = GetCallerTenantId();

            var role = await _context.Roles
                .AsNoTracking()
                .Include(r => r.UserRoles).ThenInclude(ur => ur.User)
                .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
                .FirstOrDefaultAsync(r => r.Id == id);

            if (role == null) return NotFound(new { message = $"Role with ID {id} was not found." });

            if (!isPlatformAdmin && !string.IsNullOrWhiteSpace(role.TenantId) &&
                !string.Equals(role.TenantId, callerTenant, StringComparison.OrdinalIgnoreCase))
            {
                return NotFound(new { message = $"Role with ID {id} was not found." });
            }

            return Ok(MapRoleResponse(role, callerTenant, isPlatformAdmin));
        }

        /// <summary>
        /// Create a new role (tenant callers always create account-scoped custom roles inside their own tenant)
        /// </summary>
        [HttpPost]
        [Authorize(Policy = "SettingsRolesWrite")]
        [ProducesResponseType(typeof(RoleResponseDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> CreateRole([FromBody] CreateRoleDto dto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var isPlatformAdmin = IsCallerPlatformAdmin();
            var callerTenant = GetCallerTenantId();
            var effectiveTenant = isPlatformAdmin
                ? (string.IsNullOrWhiteSpace(dto.TenantId) ? null : dto.TenantId.Trim())
                : callerTenant;

            if (!isPlatformAdmin && string.IsNullOrWhiteSpace(effectiveTenant))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    error = "TENANT_REQUIRED",
                    message = "An account TenantId is required to create custom roles."
                });
            }

            var trimmedName = dto.Name.Trim();
            if (!isPlatformAdmin && ReservedPrivilegedRoleNames.Contains(trimmedName))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    error = "PRIVILEGED_ROLE_NAME_RESERVED",
                    message = $"Role name '{trimmedName}' is reserved for platform administrators."
                });
            }

            var normalizedName = trimmedName.ToLower();
            var duplicateExists = await _context.Roles.AnyAsync(r =>
                r.Name.ToLower() == normalizedName &&
                (effectiveTenant == null ? r.TenantId == null : r.TenantId == effectiveTenant));
            if (duplicateExists)
            {
                return BadRequest(new { message = $"Role '{trimmedName}' already exists in this account." });
            }

            var (permissions, unknownPermissions) = await SettingsControllerHelper.ResolveStrictPermissionsAsync(
                _context, dto.PermissionIds, dto.Permissions);

            if (unknownPermissions.Count > 0)
            {
                return BadRequest(new
                {
                    error = "UNKNOWN_PERMISSIONS",
                    message = $"Unknown permission(s): {string.Join(", ", unknownPermissions)}. Permissions must exist in the system catalog."
                });
            }

            var role = await SettingsControllerHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                var newRole = new Role
                {
                    Name = trimmedName,
                    Description = dto.Description?.Trim(),
                    IsActive = dto.IsActive,
                    TenantId = effectiveTenant,
                    IsSystemRole = isPlatformAdmin && effectiveTenant == null,
                    CreatedAt = DateTime.UtcNow
                };

                _context.Roles.Add(newRole);
                await _context.SaveChangesAsync();

                foreach (var perm in permissions)
                {
                    _context.RolePermissions.Add(new RolePermission { RoleId = newRole.Id, PermissionId = perm.Id });
                }
                if (permissions.Count > 0)
                {
                    await _context.SaveChangesAsync();
                }

                return newRole;
            });

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "CREATE", "Role", role.Id.ToString(), $"Created role '{role.Name}' (scope: {role.TenantId ?? "System"}) with {permissions.Count} permissions.", ip);

            return CreatedAtAction(nameof(GetRoleById), new { id = role.Id }, new RoleResponseDto
            {
                Id = role.Id,
                Name = role.Name,
                Description = role.Description,
                IsActive = role.IsActive,
                TenantId = role.TenantId,
                IsSystemRole = role.IsSystemRole,
                IsEditable = true,
                UserCount = 0,
                CreatedAt = role.CreatedAt,
                Permissions = permissions.Select(p => p.Name).OrderBy(p => p).ToList()
            });
        }

        /// <summary>
        /// Clone a system template role (or own tenant role) into a new editable account-specific role.
        /// </summary>
        [HttpPost("{id:int}/clone")]
        [Authorize(Policy = "SettingsRolesWrite")]
        [ProducesResponseType(typeof(RoleResponseDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CloneRole(int id, [FromBody] CreateRoleDto? dto = null)
        {
            var isPlatformAdmin = IsCallerPlatformAdmin();
            var callerTenant = GetCallerTenantId();
            var effectiveTenant = isPlatformAdmin
                ? (string.IsNullOrWhiteSpace(dto?.TenantId) ? callerTenant : dto!.TenantId!.Trim())
                : callerTenant;

            if (!isPlatformAdmin && string.IsNullOrWhiteSpace(effectiveTenant))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    error = "TENANT_REQUIRED",
                    message = "An account TenantId is required to clone a role."
                });
            }

            var source = await _context.Roles
                .AsNoTracking()
                .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
                .FirstOrDefaultAsync(r => r.Id == id);

            if (source == null || (!isPlatformAdmin && !string.IsNullOrWhiteSpace(source.TenantId) &&
                !string.Equals(source.TenantId, callerTenant, StringComparison.OrdinalIgnoreCase)))
            {
                return NotFound(new { message = $"Role with ID {id} was not found." });
            }

            var targetName = !string.IsNullOrWhiteSpace(dto?.Name)
                ? dto!.Name.Trim()
                : $"{source.Name} (Custom)";

            if (targetName.Length > 50)
            {
                targetName = targetName[..50].Trim();
            }

            if (!isPlatformAdmin && ReservedPrivilegedRoleNames.Contains(targetName))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    error = "PRIVILEGED_ROLE_NAME_RESERVED",
                    message = $"Role name '{targetName}' is reserved for platform administrators."
                });
            }

            var dup = await _context.Roles.AnyAsync(r =>
                r.Name.ToLower() == targetName.ToLower() &&
                (effectiveTenant == null ? r.TenantId == null : r.TenantId == effectiveTenant));
            if (dup)
            {
                return BadRequest(new { message = $"Role '{targetName}' already exists in this account." });
            }

            var sourcePermIds = source.RolePermissions.Select(rp => rp.PermissionId).Distinct().ToList();
            var cloned = await SettingsControllerHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                var newRole = new Role
                {
                    Name = targetName,
                    Description = !string.IsNullOrWhiteSpace(dto?.Description) ? dto!.Description.Trim() : source.Description,
                    IsActive = dto?.IsActive ?? true,
                    TenantId = effectiveTenant,
                    IsSystemRole = false,
                    CreatedAt = DateTime.UtcNow
                };
                _context.Roles.Add(newRole);
                await _context.SaveChangesAsync();

                foreach (var pid in sourcePermIds)
                {
                    _context.RolePermissions.Add(new RolePermission { RoleId = newRole.Id, PermissionId = pid });
                }
                if (sourcePermIds.Count > 0)
                {
                    await _context.SaveChangesAsync();
                }

                return newRole;
            });

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "CLONE", "Role", cloned.Id.ToString(), $"Cloned role '{source.Name}' to account role '{cloned.Name}' ({effectiveTenant}).", ip);

            return CreatedAtAction(nameof(GetRoleById), new { id = cloned.Id }, new RoleResponseDto
            {
                Id = cloned.Id,
                Name = cloned.Name,
                Description = cloned.Description,
                IsActive = cloned.IsActive,
                TenantId = cloned.TenantId,
                IsSystemRole = false,
                IsEditable = true,
                UserCount = 0,
                CreatedAt = cloned.CreatedAt,
                Permissions = source.RolePermissions.Where(rp => rp.Permission != null).Select(rp => rp.Permission.Name).OrderBy(p => p).ToList()
            });
        }

        /// <summary>
        /// Update an existing role's name, description, and optionally its permissions
        /// </summary>
        [HttpPut("{id:int}")]
        [Authorize(Policy = "SettingsRolesWrite")]
        [ProducesResponseType(typeof(RoleResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateRole(int id, [FromBody] UpdateRoleDto dto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var isPlatformAdmin = IsCallerPlatformAdmin();
            var callerTenant = GetCallerTenantId();

            var existing = await _context.Roles.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id);
            if (existing == null) return NotFound(new { message = $"Role with ID {id} was not found." });

            if (!CanManageRole(existing))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    error = string.IsNullOrWhiteSpace(existing.TenantId) ? "GLOBAL_ROLE_READONLY" : "CROSS_TENANT_ROLE_FORBIDDEN",
                    message = string.IsNullOrWhiteSpace(existing.TenantId)
                        ? "System template roles cannot be modified by tenant accounts. Clone this role to create an account-specific copy."
                        : "You do not have permission to modify roles belonging to another account."
                });
            }

            if (!string.IsNullOrWhiteSpace(dto.Name))
            {
                var trimmed = dto.Name.Trim();
                if (!isPlatformAdmin && ReservedPrivilegedRoleNames.Contains(trimmed))
                {
                    return StatusCode(StatusCodes.Status403Forbidden, new
                    {
                        error = "PRIVILEGED_ROLE_NAME_RESERVED",
                        message = $"Role name '{trimmed}' is reserved for platform administrators."
                    });
                }

                var normalized = trimmed.ToLower();
                var dup = await _context.Roles.AnyAsync(r =>
                    r.Id != id &&
                    r.Name.ToLower() == normalized &&
                    (existing.TenantId == null ? r.TenantId == null : r.TenantId == existing.TenantId));
                if (dup)
                {
                    return BadRequest(new { message = $"Another role named '{trimmed}' already exists in this account." });
                }
            }

            List<Permission>? resolvedPerms = null;
            if (dto.PermissionIds != null || dto.Permissions != null)
            {
                var (perms, unknownPermissions) = await SettingsControllerHelper.ResolveStrictPermissionsAsync(
                    _context, dto.PermissionIds, dto.Permissions);
                if (unknownPermissions.Count > 0)
                {
                    return BadRequest(new
                    {
                        error = "UNKNOWN_PERMISSIONS",
                        message = $"Unknown permission(s): {string.Join(", ", unknownPermissions)}. Permissions must exist in the system catalog."
                    });
                }
                resolvedPerms = perms;
            }

            var role = await SettingsControllerHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                var tracked = await _context.Roles
                    .Include(r => r.UserRoles).ThenInclude(ur => ur.User)
                    .Include(r => r.RolePermissions)
                    .FirstAsync(r => r.Id == id);

                if (!string.IsNullOrWhiteSpace(dto.Name)) tracked.Name = dto.Name.Trim();
                if (dto.Description != null) tracked.Description = dto.Description.Trim();
                if (dto.IsActive.HasValue) tracked.IsActive = dto.IsActive.Value;

                if (resolvedPerms != null)
                {
                    _context.RolePermissions.RemoveRange(tracked.RolePermissions.ToList());
                    foreach (var perm in resolvedPerms)
                    {
                        _context.RolePermissions.Add(new RolePermission { RoleId = tracked.Id, PermissionId = perm.Id });
                    }
                }

                await _context.SaveChangesAsync();
                return tracked;
            });

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "UPDATE", "Role", role.Id.ToString(), $"Updated role '{role.Name}'.", ip);

            var updatedPerms = await _context.RolePermissions
                .Where(rp => rp.RoleId == role.Id)
                .Select(rp => rp.Permission.Name)
                .OrderBy(p => p)
                .ToListAsync();

            var userCount = isPlatformAdmin || string.IsNullOrWhiteSpace(callerTenant)
                ? role.UserRoles.Count
                : role.UserRoles.Count(ur => ur.User != null && string.Equals(ur.User.TenantId, callerTenant, StringComparison.OrdinalIgnoreCase));

            return Ok(new RoleResponseDto
            {
                Id = role.Id,
                Name = role.Name,
                Description = role.Description,
                IsActive = role.IsActive,
                TenantId = role.TenantId,
                IsSystemRole = role.IsSystemRole || string.IsNullOrWhiteSpace(role.TenantId),
                IsEditable = true,
                UserCount = userCount,
                CreatedAt = role.CreatedAt,
                Permissions = updatedPerms
            });
        }

        /// <summary>
        /// Delete a role (blocked if users are currently assigned to it or if caller does not own the role)
        /// </summary>
        [HttpDelete("{id:int}")]
        [Authorize(Policy = "SettingsRolesWrite")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteRole(int id)
        {
            var role = await _context.Roles
                .Include(r => r.UserRoles)
                .FirstOrDefaultAsync(r => r.Id == id);

            if (role == null) return NotFound(new { message = $"Role with ID {id} was not found." });

            if (!CanManageRole(role))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    error = string.IsNullOrWhiteSpace(role.TenantId) ? "GLOBAL_ROLE_READONLY" : "CROSS_TENANT_ROLE_FORBIDDEN",
                    message = string.IsNullOrWhiteSpace(role.TenantId)
                        ? "System template roles cannot be deleted by tenant accounts."
                        : "You do not have permission to delete roles belonging to another account."
                });
            }

            if (role.UserRoles.Count > 0)
            {
                return BadRequest(new { message = $"Role '{role.Name}' cannot be deleted while {role.UserRoles.Count} user(s) are assigned to it." });
            }

            var roleName = role.Name;
            _context.Roles.Remove(role);
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "DELETE", "Role", id.ToString(), $"Deleted role '{roleName}'.", ip);

            return Ok(new { success = true, message = $"Role '{roleName}' deleted successfully." });
        }

        /// <summary>
        /// Assign or replace permissions for a role (by PermissionIds or Permission names)
        /// </summary>
        [HttpPut("{id:int}/permissions")]
        [Authorize(Policy = "SettingsRolesWrite")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> AssignRolePermissions(int id, [FromBody] AssignRolePermissionsDto dto)
        {
            var existing = await _context.Roles.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id);
            if (existing == null) return NotFound(new { message = $"Role with ID {id} was not found." });

            if (!CanManageRole(existing))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new
                {
                    error = string.IsNullOrWhiteSpace(existing.TenantId) ? "GLOBAL_ROLE_READONLY" : "CROSS_TENANT_ROLE_FORBIDDEN",
                    message = string.IsNullOrWhiteSpace(existing.TenantId)
                        ? "System template roles cannot be modified by tenant accounts. Clone this role to customize permissions for your account."
                        : "You do not have permission to modify roles belonging to another account."
                });
            }

            var (resolvedPerms, unknownPermissions) = await SettingsControllerHelper.ResolveStrictPermissionsAsync(
                _context, dto?.PermissionIds, dto?.Permissions);

            if (unknownPermissions.Count > 0)
            {
                return BadRequest(new
                {
                    error = "UNKNOWN_PERMISSIONS",
                    message = $"Unknown permission(s): {string.Join(", ", unknownPermissions)}. Permissions must exist in the system catalog."
                });
            }

            var roleName = await SettingsControllerHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                var role = await _context.Roles
                    .Include(r => r.RolePermissions)
                    .FirstAsync(r => r.Id == id);

                _context.RolePermissions.RemoveRange(role.RolePermissions.ToList());
                foreach (var perm in resolvedPerms)
                {
                    _context.RolePermissions.Add(new RolePermission { RoleId = role.Id, PermissionId = perm.Id });
                }

                await _context.SaveChangesAsync();
                return role.Name;
            });

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "ASSIGN_PERMISSIONS", "Role", id.ToString(), $"Assigned {resolvedPerms.Count} permissions to role '{roleName}'.", ip);

            return Ok(new
            {
                success = true,
                roleId = id,
                roleName,
                permissions = resolvedPerms.Select(p => p.Name).OrderBy(p => p).ToList(),
                message = "Permissions updated for role successfully."
            });
        }
    }

    [ApiController]
    [Authorize(Policy = "SettingsLookupsRead")]
    [Route("api/[controller]")]
    [Route("api/v1/[controller]")]
    [Produces("application/json")]
    public class PermissionsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly IAuditService _auditService;

        public PermissionsController(ApplicationDbContext context, IAuditService auditService)
        {
            _context = context;
            _auditService = auditService;
        }

        /// <summary>
        /// Get all system permissions (pass grouped=true to group by module)
        /// </summary>
        [HttpGet]
        [ProducesResponseType(StatusCodes.Status200OK)]
        public async Task<IActionResult> GetPermissions([FromQuery] bool grouped = false)
        {
            var perms = await _context.Permissions
                .AsNoTracking()
                .OrderBy(p => p.Module)
                .ThenBy(p => p.Name)
                .Select(p => new PermissionResponseDto
                {
                    Id = p.Id,
                    Name = p.Name,
                    Description = p.Description,
                    Module = p.Module
                })
                .ToListAsync();

            if (grouped)
            {
                var byModule = perms
                    .GroupBy(p => p.Module)
                    .Select(g => new
                    {
                        module = g.Key,
                        permissions = g.ToList()
                    })
                    .ToList();
                return Ok(byModule);
            }

            return Ok(perms);
        }

        /// <summary>
        /// Create a new custom permission (Platform Super Admin only)
        /// </summary>
        [HttpPost]
        [Authorize(Policy = "SuperAdminOnly")]
        [ProducesResponseType(typeof(PermissionResponseDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> CreatePermission([FromBody] CreatePermissionDto dto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var normalized = dto.Name.Trim().ToLower();
            if (await _context.Permissions.AnyAsync(p => p.Name.ToLower() == normalized))
            {
                return BadRequest(new { message = $"Permission '{dto.Name}' already exists." });
            }

            var perm = new Permission
            {
                Name = dto.Name.Trim(),
                Description = dto.Description?.Trim(),
                Module = dto.Module.Trim()
            };

            _context.Permissions.Add(perm);
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "CREATE", "Permission", perm.Id.ToString(), $"Created permission '{perm.Name}' in module '{perm.Module}'.", ip);

            return StatusCode(StatusCodes.Status201Created, new PermissionResponseDto
            {
                Id = perm.Id,
                Name = perm.Name,
                Description = perm.Description,
                Module = perm.Module
            });
        }
    }
}

using System.Security.Claims;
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
    [Authorize(Policy = "SettingsUsersRead")]
    [Route("api/[controller]")]
    [Route("api/v1/[controller]")]
    [Produces("application/json")]
    public class UsersController : ControllerBase
    {
        private static readonly HashSet<string> PrivilegedRoleNames = new(StringComparer.OrdinalIgnoreCase)
        {
            "Super Admin", "SuperAdmin", "Administrator", "Admin"
        };

        private static readonly HashSet<string> PrivilegedPermissionNames = new(StringComparer.OrdinalIgnoreCase)
        {
            "Roles.Manage", "Users.Delete", "Settings.Delete"
        };

        private readonly ApplicationDbContext _context;
        private readonly IPasswordHasher _passwordHasher;
        private readonly IAuditService _auditService;
        private readonly ILogger<UsersController> _logger;

        public UsersController(
            ApplicationDbContext context,
            IPasswordHasher passwordHasher,
            IAuditService auditService,
            ILogger<UsersController> logger)
        {
            _context = context;
            _passwordHasher = passwordHasher;
            _auditService = auditService;
            _logger = logger;
        }

        private bool IsCallerSuperAdmin()
            => User?.IsInRole("Super Admin") == true || User?.IsInRole("SuperAdmin") == true;

        private bool IsCallerAdmin()
            => IsCallerSuperAdmin() || User?.IsInRole("Administrator") == true || User?.IsInRole("Admin") == true;

        private int? GetCallerUserId()
            => int.TryParse(User?.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

        private string? GetCallerTenantId()
        {
            if (IsCallerSuperAdmin()) return null;
            var tenantId = User?.FindFirst("TenantId")?.Value ?? User?.FindFirst("tenant_id")?.Value;
            return string.IsNullOrWhiteSpace(tenantId) ? null : tenantId.Trim();
        }

        private IQueryable<User> ScopedUsers()
        {
            var tenantId = GetCallerTenantId();
            var q = _context.Users.AsQueryable();
            return string.IsNullOrWhiteSpace(tenantId) ? q : q.Where(u => u.TenantId == tenantId);
        }

        private bool CanAssignPrivileged(IEnumerable<Role>? roles, IEnumerable<Permission>? permissions)
        {
            if (roles != null && roles.Any(r => r.Name.Equals("Super Admin", StringComparison.OrdinalIgnoreCase) || r.Name.Equals("SuperAdmin", StringComparison.OrdinalIgnoreCase)) && !IsCallerSuperAdmin())
                return false;
            if (IsCallerAdmin()) return true;
            if (roles != null && roles.Any(r => PrivilegedRoleNames.Contains(r.Name)))
                return false;
            if (permissions != null && permissions.Any(p => PrivilegedPermissionNames.Contains(p.Name)))
                return false;
            return true;
        }

        private async Task<bool> IsLastActiveAdminAsync(int userId)
        {
            var targetIsAdmin = await _context.UserRoles
                .AnyAsync(ur => ur.UserId == userId && ur.Role != null &&
                    (ur.Role.Name == "Administrator" || ur.Role.Name == "Admin" || ur.Role.Name == "Super Admin"));
            if (!targetIsAdmin) return false;

            var otherActiveAdmins = await ScopedUsers()
                .Where(u => u.Id != userId && u.IsActive && !u.IsDeleted &&
                    u.UserRoles.Any(ur => ur.Role != null &&
                        (ur.Role.Name == "Administrator" || ur.Role.Name == "Admin" || ur.Role.Name == "Super Admin")))
                .CountAsync();
            return otherActiveAdmins == 0;
        }

        /// <summary>
        /// Get user statistics summary (Total, Active, Inactive)
        /// </summary>
        [HttpGet("stats")]
        [ProducesResponseType(typeof(UserStatsDto), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetUserStats()
        {
            var scoped = ScopedUsers().AsNoTracking();
            var totalUsers = await scoped.CountAsync();
            var activeUsers = await scoped.CountAsync(u => u.IsActive);
            var inactiveUsers = await scoped.CountAsync(u => !u.IsActive);

            return Ok(new UserStatsDto
            {
                TotalUsers = totalUsers,
                ActiveUsers = activeUsers,
                InactiveUsers = inactiveUsers
            });
        }

        /// <summary>
        /// Get Users list with search, role/status filter, pagination, and summary statistics
        /// </summary>
        [HttpGet]
        [ProducesResponseType(typeof(UserListResponseDto), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetUsers(
            [FromQuery] string? search = null,
            [FromQuery] string? role = null,
            [FromQuery] string? status = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 10)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);

            var allUsersQuery = ScopedUsers().AsNoTracking();
            var totalUsers = await allUsersQuery.CountAsync();
            var activeUsers = await allUsersQuery.CountAsync(u => u.IsActive);
            var inactiveUsers = await allUsersQuery.CountAsync(u => !u.IsActive);

            var query = ScopedUsers()
                .AsNoTracking()
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(u =>
                    u.Name.ToLower().Contains(s) ||
                    u.Email.ToLower().Contains(s) ||
                    (u.MobileNumber != null && u.MobileNumber.Contains(s)) ||
                    u.UserCode.ToLower().Contains(s) ||
                    u.UserRoles.Any(ur => ur.Role.Name.ToLower().Contains(s))
                );
            }

            if (!string.IsNullOrWhiteSpace(role) && role.ToLower() != "all" && role.ToLower() != "all roles")
            {
                query = query.Where(u => u.UserRoles.Any(ur => ur.Role.Name.ToLower() == role.ToLower()));
            }

            if (!string.IsNullOrWhiteSpace(status) && status.ToLower() != "all" && status.ToLower() != "all statuses")
            {
                if (status.Equals("active", StringComparison.OrdinalIgnoreCase))
                {
                    query = query.Where(u => u.IsActive);
                }
                else if (status.Equals("inactive", StringComparison.OrdinalIgnoreCase))
                {
                    query = query.Where(u => !u.IsActive);
                }
            }

            var totalCount = await query.CountAsync();

            var pagedUsers = await query
                .OrderBy(u => u.UserCode)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            var users = pagedUsers.Select(MapToUserListItem).ToList();

            return Ok(new UserListResponseDto
            {
                Stats = new UserStatsDto
                {
                    TotalUsers = totalUsers,
                    ActiveUsers = activeUsers,
                    InactiveUsers = inactiveUsers
                },
                Users = users,
                TotalCount = totalCount,
                Page = page,
                PageSize = pageSize
            });
        }

        /// <summary>
        /// Get user details by ID (including roles and permissions)
        /// </summary>
        [HttpGet("{id:int}")]
        [ProducesResponseType(typeof(UserListItemDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetUserById(int id)
        {
            var user = await ScopedUsers()
                .AsNoTracking()
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions)
                    .ThenInclude(up => up.Permission)
                .FirstOrDefaultAsync(u => u.Id == id);

            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            return Ok(MapToUserListItem(user));
        }

        /// <summary>
        /// Create a new user (supports RoleId or Role/Roles names and direct Permissions)
        /// </summary>
        [HttpPost]
        [Authorize(Policy = "SettingsUsersCreate")]
        [ProducesResponseType(typeof(UserListItemDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> CreateUser([FromBody] CreateUserDto dto)
        {
            if (dto == null) return BadRequest(new { message = "User data is required." });
            if (string.IsNullOrWhiteSpace(dto.Name)) return BadRequest(new { message = "Name is required." });
            if (string.IsNullOrWhiteSpace(dto.Email)) return BadRequest(new { message = "Email is required." });
            if (string.IsNullOrWhiteSpace(dto.Password) || dto.Password.Length < 8)
            {
                return BadRequest(new { message = "Password is required and must be at least 8 characters long." });
            }

            var cleanEmail = dto.Email.Trim().ToLower();
            if (await _context.Users.IgnoreQueryFilters().AnyAsync(u => u.Email.ToLower() == cleanEmail))
            {
                return BadRequest(new { message = $"Email '{dto.Email}' is already registered." });
            }

            var rolesRequested = (dto.RoleId.HasValue && dto.RoleId.Value > 0) ||
                                 !string.IsNullOrWhiteSpace(dto.Role) ||
                                 (dto.Roles != null && dto.Roles.Count > 0);
            var (resolvedRoles, unknownRoles) = await ResolveRolesAsync(dto.RoleId, dto.Role, dto.Roles);
            if (dto.RoleId.HasValue && dto.RoleId.Value <= 0 && !rolesRequested)
            {
                return BadRequest(new { error = "INVALID_ROLES", message = "A valid positive RoleId is required." });
            }
            if (rolesRequested && (unknownRoles.Count > 0 || resolvedRoles.Count == 0))
            {
                var detail = unknownRoles.Count > 0 ? string.Join(", ", unknownRoles) : "requested role";
                return BadRequest(new { error = "INVALID_ROLES", message = $"Invalid role(s): {detail}." });
            }
            if (!rolesRequested)
            {
                var defaultRole = await _context.Roles.AsNoTracking()
                    .FirstOrDefaultAsync(r => r.Name == "Viewer")
                    ?? await _context.Roles.AsNoTracking().FirstOrDefaultAsync(r => r.Name == "Field Staff");
                if (defaultRole != null) resolvedRoles.Add(defaultRole);
            }

            var (resolvedPermissions, unknownPermissions) = await SettingsControllerHelper.ResolveStrictPermissionsAsync(
                _context, null, dto.Permissions);
            if (unknownPermissions.Count > 0)
            {
                return BadRequest(new
                {
                    error = "UNKNOWN_PERMISSIONS",
                    message = $"Unknown permission(s): {string.Join(", ", unknownPermissions)}. Permissions must exist in the system catalog."
                });
            }

            if (!CanAssignPrivileged(resolvedRoles, resolvedPermissions))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { error = "PRIVILEGE_ESCALATION_BLOCKED", message = "You do not have permission to assign administrative roles or privileged permissions." });
            }

            var callerTenant = GetCallerTenantId();
            var effectiveTenant = IsCallerSuperAdmin() ? dto.TenantId?.Trim() : callerTenant;
            var userCode = await GenerateUniqueUserCodeAsync();

            var user = await SettingsControllerHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                var newUser = new User
                {
                    UserCode = userCode,
                    Name = dto.Name.Trim(),
                    Email = dto.Email.Trim(),
                    MobileNumber = string.IsNullOrWhiteSpace(dto.MobileNumber) ? null : dto.MobileNumber.Trim(),
                    PasswordHash = _passwordHasher.HashPassword(dto.Password),
                    IsActive = dto.IsActive ?? true,
                    TenantId = string.IsNullOrWhiteSpace(effectiveTenant) ? null : effectiveTenant,
                    CompanyId = IsCallerSuperAdmin() ? dto.CompanyId : null,
                    FarmerId = dto.FarmerId,
                    AccountType = string.IsNullOrWhiteSpace(dto.AccountType) ? "Individual" : dto.AccountType.Trim(),
                    AltContact = string.IsNullOrWhiteSpace(dto.AltContact) ? null : dto.AltContact.Trim(),
                    IsPrimaryOwner = IsCallerSuperAdmin() && (dto.IsPrimaryOwner ?? false),
                    CreatedAt = DateTime.UtcNow
                };

                _context.Users.Add(newUser);
                await _context.SaveChangesAsync();

                foreach (var role in resolvedRoles)
                {
                    _context.UserRoles.Add(new UserRole { UserId = newUser.Id, RoleId = role.Id });
                }

                foreach (var perm in resolvedPermissions)
                {
                    _context.UserPermissions.Add(new UserPermission { UserId = newUser.Id, PermissionId = perm.Id });
                }

                await _context.SaveChangesAsync();
                return newUser;
            });

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "CREATE", "User", user.Id.ToString(), $"Created user {user.Name} ({user.Email}, {user.UserCode}).", ip);

            var created = await _context.Users
                .AsNoTracking()
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
                .FirstAsync(u => u.Id == user.Id);

            return CreatedAtAction(nameof(GetUserById), new { id = user.Id }, MapToUserListItem(created));
        }

        /// <summary>
        /// Update an existing user (supports RoleId, Role/Roles names, IsActive, and Permissions)
        /// </summary>
        [HttpPut("{id:int}")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(typeof(UserListItemDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> UpdateUser(int id, [FromBody] UpdateUserDto dto)
        {
            if (dto == null) return BadRequest(new { message = "Update data is required." });

            var exists = await ScopedUsers().AsNoTracking().AnyAsync(u => u.Id == id);
            if (!exists) return NotFound(new { message = $"User with ID {id} not found." });

            if (!string.IsNullOrWhiteSpace(dto.Email))
            {
                var cleanEmail = dto.Email.Trim().ToLower();
                var emailInUse = await _context.Users.IgnoreQueryFilters().AnyAsync(u => u.Id != id && u.Email.ToLower() == cleanEmail);
                if (emailInUse)
                {
                    return BadRequest(new { message = $"Email '{dto.Email}' is already in use by another user." });
                }
            }

            List<Role>? resolvedRoles = null;
            var roleUpdateRequested = dto.RoleId.HasValue || !string.IsNullOrWhiteSpace(dto.Role) || dto.Roles != null;
            if (roleUpdateRequested)
            {
                var (rolesMatched, unknownRoles) = await ResolveRolesAsync(dto.RoleId, dto.Role, dto.Roles);
                if (unknownRoles.Count > 0 || rolesMatched.Count == 0)
                {
                    var detail = unknownRoles.Count > 0 ? string.Join(", ", unknownRoles) : "no valid roles matched";
                    return BadRequest(new { error = "INVALID_ROLES", message = $"Invalid role selection: {detail}." });
                }
                resolvedRoles = rolesMatched;
            }

            List<Permission>? resolvedPerms = null;
            if (dto.Permissions != null)
            {
                var (permsMatched, unknownPermissions) = await SettingsControllerHelper.ResolveStrictPermissionsAsync(
                    _context, null, dto.Permissions);
                if (unknownPermissions.Count > 0)
                {
                    return BadRequest(new
                    {
                        error = "UNKNOWN_PERMISSIONS",
                        message = $"Unknown permission(s): {string.Join(", ", unknownPermissions)}. Permissions must exist in the system catalog."
                    });
                }
                resolvedPerms = permsMatched;
            }

            if (!CanAssignPrivileged(resolvedRoles, resolvedPerms))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { error = "PRIVILEGE_ESCALATION_BLOCKED", message = "You do not have permission to assign administrative roles or privileged permissions." });
            }

            if (dto.IsActive.HasValue && !dto.IsActive.Value)
            {
                if (GetCallerUserId() == id)
                    return BadRequest(new { message = "You cannot deactivate your own account." });
                if (await IsLastActiveAdminAsync(id))
                    return BadRequest(new { message = "Cannot deactivate the last active Administrator account." });
            }

            var updatedUser = await SettingsControllerHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                var user = await ScopedUsers()
                    .Include(u => u.UserRoles)
                    .Include(u => u.UserPermissions)
                    .FirstAsync(u => u.Id == id);

                if (!string.IsNullOrWhiteSpace(dto.Name)) user.Name = dto.Name.Trim();
                if (!string.IsNullOrWhiteSpace(dto.Email)) user.Email = dto.Email.Trim();
                if (dto.MobileNumber != null) user.MobileNumber = string.IsNullOrWhiteSpace(dto.MobileNumber) ? null : dto.MobileNumber.Trim();
                if (dto.IsActive.HasValue) user.IsActive = dto.IsActive.Value;
                if (dto.FarmerId.HasValue) user.FarmerId = dto.FarmerId.Value > 0 ? dto.FarmerId.Value : null;
                if (dto.AltContact != null) user.AltContact = string.IsNullOrWhiteSpace(dto.AltContact) ? null : dto.AltContact.Trim();
                if (!string.IsNullOrWhiteSpace(dto.AccountType)) user.AccountType = dto.AccountType.Trim();
                if (IsCallerSuperAdmin())
                {
                    if (dto.TenantId != null) user.TenantId = string.IsNullOrWhiteSpace(dto.TenantId) ? null : dto.TenantId.Trim();
                    if (dto.CompanyId.HasValue) user.CompanyId = dto.CompanyId.Value > 0 ? dto.CompanyId.Value : null;
                    if (dto.IsPrimaryOwner.HasValue) user.IsPrimaryOwner = dto.IsPrimaryOwner.Value;
                }
                user.UpdatedAt = DateTime.UtcNow;

                if (resolvedRoles != null)
                {
                    _context.UserRoles.RemoveRange(user.UserRoles.ToList());
                    foreach (var role in resolvedRoles)
                    {
                        _context.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = role.Id });
                    }
                }

                if (resolvedPerms != null)
                {
                    _context.UserPermissions.RemoveRange(user.UserPermissions.ToList());
                    foreach (var perm in resolvedPerms)
                    {
                        _context.UserPermissions.Add(new UserPermission { UserId = user.Id, PermissionId = perm.Id });
                    }
                }

                await _context.SaveChangesAsync();
                return user;
            });

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "UPDATE", "User", updatedUser.Id.ToString(), $"Updated user {updatedUser.Name} ({updatedUser.Email}).", ip);

            var updated = await _context.Users
                .AsNoTracking()
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
                .FirstAsync(u => u.Id == updatedUser.Id);

            return Ok(MapToUserListItem(updated));
        }

        /// <summary>
        /// Activate or deactivate a user account
        /// </summary>
        [HttpPatch("{id:int}/status")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateUserStatus(int id, [FromBody] UpdateUserStatusDto dto)
        {
            var user = await ScopedUsers().FirstOrDefaultAsync(u => u.Id == id);
            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            if (!dto.IsActive)
            {
                if (GetCallerUserId() == id)
                    return BadRequest(new { message = "You cannot deactivate your own account." });
                if (await IsLastActiveAdminAsync(id))
                    return BadRequest(new { message = "Cannot deactivate the last active Administrator account." });
            }

            user.IsActive = dto.IsActive;
            user.UpdatedAt = DateTime.UtcNow;

            if (!dto.IsActive)
            {
                var activeTokens = await _context.RefreshTokens
                    .Where(rt => rt.UserId == id && !rt.IsRevoked)
                    .ToListAsync();
                foreach (var rt in activeTokens)
                {
                    rt.IsRevoked = true;
                    rt.RevokedAt = DateTime.UtcNow;
                }
            }

            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            var action = dto.IsActive ? "ACTIVATE" : "DEACTIVATE";
            await _auditService.LogActionAsync(actorId, actorName, action, "User", user.Id.ToString(), $"{action} user {user.Name} ({user.Email}).", ip);

            return Ok(new
            {
                success = true,
                id = user.Id,
                isActive = user.IsActive,
                status = user.IsActive ? "Active" : "Inactive",
                message = $"User {user.Name} has been {(user.IsActive ? "activated" : "deactivated")}."
            });
        }

        /// <summary>
        /// Delete user (soft delete with email/code release for safe reuse)
        /// </summary>
        [HttpDelete("{id:int}")]
        [Authorize(Policy = "SettingsUsersDelete")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteUser(int id)
        {
            var user = await ScopedUsers().FirstOrDefaultAsync(u => u.Id == id);
            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            if (GetCallerUserId() == id)
                return BadRequest(new { message = "You cannot delete your own account." });
            if (await IsLastActiveAdminAsync(id))
                return BadRequest(new { message = "Cannot delete the last active Administrator account." });

            var originalEmail = user.Email;
            user.IsDeleted = true;
            user.IsActive = false;
            // Release unique Email/UserCode slots so soft-deleted emails can be safely re-registered
            var suffix = $".del{user.Id}";
            if (!user.Email.EndsWith(suffix, StringComparison.OrdinalIgnoreCase))
            {
                user.Email = user.Email.Length + suffix.Length <= 150
                    ? user.Email + suffix
                    : user.Email[..(150 - suffix.Length)] + suffix;
            }
            if (!user.UserCode.EndsWith(suffix, StringComparison.OrdinalIgnoreCase))
            {
                user.UserCode = user.UserCode.Length + suffix.Length <= 20
                    ? user.UserCode + suffix
                    : $"DEL-{user.Id}";
            }
            user.UpdatedAt = DateTime.UtcNow;

            var activeTokens = await _context.RefreshTokens
                .Where(rt => rt.UserId == id && !rt.IsRevoked)
                .ToListAsync();
            foreach (var rt in activeTokens)
            {
                rt.IsRevoked = true;
                rt.RevokedAt = DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "DELETE", "User", user.Id.ToString(), $"Soft-deleted user {user.Name} ({originalEmail}).", ip);

            return Ok(new { success = true, message = $"User {user.Name} deleted successfully." });
        }

        /// <summary>
        /// Get roles and direct/effective permissions assigned to a user
        /// </summary>
        [HttpGet("{id:int}/permissions")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetUserPermissions(int id)
        {
            var user = await _context.Users
                .AsNoTracking()
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions)
                    .ThenInclude(up => up.Permission)
                .FirstOrDefaultAsync(u => u.Id == id);

            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            var directPermissions = user.UserPermissions.Select(up => up.Permission.Name).Distinct().OrderBy(p => p).ToList();
            var rolePermissions = user.UserRoles
                .SelectMany(ur => ur.Role.RolePermissions)
                .Select(rp => rp.Permission.Name)
                .Distinct()
                .OrderBy(p => p)
                .ToList();
            var effectivePermissions = directPermissions.Concat(rolePermissions).Distinct().OrderBy(p => p).ToList();

            return Ok(new
            {
                userId = user.Id,
                directPermissions,
                rolePermissions,
                effectivePermissions,
                permissions = effectivePermissions
            });
        }

        /// <summary>
        /// Save / replace direct access permissions for a user (by PermissionIds or Permission names)
        /// </summary>
        [HttpPut("{id:int}/permissions")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateUserPermissions(int id, [FromBody] AssignUserPermissionsDto dto)
        {
            var user = await ScopedUsers()
                .Include(u => u.UserPermissions)
                .FirstOrDefaultAsync(u => u.Id == id);

            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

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

            if (!CanAssignPrivileged(null, resolvedPerms))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { error = "PRIVILEGE_ESCALATION_BLOCKED", message = "You do not have permission to assign privileged permissions." });
            }

            _context.UserPermissions.RemoveRange(user.UserPermissions.ToList());
            foreach (var perm in resolvedPerms)
            {
                _context.UserPermissions.Add(new UserPermission { UserId = user.Id, PermissionId = perm.Id });
            }

            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "ASSIGN_PERMISSIONS", "User", user.Id.ToString(), $"Assigned {resolvedPerms.Count} direct permissions to {user.Email}.", ip);

            return Ok(new
            {
                success = true,
                userId = user.Id,
                permissions = resolvedPerms.Select(p => p.Name).ToList(),
                message = "User permissions updated successfully."
            });
        }

        /// <summary>
        /// Assign roles to a user (by RoleIds or Role names)
        /// </summary>
        [HttpPut("{id:int}/roles")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> AssignUserRoles(int id, [FromBody] AssignUserRolesDto dto)
        {
            var user = await ScopedUsers()
                .Include(u => u.UserRoles)
                .FirstOrDefaultAsync(u => u.Id == id);

            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            var allRoles = await _context.Roles.AsNoTracking().ToListAsync();
            var roles = new List<Role>();
            var unknown = new List<string>();

            if (dto?.RoleIds != null && dto.RoleIds.Count > 0)
            {
                foreach (var rid in dto.RoleIds.Distinct())
                {
                    var found = allRoles.FirstOrDefault(r => r.Id == rid);
                    if (found != null) roles.Add(found);
                    else unknown.Add($"Id:{rid}");
                }
            }
            if (dto?.Roles != null && dto.Roles.Count > 0)
            {
                foreach (var name in dto.Roles.Where(n => !string.IsNullOrWhiteSpace(n)).Select(n => n.Trim()).Distinct(StringComparer.OrdinalIgnoreCase))
                {
                    var found = allRoles.FirstOrDefault(r => r.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
                    if (found != null) roles.Add(found);
                    else unknown.Add(name);
                }
            }

            if (unknown.Count > 0)
            {
                return BadRequest(new { error = "INVALID_ROLES", message = $"Invalid role(s): {string.Join(", ", unknown)}." });
            }

            roles = roles.GroupBy(r => r.Id).Select(g => g.First()).ToList();
            if (roles.Count == 0)
            {
                return BadRequest(new { error = "INVALID_ROLES", message = "At least one valid role ID or role name is required." });
            }

            if (!CanAssignPrivileged(roles, null))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { error = "PRIVILEGE_ESCALATION_BLOCKED", message = "You do not have permission to assign administrative roles." });
            }

            _context.UserRoles.RemoveRange(user.UserRoles.ToList());
            foreach (var role in roles)
            {
                _context.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = role.Id });
            }

            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "ASSIGN_ROLES", "User", user.Id.ToString(), $"Assigned roles [{string.Join(", ", roles.Select(r => r.Name))}] to {user.Email}.", ip);

            return Ok(new
            {
                success = true,
                userId = user.Id,
                roles = roles.Select(r => r.Name).ToList(),
                message = "User roles updated successfully."
            });
        }

        /// <summary>
        /// View login history for a specific user
        /// </summary>
        [HttpGet("{id:int}/login-history")]
        [ProducesResponseType(typeof(PaginatedResultDto<LoginHistoryResponseDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetUserLoginHistory(int id, [FromQuery] int page = 1, [FromQuery] int pageSize = 15)
        {
            if (!await _context.Users.AnyAsync(u => u.Id == id))
            {
                return NotFound(new { message = $"User with ID {id} not found." });
            }

            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);

            var query = _context.LoginHistories
                .AsNoTracking()
                .Where(l => l.UserId == id);

            var totalCount = await query.CountAsync();
            var items = await query
                .OrderByDescending(l => l.LoginAt)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(l => new LoginHistoryResponseDto
                {
                    Id = l.Id,
                    UserId = l.UserId,
                    Email = l.Email,
                    Identifier = l.Identifier,
                    LoginAt = l.LoginAt,
                    Status = l.Status,
                    IpAddress = l.IpAddress,
                    UserAgent = l.UserAgent,
                    RememberMe = l.RememberMe,
                    FailureReason = l.FailureReason
                })
                .ToListAsync();

            return Ok(new PaginatedResultDto<LoginHistoryResponseDto>
            {
                Items = items,
                TotalCount = totalCount,
                Page = page,
                PageSize = pageSize
            });
        }

        /// <summary>
        /// Upload or update a user's profile photo (accepts multipart/form-data file or JSON base64 data URI)
        /// </summary>
        [HttpPost("{id:int}/photo")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UploadUserPhoto(int id)
        {
            const int MaxPhotoBytes = 5 * 1024 * 1024;
            var user = await _context.Users.FindAsync(id);
            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            string? photoData = null;

            if (Request.HasFormContentType && Request.Form.Files.Count > 0)
            {
                var file = Request.Form.Files[0];
                if (file.Length == 0 || file.Length > MaxPhotoBytes)
                {
                    return BadRequest(new { message = "Photo file must be non-empty and under 5 MB." });
                }

                using var ms = new MemoryStream();
                await file.CopyToAsync(ms);
                var bytes = ms.ToArray();
                if (!TryValidateImageBytes(bytes, file.ContentType, out var normalizedMime, out var validationError))
                {
                    return BadRequest(new { message = validationError });
                }
                photoData = $"data:{normalizedMime};base64,{Convert.ToBase64String(bytes)}";
            }
            else
            {
                UploadUserPhotoDto? body = null;
                try
                {
                    body = await Request.ReadFromJsonAsync<UploadUserPhotoDto>();
                }
                catch
                {
                    return BadRequest(new { message = "Invalid JSON photo payload." });
                }

                var rawPhoto = !string.IsNullOrWhiteSpace(body?.ProfilePhoto)
                    ? body.ProfilePhoto
                    : (!string.IsNullOrWhiteSpace(body?.Base64Image) ? body.Base64Image : body?.Photo);
                if (string.IsNullOrWhiteSpace(rawPhoto))
                {
                    return BadRequest(new { message = "Please upload an image file or provide a base64 profilePhoto value." });
                }

                if (!TryValidateBase64Photo(rawPhoto.Trim(), MaxPhotoBytes, out var normalizedPhotoData, out var validationError))
                {
                    return BadRequest(new { message = validationError });
                }
                photoData = normalizedPhotoData;
            }

            user.ProfilePhoto = photoData;
            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "UPDATE_PHOTO", "User", user.Id.ToString(), $"Updated profile photo for {user.Email}.", ip);

            return Ok(new { success = true, id = user.Id, profilePhoto = user.ProfilePhoto, message = "Profile photo updated successfully." });
        }

        /// <summary>
        /// Remove a user's profile photo
        /// </summary>
        [HttpDelete("{id:int}/photo")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteUserPhoto(int id)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            user.ProfilePhoto = null;
            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "DELETE_PHOTO", "User", user.Id.ToString(), $"Removed profile photo for {user.Email}.", ip);

            return Ok(new { success = true, message = "Profile photo removed successfully." });
        }

        private static UserListItemDto MapToUserListItem(User u)
        {
            var roles = u.UserRoles
                .Where(ur => ur.Role != null)
                .Select(ur => ur.Role.Name)
                .Distinct()
                .ToList();

            var directPerms = u.UserPermissions
                .Where(up => up.Permission != null)
                .Select(up => up.Permission.Name)
                .Distinct()
                .OrderBy(p => p)
                .ToList();

            var rolePerms = u.UserRoles
                .Where(ur => ur.Role?.RolePermissions != null)
                .SelectMany(ur => ur.Role.RolePermissions)
                .Where(rp => rp.Permission != null)
                .Select(rp => rp.Permission.Name)
                .Distinct()
                .OrderBy(p => p)
                .ToList();

            var effectivePermissions = directPerms.Concat(rolePerms).Distinct().OrderBy(p => p).ToList();

            return new UserListItemDto
            {
                Id = u.Id,
                UserCode = u.UserCode,
                Name = u.Name,
                Email = u.Email,
                MobileNumber = u.MobileNumber,
                Role = roles.FirstOrDefault() ?? "User",
                Roles = roles,
                Permissions = directPerms,
                DirectPermissions = directPerms,
                RolePermissions = rolePerms,
                EffectivePermissions = effectivePermissions,
                IsActive = u.IsActive,
                Status = u.IsActive ? "Active" : "Inactive",
                LastLoginAt = u.LastLoginAt,
                LastLogin = u.LastLoginAt.HasValue
                    ? (u.LastLoginAt.Value.Date == DateTime.UtcNow.Date
                        ? $"Today, {u.LastLoginAt.Value:hh:mm tt}"
                        : u.LastLoginAt.Value.ToString("MMM dd, yyyy"))
                    : "Never",
                ProfilePhoto = u.ProfilePhoto,
                TenantId = u.TenantId,
                CompanyId = u.CompanyId,
                FarmerId = u.FarmerId,
                AccountType = u.AccountType,
                AltContact = u.AltContact,
                IsPrimaryOwner = u.IsPrimaryOwner
            };
        }

        private async Task<(List<Role> Roles, List<string> Unknown)> ResolveRolesAsync(int? roleId, string? roleName, List<string>? roleNames)
        {
            var allRoles = await _context.Roles.AsNoTracking().ToListAsync();
            var resolved = new List<Role>();
            var unknown = new List<string>();

            if (roleId.HasValue)
            {
                if (roleId.Value <= 0)
                {
                    unknown.Add($"Id:{roleId.Value}");
                }
                else
                {
                    var byId = allRoles.FirstOrDefault(r => r.Id == roleId.Value);
                    if (byId != null) resolved.Add(byId);
                    else unknown.Add($"Id:{roleId.Value}");
                }
            }

            var requestedNames = new List<string>();
            if (!string.IsNullOrWhiteSpace(roleName)) requestedNames.Add(roleName.Trim());
            if (roleNames != null)
            {
                requestedNames.AddRange(roleNames.Where(r => !string.IsNullOrWhiteSpace(r)).Select(r => r.Trim()));
            }

            foreach (var name in requestedNames.Distinct(StringComparer.OrdinalIgnoreCase))
            {
                var matched = allRoles.FirstOrDefault(r => r.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
                if (matched != null) resolved.Add(matched);
                else unknown.Add(name);
            }

            return (resolved.GroupBy(r => r.Id).Select(g => g.First()).ToList(), unknown);
        }

        private static bool TryValidateBase64Photo(string rawPhoto, int maxBytes, out string normalizedDataUri, out string error)
        {
            normalizedDataUri = string.Empty;
            error = string.Empty;

            string? declaredMime = null;
            var base64Payload = rawPhoto;

            if (rawPhoto.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
            {
                var commaIndex = rawPhoto.IndexOf(',');
                if (commaIndex <= 5)
                {
                    error = "Invalid image data URI format.";
                    return false;
                }
                var header = rawPhoto.Substring(5, commaIndex - 5);
                if (!header.EndsWith(";base64", StringComparison.OrdinalIgnoreCase))
                {
                    error = "Profile photo data URI must be base64 encoded.";
                    return false;
                }
                declaredMime = header.Substring(0, header.Length - ";base64".Length).Trim();
                base64Payload = rawPhoto.Substring(commaIndex + 1).Trim();
            }

            // Fast upper-bound length check before allocating decode buffer
            if (base64Payload.Length == 0 || (base64Payload.Length * 3L) / 4L > maxBytes + 4)
            {
                error = "Photo payload must be non-empty and under 5 MB.";
                return false;
            }

            byte[] bytes;
            try
            {
                bytes = Convert.FromBase64String(base64Payload);
            }
            catch (FormatException)
            {
                error = "Invalid base64 image payload.";
                return false;
            }

            if (bytes.Length == 0 || bytes.Length > maxBytes)
            {
                error = "Decoded photo size must be non-empty and under 5 MB.";
                return false;
            }

            if (!TryValidateImageBytes(bytes, declaredMime, out var detectedMime, out error))
            {
                return false;
            }

            normalizedDataUri = $"data:{detectedMime};base64,{Convert.ToBase64String(bytes)}";
            return true;
        }

        private static bool TryValidateImageBytes(byte[] bytes, string? declaredMime, out string detectedMime, out string error)
        {
            detectedMime = string.Empty;
            error = string.Empty;

            // Detect real image signature from magic bytes
            if (bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF)
            {
                detectedMime = "image/jpeg";
            }
            else if (bytes.Length >= 8 &&
                     bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47 &&
                     bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A)
            {
                detectedMime = "image/png";
            }
            else if (bytes.Length >= 6 &&
                     bytes[0] == 0x47 && bytes[1] == 0x49 && bytes[2] == 0x46 && bytes[3] == 0x38 &&
                     (bytes[4] == 0x37 || bytes[4] == 0x39) && bytes[5] == 0x61)
            {
                detectedMime = "image/gif";
            }
            else if (bytes.Length >= 12 &&
                     bytes[0] == 0x52 && bytes[1] == 0x49 && bytes[2] == 0x46 && bytes[3] == 0x46 &&
                     bytes[8] == 0x57 && bytes[9] == 0x45 && bytes[10] == 0x42 && bytes[11] == 0x50)
            {
                detectedMime = "image/webp";
            }
            else
            {
                error = "Unsupported or invalid image file. Only JPEG, PNG, GIF, and WEBP images are allowed.";
                return false;
            }

            if (!string.IsNullOrWhiteSpace(declaredMime))
            {
                var cleanDeclared = declaredMime.Trim().ToLowerInvariant();
                if (cleanDeclared == "image/jpg") cleanDeclared = "image/jpeg";
                var allowed = cleanDeclared == "image/jpeg" || cleanDeclared == "image/png" ||
                              cleanDeclared == "image/gif" || cleanDeclared == "image/webp";
                if (!allowed)
                {
                    error = $"Unsupported image MIME type '{declaredMime}'. Allowed: image/jpeg, image/png, image/gif, image/webp.";
                    return false;
                }
            }

            return true;
        }

        private async Task<string> GenerateUniqueUserCodeAsync()
        {
            var existingCodes = await _context.Users
                .IgnoreQueryFilters()
                .Select(u => u.UserCode)
                .ToListAsync();

            var codeSet = new HashSet<string>(existingCodes.Where(c => !string.IsNullOrEmpty(c)), StringComparer.OrdinalIgnoreCase);

            int maxNum = 0;
            foreach (var code in codeSet)
            {
                if (code.StartsWith("USR-", StringComparison.OrdinalIgnoreCase))
                {
                    if (int.TryParse(code.Substring(4), out int parsed) && parsed > maxNum)
                    {
                        maxNum = parsed;
                    }
                }
            }

            int candidateNum = Math.Max(maxNum + 1, codeSet.Count + 1);
            string candidate = $"USR-{candidateNum:D3}";
            while (codeSet.Contains(candidate))
            {
                candidateNum++;
                candidate = $"USR-{candidateNum:D3}";
            }

            return candidate;
        }
    }
}

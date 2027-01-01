using System.Security.Claims;
using AgriMan.Api.Data;
using AgriMan.Api.DTOs;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using FarmManagementApi.Data;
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
        private readonly FarmDbContext? _farmDb;

        public UsersController(
            ApplicationDbContext context,
            IPasswordHasher passwordHasher,
            IAuditService auditService,
            ILogger<UsersController> logger,
            FarmDbContext? farmDb = null)
        {
            _context = context;
            _passwordHasher = passwordHasher;
            _auditService = auditService;
            _logger = logger;
            _farmDb = farmDb;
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
            if (IsCallerSuperAdmin()) return _context.Users.AsQueryable();
            var tenantId = GetCallerTenantId();
            if (!string.IsNullOrWhiteSpace(tenantId))
            {
                return _context.Users.Where(u => u.TenantId == tenantId);
            }
            if (IsCallerAdmin())
            {
                // Legacy platform Administrator without a TenantId
                return _context.Users.AsQueryable();
            }
            // Fail-closed: non-admin without TenantId can only see themselves
            var callerId = GetCallerUserId();
            return callerId.HasValue ? _context.Users.Where(u => u.Id == callerId.Value) : _context.Users.Where(_ => false);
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
                .Include(u => u.FarmAssignments)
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
                .Include(u => u.FarmAssignments)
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

            var callerTenant = GetCallerTenantId();
            var effectiveTenant = IsCallerSuperAdmin() ? dto.TenantId?.Trim() : callerTenant;

            var rolesRequested = (dto.RoleId.HasValue && dto.RoleId.Value > 0) ||
                                 !string.IsNullOrWhiteSpace(dto.Role) ||
                                 (dto.Roles != null && dto.Roles.Count > 0);
            var (resolvedRoles, unknownRoles) = await ResolveRolesAsync(dto.RoleId, dto.Role, dto.Roles, effectiveTenant);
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
                    .FirstOrDefaultAsync(r => r.TenantId == null && r.Name == "Viewer")
                    ?? await _context.Roles.AsNoTracking().FirstOrDefaultAsync(r => r.TenantId == null && r.Name == "Field Staff");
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

            var (resolvedDenyPermissions, unknownDenyPermissions) = await SettingsControllerHelper.ResolveStrictPermissionsAsync(
                _context, null, dto.DenyPermissions);
            if (unknownDenyPermissions.Count > 0)
            {
                return BadRequest(new
                {
                    error = "UNKNOWN_PERMISSIONS",
                    message = $"Unknown deny permission(s): {string.Join(", ", unknownDenyPermissions)}. Permissions must exist in the system catalog."
                });
            }

            if (!CanAssignPrivileged(resolvedRoles, resolvedPermissions))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { error = "PRIVILEGE_ESCALATION_BLOCKED", message = "You do not have permission to assign administrative roles or privileged permissions." });
            }

            var requestedFarmIds = (dto.FarmIds ?? dto.AllowedFarmIds)?.Where(fid => fid > 0).Distinct().OrderBy(fid => fid).ToList();
            if (requestedFarmIds != null && requestedFarmIds.Count > 0)
            {
                var farmValidationError = await ValidateFarmsForTenantAsync(requestedFarmIds, effectiveTenant);
                if (farmValidationError != null)
                {
                    return BadRequest(new { error = "INVALID_FARM_ASSIGNMENT", message = farmValidationError });
                }
            }

            var userCode = await GenerateUniqueUserCodeAsync();
            var (actorIdForFarm, actorNameForAudit) = _auditService.GetActorFromPrincipal(User);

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

                var denyIdSet = new HashSet<int>(resolvedDenyPermissions.Select(p => p.Id));
                foreach (var perm in resolvedPermissions.Where(p => !denyIdSet.Contains(p.Id)))
                {
                    _context.UserPermissions.Add(new UserPermission { UserId = newUser.Id, PermissionId = perm.Id, Effect = EffectivePermissionResolver.EffectAllow });
                }
                foreach (var perm in resolvedDenyPermissions)
                {
                    _context.UserPermissions.Add(new UserPermission { UserId = newUser.Id, PermissionId = perm.Id, Effect = EffectivePermissionResolver.EffectDeny });
                }

                if (requestedFarmIds != null && requestedFarmIds.Count > 0)
                {
                    foreach (var fid in requestedFarmIds)
                    {
                        _context.UserFarmAssignments.Add(new UserFarmAssignment
                        {
                            UserId = newUser.Id,
                            FarmId = fid,
                            TenantId = newUser.TenantId,
                            AssignedByUserId = actorIdForFarm,
                            AssignedAt = DateTime.UtcNow
                        });
                    }
                }

                await _context.SaveChangesAsync();
                return newUser;
            });

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            await _auditService.LogActionAsync(actorIdForFarm, actorNameForAudit, "CREATE", "User", user.Id.ToString(), $"Created user {user.Name} ({user.Email}, {user.UserCode}).", ip);

            var created = await _context.Users
                .AsNoTracking()
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
                .Include(u => u.FarmAssignments)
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

            var existingTarget = await ScopedUsers().AsNoTracking().FirstOrDefaultAsync(u => u.Id == id);
            if (existingTarget == null) return NotFound(new { message = $"User with ID {id} not found." });

            var targetTenant = IsCallerSuperAdmin() && dto.TenantId != null
                ? (string.IsNullOrWhiteSpace(dto.TenantId) ? null : dto.TenantId.Trim())
                : existingTarget.TenantId;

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
                var (rolesMatched, unknownRoles) = await ResolveRolesAsync(dto.RoleId, dto.Role, dto.Roles, targetTenant);
                if (unknownRoles.Count > 0 || rolesMatched.Count == 0)
                {
                    var detail = unknownRoles.Count > 0 ? string.Join(", ", unknownRoles) : "no valid roles matched";
                    return BadRequest(new { error = "INVALID_ROLES", message = $"Invalid role selection: {detail}." });
                }
                resolvedRoles = rolesMatched;
            }

            List<Permission>? resolvedPerms = null;
            List<Permission>? resolvedDenyPerms = null;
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
            if (dto.DenyPermissions != null)
            {
                var (denyMatched, unknownDeny) = await SettingsControllerHelper.ResolveStrictPermissionsAsync(
                    _context, null, dto.DenyPermissions);
                if (unknownDeny.Count > 0)
                {
                    return BadRequest(new
                    {
                        error = "UNKNOWN_PERMISSIONS",
                        message = $"Unknown deny permission(s): {string.Join(", ", unknownDeny)}. Permissions must exist in the system catalog."
                    });
                }
                resolvedDenyPerms = denyMatched;
            }

            if (!CanAssignPrivileged(resolvedRoles, resolvedPerms))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { error = "PRIVILEGE_ESCALATION_BLOCKED", message = "You do not have permission to assign administrative roles or privileged permissions." });
            }

            var farmUpdateRequested = dto.FarmIds != null || dto.AllowedFarmIds != null;
            var requestedFarmIds = farmUpdateRequested
                ? (dto.FarmIds ?? dto.AllowedFarmIds ?? new List<int>()).Where(fid => fid > 0).Distinct().OrderBy(fid => fid).ToList()
                : null;
            if (requestedFarmIds != null && requestedFarmIds.Count > 0)
            {
                var farmErr = await ValidateFarmsForTenantAsync(requestedFarmIds, targetTenant);
                if (farmErr != null)
                {
                    return BadRequest(new { error = "INVALID_FARM_ASSIGNMENT", message = farmErr });
                }
            }

            if (dto.IsActive.HasValue && !dto.IsActive.Value)
            {
                if (GetCallerUserId() == id)
                    return BadRequest(new { message = "You cannot deactivate your own account." });
                if (await IsLastActiveAdminAsync(id))
                    return BadRequest(new { message = "Cannot deactivate the last active Administrator account." });
            }

            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);

            var updatedUser = await SettingsControllerHelper.ExecuteInTransactionAsync(_context, async () =>
            {
                var user = await ScopedUsers()
                    .Include(u => u.UserRoles)
                    .Include(u => u.UserPermissions)
                    .Include(u => u.FarmAssignments)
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

                if (resolvedPerms != null || resolvedDenyPerms != null)
                {
                    var currentAllows = resolvedPerms ?? user.UserPermissions
                        .Where(up => !EffectivePermissionResolver.IsDenyEffect(up.Effect))
                        .Select(up => new Permission { Id = up.PermissionId })
                        .ToList();
                    var currentDenies = resolvedDenyPerms ?? user.UserPermissions
                        .Where(up => EffectivePermissionResolver.IsDenyEffect(up.Effect))
                        .Select(up => new Permission { Id = up.PermissionId })
                        .ToList();

                    _context.UserPermissions.RemoveRange(user.UserPermissions.ToList());
                    var denySet = new HashSet<int>(currentDenies.Select(p => p.Id));
                    foreach (var perm in currentAllows.Where(p => !denySet.Contains(p.Id)).GroupBy(p => p.Id).Select(g => g.First()))
                    {
                        _context.UserPermissions.Add(new UserPermission { UserId = user.Id, PermissionId = perm.Id, Effect = EffectivePermissionResolver.EffectAllow });
                    }
                    foreach (var perm in currentDenies.GroupBy(p => p.Id).Select(g => g.First()))
                    {
                        _context.UserPermissions.Add(new UserPermission { UserId = user.Id, PermissionId = perm.Id, Effect = EffectivePermissionResolver.EffectDeny });
                    }
                }

                if (requestedFarmIds != null)
                {
                    _context.UserFarmAssignments.RemoveRange(user.FarmAssignments.ToList());
                    foreach (var fid in requestedFarmIds)
                    {
                        _context.UserFarmAssignments.Add(new UserFarmAssignment
                        {
                            UserId = user.Id,
                            FarmId = fid,
                            TenantId = user.TenantId,
                            AssignedByUserId = actorId,
                            AssignedAt = DateTime.UtcNow
                        });
                    }
                }

                await _context.SaveChangesAsync();
                return user;
            });

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            await _auditService.LogActionAsync(actorId, actorName, "UPDATE", "User", updatedUser.Id.ToString(), $"Updated user {updatedUser.Name} ({updatedUser.Email}).", ip);

            var updated = await _context.Users
                .AsNoTracking()
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
                .Include(u => u.FarmAssignments)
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
        /// Get roles and direct/deny/effective permissions assigned to a user (tenant-scoped)
        /// </summary>
        [HttpGet("{id:int}/permissions")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetUserPermissions(int id)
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

            var breakdown = EffectivePermissionResolver.Resolve(user, activeRolesOnly: true);
            var overrides = user.UserPermissions
                .Where(up => up.Permission != null)
                .Select(up => new
                {
                    permissionId = up.PermissionId,
                    permission = up.Permission.Name,
                    effect = EffectivePermissionResolver.NormalizeEffect(up.Effect)
                })
                .OrderBy(o => o.permission)
                .ToList();

            return Ok(new
            {
                userId = user.Id,
                directPermissions = breakdown.AllowPermissions,
                allowPermissions = breakdown.AllowPermissions,
                denyPermissions = breakdown.DenyPermissions,
                deniedPermissions = breakdown.DenyPermissions,
                rolePermissions = breakdown.RolePermissions,
                effectivePermissions = breakdown.EffectivePermissions,
                permissions = breakdown.EffectivePermissions,
                overrides
            });
        }

        /// <summary>
        /// Save / replace direct Allow and Deny permission overrides for a user.
        /// Deny overrides ALWAYS revoke inherited role permissions.
        /// Supports legacy { permissions, permissionIds }, explicit { allowPermissions, denyPermissions }, and { overrides: [{ permission, effect }] }.
        /// </summary>
        [HttpPut("{id:int}/permissions")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateUserPermissions(int id, [FromBody] AssignUserPermissionsDto dto)
        {
            var user = await ScopedUsers()
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions)
                    .ThenInclude(up => up.Permission)
                .FirstOrDefaultAsync(u => u.Id == id);

            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            var allowIds = new List<int>();
            var allowNames = new List<string>();
            var denyIds = new List<int>();
            var denyNames = new List<string>();

            if (dto?.PermissionIds != null) allowIds.AddRange(dto.PermissionIds);
            if (dto?.Permissions != null) allowNames.AddRange(dto.Permissions);
            if (dto?.AllowPermissionIds != null) allowIds.AddRange(dto.AllowPermissionIds);
            if (dto?.AllowPermissions != null) allowNames.AddRange(dto.AllowPermissions);
            if (dto?.DenyPermissionIds != null) denyIds.AddRange(dto.DenyPermissionIds);
            if (dto?.DenyPermissions != null) denyNames.AddRange(dto.DenyPermissions);

            if (dto?.Overrides != null)
            {
                foreach (var ov in dto.Overrides)
                {
                    if (ov == null) continue;
                    var isDeny = EffectivePermissionResolver.IsDenyEffect(ov.Effect);
                    var ovName = !string.IsNullOrWhiteSpace(ov.Permission) ? ov.Permission : ov.Name;
                    if (ov.PermissionId.HasValue && ov.PermissionId.Value > 0)
                    {
                        if (isDeny) denyIds.Add(ov.PermissionId.Value);
                        else allowIds.Add(ov.PermissionId.Value);
                    }
                    else if (!string.IsNullOrWhiteSpace(ovName))
                    {
                        if (isDeny) denyNames.Add(ovName);
                        else allowNames.Add(ovName);
                    }
                }
            }

            var (resolvedAllows, unknownAllows) = await SettingsControllerHelper.ResolveStrictPermissionsAsync(
                _context, allowIds, allowNames);
            if (unknownAllows.Count > 0)
            {
                return BadRequest(new
                {
                    error = "UNKNOWN_PERMISSIONS",
                    message = $"Unknown permission(s): {string.Join(", ", unknownAllows)}. Permissions must exist in the system catalog."
                });
            }

            var (resolvedDenies, unknownDenies) = await SettingsControllerHelper.ResolveStrictPermissionsAsync(
                _context, denyIds, denyNames);
            if (unknownDenies.Count > 0)
            {
                return BadRequest(new
                {
                    error = "UNKNOWN_PERMISSIONS",
                    message = $"Unknown deny permission(s): {string.Join(", ", unknownDenies)}. Permissions must exist in the system catalog."
                });
            }

            // Block privilege escalation only for Allow grants (always permit explicitly denying a permission)
            if (!CanAssignPrivileged(null, resolvedAllows))
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { error = "PRIVILEGE_ESCALATION_BLOCKED", message = "You do not have permission to assign privileged permissions." });
            }

            _context.UserPermissions.RemoveRange(user.UserPermissions.ToList());
            var denyIdSet = new HashSet<int>(resolvedDenies.Select(p => p.Id));

            foreach (var perm in resolvedAllows.Where(p => !denyIdSet.Contains(p.Id)))
            {
                _context.UserPermissions.Add(new UserPermission
                {
                    UserId = user.Id,
                    PermissionId = perm.Id,
                    Effect = EffectivePermissionResolver.EffectAllow
                });
            }
            foreach (var perm in resolvedDenies)
            {
                _context.UserPermissions.Add(new UserPermission
                {
                    UserId = user.Id,
                    PermissionId = perm.Id,
                    Effect = EffectivePermissionResolver.EffectDeny
                });
            }

            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var refreshed = await _context.Users
                .AsNoTracking()
                .Include(u => u.UserRoles).ThenInclude(ur => ur.Role).ThenInclude(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
                .FirstAsync(u => u.Id == user.Id);
            var breakdown = EffectivePermissionResolver.Resolve(refreshed, activeRolesOnly: true);

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(
                actorId,
                actorName,
                "ASSIGN_PERMISSIONS",
                "User",
                user.Id.ToString(),
                $"Updated overrides for {user.Email}: {breakdown.AllowPermissions.Count} Allow, {breakdown.DenyPermissions.Count} Deny.",
                ip);

            return Ok(new
            {
                success = true,
                userId = user.Id,
                directPermissions = breakdown.AllowPermissions,
                allowPermissions = breakdown.AllowPermissions,
                denyPermissions = breakdown.DenyPermissions,
                deniedPermissions = breakdown.DenyPermissions,
                rolePermissions = breakdown.RolePermissions,
                effectivePermissions = breakdown.EffectivePermissions,
                permissions = breakdown.EffectivePermissions,
                overrides = refreshed.UserPermissions
                    .Where(up => up.Permission != null)
                    .Select(up => new
                    {
                        permissionId = up.PermissionId,
                        permission = up.Permission.Name,
                        effect = EffectivePermissionResolver.NormalizeEffect(up.Effect)
                    })
                    .OrderBy(o => o.permission)
                    .ToList(),
                message = "User permissions updated successfully."
            });
        }

        /// <summary>
        /// Get farms assigned to an employee within the caller's tenant scope
        /// </summary>
        [HttpGet("{id:int}/farms")]
        [ProducesResponseType(typeof(UserFarmAssignmentsResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetUserFarms(int id)
        {
            var user = await ScopedUsers()
                .AsNoTracking()
                .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
                .Include(u => u.FarmAssignments)
                .FirstOrDefaultAsync(u => u.Id == id);

            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            var roles = user.UserRoles.Where(ur => ur.Role != null).Select(ur => ur.Role.Name).Distinct().ToList();
            var farmAccess = await UserFarmAccessResolver.ResolveAsync(_context, _farmDb, user, roles);
            var assignmentTimes = user.FarmAssignments.ToDictionary(fa => fa.FarmId, fa => (DateTime?)fa.AssignedAt);

            var farms = new List<AssignedFarmItemDto>();
            if (_farmDb != null && farmAccess.AllowedFarmIds.Count > 0)
            {
                var farmRows = await _farmDb.Farms.AsNoTracking()
                    .Where(f => farmAccess.AllowedFarmIds.Contains(f.Id))
                    .OrderBy(f => f.FarmName)
                    .ToListAsync();

                farms = farmRows.Select(f => new AssignedFarmItemDto
                {
                    Id = f.Id,
                    FarmId = f.Id,
                    FarmName = f.FarmName,
                    Village = f.Village,
                    Mandal = f.Mandal,
                    District = f.District,
                    Status = f.Status,
                    AssignedAt = assignmentTimes.GetValueOrDefault(f.Id)
                }).ToList();
            }

            return Ok(new UserFarmAssignmentsResponseDto
            {
                UserId = user.Id,
                TenantId = user.TenantId,
                IsUnrestrictedOwner = farmAccess.IsUnrestrictedOwner || farmAccess.IsPlatformAdmin,
                AllowedFarmIds = farmAccess.AllowedFarmIds,
                Farms = farms
            });
        }

        /// <summary>
        /// Replace farm assignments for an employee (all farm IDs must belong to the employee's tenant)
        /// </summary>
        [HttpPut("{id:int}/farms")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(typeof(UserFarmAssignmentsResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> AssignUserFarms(int id, [FromBody] AssignUserFarmsDto dto)
        {
            var user = await ScopedUsers()
                .Include(u => u.FarmAssignments)
                .FirstOrDefaultAsync(u => u.Id == id);

            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            var requestedFarmIds = dto?.ResolvedFarmIds ?? new List<int>();
            if (requestedFarmIds.Count > 0)
            {
                var err = await ValidateFarmsForTenantAsync(requestedFarmIds, user.TenantId);
                if (err != null)
                {
                    return BadRequest(new { error = "INVALID_FARM_ASSIGNMENT", message = err });
                }
            }

            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            _context.UserFarmAssignments.RemoveRange(user.FarmAssignments.ToList());
            foreach (var fid in requestedFarmIds)
            {
                _context.UserFarmAssignments.Add(new UserFarmAssignment
                {
                    UserId = user.Id,
                    FarmId = fid,
                    TenantId = user.TenantId,
                    AssignedByUserId = actorId,
                    AssignedAt = DateTime.UtcNow
                });
            }
            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            await _auditService.LogActionAsync(
                actorId,
                actorName,
                "ASSIGN_FARMS",
                "User",
                user.Id.ToString(),
                $"Assigned {requestedFarmIds.Count} farm(s) [{string.Join(", ", requestedFarmIds)}] to {user.Email}.",
                ip);

            return await GetUserFarms(id);
        }

        /// <summary>
        /// Assign a single farm to an employee within the same tenant
        /// </summary>
        [HttpPost("{id:int}/farms/{farmId:int}")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> AddUserFarm(int id, int farmId)
        {
            if (farmId <= 0) return BadRequest(new { message = "A valid positive farmId is required." });

            var user = await ScopedUsers()
                .Include(u => u.FarmAssignments)
                .FirstOrDefaultAsync(u => u.Id == id);
            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            var err = await ValidateFarmsForTenantAsync(new List<int> { farmId }, user.TenantId);
            if (err != null)
            {
                return BadRequest(new { error = "INVALID_FARM_ASSIGNMENT", message = err });
            }

            if (!user.FarmAssignments.Any(fa => fa.FarmId == farmId))
            {
                var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
                _context.UserFarmAssignments.Add(new UserFarmAssignment
                {
                    UserId = user.Id,
                    FarmId = farmId,
                    TenantId = user.TenantId,
                    AssignedByUserId = actorId,
                    AssignedAt = DateTime.UtcNow
                });
                user.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();

                var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
                await _auditService.LogActionAsync(actorId, actorName, "ASSIGN_FARM", "User", user.Id.ToString(), $"Assigned farm {farmId} to {user.Email}.", ip);
            }

            return await GetUserFarms(id);
        }

        /// <summary>
        /// Remove a single farm assignment from an employee
        /// </summary>
        [HttpDelete("{id:int}/farms/{farmId:int}")]
        [Authorize(Policy = "SettingsUsersEdit")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> RemoveUserFarm(int id, int farmId)
        {
            var user = await ScopedUsers()
                .Include(u => u.FarmAssignments)
                .FirstOrDefaultAsync(u => u.Id == id);
            if (user == null) return NotFound(new { message = $"User with ID {id} not found." });

            var existing = user.FarmAssignments.FirstOrDefault(fa => fa.FarmId == farmId);
            if (existing == null)
            {
                return NotFound(new { message = $"Farm ID {farmId} is not assigned to user {id}." });
            }

            _context.UserFarmAssignments.Remove(existing);
            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "UNASSIGN_FARM", "User", user.Id.ToString(), $"Unassigned farm {farmId} from {user.Email}.", ip);

            return await GetUserFarms(id);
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

            var (roles, unknown) = await ResolveRolesAsync(null, null, dto?.Roles, user.TenantId);
            if (dto?.RoleIds != null && dto.RoleIds.Count > 0)
            {
                var scopedRoles = await _context.Roles.AsNoTracking()
                    .Where(r => r.TenantId == null || (user.TenantId != null && r.TenantId == user.TenantId))
                    .ToListAsync();
                foreach (var rid in dto.RoleIds.Distinct())
                {
                    var found = scopedRoles.FirstOrDefault(r => r.Id == rid);
                    if (found != null) roles.Add(found);
                    else unknown.Add($"Id:{rid}");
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
            if (!await ScopedUsers().AnyAsync(u => u.Id == id))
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
            var user = await ScopedUsers().FirstOrDefaultAsync(u => u.Id == id);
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
            var user = await ScopedUsers().FirstOrDefaultAsync(u => u.Id == id);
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

            var breakdown = EffectivePermissionResolver.Resolve(u, activeRolesOnly: true);
            var allowedFarmIds = u.FarmAssignments?
                .Select(fa => fa.FarmId)
                .Distinct()
                .OrderBy(fid => fid)
                .ToList() ?? new List<int>();

            return new UserListItemDto
            {
                Id = u.Id,
                UserCode = u.UserCode,
                Name = u.Name,
                Email = u.Email,
                MobileNumber = u.MobileNumber,
                Role = roles.FirstOrDefault() ?? "User",
                Roles = roles,
                Permissions = breakdown.AllowPermissions,
                DirectPermissions = breakdown.AllowPermissions,
                DeniedPermissions = breakdown.DenyPermissions,
                RolePermissions = breakdown.RolePermissions,
                EffectivePermissions = breakdown.EffectivePermissions,
                AllowedFarmIds = allowedFarmIds,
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

        private async Task<string?> ValidateFarmsForTenantAsync(List<int> farmIds, string? tenantId)
        {
            if (_farmDb == null) return null;
            var cleanedIds = farmIds.Where(fid => fid > 0).Distinct().ToList();
            if (cleanedIds.Count == 0) return null;

            var matchedFarms = await _farmDb.Farms.AsNoTracking()
                .Where(f => cleanedIds.Contains(f.Id))
                .Select(f => new { f.Id, f.TenantId })
                .ToListAsync();

            var missingIds = cleanedIds.Except(matchedFarms.Select(f => f.Id)).ToList();
            if (missingIds.Count > 0)
            {
                return $"Farm ID(s) not found: {string.Join(", ", missingIds)}.";
            }

            if (!IsCallerSuperAdmin() || !string.IsNullOrWhiteSpace(tenantId))
            {
                var normalizedTenant = string.IsNullOrWhiteSpace(tenantId) ? null : tenantId.Trim();
                var foreignIds = matchedFarms
                    .Where(f => normalizedTenant != null
                        ? !string.Equals(f.TenantId, normalizedTenant, StringComparison.OrdinalIgnoreCase)
                        : !string.IsNullOrWhiteSpace(f.TenantId))
                    .Select(f => f.Id)
                    .ToList();

                if (foreignIds.Count > 0)
                {
                    return $"Cross-tenant farm assignment denied for Farm ID(s): {string.Join(", ", foreignIds)}.";
                }
            }

            return null;
        }

        private async Task<(List<Role> Roles, List<string> Unknown)> ResolveRolesAsync(int? roleId, string? roleName, List<string>? roleNames, string? tenantId = null)
        {
            var effectiveTenant = string.IsNullOrWhiteSpace(tenantId) ? null : tenantId.Trim();
            var scopedRoles = await _context.Roles.AsNoTracking()
                .Where(r => r.TenantId == null || (effectiveTenant != null && r.TenantId == effectiveTenant))
                .ToListAsync();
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
                    var byId = scopedRoles.FirstOrDefault(r => r.Id == roleId.Value);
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
                // Prefer account-specific custom role over system template when both exist with same name
                var matched = scopedRoles
                    .OrderByDescending(r => r.TenantId != null)
                    .FirstOrDefault(r => r.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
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

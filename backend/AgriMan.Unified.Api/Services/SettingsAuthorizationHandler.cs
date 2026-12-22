using System.Security.Claims;
using AgriMan.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Api.Services
{
    /// <summary>
    /// Authorization requirement specifying the roles/permissions permitted to access a Settings endpoint.
    /// </summary>
    public sealed class SettingsPermissionRequirement : IAuthorizationRequirement
    {
        public IReadOnlyCollection<string> AllowedPermissions { get; }

        public SettingsPermissionRequirement(params string[] allowedPermissions)
        {
            AllowedPermissions = allowedPermissions
                .Where(p => !string.IsNullOrWhiteSpace(p))
                .Select(p => p.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToArray();
        }
    }

    /// <summary>
    /// Enforces Administrator/Admin role or explicit DB-backed Settings permissions for active users.
    /// </summary>
    public sealed class SettingsAuthorizationHandler : AuthorizationHandler<SettingsPermissionRequirement>
    {
        private readonly IServiceScopeFactory _scopeFactory;

        public SettingsAuthorizationHandler(IServiceScopeFactory scopeFactory)
        {
            _scopeFactory = scopeFactory;
        }

        protected override async Task HandleRequirementAsync(
            AuthorizationHandlerContext context,
            SettingsPermissionRequirement requirement)
        {
            if (context.User?.Identity?.IsAuthenticated != true)
            {
                return;
            }

            var idClaim = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(idClaim, out var userId) || userId <= 0)
            {
                return;
            }

            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

            var user = await db.Users
                .AsNoTracking()
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions)
                    .ThenInclude(up => up.Permission)
                .FirstOrDefaultAsync(u => u.Id == userId);

            if (user == null || !user.IsActive || user.IsDeleted)
            {
                return;
            }

            var activeRoles = user.UserRoles
                .Where(ur => ur.Role != null && ur.Role.IsActive)
                .Select(ur => ur.Role)
                .ToList();

            var isAdmin = activeRoles.Any(r =>
                r.Name.Equals("SuperAdmin", StringComparison.OrdinalIgnoreCase) ||
                r.Name.Equals("Super Admin", StringComparison.OrdinalIgnoreCase) ||
                r.Name.Equals("Administrator", StringComparison.OrdinalIgnoreCase) ||
                r.Name.Equals("Admin", StringComparison.OrdinalIgnoreCase));

            if (isAdmin)
            {
                context.Succeed(requirement);
                return;
            }

            if (requirement.AllowedPermissions.Count == 0)
            {
                return;
            }

            var effectivePermissions = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (var up in user.UserPermissions)
            {
                if (up.Permission != null && !string.IsNullOrWhiteSpace(up.Permission.Name))
                {
                    effectivePermissions.Add(up.Permission.Name);
                }
            }

            foreach (var role in activeRoles)
            {
                if (role.RolePermissions == null) continue;
                foreach (var rp in role.RolePermissions)
                {
                    if (rp.Permission != null && !string.IsNullOrWhiteSpace(rp.Permission.Name))
                    {
                        effectivePermissions.Add(rp.Permission.Name);
                    }
                }
            }

            if (requirement.AllowedPermissions.Any(effectivePermissions.Contains))
            {
                context.Succeed(requirement);
            }
        }
    }
}

using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using AgriMan.Api.Data;
using FarmManagementApi.Data;
using FarmManagementApi.Services.Finance;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Api.Services
{
    /// <summary>
    /// Resolves live DB-backed tenant, effective permissions (with explicit Deny precedence),
    /// and authorized farm scope on every authenticated HTTP request so revocations apply immediately.
    /// </summary>
    public sealed class FarmAccessScopeMiddleware
    {
        private readonly RequestDelegate _next;

        public FarmAccessScopeMiddleware(RequestDelegate next)
        {
            _next = next;
        }

        public async Task InvokeAsync(HttpContext context, ApplicationDbContext authDb, FarmDbContext farmDb)
        {
            if (context.User?.Identity?.IsAuthenticated != true)
            {
                await _next(context);
                return;
            }

            var idClaim = context.User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? context.User.FindFirstValue(JwtRegisteredClaimNames.Sub);
            if (!int.TryParse(idClaim, out var userId) || userId <= 0)
            {
                await _next(context);
                return;
            }

            var user = await authDb.Users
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
                await _next(context);
                return;
            }

            var roles = user.UserRoles
                .Where(ur => ur.Role != null && ur.Role.IsActive && !string.IsNullOrWhiteSpace(ur.Role.Name))
                .Select(ur => ur.Role.Name.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            var permBreakdown = EffectivePermissionResolver.Resolve(user, activeRolesOnly: true);
            var farmAccess = await UserFarmAccessResolver.ResolveAsync(authDb, farmDb, user, roles);

            var baseScope = FinanceScopeResolver.FromPrincipal(context.User);
            var resolvedScope = new FinanceCallerScope
            {
                IsAuthenticated = true,
                UserId = user.Id,
                FarmerId = user.FarmerId ?? baseScope.FarmerId,
                TenantId = string.IsNullOrWhiteSpace(user.TenantId) ? null : user.TenantId.Trim(),
                UserName = user.Name,
                IsOrgPrivileged = baseScope.IsOrgPrivileged || UserFarmAccessResolver.IsFarmOwnerUser(user, roles),
                IsOrgReadOnly = baseScope.IsOrgReadOnly && !UserFarmAccessResolver.IsFarmOwnerUser(user, roles),
                IsPlatformAdmin = farmAccess.IsPlatformAdmin,
                IsPrimaryOwner = user.IsPrimaryOwner,
                AllowedFarmIds = farmAccess.IsFarmRestricted
                    ? new HashSet<int>(farmAccess.AllowedFarmIds)
                    : null,
                AllowedFarmNames = farmAccess.IsFarmRestricted
                    ? new HashSet<string>(farmAccess.AllowedFarmNames, StringComparer.OrdinalIgnoreCase)
                    : null,
                EffectivePermissions = new HashSet<string>(permBreakdown.EffectivePermissions, StringComparer.OrdinalIgnoreCase),
                DeniedPermissions = new HashSet<string>(permBreakdown.DenyPermissions, StringComparer.OrdinalIgnoreCase)
            };

            context.Items[FinanceScopeResolver.HttpContextScopeKey] = resolvedScope;
            await _next(context);
        }
    }
}

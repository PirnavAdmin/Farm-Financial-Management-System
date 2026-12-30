using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;

namespace FarmManagementApi.Services.Finance
{
    /// <summary>
    /// Represents the authenticated caller's tenant and ownership scope for IDOR prevention
    /// across all Finance controllers and services.
    /// </summary>
    public sealed class FinanceCallerScope
    {
        public bool IsAuthenticated { get; init; }
        public int? UserId { get; init; }
        public int? FarmerId { get; init; }
        public string? TenantId { get; init; }
        public string? UserName { get; init; }
        public bool IsOrgPrivileged { get; init; }
        public bool IsOrgReadOnly { get; init; }
        public bool IsPlatformAdmin { get; init; }

        /// <summary>
        /// True when the caller is restricted to only their own / farmer-scoped records
        /// (non-privileged authenticated user, or explicitly farmer-scoped caller).
        /// </summary>
        public bool RequiresOwnerFilter => IsAuthenticated && !IsOrgPrivileged && !IsOrgReadOnly;

        public bool CanAccessRecord(int? recordOwnerUserId, int? recordFarmerId, string? recordTenantId, string? recordFarmerName = null, bool forWrite = false)
        {
            if (!IsAuthenticated)
                return true; // Direct unit-test/internal call without HTTP principal

            if (!string.IsNullOrWhiteSpace(TenantId))
            {
                if (!string.Equals(recordTenantId, TenantId, StringComparison.OrdinalIgnoreCase))
                    return false;
            }
            else if (!string.IsNullOrWhiteSpace(recordTenantId))
            {
                // A caller with no TenantId claim must never bypass an explicit tenant boundary.
                return false;
            }

            if (IsOrgPrivileged)
                return true;

            if (!forWrite && IsOrgReadOnly)
                return true;

            if (UserId.HasValue && recordOwnerUserId.HasValue && recordOwnerUserId.Value == UserId.Value)
                return true;

            if (FarmerId.HasValue && recordFarmerId.HasValue && recordFarmerId.Value == FarmerId.Value)
                return true;

            return false;
        }
    }

    public static class FinanceScopeResolver
    {
        private static readonly HashSet<string> OrgPrivilegedRoles = new(StringComparer.OrdinalIgnoreCase)
        {
            "Super Admin",
            "SuperAdmin",
            "Administrator",
            "Admin",
            "Farm Owner",
            "Farm Manager",
            "Manager",
            "Accountant"
        };

        private static readonly HashSet<string> OrgReadOnlyRoles = new(StringComparer.OrdinalIgnoreCase)
        {
            "Viewer"
        };

        public static FinanceCallerScope FromPrincipal(ClaimsPrincipal? principal)
        {
            if (principal?.Identity == null || !principal.Identity.IsAuthenticated)
            {
                return new FinanceCallerScope { IsAuthenticated = false };
            }

            int? userId = null;
            var idClaim = principal.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value
                ?? principal.FindFirst("sub")?.Value;
            if (int.TryParse(idClaim, out var parsedUid))
            {
                userId = parsedUid;
            }

            int? farmerId = null;
            var farmerClaim = principal.FindFirst("FarmerId")?.Value
                ?? principal.FindFirst("farmer_id")?.Value
                ?? principal.FindFirst("farmerId")?.Value;
            if (int.TryParse(farmerClaim, out var parsedFid))
            {
                farmerId = parsedFid;
            }

            var tenantId = principal.FindFirst("TenantId")?.Value
                ?? principal.FindFirst("tenant_id")?.Value
                ?? principal.FindFirst("CompanyId")?.Value
                ?? principal.FindFirst("company_id")?.Value;
            if (string.IsNullOrWhiteSpace(tenantId))
            {
                tenantId = null;
            }

            var userName = principal.FindFirst(ClaimTypes.Name)?.Value
                ?? principal.Identity.Name;

            var roles = principal.FindAll(ClaimTypes.Role)
                .Concat(principal.FindAll("role"))
                .Select(c => c.Value)
                .Where(v => !string.IsNullOrWhiteSpace(v))
                .ToList();

            var isPrivileged = roles.Any(r => OrgPrivilegedRoles.Contains(r));
            var isOrgReadOnly = !isPrivileged && roles.Any(r => OrgReadOnlyRoles.Contains(r));
            var isPlatformAdmin = roles.Any(r =>
                r.Equals("Super Admin", StringComparison.OrdinalIgnoreCase) ||
                r.Equals("SuperAdmin", StringComparison.OrdinalIgnoreCase)) ||
                (isPrivileged && string.IsNullOrWhiteSpace(tenantId));

            return new FinanceCallerScope
            {
                IsAuthenticated = true,
                UserId = userId,
                FarmerId = farmerId,
                TenantId = tenantId?.Trim(),
                UserName = userName?.Trim(),
                IsOrgPrivileged = isPrivileged,
                IsOrgReadOnly = isOrgReadOnly,
                IsPlatformAdmin = isPlatformAdmin
            };
        }

        public static FinanceCallerScope FromHttpContext(IHttpContextAccessor? accessor)
            => FromPrincipal(accessor?.HttpContext?.User);
    }
}

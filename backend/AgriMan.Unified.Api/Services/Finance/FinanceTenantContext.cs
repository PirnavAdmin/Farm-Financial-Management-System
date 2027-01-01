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
        public bool IsPrimaryOwner { get; init; }

        /// <summary>
        /// Authorized farm IDs when the caller is restricted to assigned farms.
        /// Null means unrestricted within the caller's tenant (e.g. Platform Admin or Farm Owner).
        /// Non-null empty set means fail-closed: ZERO farms accessible.
        /// </summary>
        public HashSet<int>? AllowedFarmIds { get; init; }

        /// <summary>
        /// Authorized farm names matching AllowedFarmIds (for modules that store farm name strings).
        /// Null means unrestricted within the caller's tenant.
        /// </summary>
        public HashSet<string>? AllowedFarmNames { get; init; }

        public HashSet<string>? EffectivePermissions { get; init; }
        public HashSet<string>? DeniedPermissions { get; init; }

        /// <summary>
        /// True when the caller is restricted to an explicit set of assigned farms within their tenant.
        /// </summary>
        public bool HasFarmRestriction => IsAuthenticated && !IsPlatformAdmin && AllowedFarmIds != null;

        public bool CanAccessFarmId(int? farmId)
        {
            if (!HasFarmRestriction) return true;
            if (!farmId.HasValue || farmId.Value <= 0) return false;
            return AllowedFarmIds!.Contains(farmId.Value);
        }

        public bool CanAccessFarmName(string? farmName)
        {
            if (!HasFarmRestriction) return true;
            if (string.IsNullOrWhiteSpace(farmName)) return false;
            if (AllowedFarmNames == null || AllowedFarmNames.Count == 0) return false;
            return AllowedFarmNames.Contains(farmName.Trim());
        }

        public bool HasPermission(string permission)
        {
            if (!IsAuthenticated) return true;
            if (IsPlatformAdmin) return true;
            if (DeniedPermissions != null && DeniedPermissions.Contains(permission)) return false;
            if (EffectivePermissions == null) return true;
            return EffectivePermissions.Contains(permission);
        }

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

        public bool CanAccessFarmRecord(int farmId, int? recordOwnerUserId, int? recordFarmerId, string? recordTenantId, bool forWrite = false)
        {
            if (!CanAccessRecord(recordOwnerUserId, recordFarmerId, recordTenantId, forWrite: forWrite))
            {
                // Farm-assigned employees may access assigned farms within the same tenant even if created by the owner
                if (HasFarmRestriction && SameTenant(recordTenantId) && CanAccessFarmId(farmId))
                    return !forWrite || IsOrgPrivileged || (UserId.HasValue && recordOwnerUserId == UserId.Value);
                return false;
            }

            if (HasFarmRestriction && !CanAccessFarmId(farmId))
                return false;

            return true;
        }

        public bool SameTenant(string? recordTenantId)
        {
            if (!IsAuthenticated) return true;
            if (!string.IsNullOrWhiteSpace(TenantId))
                return string.Equals(recordTenantId, TenantId, StringComparison.OrdinalIgnoreCase);
            return string.IsNullOrWhiteSpace(recordTenantId);
        }
    }

    public static class FinanceScopeResolver
    {
        public const string HttpContextScopeKey = "__AgriMan_ResolvedFinanceCallerScope";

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

        private static readonly HashSet<string> PlatformAdminRoles = new(StringComparer.OrdinalIgnoreCase)
        {
            "Super Admin",
            "SuperAdmin",
            "Administrator",
            "Admin"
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

            var isPrimaryOwner = string.Equals(principal.FindFirst("is_primary_owner")?.Value, "true", StringComparison.OrdinalIgnoreCase);
            var isPrivileged = isPrimaryOwner || roles.Any(r => OrgPrivilegedRoles.Contains(r));
            var isOrgReadOnly = !isPrivileged && roles.Any(r => OrgReadOnlyRoles.Contains(r));
            var isPlatformAdmin = roles.Any(r =>
                r.Equals("Super Admin", StringComparison.OrdinalIgnoreCase) ||
                r.Equals("SuperAdmin", StringComparison.OrdinalIgnoreCase)) ||
                (roles.Any(r => PlatformAdminRoles.Contains(r)) && string.IsNullOrWhiteSpace(tenantId));

            // Optional claim-based farm restriction fallback (used when middleware did not run, e.g. unit tests)
            HashSet<int>? allowedFarmIds = null;
            HashSet<string>? allowedFarmNames = null;
            var farmIdsClaim = principal.FindFirst("allowed_farm_ids")?.Value;
            if (farmIdsClaim != null && !isPlatformAdmin && !isPrimaryOwner && !roles.Any(r => r.Equals("Farm Owner", StringComparison.OrdinalIgnoreCase)))
            {
                allowedFarmIds = new HashSet<int>();
                foreach (var part in farmIdsClaim.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                {
                    if (int.TryParse(part, out var fid) && fid > 0)
                        allowedFarmIds.Add(fid);
                }
            }
            var farmNamesClaim = principal.FindFirst("allowed_farm_names")?.Value;
            if (farmNamesClaim != null && allowedFarmIds != null)
            {
                allowedFarmNames = new HashSet<string>(
                    farmNamesClaim.Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries),
                    StringComparer.OrdinalIgnoreCase);
            }

            return new FinanceCallerScope
            {
                IsAuthenticated = true,
                UserId = userId,
                FarmerId = farmerId,
                TenantId = tenantId?.Trim(),
                UserName = userName?.Trim(),
                IsOrgPrivileged = isPrivileged,
                IsOrgReadOnly = isOrgReadOnly,
                IsPlatformAdmin = isPlatformAdmin,
                IsPrimaryOwner = isPrimaryOwner,
                AllowedFarmIds = allowedFarmIds,
                AllowedFarmNames = allowedFarmNames
            };
        }

        public static FinanceCallerScope FromHttpContext(HttpContext? httpContext)
        {
            if (httpContext?.Items.TryGetValue(HttpContextScopeKey, out var cached) == true && cached is FinanceCallerScope resolved)
            {
                return resolved;
            }
            return FromPrincipal(httpContext?.User);
        }

        public static FinanceCallerScope FromHttpContext(IHttpContextAccessor? accessor)
            => FromHttpContext(accessor?.HttpContext);
    }
}

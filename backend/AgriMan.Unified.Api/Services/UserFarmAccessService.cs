using AgriMan.Api.Data;
using AgriMan.Api.Models;
using FarmManagementApi.Data;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Api.Services
{
    public sealed class ResolvedUserFarmAccess
    {
        public bool IsPlatformAdmin { get; init; }
        public bool IsUnrestrictedOwner { get; init; }
        public bool IsFarmRestricted => !IsPlatformAdmin && !IsUnrestrictedOwner;
        public List<int> AllowedFarmIds { get; init; } = new();
        public List<string> AllowedFarmNames { get; init; } = new();
    }

    public static class UserFarmAccessResolver
    {
        private static readonly HashSet<string> PlatformAdminRoles = new(StringComparer.OrdinalIgnoreCase)
        {
            "Super Admin", "SuperAdmin", "Administrator", "Admin"
        };

        private static readonly HashSet<string> FarmOwnerRoles = new(StringComparer.OrdinalIgnoreCase)
        {
            "Farm Owner"
        };

        public static bool IsPlatformAdminRole(IEnumerable<string> roles)
            => roles.Any(r => PlatformAdminRoles.Contains(r.Trim()));

        public static bool IsFarmOwnerUser(User user, IEnumerable<string> roles)
            => user.IsPrimaryOwner || roles.Any(r => FarmOwnerRoles.Contains(r.Trim()));

        /// <summary>
        /// Resolves a user's authorized farm IDs and farm names strictly scoped to their tenant.
        /// - Platform admins: unrestricted (returns all farm IDs for display).
        /// - Tenant Farm Owner / Primary Owner: unrestricted within their own tenant (returns all farms in their tenant).
        /// - All other employees: strictly restricted to explicitly assigned rows in user_farm_assignments
        ///   (or farms belonging to user.FarmerId when no explicit assignment rows exist). Fails closed to empty list.
        /// </summary>
        public static async Task<ResolvedUserFarmAccess> ResolveAsync(
            ApplicationDbContext authDb,
            FarmDbContext? farmDb,
            User user,
            IReadOnlyCollection<string> roles,
            CancellationToken cancellationToken = default)
        {
            var isPlatformAdmin = IsPlatformAdminRole(roles);
            var isOwner = IsFarmOwnerUser(user, roles);
            var tenantId = string.IsNullOrWhiteSpace(user.TenantId) ? null : user.TenantId.Trim();

            if (isPlatformAdmin && string.IsNullOrWhiteSpace(tenantId))
            {
                var allFarms = farmDb == null
                    ? new List<(int Id, string Name)>()
                    : (await farmDb.Farms.AsNoTracking()
                        .Select(f => new { f.Id, f.FarmName })
                        .ToListAsync(cancellationToken))
                        .Select(f => (Id: f.Id, Name: f.FarmName))
                        .ToList();

                return new ResolvedUserFarmAccess
                {
                    IsPlatformAdmin = true,
                    IsUnrestrictedOwner = true,
                    AllowedFarmIds = allFarms.Select(f => f.Id).Distinct().OrderBy(id => id).ToList(),
                    AllowedFarmNames = allFarms.Select(f => f.Name).Where(n => !string.IsNullOrWhiteSpace(n)).Distinct(StringComparer.OrdinalIgnoreCase).ToList()
                };
            }

            if (isPlatformAdmin || isOwner)
            {
                List<(int Id, string Name)> tenantFarms;
                if (farmDb == null)
                {
                    tenantFarms = new List<(int Id, string Name)>();
                }
                else
                {
                    var fq = farmDb.Farms.AsNoTracking();
                    fq = tenantId != null
                        ? fq.Where(f => f.TenantId == tenantId)
                        : fq.Where(f => f.TenantId == null);

                    tenantFarms = (await fq.Select(f => new { f.Id, f.FarmName }).ToListAsync(cancellationToken))
                        .Select(f => (Id: f.Id, Name: f.FarmName))
                        .ToList();
                }

                return new ResolvedUserFarmAccess
                {
                    IsPlatformAdmin = isPlatformAdmin,
                    IsUnrestrictedOwner = true,
                    AllowedFarmIds = tenantFarms.Select(f => f.Id).Distinct().OrderBy(id => id).ToList(),
                    AllowedFarmNames = tenantFarms.Select(f => f.Name).Where(n => !string.IsNullOrWhiteSpace(n)).Distinct(StringComparer.OrdinalIgnoreCase).ToList()
                };
            }

            // Employee / non-owner role: strictly restricted to assigned farms within their tenant
            var assignedFarmIds = await authDb.UserFarmAssignments
                .AsNoTracking()
                .Where(ufa => ufa.UserId == user.Id)
                .Select(ufa => ufa.FarmId)
                .Distinct()
                .ToListAsync(cancellationToken);

            if (farmDb == null)
            {
                return new ResolvedUserFarmAccess
                {
                    IsPlatformAdmin = false,
                    IsUnrestrictedOwner = false,
                    AllowedFarmIds = assignedFarmIds.OrderBy(id => id).ToList(),
                    AllowedFarmNames = new List<string>()
                };
            }

            var employeeFarmsQuery = farmDb.Farms.AsNoTracking();
            employeeFarmsQuery = tenantId != null
                ? employeeFarmsQuery.Where(f => f.TenantId == tenantId)
                : employeeFarmsQuery.Where(f => f.TenantId == null);

            if (assignedFarmIds.Count > 0)
            {
                employeeFarmsQuery = employeeFarmsQuery.Where(f => assignedFarmIds.Contains(f.Id));
            }
            else if (user.FarmerId.HasValue && user.FarmerId.Value > 0)
            {
                var farmerId = user.FarmerId.Value;
                employeeFarmsQuery = employeeFarmsQuery.Where(f => f.FarmerId == farmerId);
            }
            else
            {
                // Fail-closed: no explicit farm assignments and no linked FarmerId
                return new ResolvedUserFarmAccess
                {
                    IsPlatformAdmin = false,
                    IsUnrestrictedOwner = false,
                    AllowedFarmIds = new List<int>(),
                    AllowedFarmNames = new List<string>()
                };
            }

            var resolvedFarms = await employeeFarmsQuery
                .Select(f => new { f.Id, f.FarmName })
                .ToListAsync(cancellationToken);

            return new ResolvedUserFarmAccess
            {
                IsPlatformAdmin = false,
                IsUnrestrictedOwner = false,
                AllowedFarmIds = resolvedFarms.Select(f => f.Id).Distinct().OrderBy(id => id).ToList(),
                AllowedFarmNames = resolvedFarms.Select(f => f.FarmName).Where(n => !string.IsNullOrWhiteSpace(n)).Distinct(StringComparer.OrdinalIgnoreCase).ToList()
            };
        }
    }
}

using AgriMan.Api.Data;
using AgriMan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Api.Services
{
    /// <summary>
    /// Shared transaction and catalog validation helpers for Settings controllers.
    /// </summary>
    public static class SettingsControllerHelper
    {
        private static readonly Dictionary<string, string[]> ModuleAliases = new(StringComparer.OrdinalIgnoreCase)
        {
            ["Farmers"] = new[] { "Farmers.Manage" },
            ["Crops"] = new[] { "Crops.Manage" },
            ["Income"] = new[] { "Income.Manage" },
            ["Expenditure"] = new[] { "Expenses.Manage" },
            ["Purchase"] = new[] { "Purchases.Manage" },
            ["Audit Log"] = new[] { "AuditLogs.View", "audit.view" }
        };

        /// <summary>
        /// Runs an operation inside an explicit database transaction compatible with MySQL retry execution strategies.
        /// </summary>
        public static async Task<T> ExecuteInTransactionAsync<T>(ApplicationDbContext context, Func<Task<T>> operation)
        {
            if (!context.Database.IsRelational())
            {
                return await operation();
            }

            var strategy = context.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(async () =>
            {
                await using var tx = await context.Database.BeginTransactionAsync();
                try
                {
                    var result = await operation();
                    await tx.CommitAsync();
                    return result;
                }
                catch
                {
                    await tx.RollbackAsync();
                    throw;
                }
            });
        }

        /// <summary>
        /// Resolves requested permission IDs or names strictly against existing seeded permissions without auto-creating new rows.
        /// </summary>
        public static async Task<(List<Permission> Permissions, List<string> Unknown)> ResolveStrictPermissionsAsync(
            ApplicationDbContext context,
            List<int>? permissionIds,
            List<string>? permissionNames)
        {
            var allPerms = await context.Permissions.AsNoTracking().ToListAsync();
            var resolved = new List<Permission>();
            var unknown = new List<string>();

            if (permissionIds != null && permissionIds.Count > 0)
            {
                var byId = allPerms.ToDictionary(p => p.Id);
                foreach (var pid in permissionIds.Distinct())
                {
                    if (byId.TryGetValue(pid, out var perm))
                    {
                        resolved.Add(perm);
                    }
                    else
                    {
                        unknown.Add($"Id:{pid}");
                    }
                }
            }

            if (permissionNames != null && permissionNames.Count > 0)
            {
                var cleanedNames = permissionNames
                    .Where(n => !string.IsNullOrWhiteSpace(n))
                    .Select(n => n.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();

                if (cleanedNames.Any(n =>
                    n.Equals("All", StringComparison.OrdinalIgnoreCase) ||
                    n.Equals("All modules", StringComparison.OrdinalIgnoreCase) ||
                    n.Equals("All permissions", StringComparison.OrdinalIgnoreCase) ||
                    n == "*"))
                {
                    return (allPerms, unknown);
                }

                foreach (var rawName in cleanedNames)
                {
                    var lower = rawName.ToLowerInvariant();
                    var matched = allPerms
                        .Where(p => p.Name.ToLowerInvariant() == lower)
                        .ToList();

                    if (matched.Count == 0 && ModuleAliases.TryGetValue(rawName, out var aliasTargets))
                    {
                        matched = allPerms
                            .Where(p => aliasTargets.Any(a => a.Equals(p.Name, StringComparison.OrdinalIgnoreCase)))
                            .ToList();
                    }

                    // Allow safe module-name expansion only for non-Settings modules to prevent accidental privilege escalation
                    if (matched.Count == 0 && !lower.Equals("settings", StringComparison.OrdinalIgnoreCase))
                    {
                        matched = allPerms
                            .Where(p => p.Module.ToLowerInvariant() == lower)
                            .ToList();
                    }

                    if (matched.Count > 0)
                    {
                        resolved.AddRange(matched);
                    }
                    else
                    {
                        unknown.Add(rawName);
                    }
                }
            }

            return (resolved.GroupBy(p => p.Id).Select(g => g.First()).ToList(), unknown);
        }
    }
}

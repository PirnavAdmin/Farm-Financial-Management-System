using AgriMan.Api.Models;

namespace AgriMan.Api.Services
{
    public sealed class EffectivePermissionBreakdown
    {
        public List<string> RolePermissions { get; init; } = new();
        public List<string> AllowPermissions { get; init; } = new();
        public List<string> DenyPermissions { get; init; } = new();
        public List<string> EffectivePermissions { get; init; } = new();
    }

    /// <summary>
    /// Single source of truth for evaluating effective permissions with explicit Deny precedence:
    /// Effective = (ActiveRolePermissions ∪ DirectAllowPermissions) \ DirectDenyPermissions.
    /// </summary>
    public static class EffectivePermissionResolver
    {
        public const string EffectAllow = "Allow";
        public const string EffectDeny = "Deny";

        public static string NormalizeEffect(string? effect)
        {
            if (string.Equals(effect?.Trim(), EffectDeny, StringComparison.OrdinalIgnoreCase))
            {
                return EffectDeny;
            }
            return EffectAllow;
        }

        public static bool IsDenyEffect(string? effect)
            => string.Equals(effect?.Trim(), EffectDeny, StringComparison.OrdinalIgnoreCase);

        public static EffectivePermissionBreakdown Resolve(User user, bool activeRolesOnly = true)
        {
            if (user == null)
            {
                return new EffectivePermissionBreakdown();
            }

            var rolePerms = user.UserRoles
                .Where(ur => ur.Role != null && (!activeRolesOnly || ur.Role.IsActive))
                .Where(ur => ur.Role.RolePermissions != null)
                .SelectMany(ur => ur.Role.RolePermissions)
                .Where(rp => rp.Permission != null && !string.IsNullOrWhiteSpace(rp.Permission.Name))
                .Select(rp => rp.Permission.Name.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
                .ToList();

            var allowPerms = user.UserPermissions
                .Where(up => up.Permission != null && !string.IsNullOrWhiteSpace(up.Permission.Name) && !IsDenyEffect(up.Effect))
                .Select(up => up.Permission.Name.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
                .ToList();

            var denyPerms = user.UserPermissions
                .Where(up => up.Permission != null && !string.IsNullOrWhiteSpace(up.Permission.Name) && IsDenyEffect(up.Effect))
                .Select(up => up.Permission.Name.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
                .ToList();

            var denySet = new HashSet<string>(denyPerms, StringComparer.OrdinalIgnoreCase);

            var effectivePerms = rolePerms
                .Concat(allowPerms)
                .Where(p => !denySet.Contains(p))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
                .ToList();

            return new EffectivePermissionBreakdown
            {
                RolePermissions = rolePerms,
                AllowPermissions = allowPerms,
                DenyPermissions = denyPerms,
                EffectivePermissions = effectivePerms
            };
        }
    }
}

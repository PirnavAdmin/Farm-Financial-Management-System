using System.Security.Claims;
using AgriMan.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Unified.Api.Services.SuperAdmin;

/// <summary>
/// Authorization requirement restricting access to active Platform SuperAdmin / Administrator users.
/// </summary>
public sealed class SuperAdminRequirement : IAuthorizationRequirement
{
}

public sealed class SuperAdminAuthorizationHandler : AuthorizationHandler<SuperAdminRequirement>
{
    private static readonly HashSet<string> AllowedRoles = new(StringComparer.OrdinalIgnoreCase)
    {
        "SuperAdmin",
        "Super Admin",
        "Administrator",
        "Admin"
    };

    private readonly IServiceScopeFactory _scopeFactory;

    public SuperAdminAuthorizationHandler(IServiceScopeFactory scopeFactory)
    {
        _scopeFactory = scopeFactory;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        SuperAdminRequirement requirement)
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
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (user == null || !user.IsActive || user.IsDeleted)
        {
            return;
        }

        var hasAllowedRole = user.UserRoles.Any(ur =>
            ur.Role != null &&
            ur.Role.IsActive &&
            AllowedRoles.Contains(ur.Role.Name.Trim()));

        if (hasAllowedRole)
        {
            context.Succeed(requirement);
        }
    }
}

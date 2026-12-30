using System.Security.Claims;
using AgriMan.Api.Data;
using AgriMan.Unified.Api.Data.SuperAdmin;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Unified.Api.Services.SuperAdmin;

/// <summary>
/// Enforces platform-wide and company-level module availability on protected tenant API routes.
/// SuperAdmin management endpoints (/api/super-admin/*) and authentication endpoints bypass this gate.
/// </summary>
public sealed class ModuleAccessMiddleware
{
    private readonly RequestDelegate _next;

    public ModuleAccessMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext context, ApplicationDbContext db)
    {
        if (context.User?.Identity?.IsAuthenticated != true)
        {
            await _next(context);
            return;
        }

        var moduleKey = SuperAdminModuleCatalog.ResolveModuleForRequestPath(context.Request.Path.Value);
        if (string.IsNullOrWhiteSpace(moduleKey))
        {
            await _next(context);
            return;
        }

        // Lookup platform module configuration; if not seeded yet (e.g. minimal unit-test DB), allow.
        var platformModule = await db.PlatformModules
            .AsNoTracking()
            .FirstOrDefaultAsync(m => m.Key.ToLower() == moduleKey.ToLower());

        if (platformModule != null && !platformModule.IsEnabled)
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsJsonAsync(new
            {
                error = "MODULE_DISABLED_GLOBALLY",
                moduleKey = platformModule.Key,
                moduleName = platformModule.Name,
                message = $"The '{platformModule.Name}' module is currently disabled across the platform."
            });
            return;
        }

        var idClaim = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (int.TryParse(idClaim, out var userId) && userId > 0)
        {
            var user = await db.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == userId);

            if (user != null)
            {
                Models.SuperAdmin.TenantCompany? company = null;
                if (user.CompanyId.HasValue)
                {
                    company = await db.TenantCompanies
                        .AsNoTracking()
                        .FirstOrDefaultAsync(c => c.Id == user.CompanyId.Value);
                }
                else if (!string.IsNullOrWhiteSpace(user.TenantId))
                {
                    var tid = user.TenantId.Trim();
                    company = await db.TenantCompanies
                        .AsNoTracking()
                        .FirstOrDefaultAsync(c => c.TenantId == tid || c.Code == tid);
                }

                if (company != null)
                {
                    var isPlatformAdmin = context.User.Claims.Any(c =>
                        (c.Type == ClaimTypes.Role || c.Type == "role") &&
                        (c.Value.Equals("SuperAdmin", StringComparison.OrdinalIgnoreCase) ||
                         c.Value.Equals("Super Admin", StringComparison.OrdinalIgnoreCase) ||
                         c.Value.Equals("Administrator", StringComparison.OrdinalIgnoreCase)));

                    if (!isPlatformAdmin && !company.Status.Equals("Active", StringComparison.OrdinalIgnoreCase))
                    {
                        context.Response.StatusCode = StatusCodes.Status403Forbidden;
                        context.Response.ContentType = "application/json";
                        await context.Response.WriteAsJsonAsync(new
                        {
                            error = "COMPANY_INACTIVE",
                            companyId = company.Id,
                            companyName = company.Name,
                            status = company.Status,
                            message = $"Company '{company.Name}' is currently {company.Status}. Access is restricted."
                        });
                        return;
                    }

                    var companyModule = await db.CompanyModules
                        .AsNoTracking()
                        .FirstOrDefaultAsync(cm =>
                            cm.CompanyId == company.Id &&
                            cm.ModuleKey.ToLower() == moduleKey.ToLower());

                    if (companyModule != null && !companyModule.IsEnabled)
                    {
                        var modName = platformModule?.Name ?? SuperAdminModuleCatalog.GetDefinition(moduleKey)?.Name ?? moduleKey;
                        context.Response.StatusCode = StatusCodes.Status403Forbidden;
                        context.Response.ContentType = "application/json";
                        await context.Response.WriteAsJsonAsync(new
                        {
                            error = "MODULE_DISABLED_FOR_COMPANY",
                            moduleKey,
                            moduleName = modName,
                            companyId = company.Id,
                            companyName = company.Name,
                            message = $"The '{modName}' module is disabled for {company.Name}."
                        });
                        return;
                    }
                }
            }
        }

        await _next(context);
    }
}

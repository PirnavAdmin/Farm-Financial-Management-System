using AgriMan.Api.Data;
using AgriMan.Unified.Api.DTOs.SuperAdmin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Unified.Api.Controllers.SuperAdmin;

[ApiController]
[Authorize(Policy = "SuperAdminOnly")]
[Route("api/super-admin/dashboard")]
[Route("api/v1/super-admin/dashboard")]
[Produces("application/json")]
public class SuperAdminDashboardController : ControllerBase
{
    private readonly ApplicationDbContext _context;

    public SuperAdminDashboardController(ApplicationDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> GetDashboard(CancellationToken cancellationToken)
    {
        var companies = await _context.TenantCompanies
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        var users = await _context.Users
            .AsNoTracking()
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Role)
            .ToListAsync(cancellationToken);

        var userCountsByTenant = users
            .Where(u => !string.IsNullOrWhiteSpace(u.TenantId))
            .GroupBy(u => u.TenantId!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Count(), StringComparer.OrdinalIgnoreCase);

        var activeFarmOwners = users.Count(u =>
            u.IsActive &&
            u.UserRoles.Any(ur => ur.Role != null &&
                ur.Role.Name.Equals("Farm Owner", StringComparison.OrdinalIgnoreCase)));

        var recentCompanies = companies
            .OrderByDescending(c => c.RegistrationDate)
            .ThenByDescending(c => c.Id)
            .Take(5)
            .Select(c => new SuperAdminCompanyDto
            {
                Id = c.Id,
                Code = c.Code,
                TenantId = c.TenantId,
                Name = c.Name,
                Type = c.Type,
                RegistrationNumber = c.RegistrationNumber,
                OwnerUserId = c.OwnerUserId,
                OwnerName = c.OwnerName,
                Email = c.Email,
                Phone = c.Phone,
                AltContact = c.AltContact,
                Address = c.Address,
                PhotoName = c.PhotoName,
                RegistrationDate = c.RegistrationDate.ToString("yyyy-MM-dd"),
                Status = c.Status,
                StatusReason = c.StatusReason,
                ApprovedAt = c.ApprovedAt,
                UserCount = userCountsByTenant.TryGetValue(c.TenantId, out var cnt) ? cnt : 0
            })
            .ToList();

        var recentLogs = await _context.AuditLogs
            .AsNoTracking()
            .OrderByDescending(a => a.CreatedAt)
            .Take(10)
            .ToListAsync(cancellationToken);

        var recentActivity = recentLogs.Select(a => new SuperAdminActivityItemDto
        {
            Id = a.Id,
            Text = !string.IsNullOrWhiteSpace(a.Details)
                ? a.Details!
                : $"{a.ActorName ?? "System"} performed {a.Action} on {a.EntityType} {a.EntityId}".Trim(),
            Meta = $"{FormatRelativeTime(a.CreatedAt)} • {a.EntityType}",
            Action = a.Action,
            CreatedAt = a.CreatedAt
        }).ToList();

        return Ok(new SuperAdminDashboardDto
        {
            TotalCompanies = companies.Count,
            ActiveCompanies = companies.Count(c => c.Status.Equals("Active", StringComparison.OrdinalIgnoreCase)),
            SuspendedCompanies = companies.Count(c => c.Status.Equals("Suspended", StringComparison.OrdinalIgnoreCase)),
            PendingApprovals = companies.Count(c => c.Status.Equals("Pending Approval", StringComparison.OrdinalIgnoreCase)),
            OrganizationCompanies = companies.Count(c => c.Type.Equals("Organization", StringComparison.OrdinalIgnoreCase)),
            IndividualCompanies = companies.Count(c => c.Type.Equals("Individual", StringComparison.OrdinalIgnoreCase)),
            TotalUsers = users.Count,
            ActiveFarmOwners = activeFarmOwners,
            IndividualUsers = users.Count(u => string.IsNullOrWhiteSpace(u.TenantId)),
            RecentCompanies = recentCompanies,
            RecentActivity = recentActivity
        });
    }

    private static string FormatRelativeTime(DateTime utcTime)
    {
        var diff = DateTime.UtcNow - utcTime;
        if (diff.TotalMinutes < 1) return "Just now";
        if (diff.TotalMinutes < 60) return $"{(int)diff.TotalMinutes} min(s) ago";
        if (diff.TotalHours < 24) return $"{(int)diff.TotalHours} hour(s) ago";
        if (diff.TotalDays < 7) return $"{(int)diff.TotalDays} day(s) ago";
        return utcTime.ToString("yyyy-MM-dd");
    }
}

using System.Text;
using AgriMan.Api.Data;
using AgriMan.Api.DTOs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Api.Controllers
{
    [ApiController]
    [Authorize(Policy = "SettingsAuditRead")]
    [Route("api/audit-logs")]
    [Route("api/v1/audit-logs")]
    [Produces("application/json")]
    public class AuditLogsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly Services.IAuditService? _auditService;

        private static readonly Dictionary<string, string[]> ActionSynonyms = new(StringComparer.OrdinalIgnoreCase)
        {
            ["created"] = new[] { "CREATE", "REGISTER" },
            ["create"] = new[] { "CREATE", "REGISTER" },
            ["updated"] = new[] { "UPDATE", "ASSIGN_ROLES", "ASSIGN_PERMISSIONS", "UPDATE_PHOTO", "ACTIVATE", "DEACTIVATE", "CHANGE_PASSWORD", "RESET_PASSWORD" },
            ["update"] = new[] { "UPDATE", "ASSIGN_ROLES", "ASSIGN_PERMISSIONS", "UPDATE_PHOTO", "ACTIVATE", "DEACTIVATE" },
            ["deleted"] = new[] { "DELETE", "DELETE_PHOTO" },
            ["delete"] = new[] { "DELETE", "DELETE_PHOTO" },
            ["signed in"] = new[] { "LOGIN", "REGISTER" },
            ["login"] = new[] { "LOGIN" },
            ["exported"] = new[] { "EXPORT_CSV", "EXPORT_EXCEL", "EXPORT_PDF", "EXPORT" },
            ["export"] = new[] { "EXPORT_CSV", "EXPORT_EXCEL", "EXPORT_PDF", "EXPORT" }
        };

        public AuditLogsController(ApplicationDbContext context, Services.IAuditService? auditService = null)
        {
            _context = context;
            _auditService = auditService;
        }

        /// <summary>
        /// Return distinct action and entityType filter values available for the caller's scope
        /// </summary>
        [HttpGet("filters")]
        public async Task<IActionResult> GetFilters()
        {
            var query = ApplyTenantScope(_context.AuditLogs.AsNoTracking());
            var actions = await query.Select(a => a.Action).Distinct().OrderBy(a => a).ToListAsync();
            var entityTypes = await query.Select(a => a.EntityType).Distinct().OrderBy(e => e).ToListAsync();
            return Ok(new { actions, entityTypes });
        }

        /// <summary>
        /// Filter and paginate security and administrative audit trail
        /// </summary>
        [HttpGet]
        [ProducesResponseType(typeof(PaginatedResultDto<AuditLogResponseDto>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetAuditLogs(
            [FromQuery] string? entityType = null,
            [FromQuery] string? action = null,
            [FromQuery] int? actorUserId = null,
            [FromQuery] string? search = null,
            [FromQuery] DateTime? fromDate = null,
            [FromQuery] DateTime? toDate = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 15)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);

            var query = BuildFilteredQuery(entityType, action, actorUserId, search, fromDate, toDate);
            var totalCount = await query.CountAsync();

            var items = await query
                .OrderByDescending(a => a.CreatedAt)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(a => new AuditLogResponseDto
                {
                    Id = a.Id,
                    ActorUserId = a.ActorUserId,
                    ActorName = a.ActorName,
                    Action = a.Action,
                    EntityType = a.EntityType,
                    EntityId = a.EntityId,
                    Details = a.Details,
                    IpAddress = a.IpAddress,
                    TenantId = a.TenantId,
                    CompanyName = a.CompanyName,
                    CreatedAt = a.CreatedAt
                })
                .ToListAsync();

            return Ok(new PaginatedResultDto<AuditLogResponseDto>
            {
                Items = items,
                TotalCount = totalCount,
                Page = page,
                PageSize = pageSize
            });
        }

        /// <summary>
        /// Export filtered audit logs as CSV
        /// </summary>
        [HttpGet("export/csv")]
        [Produces("text/csv")]
        public async Task<IActionResult> ExportCsv(
            [FromQuery] string? entityType = null,
            [FromQuery] string? action = null,
            [FromQuery] int? actorUserId = null,
            [FromQuery] string? search = null,
            [FromQuery] DateTime? fromDate = null,
            [FromQuery] DateTime? toDate = null)
        {
            var rows = await BuildFilteredQuery(entityType, action, actorUserId, search, fromDate, toDate)
                .OrderByDescending(a => a.CreatedAt)
                .Take(5000)
                .ToListAsync();

            var sb = new StringBuilder();
            sb.AppendLine("Id,TimestampUtc,ActorUserId,ActorName,Action,EntityType,EntityId,Details,IpAddress");

            foreach (var r in rows)
            {
                sb.AppendLine(string.Join(",",
                    r.Id,
                    CsvEscape(r.CreatedAt.ToString("O")),
                    r.ActorUserId?.ToString() ?? string.Empty,
                    CsvEscape(r.ActorName),
                    CsvEscape(r.Action),
                    CsvEscape(r.EntityType),
                    CsvEscape(r.EntityId),
                    CsvEscape(r.Details),
                    CsvEscape(r.IpAddress)));
            }

            if (_auditService != null)
            {
                var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
                var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
                await _auditService.LogActionAsync(actorId, actorName, "EXPORT_CSV", "AuditLog", null, $"Exported {rows.Count} audit log records to CSV.", ip);
            }

            var bytes = Encoding.UTF8.GetBytes(sb.ToString());
            return File(bytes, "text/csv", $"audit-logs-{DateTime.UtcNow:yyyyMMdd-HHmmss}.csv");
        }

        private IQueryable<Models.AuditLog> ApplyTenantScope(IQueryable<Models.AuditLog> query)
        {
            var isSuperAdmin = User?.IsInRole("Super Admin") == true || User?.IsInRole("SuperAdmin") == true;
            if (isSuperAdmin) return query;
            var tenantId = User?.FindFirst("TenantId")?.Value ?? User?.FindFirst("tenant_id")?.Value;
            if (!string.IsNullOrWhiteSpace(tenantId))
            {
                var trimmed = tenantId.Trim();
                return query.Where(a => a.TenantId == trimmed);
            }
            var isPlatformAdmin = User?.IsInRole("Administrator") == true || User?.IsInRole("Admin") == true;
            if (isPlatformAdmin) return query;
            // Fail-closed: non-admin without tenant sees only their own audit events
            var idClaim = User?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            return int.TryParse(idClaim, out var uid) ? query.Where(a => a.ActorUserId == uid) : query.Where(_ => false);
        }

        private IQueryable<Models.AuditLog> BuildFilteredQuery(
            string? entityType,
            string? action,
            int? actorUserId,
            string? search,
            DateTime? fromDate,
            DateTime? toDate)
        {
            var query = ApplyTenantScope(_context.AuditLogs.AsNoTracking());

            if (!string.IsNullOrWhiteSpace(entityType))
            {
                var et = entityType.Trim().ToLower();
                query = query.Where(a => a.EntityType.ToLower() == et);
            }

            if (!string.IsNullOrWhiteSpace(action) && !action.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                var trimmedAction = action.Trim();
                if (ActionSynonyms.TryGetValue(trimmedAction, out var synonyms))
                {
                    var lowerSet = synonyms.Select(s => s.ToLowerInvariant()).ToList();
                    query = query.Where(a => lowerSet.Contains(a.Action.ToLower()));
                }
                else
                {
                    var act = trimmedAction.ToLower();
                    query = query.Where(a => a.Action.ToLower() == act);
                }
            }

            if (actorUserId.HasValue)
            {
                query = query.Where(a => a.ActorUserId == actorUserId.Value);
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(a =>
                    (a.ActorName != null && a.ActorName.ToLower().Contains(s)) ||
                    a.Action.ToLower().Contains(s) ||
                    a.EntityType.ToLower().Contains(s) ||
                    (a.Details != null && a.Details.ToLower().Contains(s)) ||
                    (a.IpAddress != null && a.IpAddress.ToLower().Contains(s)));
            }

            if (fromDate.HasValue)
            {
                query = query.Where(a => a.CreatedAt >= fromDate.Value);
            }

            if (toDate.HasValue)
            {
                if (toDate.Value.TimeOfDay == TimeSpan.Zero)
                {
                    var endExclusive = toDate.Value.Date.AddDays(1);
                    query = query.Where(a => a.CreatedAt < endExclusive);
                }
                else
                {
                    query = query.Where(a => a.CreatedAt <= toDate.Value);
                }
            }

            return query;
        }

        private static string CsvEscape(string? value)
        {
            if (string.IsNullOrEmpty(value)) return "\"\"";
            var sanitized = value;
            if (sanitized[0] == '=' || sanitized[0] == '+' || sanitized[0] == '-' ||
                sanitized[0] == '@' || sanitized[0] == '\t' || sanitized[0] == '\r')
            {
                sanitized = "'" + sanitized;
            }
            return $"\"{sanitized.Replace("\"", "\"\"")}\"";
        }
    }
}

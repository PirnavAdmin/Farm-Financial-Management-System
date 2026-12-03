using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using AgriMan.Unified.Api.DTOs.Notifications;
using AgriMan.Unified.Api.Services.Notifications;
using Microsoft.AspNetCore.Mvc;

namespace AgriMan.Unified.Api.Controllers.Notifications;

/// <summary>
/// Unified Notifications API aggregating live farm, inventory, finance, sales, and crop alerts
/// with persistent per-user read/cleared state and notification preferences in MySQL.
/// </summary>
[ApiController]
[Route("api/[controller]")]
[Route("api/v1/[controller]")]
[Produces("application/json")]
public class NotificationsController : ControllerBase
{
    private readonly INotificationsService _notificationsService;

    public NotificationsController(INotificationsService notificationsService)
    {
        _notificationsService = notificationsService;
    }

    private int ResolveUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
                  ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return int.TryParse(raw, out var uid) && uid > 0 ? uid : 0;
    }

    /// <summary>
    /// Get live project notifications with optional category, status, search, and limit filters.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(NotificationFeedResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationFeedResponseDto>> GetNotifications(
        [FromQuery] string? category = null,
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        [FromQuery] int? limit = null,
        [FromQuery] bool includeCleared = true,
        CancellationToken cancellationToken = default)
    {
        var result = await _notificationsService.GetNotificationsAsync(
            ResolveUserId(),
            category,
            status,
            search,
            limit,
            includeCleared,
            cancellationToken);

        return Ok(result);
    }

    /// <summary>
    /// Get current unread notification count for Sidebar and Navbar badges.
    /// </summary>
    [HttpGet("unread-count")]
    [ProducesResponseType(typeof(NotificationUnreadCountDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationUnreadCountDto>> GetUnreadCount(CancellationToken cancellationToken = default)
    {
        var result = await _notificationsService.GetUnreadCountAsync(ResolveUserId(), cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Mark a single notification as read.
    /// </summary>
    [HttpPost("{id}/read")]
    [HttpPatch("{id}/read")]
    [ProducesResponseType(typeof(NotificationUnreadCountDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationUnreadCountDto>> MarkRead(string id, CancellationToken cancellationToken = default)
    {
        var result = await _notificationsService.MarkReadAsync(ResolveUserId(), Uri.UnescapeDataString(id), isRead: true, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Mark a single notification as unread.
    /// </summary>
    [HttpPost("{id}/unread")]
    [HttpPatch("{id}/unread")]
    [ProducesResponseType(typeof(NotificationUnreadCountDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationUnreadCountDto>> MarkUnread(string id, CancellationToken cancellationToken = default)
    {
        var result = await _notificationsService.MarkReadAsync(ResolveUserId(), Uri.UnescapeDataString(id), isRead: false, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Mark all (or specified) notifications as read.
    /// </summary>
    [HttpPost("mark-all-read")]
    [ProducesResponseType(typeof(NotificationUnreadCountDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationUnreadCountDto>> MarkAllRead(
        [FromBody] BulkNotificationIdsRequest? request = null,
        CancellationToken cancellationToken = default)
    {
        var result = await _notificationsService.MarkAllReadAsync(ResolveUserId(), request?.Ids, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Clear notifications from the Navbar bell dropdown while preserving audit/full feed history.
    /// </summary>
    [HttpPost("clear-all")]
    [ProducesResponseType(typeof(NotificationUnreadCountDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationUnreadCountDto>> ClearAll(
        [FromBody] BulkNotificationIdsRequest? request = null,
        CancellationToken cancellationToken = default)
    {
        var result = await _notificationsService.ClearAllAsync(ResolveUserId(), request?.Ids, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Get saved notification category preferences for the current user.
    /// </summary>
    [HttpGet("preferences")]
    [ProducesResponseType(typeof(NotificationPreferencesDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationPreferencesDto>> GetPreferences(CancellationToken cancellationToken = default)
    {
        var prefs = await _notificationsService.GetPreferencesAsync(ResolveUserId(), cancellationToken);
        return Ok(prefs);
    }

    /// <summary>
    /// Update and persist notification category preferences for the current user.
    /// </summary>
    [HttpPut("preferences")]
    [HttpPost("preferences")]
    [ProducesResponseType(typeof(NotificationPreferencesDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationPreferencesDto>> SavePreferences(
        [FromBody] NotificationPreferencesDto request,
        CancellationToken cancellationToken = default)
    {
        var prefs = await _notificationsService.SavePreferencesAsync(ResolveUserId(), request, cancellationToken);
        return Ok(prefs);
    }
}

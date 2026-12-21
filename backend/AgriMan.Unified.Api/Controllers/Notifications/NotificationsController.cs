using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using AgriMan.Unified.Api.DTOs.Notifications;
using AgriMan.Unified.Api.Services.Notifications;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriMan.Unified.Api.Controllers.Notifications;

/// <summary>
/// Unified Notifications API aggregating live farm, inventory, finance, sales, and crop alerts
/// with persistent per-user read/cleared/deleted state, preferences, and real-time SignalR pushes.
/// </summary>
[Authorize]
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

    private int? ResolveUserId()
    {
        var raw = User?.FindFirstValue(ClaimTypes.NameIdentifier)
                  ?? User?.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return int.TryParse(raw, out var uid) && uid > 0 ? uid : null;
    }

    /// <summary>
    /// Get live project notifications with optional category, status, date range, search, pagination, and limit filters.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(NotificationFeedResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationFeedResponseDto>> GetNotifications(
        [FromQuery] string? category = null,
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        [FromQuery] int? limit = null,
        [FromQuery] bool includeCleared = true,
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] int? page = null,
        [FromQuery] int? pageSize = null,
        CancellationToken cancellationToken = default)
    {
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var result = await _notificationsService.GetNotificationsAsync(
            userId.Value,
            category,
            status,
            search,
            limit,
            includeCleared,
            cancellationToken,
            fromDate,
            toDate,
            page,
            pageSize);

        return Ok(result);
    }

    /// <summary>
    /// Get current unread notification count for Sidebar and Navbar badges.
    /// </summary>
    [HttpGet("unread-count")]
    [ProducesResponseType(typeof(NotificationUnreadCountDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationUnreadCountDto>> GetUnreadCount(CancellationToken cancellationToken = default)
    {
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var result = await _notificationsService.GetUnreadCountAsync(userId.Value, cancellationToken);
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
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var result = await _notificationsService.MarkReadAsync(userId.Value, Uri.UnescapeDataString(id), isRead: true, cancellationToken);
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
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var result = await _notificationsService.MarkReadAsync(userId.Value, Uri.UnescapeDataString(id), isRead: false, cancellationToken);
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
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var result = await _notificationsService.MarkAllReadAsync(userId.Value, request?.Ids, cancellationToken);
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
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var result = await _notificationsService.ClearAllAsync(userId.Value, request?.Ids, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Permanently dismiss/delete a single notification for the current user.
    /// </summary>
    [HttpDelete("{id}")]
    [ProducesResponseType(typeof(NotificationUnreadCountDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationUnreadCountDto>> DeleteNotification(string id, CancellationToken cancellationToken = default)
    {
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var result = await _notificationsService.DeleteNotificationAsync(userId.Value, Uri.UnescapeDataString(id), cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Permanently dismiss/delete a batch of notifications for the current user.
    /// </summary>
    [HttpPost("delete-batch")]
    [ProducesResponseType(typeof(NotificationUnreadCountDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationUnreadCountDto>> DeleteBatch(
        [FromBody] BulkNotificationIdsRequest? request = null,
        CancellationToken cancellationToken = default)
    {
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var result = await _notificationsService.DeleteBatchAsync(userId.Value, request?.Ids, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Get saved notification category preferences for the current user.
    /// </summary>
    [HttpGet("preferences")]
    [ProducesResponseType(typeof(NotificationPreferencesDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationPreferencesDto>> GetPreferences(CancellationToken cancellationToken = default)
    {
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var prefs = await _notificationsService.GetPreferencesAsync(userId.Value, cancellationToken);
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
        var userId = ResolveUserId();
        if (!userId.HasValue) return Unauthorized(new { message = "Valid authenticated user ID is required." });

        var prefs = await _notificationsService.SavePreferencesAsync(userId.Value, request, cancellationToken);
        return Ok(prefs);
    }
}

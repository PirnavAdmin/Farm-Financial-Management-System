using AgriMan.Unified.Api.DTOs.Notifications;

namespace AgriMan.Unified.Api.Services.Notifications;

/// <summary>
/// Aggregates live project alerts across modules and persists per-user read/cleared/deleted states and preferences.
/// </summary>
public interface INotificationsService
{
    Task<NotificationFeedResponseDto> GetNotificationsAsync(
        int userId,
        string? category = null,
        string? status = null,
        string? search = null,
        int? limit = null,
        bool includeCleared = true,
        CancellationToken cancellationToken = default,
        DateTime? fromDate = null,
        DateTime? toDate = null,
        int? page = null,
        int? pageSize = null);

    Task<NotificationUnreadCountDto> GetUnreadCountAsync(
        int userId,
        CancellationToken cancellationToken = default);

    Task<NotificationUnreadCountDto> MarkReadAsync(
        int userId,
        string notificationId,
        bool isRead,
        CancellationToken cancellationToken = default);

    Task<NotificationUnreadCountDto> MarkAllReadAsync(
        int userId,
        IEnumerable<string>? ids = null,
        CancellationToken cancellationToken = default);

    Task<NotificationUnreadCountDto> ClearAllAsync(
        int userId,
        IEnumerable<string>? ids = null,
        CancellationToken cancellationToken = default);

    Task<NotificationUnreadCountDto> DeleteNotificationAsync(
        int userId,
        string notificationId,
        CancellationToken cancellationToken = default);

    Task<NotificationUnreadCountDto> DeleteBatchAsync(
        int userId,
        IEnumerable<string>? ids = null,
        CancellationToken cancellationToken = default);

    Task<NotificationPreferencesDto> GetPreferencesAsync(
        int userId,
        CancellationToken cancellationToken = default);

    Task<NotificationPreferencesDto> SavePreferencesAsync(
        int userId,
        NotificationPreferencesDto request,
        CancellationToken cancellationToken = default);
}

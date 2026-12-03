namespace AgriMan.Unified.Api.DTOs.Notifications;

/// <summary>
/// Single unified project notification item returned to Notifications screen and Navbar bell dropdown.
/// </summary>
public class NotificationItemDto
{
    public string Id { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string TypeLabel { get; set; } = string.Empty;
    public string SourceModule { get; set; } = string.Empty;
    public string TargetNav { get; set; } = string.Empty;
    public string Severity { get; set; } = "info";
    public int Priority { get; set; } = 3;
    public string Icon { get; set; } = "🔔";
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string Date { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public long Timestamp { get; set; }
    public long EventTimestamp { get; set; }
    public bool IsRead { get; set; }
    public bool IsCleared { get; set; }
    public DateTime? ReadAt { get; set; }
}

/// <summary>
/// Paginated/filtered notifications feed payload including unread metrics and category counts.
/// </summary>
public class NotificationFeedResponseDto
{
    public List<NotificationItemDto> Items { get; set; } = new();
    public int TotalCount { get; set; }
    public int UnreadCount { get; set; }
    public Dictionary<string, int> CategoryCounts { get; set; } = new();
    public NotificationPreferencesDto Preferences { get; set; } = new();
}

/// <summary>
/// Lightweight unread badge count payload for Sidebar and Navbar polling.
/// </summary>
public class NotificationUnreadCountDto
{
    public int UnreadCount { get; set; }
    public int TotalCount { get; set; }
}

/// <summary>
/// User notification toggle preferences.
/// </summary>
public class NotificationPreferencesDto
{
    public bool General { get; set; } = true;
    public bool Payments { get; set; } = true;
    public bool Loans { get; set; } = true;
    public bool LowStock { get; set; } = true;
    public bool Security { get; set; } = true;
}

/// <summary>
/// Optional batch IDs payload for mark-all-read or clear-all operations.
/// </summary>
public class BulkNotificationIdsRequest
{
    public List<string>? Ids { get; set; }
}

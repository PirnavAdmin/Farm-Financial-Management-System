using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FarmManagementApi.Models;

/// <summary>
/// Persists per-user read, cleared, and soft-deleted state for live project notifications in MySQL.
/// </summary>
[Table("notification_states")]
public class NotificationState
{
    [Key]
    public int Id { get; set; }

    public int UserId { get; set; } = 0;

    [Required]
    [MaxLength(150)]
    public string NotificationKey { get; set; } = string.Empty;

    public bool IsRead { get; set; } = false;

    public bool IsCleared { get; set; } = false;

    public bool IsDeleted { get; set; } = false;

    public DateTime? ReadAt { get; set; }

    public DateTime? ClearedAt { get; set; }

    public DateTime? DeletedAt { get; set; }

    public DateTime FirstSeenAt { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// Persists per-user notification category preferences configured from Navbar Settings.
/// </summary>
[Table("notification_preferences")]
public class NotificationPreference
{
    [Key]
    public int Id { get; set; }

    public int UserId { get; set; } = 0;

    public bool General { get; set; } = true;

    public bool Payments { get; set; } = true;

    public bool Loans { get; set; } = true;

    public bool LowStock { get; set; } = true;

    public bool Security { get; set; } = true;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// Persisted notification record for system/broadcast/custom alerts stored in MySQL.
/// </summary>
[Table("notifications")]
public class NotificationRecord
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(150)]
    public string NotificationKey { get; set; } = string.Empty;

    public int? UserId { get; set; }

    [MaxLength(100)]
    public string? TenantId { get; set; }

    [Required]
    [MaxLength(80)]
    public string Category { get; set; } = "General";

    [MaxLength(80)]
    public string TypeLabel { get; set; } = "System Alert";

    [MaxLength(80)]
    public string SourceModule { get; set; } = "System";

    [MaxLength(80)]
    public string TargetNav { get; set; } = "Dashboard";

    [MaxLength(30)]
    public string Severity { get; set; } = "info";

    public int Priority { get; set; } = 2;

    [MaxLength(16)]
    public string Icon { get; set; } = "🔔";

    [Required]
    [MaxLength(250)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MaxLength(1000)]
    public string Message { get; set; } = string.Empty;

    public bool IsRead { get; set; } = false;

    public bool IsDeleted { get; set; } = false;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

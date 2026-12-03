using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FarmManagementApi.Models;

/// <summary>
/// Persists per-user read and cleared state for live project notifications in MySQL.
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

    public DateTime? ReadAt { get; set; }

    public DateTime? ClearedAt { get; set; }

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

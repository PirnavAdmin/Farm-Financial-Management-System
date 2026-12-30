using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AgriMan.Unified.Api.Models.SuperAdmin;

[Table("platform_integrations")]
public class PlatformIntegration
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    public string Key { get; set; } = string.Empty; // sms, smtp, mandi, webhooks

    [Required]
    [MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(120)]
    public string Provider { get; set; } = string.Empty;

    [Required]
    [MaxLength(40)]
    public string Status { get; set; } = "Not Configured"; // "Connected" | "Pending" | "Not Configured"

    [MaxLength(400)]
    public string? Description { get; set; }

    public bool IsEnabled { get; set; } = false;

    public DateTime? LastCheckedAt { get; set; }

    public DateTime? UpdatedAt { get; set; }
}

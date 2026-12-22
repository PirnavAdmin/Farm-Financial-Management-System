using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AgriMan.Unified.Api.Models.SuperAdmin;

[Table("platform_settings")]
public class PlatformSetting
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int Id { get; set; }

    public int SingletonKey { get; set; } = 1;

    [Required]
    [MaxLength(40)]
    public string OtpChannel { get; set; } = "sms-email"; // "sms-email" | "email" | "sms"

    public int OtpExpiryMinutes { get; set; } = 15;

    public int SessionTimeoutHours { get; set; } = 8;

    [Required]
    [MaxLength(16)]
    public string DefaultLanguage { get; set; } = "en";

    public bool AllowSelfRegistration { get; set; } = true;

    public bool RequireCompanyApproval { get; set; } = true;

    public bool MaintenanceMode { get; set; } = false;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public int? UpdatedByUserId { get; set; }
}

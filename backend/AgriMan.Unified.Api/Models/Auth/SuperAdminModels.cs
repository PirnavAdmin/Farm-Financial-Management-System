using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AgriMan.Api.Models
{
    [Table("companies")]
    public class Company
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [Required]
        [MaxLength(30)]
        public string Code { get; set; } = string.Empty; // e.g. CMP-001

        [Required]
        [MaxLength(150)]
        public string Name { get; set; } = string.Empty;

        [MaxLength(30)]
        public string Type { get; set; } = "Organization"; // Organization | Individual

        [MaxLength(80)]
        public string? RegistrationNumber { get; set; }

        public int? OwnerUserId { get; set; }

        [MaxLength(120)]
        public string? OwnerName { get; set; }

        [MaxLength(150)]
        public string? Email { get; set; }

        [MaxLength(30)]
        public string? Phone { get; set; }

        [MaxLength(30)]
        public string? AltContact { get; set; }

        [MaxLength(255)]
        public string? Address { get; set; }

        [MaxLength(100)]
        public string? Village { get; set; }

        [MaxLength(100)]
        public string? Mandal { get; set; }

        [MaxLength(100)]
        public string? District { get; set; }

        [MaxLength(100)]
        public string? State { get; set; }

        [MaxLength(100)]
        public string? Country { get; set; } = "India";

        [MaxLength(20)]
        public string? PinCode { get; set; }

        [MaxLength(50)]
        public string? TaxNumber { get; set; }

        [MaxLength(20)]
        public string FinancialYear { get; set; } = "2026-2027";

        [MaxLength(10)]
        public string Currency { get; set; } = "INR";

        [MaxLength(50)]
        public string Timezone { get; set; } = "Asia/Kolkata";

        [MaxLength(30)]
        public string Status { get; set; } = "Active"; // Active | Pending Approval | Suspended

        public DateTime RegistrationDate { get; set; } = DateTime.UtcNow;

        [MaxLength(500)]
        public string? LogoUrl { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public DateTime? UpdatedAt { get; set; }
    }

    [Table("platform_modules")]
    public class PlatformModule
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [Required]
        [MaxLength(60)]
        public string ModuleKey { get; set; } = string.Empty;

        [Required]
        [MaxLength(120)]
        public string Name { get; set; } = string.Empty;

        [MaxLength(300)]
        public string? Description { get; set; }

        [MaxLength(60)]
        public string Category { get; set; } = "Core";

        public bool IsGloballyEnabled { get; set; } = true;

        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    }

    [Table("tenant_modules")]
    public class TenantModule
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        public int CompanyId { get; set; }

        [Required]
        [MaxLength(60)]
        public string ModuleKey { get; set; } = string.Empty;

        public bool IsEnabled { get; set; } = true;

        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    }

    [Table("platform_settings")]
    public class PlatformSetting
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [Required]
        [MaxLength(80)]
        public string Key { get; set; } = string.Empty;

        [MaxLength(500)]
        public string Value { get; set; } = string.Empty;

        [MaxLength(250)]
        public string? Description { get; set; }

        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    }

    [Table("integration_configs")]
    public class IntegrationConfig
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [Required]
        [MaxLength(60)]
        public string Key { get; set; } = string.Empty;

        [Required]
        [MaxLength(120)]
        public string Name { get; set; } = string.Empty;

        [MaxLength(80)]
        public string Provider { get; set; } = string.Empty;

        public bool IsEnabled { get; set; } = false;

        [MaxLength(40)]
        public string Status { get; set; } = "Not Configured";

        [MaxLength(300)]
        public string? EndpointUrl { get; set; }

        public string? ConfigJson { get; set; }

        public DateTime? LastTestedAt { get; set; }

        [MaxLength(300)]
        public string? LastTestResult { get; set; }

        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    }
}

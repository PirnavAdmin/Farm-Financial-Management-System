using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AgriMan.Unified.Api.Models.SuperAdmin;

[Table("platform_modules")]
public class PlatformModule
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

    [MaxLength(500)]
    public string? Description { get; set; }

    public bool IsEnabled { get; set; } = true;

    public int SortOrder { get; set; } = 0;

    public DateTime? UpdatedAt { get; set; }
}

[Table("company_modules")]
public class CompanyModule
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int Id { get; set; }

    public int CompanyId { get; set; }

    public virtual TenantCompany? Company { get; set; }

    [Required]
    [MaxLength(60)]
    public string ModuleKey { get; set; } = string.Empty;

    public bool IsEnabled { get; set; } = true;

    public DateTime? UpdatedAt { get; set; }
}

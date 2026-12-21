using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using AgriMan.Api.Models;

namespace AgriMan.Unified.Api.Models.SuperAdmin;

[Table("tenant_companies")]
public class TenantCompany
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int Id { get; set; }

    [Required]
    [MaxLength(30)]
    public string Code { get; set; } = string.Empty; // e.g. "CMP-001"

    [Required]
    [MaxLength(64)]
    public string TenantId { get; set; } = string.Empty; // Linked to users.TenantId

    [Required]
    [MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [Required]
    [MaxLength(30)]
    public string Type { get; set; } = "Organization"; // "Organization" | "Individual"

    [MaxLength(80)]
    public string? RegistrationNumber { get; set; }

    public int? OwnerUserId { get; set; }

    public virtual User? OwnerUser { get; set; }

    [Required]
    [MaxLength(120)]
    public string OwnerName { get; set; } = string.Empty;

    [Required]
    [EmailAddress]
    [MaxLength(150)]
    public string Email { get; set; } = string.Empty;

    [Required]
    [MaxLength(30)]
    public string Phone { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? AltContact { get; set; }

    [Required]
    [MaxLength(500)]
    public string Address { get; set; } = string.Empty;

    [MaxLength(255)]
    public string? PhotoName { get; set; }

    [Required]
    [MaxLength(30)]
    public string Status { get; set; } = "Pending Approval"; // "Pending Approval" | "Active" | "Suspended"

    [MaxLength(500)]
    public string? StatusReason { get; set; }

    public DateTime RegistrationDate { get; set; } = DateTime.UtcNow;

    public DateTime? ApprovedAt { get; set; }

    public int? ApprovedByUserId { get; set; }

    public bool IsDeleted { get; set; } = false;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }

    public virtual ICollection<CompanyModule> CompanyModules { get; set; } = new List<CompanyModule>();
}

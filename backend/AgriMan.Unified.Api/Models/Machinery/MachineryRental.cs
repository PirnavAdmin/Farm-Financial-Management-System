using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace Agriman.Machinery.Api.Models;

[Table("machinery_rentals")]
public class MachineryRental
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int Id { get; set; }

    [Required]
    [MaxLength(40)]
    public string RentalCode { get; set; } = string.Empty;

    public int MachineryId { get; set; }

    [MaxLength(150)]
    public string MachineName { get; set; } = string.Empty;

    public int? FarmerId { get; set; }

    [Required]
    [MaxLength(150)]
    public string FarmerName { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? FarmerContact { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal? LandArea { get; set; }

    [MaxLength(30)]
    public string? LandUnit { get; set; } = "Acres";

    public DateTime StartDateTime { get; set; }

    public DateTime EndDateTime { get; set; }

    [MaxLength(30)]
    public string UsageBasis { get; set; } = "Hourly"; // Hourly | Daily | Per Acre

    [Column(TypeName = "decimal(18,2)")]
    public decimal HourlyDuration { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal Rate { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal TotalCharge { get; set; }

    [MaxLength(200)]
    public string? Purpose { get; set; }

    public string? PhotosJson { get; set; }

    [MaxLength(500)]
    public string? Notes { get; set; }

    [MaxLength(30)]
    public string Status { get; set; } = "Active"; // Scheduled | Active | Completed | Cancelled

    [MaxLength(30)]
    public string PaymentStatus { get; set; } = "Pending"; // Pending | Partial | Paid

    public int? BankAccountId { get; set; }

    public int? CashAccountId { get; set; }

    public int? OwnerUserId { get; set; }

    [MaxLength(64)]
    public string? TenantId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }

    [JsonIgnore]
    [ForeignKey(nameof(MachineryId))]
    public Machinery? Machinery { get; set; }
}

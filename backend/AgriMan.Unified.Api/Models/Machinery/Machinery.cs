using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Agriman.Machinery.Api.Models;

[Table("machinery")]
public class Machinery
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int Id { get; set; }

    [MaxLength(40)]
    public string? MachineCode { get; set; }

    [Required]
    [MaxLength(150)]
    public string MachineName { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string MachineType { get; set; } = string.Empty;

    [MaxLength(100)]
    public string? RegistrationNo { get; set; }

    public DateTime? PurchaseDate { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal PurchaseCost { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal CurrentValue { get; set; }

    [MaxLength(50)]
    public string? FuelType { get; set; }

    [MaxLength(100)]
    public string? SerialNumber { get; set; }

    [Column(TypeName = "decimal(10,2)")]
    public decimal? TankCapacityLitres { get; set; }

    [MaxLength(100)]
    public string? BatteryCapacity { get; set; }

    public int? NumberOfBatteries { get; set; }

    public DateTime? WarrantyExpiryDate { get; set; }

    [Column(TypeName = "longtext")]
    public string? EquipmentPhoto { get; set; }

    [Required]
    [MaxLength(50)]
    public string Status { get; set; } = "Available";

    [MaxLength(100)]
    public string? ModelNumber { get; set; }

    [MaxLength(100)]
    public string? Manufacturer { get; set; }

    [MaxLength(500)]
    public string? Notes { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal? RentalRate { get; set; }

    [MaxLength(30)]
    public string? RentalBasis { get; set; } // Hour | Day | Acre

    public string? PhotosJson { get; set; }

    public int? OwnerUserId { get; set; }

    [MaxLength(64)]
    public string? TenantId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }

    public ICollection<MachineryExpense> Expenses { get; set; } = new List<MachineryExpense>();
    public ICollection<MachineryRental> Rentals { get; set; } = new List<MachineryRental>();
}

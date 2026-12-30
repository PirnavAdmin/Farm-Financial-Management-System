using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace FarmManagementApi.Models;

[Table("rental_land_documents")]
public class RentalLandDocument
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    [JsonIgnore]
    public int RentalLandId { get; set; }

    [JsonIgnore]
    public RentalLandRecord? RentalLand { get; set; }

    [MaxLength(255)]
    public string FileName { get; set; } = string.Empty;

    public long FileSize { get; set; }

    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;

    [JsonIgnore]
    [MaxLength(255)]
    public string StorageFileName { get; set; } = string.Empty;
}

[Table("rental_lands")]
public class RentalLandRecord
{
    [Key]
    public int Id { get; set; }

    public int? FarmerId { get; set; }

    [MaxLength(150)]
    public string TenantName { get; set; } = string.Empty;

    [MaxLength(20)]
    public string TenantCountryCode { get; set; } = "+91";

    [MaxLength(30)]
    public string TenantMobile { get; set; } = string.Empty;

    [NotMapped]
    public string Mobile
    {
        get => TenantMobile;
        set => TenantMobile = value;
    }

    [MaxLength(100)]
    public string SurveyNumber { get; set; } = string.Empty;

    [NotMapped]
    public string SurveyNo
    {
        get => SurveyNumber;
        set => SurveyNumber = value;
    }

    [Column(TypeName = "decimal(18,2)")]
    public decimal LandArea { get; set; }

    [MaxLength(30)]
    public string AreaUnit { get; set; } = "Acres";

    [MaxLength(120)]
    public string Village { get; set; } = string.Empty;

    [MaxLength(120)]
    public string Mandal { get; set; } = string.Empty;

    [MaxLength(120)]
    public string District { get; set; } = string.Empty;

    [MaxLength(120)]
    public string State { get; set; } = string.Empty;

    [MaxLength(20)]
    public string PinCode { get; set; } = string.Empty;

    [Column(TypeName = "decimal(18,2)")]
    public decimal RentAmount { get; set; }

    [NotMapped]
    public decimal Rent
    {
        get => RentAmount;
        set => RentAmount = value;
    }

    [MaxLength(50)]
    public string RentFrequency { get; set; } = "Monthly";

    [MaxLength(30)]
    public string LeaseStartDate { get; set; } = "2026-06-01";

    [MaxLength(30)]
    public string LeaseEndDate { get; set; } = "2027-05-31";

    [MaxLength(100)]
    public string LeasePeriod { get; set; } = "1 Year (2026-2027)";

    [MaxLength(30)]
    public string Status { get; set; } = "Active";

    [MaxLength(500)]
    public string? Remarks { get; set; }

    public List<RentalLandDocument> Documents { get; set; } = new();

    public List<RentalLandCropAllocation> CropAllocations { get; set; } = new();

    public int? OwnerUserId { get; set; }

    [MaxLength(64)]
    public string? TenantId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

[Table("rental_land_crop_allocations")]
public class RentalLandCropAllocation
{
    [Key]
    public int Id { get; set; }

    public int RentalLandId { get; set; }

    [JsonIgnore]
    public RentalLandRecord? RentalLand { get; set; }

    public int? CropId { get; set; }

    [Required]
    [MaxLength(120)]
    public string CropName { get; set; } = string.Empty;

    [MaxLength(100)]
    public string? SeasonName { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal AllocatedArea { get; set; }

    [MaxLength(30)]
    public string AreaUnit { get; set; } = "Acres";

    [MaxLength(500)]
    public string? Remarks { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

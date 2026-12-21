using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace SalesApi.Models;

[Table("MarketPrices")]
public class MarketPrice
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(20)]
    public string PriceDate { get; set; } = string.Empty; // yyyy-MM-dd

    [Required]
    [MaxLength(150)]
    public string CropName { get; set; } = string.Empty;

    [Required]
    [MaxLength(150)]
    public string NormalizedCropKey { get; set; } = string.Empty;

    [Column(TypeName = "decimal(18,2)")]
    public decimal Price { get; set; }

    [Required]
    [MaxLength(30)]
    public string Unit { get; set; } = "Quintal";

    [Column(TypeName = "decimal(18,2)")]
    public decimal? MinPrice { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal? MaxPrice { get; set; }

    [MaxLength(200)]
    public string Market { get; set; } = string.Empty;

    [MaxLength(100)]
    public string? State { get; set; }

    [MaxLength(100)]
    public string? District { get; set; }

    [MaxLength(64)]
    public string? TenantId { get; set; }

    [MaxLength(50)]
    public string? MarketDate { get; set; }

    [Required]
    [MaxLength(60)]
    public string Source { get; set; } = "Daily Market Rate"; // AGMARKNET Live | Daily Market Rate | Updated Today

    public bool IsManualOverride { get; set; }

    public int RefreshSalt { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }
}

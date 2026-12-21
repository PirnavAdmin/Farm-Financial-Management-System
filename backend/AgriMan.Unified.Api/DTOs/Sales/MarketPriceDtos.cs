using System.ComponentModel.DataAnnotations;

namespace SalesApi.DTOs;

public class MarketPriceRowDto
{
    public int Id { get; set; }
    public string Crop { get; set; } = string.Empty;
    public string Date { get; set; } = string.Empty;
    public decimal Price { get; set; }
    public string Unit { get; set; } = "Quintal";
    public decimal? MinPrice { get; set; }
    public decimal? MaxPrice { get; set; }
    public string? State { get; set; }
    public string? District { get; set; }
    public string Market { get; set; } = string.Empty;
    public string MarketDate { get; set; } = string.Empty;
    public string Source { get; set; } = "Daily Market Rate";
    public bool IsManualOverride { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public class TodaysMarketPricesResponseDto
{
    public string Date { get; set; } = string.Empty;
    public string FormattedDate { get; set; } = string.Empty;
    public bool UsingCustomKey { get; set; }
    public string ApiStatus { get; set; } = "ready"; // live | estimated
    public string ApiMessage { get; set; } = string.Empty;
    public List<MarketPriceRowDto> Rows { get; set; } = new();
}

public class UpsertMarketPriceRequestDto
{
    [Required(ErrorMessage = "Crop name is required.")]
    [MaxLength(150)]
    public string Crop { get; set; } = string.Empty;

    [Range(0.01, 99999999, ErrorMessage = "Price must be greater than 0.")]
    public decimal Price { get; set; }

    [MaxLength(30)]
    public string? Unit { get; set; }

    [MaxLength(200)]
    public string? Market { get; set; }

    [MaxLength(100)]
    public string? State { get; set; }

    [MaxLength(100)]
    public string? District { get; set; }

    [MaxLength(20)]
    public string? Date { get; set; } // Optional yyyy-MM-dd, defaults to today (IST)
}

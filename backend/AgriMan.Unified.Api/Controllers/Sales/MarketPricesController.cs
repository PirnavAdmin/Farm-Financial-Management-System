using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SalesApi.DTOs;
using SalesApi.Services;

namespace SalesApi.Controllers;

/// <summary>
/// Today's Crop Market Prices API for Sales Transactions (supports AGMARKNET live rates,
/// daily MySQL-backed estimates, refresh, manual overrides, and price history).
/// </summary>
[Authorize]
[ApiController]
[Route("api/[controller]")]
[Produces("application/json")]
public class MarketPricesController : ControllerBase
{
    private readonly IMarketPriceService _marketPriceService;

    public MarketPricesController(IMarketPriceService marketPriceService)
    {
        _marketPriceService = marketPriceService;
    }

    /// <summary>
    /// Get today's crop market prices for all project crops (from Crops Master and Sales).
    /// </summary>
    [HttpGet("today")]
    [HttpGet("/api/Sales/todays-price")]
    [ProducesResponseType(typeof(TodaysMarketPricesResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TodaysMarketPricesResponseDto>> GetToday(
        [FromQuery] bool forceRefresh = false,
        [FromQuery] string? date = null,
        [FromQuery] string? crops = null,
        [FromQuery] string? state = null,
        [FromQuery] string? district = null,
        CancellationToken cancellationToken = default)
    {
        var result = await _marketPriceService.GetTodaysPricesAsync(forceRefresh, date, crops, cancellationToken, state, district);
        return Ok(result);
    }

    /// <summary>
    /// Force refresh today's crop market prices from live AGMARKNET feed / daily rates and persist in MySQL.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [HttpPost("refresh")]
    [HttpPost("/api/Sales/todays-price/refresh")]
    [ProducesResponseType(typeof(TodaysMarketPricesResponseDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<TodaysMarketPricesResponseDto>> RefreshToday(
        [FromQuery] string? date = null,
        [FromQuery] string? crops = null,
        [FromQuery] string? state = null,
        [FromQuery] string? district = null,
        CancellationToken cancellationToken = default)
    {
        var result = await _marketPriceService.GetTodaysPricesAsync(forceRefresh: true, date, crops, cancellationToken, state, district);
        return Ok(result);
    }

    /// <summary>
    /// Save or update a manual today's crop price override in MySQL.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [HttpPut]
    [HttpPost]
    [ProducesResponseType(typeof(MarketPriceRowDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<MarketPriceRowDto>> UpsertManualPrice(
        [FromBody] UpsertMarketPriceRequestDto request,
        CancellationToken cancellationToken = default)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var row = await _marketPriceService.UpsertManualPriceAsync(request, cancellationToken);
        return Ok(row);
    }

    /// <summary>
    /// Reset a manual crop price override for a date and restore live AGMARKNET / synced daily market rate.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
    [HttpDelete("override")]
    [ProducesResponseType(typeof(MarketPriceRowDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<MarketPriceRowDto>> ResetManualOverride(
        [FromQuery] string crop,
        [FromQuery] string? date = null,
        [FromQuery] string? state = null,
        [FromQuery] string? district = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(crop))
        {
            return BadRequest(new { message = "Crop query parameter is required." });
        }

        var row = await _marketPriceService.ResetManualOverrideAsync(crop, date, cancellationToken, state, district);
        if (row == null)
        {
            return NotFound(new { message = $"Unable to reset market price for '{crop}'." });
        }

        return Ok(row);
    }

    /// <summary>
    /// Get stored historical crop market prices with optional crop and date range filters.
    /// </summary>
    [HttpGet("history")]
    [ProducesResponseType(typeof(List<MarketPriceRowDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<MarketPriceRowDto>>> GetHistory(
        [FromQuery] string? crop = null,
        [FromQuery] string? fromDate = null,
        [FromQuery] string? toDate = null,
        [FromQuery] string? state = null,
        [FromQuery] string? district = null,
        CancellationToken cancellationToken = default)
    {
        var rows = await _marketPriceService.GetHistoryAsync(crop, fromDate, toDate, cancellationToken, state, district);
        return Ok(rows);
    }
}

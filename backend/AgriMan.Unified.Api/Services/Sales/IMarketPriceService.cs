using SalesApi.DTOs;

namespace SalesApi.Services;

public interface IMarketPriceService
{
    Task<TodaysMarketPricesResponseDto> GetTodaysPricesAsync(
        bool forceRefresh = false,
        string? date = null,
        string? cropsCsv = null,
        CancellationToken cancellationToken = default);

    Task<MarketPriceRowDto> UpsertManualPriceAsync(
        UpsertMarketPriceRequestDto request,
        CancellationToken cancellationToken = default);

    Task<MarketPriceRowDto?> ResetManualOverrideAsync(
        string crop,
        string? date = null,
        CancellationToken cancellationToken = default);

    Task<List<MarketPriceRowDto>> GetHistoryAsync(
        string? crop = null,
        string? fromDate = null,
        string? toDate = null,
        CancellationToken cancellationToken = default);
}

using AgriMan.Unified.Api.DTOs.AiPro;

namespace AgriMan.Unified.Api.Services.AiPro;

public interface IAiProService
{
    Task<AiProChatResponse> ChatAsync(
        AiProChatRequest request,
        CancellationToken cancellationToken = default);

    Task<AiProIntelligenceResponse> GetIntelligenceAsync(
        CancellationToken cancellationToken = default);

    Task<AiProActionLookupsDto> GetActionLookupsAsync(
        CancellationToken cancellationToken = default);
}

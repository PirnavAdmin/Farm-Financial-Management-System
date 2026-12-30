using AgriMan.Unified.Api.DTOs.AiPro;

namespace AgriMan.Unified.Api.Services.AiPro;

public interface IAiProService
{
    Task<AiProStatusResponse> GetStatusAsync(
        CancellationToken cancellationToken = default);

    Task<AiProChatResponse> ChatAsync(
        AiProChatRequest request,
        CancellationToken cancellationToken = default);

    Task<AiProIntelligenceResponse> GetIntelligenceAsync(
        CancellationToken cancellationToken = default);

    Task<AiProActionLookupsDto> GetActionLookupsAsync(
        CancellationToken cancellationToken = default);

    Task<List<AiProConversationDto>> GetConversationsAsync(
        int limit = 20,
        CancellationToken cancellationToken = default);

    Task<AiProConversationDto?> GetConversationByIdAsync(
        string conversationId,
        CancellationToken cancellationToken = default);

    Task<bool> DeleteConversationAsync(
        string conversationId,
        CancellationToken cancellationToken = default);

    Task<int> ClearConversationsAsync(
        CancellationToken cancellationToken = default);

    Task<bool> SetMessageFeedbackAsync(
        long messageId,
        string? feedback,
        CancellationToken cancellationToken = default);
}

using AgriMan.Unified.Api.DTOs.AiPro;
using AgriMan.Unified.Api.Services.AiPro;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriMan.Unified.Api.Controllers.AiPro;

/// <summary>
/// Module 22 — AGRIMAN AI Pro Live Intelligence, Grounded Assistant, Conversation History &amp; Action Lookups API.
/// </summary>
[Authorize]
[ApiController]
[Route("api/ai-pro")]
[Route("api/v1/ai-pro")]
[Tags("22. AGRIMAN AI Pro (Module 22)")]
[Produces("application/json")]
public class AiProController : ControllerBase
{
    private readonly IAiProService _aiProService;
    private readonly ILogger<AiProController> _logger;

    public AiProController(
        IAiProService aiProService,
        ILogger<AiProController> logger)
    {
        _aiProService = aiProService;
        _logger = logger;
    }

    /// <summary>
    /// Check AGRIMAN AI Pro live service status and enabled capabilities.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("status")]
    [ProducesResponseType(typeof(AiProStatusResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(AiProStatusResponse), StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<AiProStatusResponse>> GetStatus(CancellationToken cancellationToken)
    {
        var status = await _aiProService.GetStatusAsync(cancellationToken);
        return status.DatabaseConnected
            ? Ok(status)
            : StatusCode(StatusCodes.Status503ServiceUnavailable, status);
    }

    /// <summary>
    /// Send a text prompt and/or an agricultural image (JPEG, JPG, PNG, WebP up to 10 MB base64)
    /// to AGRIMAN AI Pro for live data-grounded responses, multimodal vision analysis, actions, and follow-ups.
    /// </summary>
    [HttpPost("chat")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    [ProducesResponseType(typeof(AiProChatResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<AiProChatResponse>> Chat(
        [FromBody] AiProChatRequest request,
        CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return BadRequest(ModelState);
        }

        var attachment = AiProService.ValidateAndNormalizeImageAttachment(
            request.AttachmentData,
            request.AttachmentMimeType,
            request.AttachmentName);

        if (!attachment.IsValid)
        {
            return BadRequest(new { message = attachment.Error ?? "Invalid image attachment." });
        }

        if (string.IsNullOrWhiteSpace(request.Message) && !attachment.HasImage)
        {
            return BadRequest(new { message = "Message is required." });
        }

        _logger.LogDebug(
            "AI Pro chat request received ({Language}, hasImage={HasImage})",
            request.Language,
            attachment.HasImage);
        var response = await _aiProService.ChatAsync(request, cancellationToken);
        return Ok(response);
    }

    /// <summary>
    /// Get live Agricultural, Financial, Inventory, and Sales intelligence data for AI Pro dashboards.
    /// </summary>
    [HttpGet("intelligence")]
    [ProducesResponseType(typeof(AiProIntelligenceResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiProIntelligenceResponse>> GetIntelligence(
        CancellationToken cancellationToken)
    {
        var response = await _aiProService.GetIntelligenceAsync(cancellationToken);
        return Ok(response);
    }

    /// <summary>
    /// Get live dropdown lookups (Farmers, Farms, Crops, Categories, Suppliers, Buyers, Products) for AI Action Centre workflows.
    /// </summary>
    [HttpGet("action-lookups")]
    [ProducesResponseType(typeof(AiProActionLookupsDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<AiProActionLookupsDto>> GetActionLookups(
        CancellationToken cancellationToken)
    {
        var lookups = await _aiProService.GetActionLookupsAsync(cancellationToken);
        return Ok(lookups);
    }

    /// <summary>
    /// List persisted AI Pro conversations for the authenticated user.
    /// </summary>
    [HttpGet("conversations")]
    [ProducesResponseType(typeof(List<AiProConversationDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<AiProConversationDto>>> GetConversations(
        [FromQuery] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var conversations = await _aiProService.GetConversationsAsync(limit, cancellationToken);
        return Ok(conversations);
    }

    /// <summary>
    /// Get a single persisted AI Pro conversation and its messages by ID.
    /// </summary>
    [HttpGet("conversations/{conversationId}")]
    [ProducesResponseType(typeof(AiProConversationDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AiProConversationDto>> GetConversationById(
        string conversationId,
        CancellationToken cancellationToken)
    {
        var conversation = await _aiProService.GetConversationByIdAsync(conversationId, cancellationToken);
        if (conversation == null)
        {
            return NotFound(new { message = "Conversation not found." });
        }
        return Ok(conversation);
    }

    /// <summary>
    /// Delete a persisted AI Pro conversation for the authenticated user.
    /// </summary>
    [HttpDelete("conversations/{conversationId}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteConversation(
        string conversationId,
        CancellationToken cancellationToken)
    {
        var deleted = await _aiProService.DeleteConversationAsync(conversationId, cancellationToken);
        if (!deleted)
        {
            return NotFound(new { message = "Conversation not found." });
        }
        return Ok(new { deleted = true, conversationId });
    }

    /// <summary>
    /// Clear all persisted AI Pro conversations for the authenticated user.
    /// </summary>
    [HttpDelete("conversations")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> ClearConversations(CancellationToken cancellationToken)
    {
        var clearedCount = await _aiProService.ClearConversationsAsync(cancellationToken);
        return Ok(new { cleared = true, clearedCount });
    }

    /// <summary>
    /// Save thumbs-up or thumbs-down feedback for an AI Pro assistant message.
    /// </summary>
    [HttpPost("messages/{messageId:long}/feedback")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetMessageFeedback(
        long messageId,
        [FromBody] AiProFeedbackRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            var updated = await _aiProService.SetMessageFeedbackAsync(messageId, request?.Feedback, cancellationToken);
            if (!updated)
            {
                return NotFound(new { message = "Message not found." });
            }
            return Ok(new { updated = true, messageId, feedback = request?.Feedback });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}

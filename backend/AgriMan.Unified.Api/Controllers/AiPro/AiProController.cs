using AgriMan.Unified.Api.DTOs.AiPro;
using AgriMan.Unified.Api.Services.AiPro;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriMan.Unified.Api.Controllers.AiPro;

/// <summary>
/// Module 21 — AGRIMAN AI Pro Live Intelligence, Grounded Assistant &amp; Action Lookups API.
/// </summary>
[Authorize]
[ApiController]
[Route("api/ai-pro")]
[Route("api/v1/ai-pro")]
[Tags("21. AGRIMAN AI Pro (Module 21)")]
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
    /// Check AGRIMAN AI Pro live service status.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("status")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public IActionResult GetStatus()
    {
        return Ok(new
        {
            status = "Online",
            mode = "Live",
            database = "agriman_db",
            supportsTelugu = true,
            timestamp = DateTime.UtcNow
        });
    }

    /// <summary>
    /// Send a prompt to AGRIMAN AI Pro and receive a live data-grounded response.
    /// </summary>
    [HttpPost("chat")]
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

        if (string.IsNullOrWhiteSpace(request.Message))
        {
            return BadRequest(new { message = "Message is required." });
        }

        _logger.LogDebug("AI Pro chat request received ({Language})", request.Language);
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
}

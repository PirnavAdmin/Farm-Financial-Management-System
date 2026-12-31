using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AgriMan.Unified.Api.Models.AiPro;

[Table("ai_pro_conversations")]
public class AiProConversation
{
    [Key]
    [MaxLength(100)]
    public string Id { get; set; } = string.Empty;

    [Required]
    [MaxLength(160)]
    public string Title { get; set; } = "New Conversation";

    [MaxLength(10)]
    public string Language { get; set; } = "en";

    public int? UserId { get; set; }

    [MaxLength(64)]
    public string? TenantId { get; set; }

    public bool IsDeleted { get; set; } = false;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public virtual ICollection<AiProChatMessage> Messages { get; set; } = new List<AiProChatMessage>();
}

[Table("ai_pro_chat_messages")]
public class AiProChatMessage
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public long Id { get; set; }

    [Required]
    [MaxLength(100)]
    public string ConversationId { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string Role { get; set; } = "user"; // "user" | "assistant"

    [Required]
    public string Text { get; set; } = string.Empty;

    [MaxLength(50)]
    public string? Topic { get; set; }

    [MaxLength(60)]
    public string? DataSource { get; set; }

    public bool IsLiveData { get; set; } = true;

    [MaxLength(255)]
    public string? AttachmentName { get; set; }

    public string? ImageUrl { get; set; }

    public string? HighlightsJson { get; set; }

    public string? ActionsJson { get; set; }

    public string? PendingActionJson { get; set; }

    public string? SuggestedFollowUpsJson { get; set; }

    [MaxLength(10)]
    public string? Feedback { get; set; } // "up" | "down" | null

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(ConversationId))]
    public virtual AiProConversation? Conversation { get; set; }
}

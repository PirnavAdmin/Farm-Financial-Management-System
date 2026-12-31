using System.ComponentModel.DataAnnotations;

namespace AgriMan.Unified.Api.DTOs.AiPro;

public class AiProChatHistoryItemDto
{
    [MaxLength(20)]
    public string Role { get; set; } = "user";

    [MaxLength(4000)]
    public string Text { get; set; } = string.Empty;
}

public class AiProChatRequest
{
    [MaxLength(2000, ErrorMessage = "Message cannot exceed 2000 characters.")]
    public string Message { get; set; } = string.Empty;

    [MaxLength(10)]
    public string Language { get; set; } = "en";

    [MaxLength(100)]
    public string? ConversationId { get; set; }

    [MaxLength(255)]
    public string? AttachmentName { get; set; }

    /// <summary>
    /// Base64-encoded image payload (raw base64 or data URL such as data:image/jpeg;base64,...).
    /// Supported formats: JPEG, JPG, PNG, WebP. Maximum decoded size: 10 MB.
    /// </summary>
    [MaxLength(15_000_000, ErrorMessage = "Attachment image payload is too large.")]
    public string? AttachmentData { get; set; }

    /// <summary>
    /// MIME type of the attached image (image/jpeg, image/jpg, image/png, image/webp).
    /// </summary>
    [MaxLength(100)]
    public string? AttachmentMimeType { get; set; }

    public int VariantIndex { get; set; } = 0;

    public bool PersistHistory { get; set; } = true;

    public List<AiProChatHistoryItemDto>? History { get; set; }
}

public class AiProMetricHighlightDto
{
    public string Label { get; set; } = string.Empty;
    public string Value { get; set; } = string.Empty;
    public string? Tone { get; set; } // "positive" | "warning" | "neutral"
}

public class AiProChatActionDto
{
    public string Type { get; set; } = "navigate"; // "navigate"
    public string Target { get; set; } = "intelligence"; // "intelligence" | "actions"
    public string? SubTab { get; set; }
    public string? WorkflowKey { get; set; }
    public string Label { get; set; } = string.Empty;
}

public class AiProPendingActionDto
{
    public string WorkflowKey { get; set; } = string.Empty; // "expense" | "income" | "farmer" | "purchase" | "sale" | "report"
    public bool ReadyToSave { get; set; }
    public string? Summary { get; set; }
    public Dictionary<string, string>? Values { get; set; }
}

public class AiProChatResponse
{
    public string? ConversationId { get; set; }
    public long? MessageId { get; set; }
    public string Reply { get; set; } = string.Empty;
    public string Topic { get; set; } = "overview";
    public string DataSource { get; set; } = "live-database";
    public bool IsLiveData { get; set; } = true;
    public string Language { get; set; } = "en";
    public DateTime GeneratedAtUtc { get; set; } = DateTime.UtcNow;
    public List<AiProMetricHighlightDto> Highlights { get; set; } = new();
    public List<AiProChatActionDto> Actions { get; set; } = new();
    public AiProPendingActionDto? PendingAction { get; set; }
    public List<string> SuggestedFollowUps { get; set; } = new();
}

public class AiProStoredMessageDto
{
    public long Id { get; set; }
    public string Role { get; set; } = "user";
    public string Text { get; set; } = string.Empty;
    public string? Topic { get; set; }
    public string? DataSource { get; set; }
    public bool IsLiveData { get; set; } = true;
    public string? AttachmentName { get; set; }
    public string? ImageUrl { get; set; }
    public string? Feedback { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public List<AiProMetricHighlightDto> Highlights { get; set; } = new();
    public List<AiProChatActionDto> Actions { get; set; } = new();
    public AiProPendingActionDto? PendingAction { get; set; }
    public List<string> SuggestedFollowUps { get; set; } = new();
}

public class AiProConversationDto
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = "New Conversation";
    public string Language { get; set; } = "en";
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public List<AiProStoredMessageDto> Messages { get; set; } = new();
}

public class AiProFeedbackRequest
{
    [MaxLength(10)]
    public string? Feedback { get; set; } // "up" | "down" | null
}

public class AiProStatusResponse
{
    public string Status { get; set; } = "Online";
    public string Mode { get; set; } = "Live";
    public string Database { get; set; } = "agriman_db";
    public bool DatabaseConnected { get; set; }
    public bool SupportsTelugu { get; set; } = true;
    public bool SupportsVision { get; set; } = false;
    public bool LlmConfigured { get; set; }
    public string LlmProvider { get; set; } = "LiveDatabaseEngine";
    public List<string> Features { get; set; } = new();
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;
}

public class AiProAgriCropRecommendationDto
{
    public int? CropId { get; set; }
    public string Crop { get; set; } = string.Empty;
    public string Season { get; set; } = string.Empty;
    public decimal AreaAcres { get; set; }
    public decimal TotalIncome { get; set; }
    public decimal TotalExpenses { get; set; }
    public decimal NetProfit { get; set; }
    public decimal ProfitPerAcre { get; set; }
    public decimal RoiPercent { get; set; }
    public string Status { get; set; } = "Active";
}

public class AiProPestAdvisoryDto
{
    public string Name { get; set; } = string.Empty;
    public string Crop { get; set; } = string.Empty;
    public string Signs { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
}

public class AiProAgriculturalIntelligenceDto
{
    public string ActiveSeason { get; set; } = "Current";
    public int TotalCrops { get; set; }
    public int ActiveSeasonsCount { get; set; }
    public decimal TotalCultivatedAcres { get; set; }
    public int PestAdvisoriesCount { get; set; }
    public List<AiProAgriCropRecommendationDto> CropPerformance { get; set; } = new();
    public List<AiProPestAdvisoryDto> PestAdvisories { get; set; } = new();
}

public class AiProMonthlyFinancePointDto
{
    public string Month { get; set; } = string.Empty;
    public decimal Income { get; set; }
    public decimal Expense { get; set; }
    public decimal CashFlow { get; set; }
}

public class AiProFinancialIntelligenceDto
{
    public decimal TotalIncome { get; set; }
    public decimal TotalExpenses { get; set; }
    public decimal NetProfit { get; set; }
    public decimal ProfitMarginPercent { get; set; }
    public decimal OutstandingLoans { get; set; }
    public int ActiveLoansCount { get; set; }
    public List<AiProMonthlyFinancePointDto> MonthlyData { get; set; } = new();
}

public class AiProLowStockItemDto
{
    public int ProductId { get; set; }
    public string Item { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Unit { get; set; } = "Units";
    public decimal Stock { get; set; }
    public decimal Reorder { get; set; }
    public string Status { get; set; } = "Healthy";
}

public class AiProInventoryMovementPointDto
{
    public string Category { get; set; } = string.Empty;
    public decimal Purchased { get; set; }
    public decimal Used { get; set; }
}

public class AiProInventoryIntelligenceDto
{
    public int TrackedProducts { get; set; }
    public int LowStockCount { get; set; }
    public decimal TotalPurchases { get; set; }
    public decimal StockValue { get; set; }
    public List<AiProLowStockItemDto> LowStockItems { get; set; } = new();
    public List<AiProInventoryMovementPointDto> MovementData { get; set; } = new();
}

public class AiProSalesTrendPointDto
{
    public string Month { get; set; } = string.Empty;
    public decimal Sales { get; set; }
}

public class AiProCustomerSummaryDto
{
    public string Name { get; set; } = string.Empty;
    public int Orders { get; set; }
    public decimal TotalAmount { get; set; }
    public decimal PendingAmount { get; set; }
    public string Total { get; set; } = "₹0";
    public string Pending { get; set; } = "₹0";
    public string Status { get; set; } = "Active";
}

public class AiProSalesIntelligenceDto
{
    public decimal TotalSales { get; set; }
    public int TotalOrders { get; set; }
    public int ActiveCustomers { get; set; }
    public decimal CollectedAmount { get; set; }
    public decimal PendingReceivables { get; set; }
    public decimal CollectionRatePercent { get; set; }
    public List<AiProSalesTrendPointDto> SalesTrend { get; set; } = new();
    public List<AiProCustomerSummaryDto> Customers { get; set; } = new();
}

public class AiProIntelligenceResponse
{
    public DateTime GeneratedAtUtc { get; set; } = DateTime.UtcNow;
    public bool IsLiveData { get; set; } = true;
    public string DataSource { get; set; } = "agriman_db";
    public AiProAgriculturalIntelligenceDto Agricultural { get; set; } = new();
    public AiProFinancialIntelligenceDto Financial { get; set; } = new();
    public AiProInventoryIntelligenceDto Inventory { get; set; } = new();
    public AiProSalesIntelligenceDto Sales { get; set; } = new();
}

public class AiProLookupOptionDto
{
    public long Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Code { get; set; }
    public string? Extra { get; set; }
}

public class AiProActionLookupsDto
{
    public List<AiProLookupOptionDto> Farmers { get; set; } = new();
    public List<AiProLookupOptionDto> Farms { get; set; } = new();
    public List<AiProLookupOptionDto> Crops { get; set; } = new();
    public List<AiProLookupOptionDto> IncomeCategories { get; set; } = new();
    public List<AiProLookupOptionDto> ExpenseCategories { get; set; } = new();
    public List<AiProLookupOptionDto> Suppliers { get; set; } = new();
    public List<AiProLookupOptionDto> Buyers { get; set; } = new();
    public List<AiProLookupOptionDto> Products { get; set; } = new();
    public List<AiProLookupOptionDto> Units { get; set; } = new();
}

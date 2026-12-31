using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.Models;
using AgriMan.Unified.Api.DTOs.AiPro;
using AgriMan.Unified.Api.DTOs.Crops;
using AgriMan.Unified.Api.Models.AiPro;
using AgriMan.Unified.Api.Services.Crops;
using Agriman.Machinery.Api.Data;
using Agriman.Machinery.Api.Models;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs.Reports;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using FarmManagementApi.Services.Reports;
using Microsoft.EntityFrameworkCore;
using SalesApi.Data;
using SalesApi.Models;
using SalesApi.Services;

namespace AgriMan.Unified.Api.Services.AiPro;

public class AiProService : IAiProService
{
    private static readonly CultureInfo IndianCulture = new("en-IN");
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly IReportsService _reportsService;
    private readonly ICropProfitabilityService _cropProfitability;
    private readonly ISalesService _salesService;
    private readonly IHttpContextAccessor _httpContextAccessor;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IConfiguration _configuration;
    private readonly ILogger<AiProService> _logger;

    public AiProService(
        FarmDbContext farmDb,
        ExpenseDbContext expenseDb,
        SalesDbContext salesDb,
        MachineryDbContext machineryDb,
        IReportsService reportsService,
        ICropProfitabilityService cropProfitability,
        ISalesService salesService,
        IHttpContextAccessor httpContextAccessor,
        IHttpClientFactory httpClientFactory,
        IConfiguration configuration,
        ILogger<AiProService> logger)
    {
        _farmDb = farmDb;
        _expenseDb = expenseDb;
        _salesDb = salesDb;
        _machineryDb = machineryDb;
        _reportsService = reportsService;
        _cropProfitability = cropProfitability;
        _salesService = salesService;
        _httpContextAccessor = httpContextAccessor;
        _httpClientFactory = httpClientFactory;
        _configuration = configuration;
        _logger = logger;
    }

    private const int MaxImageBytes = 10 * 1024 * 1024; // 10 MB decoded
    private const string DefaultGeminiModel = "gemini-3.5-flash-lite";
    private const string DefaultOpenAiModel = "gpt-4o-mini";

    private static readonly HashSet<string> AllowedImageMimeTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/png",
        "image/webp"
    };

    private static readonly Regex DataUrlRegex = new(
        @"^data:(?<mime>[^;,]+);base64,(?<data>.+)$",
        RegexOptions.Compiled | RegexOptions.Singleline | RegexOptions.IgnoreCase);

    public sealed record NormalizedImageAttachment(
        bool HasImage,
        bool IsValid,
        string? Error,
        string? MimeType,
        string? Base64Data);

    private sealed record ExternalLlmResult(
        string? Reply,
        string? FallbackReason);

    public static NormalizedImageAttachment ValidateAndNormalizeImageAttachment(
        string? attachmentData,
        string? attachmentMimeType,
        string? attachmentName)
    {
        if (string.IsNullOrWhiteSpace(attachmentData))
        {
            return new NormalizedImageAttachment(false, true, null, null, null);
        }

        var raw = attachmentData.Trim();
        string? extractedMime = null;

        var dataUrlMatch = DataUrlRegex.Match(raw);
        if (dataUrlMatch.Success)
        {
            extractedMime = dataUrlMatch.Groups["mime"].Value.Trim().ToLowerInvariant();
            raw = dataUrlMatch.Groups["data"].Value;
        }
        else if (raw.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            return new NormalizedImageAttachment(
                true,
                false,
                "Attachment data URL must use base64 encoding (e.g., data:image/jpeg;base64,...).",
                null,
                null);
        }

        raw = Regex.Replace(raw, @"\s+", string.Empty);
        if (raw.Length == 0)
        {
            return new NormalizedImageAttachment(true, false, "Attachment image data is empty.", null, null);
        }

        var mimeType = FirstNonEmpty(attachmentMimeType, extractedMime, InferImageMimeTypeFromFileName(attachmentName))
            ?.ToLowerInvariant()
            ?? "image/jpeg";

        if (mimeType == "image/jpg")
        {
            mimeType = "image/jpeg";
        }

        if (!AllowedImageMimeTypes.Contains(mimeType))
        {
            return new NormalizedImageAttachment(
                true,
                false,
                $"Unsupported image MIME type '{mimeType}'. Allowed types: JPEG, JPG, PNG, WebP.",
                null,
                null);
        }

        var estimatedBytes = (raw.Length / 4) * 3;
        if (estimatedBytes > MaxImageBytes + 3)
        {
            return new NormalizedImageAttachment(
                true,
                false,
                "Attached image exceeds the 10 MB limit. Please upload a smaller photo.",
                null,
                null);
        }

        var buffer = new byte[Math.Max(1, estimatedBytes + 4)];
        if (!Convert.TryFromBase64String(raw, buffer, out var bytesWritten))
        {
            return new NormalizedImageAttachment(
                true,
                false,
                "Attachment image data is not valid base64.",
                null,
                null);
        }

        if (bytesWritten == 0)
        {
            return new NormalizedImageAttachment(true, false, "Attached image contains no data.", null, null);
        }

        if (bytesWritten > MaxImageBytes)
        {
            return new NormalizedImageAttachment(
                true,
                false,
                "Attached image exceeds the 10 MB limit. Please upload a smaller photo.",
                null,
                null);
        }

        if (!HasValidImageSignature(buffer.AsSpan(0, bytesWritten), mimeType))
        {
            return new NormalizedImageAttachment(
                true,
                false,
                $"Attachment content does not match a valid {mimeType} image signature.",
                null,
                null);
        }

        return new NormalizedImageAttachment(true, true, null, mimeType, raw);
    }

    private static bool HasValidImageSignature(ReadOnlySpan<byte> bytes, string mimeType)
    {
        return mimeType switch
        {
            "image/jpeg" => bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF,
            "image/png" => bytes.Length >= 8 &&
                           bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47 &&
                           bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A,
            "image/webp" => bytes.Length >= 12 &&
                            bytes[0] == 0x52 && bytes[1] == 0x49 && bytes[2] == 0x46 && bytes[3] == 0x46 &&
                            bytes[8] == 0x57 && bytes[9] == 0x45 && bytes[10] == 0x42 && bytes[11] == 0x50,
            _ => false
        };
    }

    private static string? InferImageMimeTypeFromFileName(string? fileName)
    {
        if (string.IsNullOrWhiteSpace(fileName)) return null;
        return Path.GetExtension(fileName).ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => null
        };
    }

    private static string? FirstNonEmpty(params string?[] values)
    {
        foreach (var value in values)
        {
            if (!string.IsNullOrWhiteSpace(value))
            {
                return value.Trim();
            }
        }
        return null;
    }

    public async Task<AiProStatusResponse> GetStatusAsync(CancellationToken cancellationToken = default)
    {
        bool dbConnected;
        try
        {
            dbConnected = await _farmDb.Database.CanConnectAsync(cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AI Pro status check failed to ping database.");
            dbConnected = false;
        }

        var llmConfig = ResolveLlmConfiguration();
        var llmConfigured = !string.IsNullOrWhiteSpace(llmConfig.ApiKey);
        var provider = llmConfigured ? llmConfig.Provider : "LiveDatabaseEngine";

        var features = new List<string> { "chat" };
        if (llmConfigured)
        {
            features.Add("vision");
        }
        features.AddRange(new[]
        {
            "intelligence",
            "action-lookups",
            "inline-actions",
            "conversation-history",
            "message-feedback",
            "multi-tenant-scoping"
        });

        return new AiProStatusResponse
        {
            Status = dbConnected ? "Online" : "Degraded",
            Mode = dbConnected ? "Live" : "Degraded",
            Database = "agriman_db",
            DatabaseConnected = dbConnected,
            SupportsTelugu = true,
            SupportsVision = llmConfigured,
            LlmConfigured = llmConfigured,
            LlmProvider = provider,
            Features = features,
            Timestamp = DateTime.UtcNow
        };
    }

    public async Task<AiProChatResponse> ChatAsync(
        AiProChatRequest request,
        CancellationToken cancellationToken = default)
    {
        var attachment = ValidateAndNormalizeImageAttachment(
            request.AttachmentData,
            request.AttachmentMimeType,
            request.AttachmentName);

        if (!attachment.IsValid)
        {
            throw new ArgumentException(attachment.Error ?? "Invalid image attachment.", nameof(request));
        }

        var rawPrompt = (request.Message ?? string.Empty).Trim();
        var prompt = rawPrompt;
        var hasTeluguChars = Regex.IsMatch(prompt, @"[\u0C00-\u0C7F]");
        var lang = hasTeluguChars || string.Equals(request.Language, "te", StringComparison.OrdinalIgnoreCase)
            ? "te"
            : "en";

        if (string.IsNullOrWhiteSpace(prompt) && attachment.HasImage)
        {
            prompt = lang == "te"
                ? "ఈ అటాచ్ చేసిన పంట/పురుగు ఫోటోను పరిశీలించి సమస్య మరియు నివారణ చర్యలను సూచండి."
                : "Analyze this attached pest/crop photo, identify visible symptoms or issues, and suggest recommended management steps.";
        }

        var scope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);
        var intelligence = await GetIntelligenceAsync(cancellationToken);

        var cropProfitability = await _cropProfitability.GetAllCropsProfitabilityAsync(
            new CropProfitabilityQueryParameters { IncludeInactiveOrEmptyCrops = true },
            cancellationToken);

        var pnl = await _reportsService.GetProfitAndLossReportAsync(new ReportQueryParameters());
        var cashFlow = await _reportsService.GetCashFlowReportAsync(new ReportQueryParameters());
        var receivables = await _reportsService.GetReceivablesReportAsync(new ReportQueryParameters { PageSize = 25 });

        var farmers = await ScopeFarmers(_farmDb.Farmers.AsNoTracking(), scope)
            .OrderBy(f => f.FarmerName)
            .ToListAsync(cancellationToken);

        var farms = await ScopeFarms(_farmDb.Farms.AsNoTracking().Include(f => f.LandDetails), scope)
            .OrderBy(f => f.FarmName)
            .ToListAsync(cancellationToken);

        var totalMachinery = await ScopeMachinery(_machineryDb.Machineries.AsNoTracking(), scope)
            .CountAsync(cancellationToken);

        var totalWorkers = await ScopeLabours(_farmDb.Labours.AsNoTracking(), scope)
            .CountAsync(cancellationToken);

        var activeLoans = await ScopeLoans(_farmDb.Loans.AsNoTracking().Where(l => !l.IsDeleted), scope)
            .Where(l => l.Status != "Closed")
            .OrderByDescending(l => l.OutstandingPrincipal)
            .ToListAsync(cancellationToken);

        var actionIntent = ParseChatActionIntent(rawPrompt, cropProfitability.Crops.Select(c => c.Crop));
        var topic = DetectTopic(rawPrompt, cropProfitability.Crops.Select(c => c.Crop), actionIntent);
        if (attachment.HasImage && (topic == "overview" || topic == "greeting"))
        {
            topic = !string.IsNullOrWhiteSpace(rawPrompt) && IsImageAdvisoryPrompt(rawPrompt)
                ? "advisory"
                : "pest";
        }

        List<ExpenseTransaction>? scopedExpenses = null;
        if (topic == "expenses")
        {
            scopedExpenses = await ScopeExpenses(_expenseDb.ExpenseTransactions.AsNoTracking().Where(e => !e.IsDeleted), scope)
                .ToListAsync(cancellationToken);
        }

        List<Purchase>? scopedPurchases = null;
        List<Supplier>? scopedSuppliers = null;
        if (topic == "purchases")
        {
            scopedPurchases = await ScopePurchases(_farmDb.Purchases.AsNoTracking(), scope)
                .ToListAsync(cancellationToken);
            scopedSuppliers = await ScopeSuppliers(_farmDb.Suppliers.AsNoTracking(), scope)
                .OrderBy(s => s.SupplierName)
                .ToListAsync(cancellationToken);
        }

        var highlights = BuildHighlights(topic, intelligence, pnl, receivables.Summary, farmers.Count, farms.Count);
        var actions = BuildChatActions(topic, actionIntent);
        var followUps = BuildSuggestedFollowUps(topic, lang, cropProfitability.Crops);
        var pendingAction = actionIntent is { ReadyToSave: true } ? actionIntent : null;

        // Optional external multimodal LLM enrichment when AiPro:ApiKey (or env var) is configured
        var llmResult = new ExternalLlmResult(null, null);
        if (attachment.HasImage || (topic != "action" && topic != "thanks"))
        {
            llmResult = await TryExternalLlmAsync(
                prompt,
                lang,
                request.AttachmentName,
                attachment,
                request.History,
                intelligence,
                cropProfitability,
                pnl,
                cashFlow,
                farmers.Count,
                farms.Count,
                cancellationToken);
        }

        var replyText = !string.IsNullOrWhiteSpace(llmResult.Reply)
            ? llmResult.Reply
            : BuildDeterministicLiveReply(
                prompt,
                lang,
                request.VariantIndex,
                request.AttachmentName,
                topic,
                actionIntent,
                intelligence,
                cropProfitability,
                pnl,
                cashFlow,
                receivables.Summary,
                farmers,
                farms,
                activeLoans,
                scopedExpenses,
                scopedPurchases,
                scopedSuppliers,
                totalMachinery,
                totalWorkers)
                + BuildVisionFallbackNotice(attachment, llmResult.FallbackReason, lang);

        var dataSource = !string.IsNullOrWhiteSpace(llmResult.Reply)
            ? (attachment.HasImage ? "ai-vision-grounded-live-database" : "ai-grounded-live-database")
            : "live-database";

        var response = new AiProChatResponse
        {
            ConversationId = string.IsNullOrWhiteSpace(request.ConversationId)
                ? $"conv-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}"
                : request.ConversationId.Trim(),
            Reply = replyText,
            Topic = topic,
            DataSource = dataSource,
            IsLiveData = true,
            Language = lang,
            GeneratedAtUtc = DateTime.UtcNow,
            Highlights = highlights,
            Actions = actions,
            PendingAction = pendingAction,
            SuggestedFollowUps = followUps
        };

        if (request.PersistHistory)
        {
            var imageUrl = attachment.HasImage && attachment.IsValid && !string.IsNullOrWhiteSpace(attachment.Base64Data)
                ? $"data:{attachment.MimeType ?? "image/jpeg"};base64,{attachment.Base64Data}"
                : null;

            var savedMessageId = await TryPersistConversationTurnAsync(
                response.ConversationId,
                prompt,
                request.AttachmentName,
                imageUrl,
                response,
                scope,
                cancellationToken);
            response.MessageId = savedMessageId;
        }

        return response;
    }

    public async Task<AiProIntelligenceResponse> GetIntelligenceAsync(
        CancellationToken cancellationToken = default)
    {
        var scope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);

        var pnl = await _reportsService.GetProfitAndLossReportAsync(new ReportQueryParameters());
        var cashFlow = await _reportsService.GetCashFlowReportAsync(new ReportQueryParameters());
        var stockReport = await _reportsService.GetStockReportAsync(new ReportQueryParameters { PageSize = 200 });
        var lowStockReport = await _reportsService.GetLowStockReportAsync(new ReportQueryParameters { PageSize = 50 });
        var purchaseReport = await _reportsService.GetPurchaseReportAsync(new ReportQueryParameters { PageSize = 100 });
        var consumptionReport = await _reportsService.GetConsumptionReportAsync(new ReportQueryParameters { PageSize = 200 });
        var receivablesReport = await _reportsService.GetReceivablesReportAsync(new ReportQueryParameters { PageSize = 100 });

        var cropOverview = await _cropProfitability.GetAllCropsProfitabilityAsync(
            new CropProfitabilityQueryParameters { IncludeInactiveOrEmptyCrops = true },
            cancellationToken);

        var salesAnalytics = await _salesService.GetSalesAnalyticsAsync();

        // Sequential DbContext reads for seasons, loans, and land area (all tenant-scoped)
        var seasons = await ScopeCropSeasons(
                _farmDb.CropSeasons.Include(s => s.Crop).Include(s => s.Farm).AsNoTracking(),
                scope)
            .OrderByDescending(s => s.Id)
            .ToListAsync(cancellationToken);

        var activeLoans = await ScopeLoans(_farmDb.Loans.AsNoTracking().Where(l => !l.IsDeleted), scope)
            .Where(l => l.Status != "Closed")
            .ToListAsync(cancellationToken);

        var totalLandArea = await ScopeFarmLandDetails(
                _farmDb.FarmLandDetails.Include(l => l.Farm).AsNoTracking(),
                scope)
            .SumAsync(l => (decimal?)l.LandArea, cancellationToken) ?? 0m;

        var activeSeasonName = seasons
            .FirstOrDefault(s => !string.Equals(s.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
            ?.SeasonName ?? "Current Season";

        var seasonByCrop = seasons
            .Where(s => s.Crop != null && !string.Equals(s.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
            .GroupBy(s => s.Crop!.CropName, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

        var cropPerformance = cropOverview.Crops
            .Take(12)
            .Select(c =>
            {
                seasonByCrop.TryGetValue(c.Crop, out var matchedSeason);
                return new AiProAgriCropRecommendationDto
                {
                    CropId = c.CropId,
                    Crop = c.Crop,
                    Season = c.Seasons.FirstOrDefault() ?? matchedSeason?.SeasonName ?? c.CropType ?? "Kharif",
                    AreaAcres = c.AreaAcres,
                    TotalIncome = c.TotalIncome,
                    TotalExpenses = c.TotalExpenses,
                    NetProfit = c.NetProfit,
                    ProfitPerAcre = c.Metrics.ProfitPerAcre,
                    RoiPercent = c.Metrics.RoiPercent,
                    Status = matchedSeason?.Status ?? c.ProfitStatus
                };
            })
            .ToList();

        var pestAdvisories = BuildPestAdvisories(cropPerformance.Select(c => c.Crop));

        var cashFlowByPeriod = cashFlow.MonthlyCashFlow
            .GroupBy(m => $"{m.Year}-{m.Month}")
            .ToDictionary(g => g.Key, g => g.Sum(m => m.NetCashFlow));

        var monthlyFinance = pnl.MonthlyTrend
            .OrderBy(m => m.Year)
            .ThenBy(m => m.Month)
            .Select(m =>
            {
                var key = $"{m.Year}-{m.Month}";
                var cf = cashFlowByPeriod.TryGetValue(key, out var netCf) ? netCf : m.NetProfit;
                return new AiProMonthlyFinancePointDto
                {
                    Month = string.IsNullOrWhiteSpace(m.MonthLabel)
                        ? new DateTime(m.Year, m.Month, 1).ToString("MMM yyyy", CultureInfo.InvariantCulture)
                        : m.MonthLabel,
                    Income = Math.Round(m.Revenue, 2),
                    Expense = Math.Round(m.Expenses, 2),
                    CashFlow = Math.Round(cf, 2)
                };
            })
            .ToList();

        var lowStockList = lowStockReport.Rows
            .Take(10)
            .Select(r => new AiProLowStockItemDto
            {
                ProductId = r.ProductId,
                Item = r.ProductName,
                Category = r.CategoryName,
                Unit = string.IsNullOrWhiteSpace(r.Unit) ? "Units" : r.Unit,
                Stock = r.CurrentStock,
                Reorder = r.ReorderLevel,
                Status = r.Severity
            })
            .ToList();

        if (lowStockList.Count == 0)
        {
            lowStockList = stockReport.Rows
                .OrderBy(r => r.CurrentStock)
                .Take(6)
                .Select(r => new AiProLowStockItemDto
                {
                    ProductId = r.ProductId,
                    Item = r.ProductName,
                    Category = r.CategoryName,
                    Unit = string.IsNullOrWhiteSpace(r.Unit) ? "Units" : r.Unit,
                    Stock = r.CurrentStock,
                    Reorder = r.ReorderLevel,
                    Status = r.StockStatus
                })
                .ToList();
        }

        var consumedByCategory = consumptionReport.Summary.ByCategory
            .GroupBy(c => string.IsNullOrWhiteSpace(c.Category) ? "General" : c.Category.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Sum(c => c.Amount), StringComparer.OrdinalIgnoreCase);

        var stockByCategory = stockReport.Rows
            .GroupBy(r => string.IsNullOrWhiteSpace(r.CategoryName) ? "General" : r.CategoryName)
            .Select(g =>
            {
                var available = g.Sum(x => x.CurrentStock);
                var used = consumedByCategory.TryGetValue(g.Key, out var u) ? u : 0m;
                return new AiProInventoryMovementPointDto
                {
                    Category = g.Key,
                    Purchased = Math.Round(available + used, 2),
                    Used = Math.Round(used, 2)
                };
            })
            .OrderByDescending(x => x.Purchased)
            .Take(8)
            .ToList();

        var salesTrend = salesAnalytics.MonthlyTrend
            .Select(m => new AiProSalesTrendPointDto
            {
                Month = m.MonthLabel,
                Sales = Math.Round(m.NetAmount, 2)
            })
            .ToList();

        var buyers = salesAnalytics.ByBuyer
            .Take(10)
            .Select(b =>
            {
                var status = b.OutstandingAmount <= 0.01m
                    ? "Paid"
                    : (b.AmountReceived > 0m ? "Partial" : "Pending");
                return new AiProCustomerSummaryDto
                {
                    Name = b.Key,
                    Orders = b.SalesCount,
                    TotalAmount = Math.Round(b.NetAmount, 2),
                    PendingAmount = Math.Round(b.OutstandingAmount, 2),
                    Total = FormatInr(b.NetAmount),
                    Pending = FormatInr(b.OutstandingAmount),
                    Status = status
                };
            })
            .ToList();

        var totalCultivated = cropOverview.Summary.TotalAreaAcres > 0m
            ? cropOverview.Summary.TotalAreaAcres
            : totalLandArea;

        return new AiProIntelligenceResponse
        {
            GeneratedAtUtc = DateTime.UtcNow,
            IsLiveData = true,
            DataSource = "agriman_db",
            Agricultural = new AiProAgriculturalIntelligenceDto
            {
                ActiveSeason = activeSeasonName,
                TotalCrops = cropOverview.Summary.TotalCrops,
                ActiveSeasonsCount = seasons.Count(s => !string.Equals(s.Status, "Cancelled", StringComparison.OrdinalIgnoreCase)),
                TotalCultivatedAcres = Math.Round(totalCultivated, 2),
                PestAdvisoriesCount = pestAdvisories.Count,
                CropPerformance = cropPerformance,
                PestAdvisories = pestAdvisories
            },
            Financial = new AiProFinancialIntelligenceDto
            {
                TotalIncome = Math.Round(pnl.TotalRevenue, 2),
                TotalExpenses = Math.Round(pnl.TotalExpenses, 2),
                NetProfit = Math.Round(pnl.NetProfit, 2),
                ProfitMarginPercent = Math.Round(pnl.ProfitMarginPercent, 2),
                OutstandingLoans = Math.Round(activeLoans.Sum(l => l.OutstandingPrincipal), 2),
                ActiveLoansCount = activeLoans.Count,
                MonthlyData = monthlyFinance
            },
            Inventory = new AiProInventoryIntelligenceDto
            {
                TrackedProducts = stockReport.Summary.DistinctProducts > 0
                    ? stockReport.Summary.DistinctProducts
                    : stockReport.Summary.TotalRecords,
                LowStockCount = lowStockReport.Summary.TotalLowStockItems,
                TotalPurchases = Math.Round(purchaseReport.Summary.TotalAmount, 2),
                StockValue = Math.Round(stockReport.Summary.TotalStockValuation, 2),
                LowStockItems = lowStockList,
                MovementData = stockByCategory
            },
            Sales = new AiProSalesIntelligenceDto
            {
                TotalSales = Math.Round(salesAnalytics.Summary.TotalNetAmount, 2),
                TotalOrders = salesAnalytics.Summary.TotalSalesCount,
                ActiveCustomers = salesAnalytics.ByBuyer.Count,
                CollectedAmount = Math.Round(receivablesReport.Summary.TotalCollected, 2),
                PendingReceivables = Math.Round(receivablesReport.Summary.TotalOutstanding, 2),
                CollectionRatePercent = Math.Round(receivablesReport.Summary.CollectionRatePercent, 2),
                SalesTrend = salesTrend,
                Customers = buyers
            }
        };
    }

    public async Task<AiProActionLookupsDto> GetActionLookupsAsync(
        CancellationToken cancellationToken = default)
    {
        var scope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);

        var farmers = await ScopeFarmers(_farmDb.Farmers.AsNoTracking(), scope)
            .OrderBy(f => f.FarmerName)
            .Select(f => new AiProLookupOptionDto
            {
                Id = f.Id,
                Name = f.FarmerName,
                Code = f.FarmerCode,
                Extra = f.Village
            })
            .ToListAsync(cancellationToken);

        var farms = await ScopeFarms(_farmDb.Farms.AsNoTracking(), scope)
            .OrderBy(f => f.FarmName)
            .Select(f => new AiProLookupOptionDto
            {
                Id = f.Id,
                Name = f.FarmName,
                Extra = f.District
            })
            .ToListAsync(cancellationToken);

        var crops = await ScopeSharedOrTenant(_farmDb.Crops.AsNoTracking(), scope, c => c.TenantId)
            .OrderBy(c => c.CropName)
            .Select(c => new AiProLookupOptionDto
            {
                Id = c.Id,
                Name = c.CropName,
                Code = c.CropCode,
                Extra = c.DefaultUnit
            })
            .ToListAsync(cancellationToken);

        var incomeCategories = await ScopeSharedOrTenant(_farmDb.IncomeCategories.AsNoTracking().Where(c => c.IsActive), scope, c => c.TenantId)
            .OrderBy(c => c.Id)
            .Select(c => new AiProLookupOptionDto
            {
                Id = c.Id,
                Name = c.Name,
                Code = c.Code
            })
            .ToListAsync(cancellationToken);

        var suppliers = await ScopeSuppliers(_farmDb.Suppliers.AsNoTracking(), scope)
            .OrderBy(s => s.SupplierName)
            .Select(s => new AiProLookupOptionDto
            {
                Id = s.Id,
                Name = !string.IsNullOrEmpty(s.SupplierName) ? s.SupplierName : (s.Name ?? "Supplier"),
                Code = s.SupplierCode
            })
            .ToListAsync(cancellationToken);

        var products = await ScopeSharedOrTenant(_farmDb.Products.Include(p => p.Units).AsNoTracking().Where(p => p.IsActive), scope, p => p.TenantId)
            .OrderBy(p => p.Name)
            .Select(p => new AiProLookupOptionDto
            {
                Id = p.Id,
                Name = p.Name,
                Code = p.Code,
                Extra = p.Units != null ? p.Units.ShortCode : "unit"
            })
            .ToListAsync(cancellationToken);

        var units = await _farmDb.Units
            .AsNoTracking()
            .Where(u => u.IsActive)
            .OrderBy(u => u.Name)
            .Select(u => new AiProLookupOptionDto
            {
                Id = u.Id,
                Name = u.Name,
                Code = u.ShortCode
            })
            .ToListAsync(cancellationToken);

        var expenseCategories = await ScopeSharedOrTenant(_expenseDb.ExpenseCategories.AsNoTracking().Where(c => c.IsActive), scope, c => c.TenantId)
            .OrderBy(c => c.Name)
            .Select(c => new AiProLookupOptionDto
            {
                Id = c.Id,
                Name = c.Name,
                Code = c.Code
            })
            .ToListAsync(cancellationToken);

        var buyers = await ScopeBuyers(_salesDb.Buyers.AsNoTracking(), scope)
            .OrderBy(b => b.BuyerName)
            .Select(b => new AiProLookupOptionDto
            {
                Id = b.Id,
                Name = b.BuyerName,
                Code = b.BuyerCode,
                Extra = b.BusinessName
            })
            .ToListAsync(cancellationToken);

        return new AiProActionLookupsDto
        {
            Farmers = farmers,
            Farms = farms,
            Crops = crops,
            IncomeCategories = incomeCategories,
            ExpenseCategories = expenseCategories,
            Suppliers = suppliers,
            Buyers = buyers,
            Products = products,
            Units = units
        };
    }

    public async Task<List<AiProConversationDto>> GetConversationsAsync(
        int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var safeLimit = Math.Clamp(limit, 1, 50);
        var scope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);

        var conversations = await ScopeConversations(_farmDb.AiProConversations.AsNoTracking(), scope)
            .Include(c => c.Messages)
            .OrderByDescending(c => c.UpdatedAtUtc)
            .Take(safeLimit)
            .ToListAsync(cancellationToken);

        return conversations.Select(MapConversationDto).ToList();
    }

    public async Task<AiProConversationDto?> GetConversationByIdAsync(
        string conversationId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(conversationId)) return null;
        var trimmedId = conversationId.Trim();
        var scope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);

        var conversation = await ScopeConversations(_farmDb.AiProConversations.AsNoTracking(), scope)
            .Include(c => c.Messages)
            .FirstOrDefaultAsync(c => c.Id == trimmedId, cancellationToken);

        return conversation == null ? null : MapConversationDto(conversation);
    }

    public async Task<bool> DeleteConversationAsync(
        string conversationId,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(conversationId)) return false;
        var trimmedId = conversationId.Trim();
        var scope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);

        var conversation = await ScopeConversations(_farmDb.AiProConversations, scope)
            .FirstOrDefaultAsync(c => c.Id == trimmedId, cancellationToken);

        if (conversation == null) return false;

        conversation.IsDeleted = true;
        conversation.UpdatedAtUtc = DateTime.UtcNow;
        await _farmDb.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<int> ClearConversationsAsync(CancellationToken cancellationToken = default)
    {
        var scope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);
        var conversations = await ScopeConversations(_farmDb.AiProConversations, scope)
            .ToListAsync(cancellationToken);

        if (conversations.Count == 0) return 0;

        var now = DateTime.UtcNow;
        foreach (var conv in conversations)
        {
            conv.IsDeleted = true;
            conv.UpdatedAtUtc = now;
        }

        await _farmDb.SaveChangesAsync(cancellationToken);
        return conversations.Count;
    }

    public async Task<bool> SetMessageFeedbackAsync(
        long messageId,
        string? feedback,
        CancellationToken cancellationToken = default)
    {
        var normalized = string.IsNullOrWhiteSpace(feedback) ? null : feedback.Trim().ToLowerInvariant();
        if (normalized != null && normalized != "up" && normalized != "down")
        {
            throw new ArgumentException("Feedback must be 'up', 'down', or empty.");
        }

        var scope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);
        var query = _farmDb.AiProChatMessages
            .Include(m => m.Conversation)
            .Where(m => m.Id == messageId && m.Conversation != null && !m.Conversation.IsDeleted);

        if (scope.IsAuthenticated)
        {
            var tid = scope.TenantId;
            query = !string.IsNullOrWhiteSpace(tid)
                ? query.Where(m => m.Conversation!.TenantId == tid)
                : query.Where(m => m.Conversation!.TenantId == null);

            if (scope.UserId.HasValue)
            {
                var uid = scope.UserId.Value;
                query = query.Where(m => m.Conversation!.UserId == uid);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }

        var message = await query.FirstOrDefaultAsync(cancellationToken);
        if (message == null) return false;

        message.Feedback = normalized;
        await _farmDb.SaveChangesAsync(cancellationToken);
        return true;
    }

    private async Task<long?> TryPersistConversationTurnAsync(
        string conversationId,
        string userPrompt,
        string? attachmentName,
        string? imageUrl,
        AiProChatResponse assistantResponse,
        FinanceCallerScope scope,
        CancellationToken cancellationToken)
    {
        try
        {
            var now = DateTime.UtcNow;
            var conversation = await ScopeConversations(_farmDb.AiProConversations, scope)
                .FirstOrDefaultAsync(c => c.Id == conversationId, cancellationToken);

            if (conversation == null)
            {
                // Avoid PK collision if another tenant/user already used the same client-generated ID
                var existsGlobally = await _farmDb.AiProConversations
                    .AsNoTracking()
                    .AnyAsync(c => c.Id == conversationId, cancellationToken);

                var resolvedId = existsGlobally
                    ? $"conv-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N")[..6]}"
                    : conversationId;

                assistantResponse.ConversationId = resolvedId;

                var titleSource = string.IsNullOrWhiteSpace(userPrompt) ? "Live Farm Chat" : userPrompt.Trim();
                conversation = new AiProConversation
                {
                    Id = resolvedId,
                    Title = titleSource.Length > 60 ? titleSource[..60] : titleSource,
                    Language = assistantResponse.Language,
                    UserId = scope.UserId,
                    TenantId = scope.TenantId,
                    IsDeleted = false,
                    CreatedAtUtc = now,
                    UpdatedAtUtc = now
                };
                _farmDb.AiProConversations.Add(conversation);
            }
            else
            {
                conversation.Language = assistantResponse.Language;
                conversation.UpdatedAtUtc = now;
                if (string.IsNullOrWhiteSpace(conversation.Title) ||
                    string.Equals(conversation.Title, "New Conversation", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(conversation.Title, "Live Farm Assistant", StringComparison.OrdinalIgnoreCase))
                {
                    var titleSource = string.IsNullOrWhiteSpace(userPrompt) ? "Live Farm Chat" : userPrompt.Trim();
                    conversation.Title = titleSource.Length > 60 ? titleSource[..60] : titleSource;
                }
            }

            var userMsg = new AiProChatMessage
            {
                ConversationId = conversation.Id,
                Role = "user",
                Text = string.IsNullOrWhiteSpace(userPrompt)
                    ? $"[Attached: {attachmentName}]"
                    : userPrompt,
                AttachmentName = attachmentName,
                ImageUrl = imageUrl,
                IsLiveData = true,
                CreatedAtUtc = now
            };

            var assistantMsg = new AiProChatMessage
            {
                ConversationId = conversation.Id,
                Role = "assistant",
                Text = assistantResponse.Reply,
                Topic = assistantResponse.Topic,
                DataSource = assistantResponse.DataSource,
                IsLiveData = assistantResponse.IsLiveData,
                HighlightsJson = assistantResponse.Highlights.Count > 0
                    ? JsonSerializer.Serialize(assistantResponse.Highlights, JsonOptions)
                    : null,
                ActionsJson = assistantResponse.Actions.Count > 0
                    ? JsonSerializer.Serialize(assistantResponse.Actions, JsonOptions)
                    : null,
                PendingActionJson = assistantResponse.PendingAction != null
                    ? JsonSerializer.Serialize(assistantResponse.PendingAction, JsonOptions)
                    : null,
                SuggestedFollowUpsJson = assistantResponse.SuggestedFollowUps.Count > 0
                    ? JsonSerializer.Serialize(assistantResponse.SuggestedFollowUps, JsonOptions)
                    : null,
                CreatedAtUtc = now.AddMilliseconds(1)
            };

            _farmDb.AiProChatMessages.AddRange(userMsg, assistantMsg);
            await _farmDb.SaveChangesAsync(cancellationToken);
            return assistantMsg.Id;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Unable to persist AI Pro chat conversation turn; returning live response without persistence.");
            return null;
        }
    }

    private static AiProConversationDto MapConversationDto(AiProConversation conv)
    {
        return new AiProConversationDto
        {
            Id = conv.Id,
            Title = conv.Title,
            Language = conv.Language,
            CreatedAtUtc = conv.CreatedAtUtc,
            UpdatedAtUtc = conv.UpdatedAtUtc,
            Messages = conv.Messages
                .OrderBy(m => m.CreatedAtUtc)
                .ThenBy(m => m.Id)
                .TakeLast(40)
                .Select(m => new AiProStoredMessageDto
                {
                    Id = m.Id,
                    Role = m.Role,
                    Text = m.Text,
                    Topic = m.Topic,
                    DataSource = m.DataSource,
                    IsLiveData = m.IsLiveData,
                    AttachmentName = m.AttachmentName,
                    ImageUrl = m.ImageUrl,
                    Feedback = m.Feedback,
                    CreatedAtUtc = m.CreatedAtUtc,
                    Highlights = DeserializeOrDefault<List<AiProMetricHighlightDto>>(m.HighlightsJson) ?? new(),
                    Actions = DeserializeOrDefault<List<AiProChatActionDto>>(m.ActionsJson) ?? new(),
                    PendingAction = DeserializeOrDefault<AiProPendingActionDto>(m.PendingActionJson),
                    SuggestedFollowUps = DeserializeOrDefault<List<string>>(m.SuggestedFollowUpsJson) ?? new()
                })
                .ToList()
        };
    }

    private static T? DeserializeOrDefault<T>(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return default;
        try
        {
            return JsonSerializer.Deserialize<T>(json, JsonOptions);
        }
        catch
        {
            return default;
        }
    }

    // =========================================================================
    // Multi-Tenancy & Ownership Query Scoping Helpers
    // =========================================================================

    private static IQueryable<T> ScopeSharedOrTenant<T>(
        IQueryable<T> query,
        FinanceCallerScope scope,
        System.Linq.Expressions.Expression<Func<T, string?>> tenantSelector)
    {
        if (!scope.IsAuthenticated) return query;
        var param = tenantSelector.Parameters[0];
        var body = tenantSelector.Body;
        var nullConst = System.Linq.Expressions.Expression.Constant(null, typeof(string));
        var isNullExpr = System.Linq.Expressions.Expression.Equal(body, nullConst);

        System.Linq.Expressions.Expression predicateBody;
        if (!string.IsNullOrWhiteSpace(scope.TenantId))
        {
            var tidConst = System.Linq.Expressions.Expression.Constant(scope.TenantId, typeof(string));
            var matchesTid = System.Linq.Expressions.Expression.Equal(body, tidConst);
            predicateBody = System.Linq.Expressions.Expression.OrElse(isNullExpr, matchesTid);
        }
        else
        {
            predicateBody = isNullExpr;
        }

        var lambda = System.Linq.Expressions.Expression.Lambda<Func<T, bool>>(predicateBody, param);
        return query.Where(lambda);
    }

    private static IQueryable<Farmer> ScopeFarmers(IQueryable<Farmer> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(f => f.TenantId == scope.TenantId)
            : query.Where(f => f.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue && scope.FarmerId.HasValue)
            {
                var u = scope.UserId.Value;
                var fid = scope.FarmerId.Value;
                query = query.Where(f => f.OwnerUserId == u || f.Id == fid);
            }
            else if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(f => f.OwnerUserId == u);
            }
            else if (scope.FarmerId.HasValue)
            {
                var fid = scope.FarmerId.Value;
                query = query.Where(f => f.Id == fid);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<Farm> ScopeFarms(IQueryable<Farm> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(f => f.TenantId == scope.TenantId)
            : query.Where(f => f.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue && scope.FarmerId.HasValue)
            {
                var u = scope.UserId.Value;
                var fid = scope.FarmerId.Value;
                query = query.Where(f => f.OwnerUserId == u || f.FarmerId == fid);
            }
            else if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(f => f.OwnerUserId == u);
            }
            else if (scope.FarmerId.HasValue)
            {
                var fid = scope.FarmerId.Value;
                query = query.Where(f => f.FarmerId == fid);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<CropSeason> ScopeCropSeasons(IQueryable<CropSeason> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(s => s.Farm != null && s.Farm.TenantId == scope.TenantId)
            : query.Where(s => s.Farm != null && s.Farm.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue && scope.FarmerId.HasValue)
            {
                var u = scope.UserId.Value;
                var fid = scope.FarmerId.Value;
                query = query.Where(s => s.Farm != null && (s.Farm.OwnerUserId == u || s.Farm.FarmerId == fid));
            }
            else if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(s => s.Farm != null && s.Farm.OwnerUserId == u);
            }
            else if (scope.FarmerId.HasValue)
            {
                var fid = scope.FarmerId.Value;
                query = query.Where(s => s.Farm != null && s.Farm.FarmerId == fid);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<FarmLandDetail> ScopeFarmLandDetails(IQueryable<FarmLandDetail> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(l => l.Farm != null && l.Farm.TenantId == scope.TenantId)
            : query.Where(l => l.Farm != null && l.Farm.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue && scope.FarmerId.HasValue)
            {
                var u = scope.UserId.Value;
                var fid = scope.FarmerId.Value;
                query = query.Where(l => l.Farm != null && (l.Farm.OwnerUserId == u || l.Farm.FarmerId == fid));
            }
            else if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(l => l.Farm != null && l.Farm.OwnerUserId == u);
            }
            else if (scope.FarmerId.HasValue)
            {
                var fid = scope.FarmerId.Value;
                query = query.Where(l => l.Farm != null && l.Farm.FarmerId == fid);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<Loan> ScopeLoans(IQueryable<Loan> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(l => l.TenantId == scope.TenantId)
            : query.Where(l => l.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue && scope.FarmerId.HasValue)
            {
                var u = scope.UserId.Value;
                var fid = scope.FarmerId.Value;
                query = query.Where(l => l.OwnerUserId == u || l.FarmerId == fid);
            }
            else if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(l => l.OwnerUserId == u);
            }
            else if (scope.FarmerId.HasValue)
            {
                var fid = scope.FarmerId.Value;
                query = query.Where(l => l.FarmerId == fid);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<ExpenseTransaction> ScopeExpenses(IQueryable<ExpenseTransaction> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(e => e.TenantId == scope.TenantId)
            : query.Where(e => e.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue && scope.FarmerId.HasValue)
            {
                var u = scope.UserId.Value;
                var fid = scope.FarmerId.Value;
                query = query.Where(e => e.OwnerUserId == u || e.FarmerId == fid);
            }
            else if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(e => e.OwnerUserId == u);
            }
            else if (scope.FarmerId.HasValue)
            {
                var fid = scope.FarmerId.Value;
                query = query.Where(e => e.FarmerId == fid);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<Purchase> ScopePurchases(IQueryable<Purchase> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(p => p.TenantId == scope.TenantId)
            : query.Where(p => p.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue && scope.FarmerId.HasValue)
            {
                var u = scope.UserId.Value;
                var fid = scope.FarmerId.Value;
                query = query.Where(p => p.OwnerUserId == u || p.FarmerId == fid);
            }
            else if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(p => p.OwnerUserId == u);
            }
            else if (scope.FarmerId.HasValue)
            {
                var fid = scope.FarmerId.Value;
                query = query.Where(p => p.FarmerId == fid);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<Supplier> ScopeSuppliers(IQueryable<Supplier> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(s => s.TenantId == scope.TenantId)
            : query.Where(s => s.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(s => s.OwnerUserId == u);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<Buyer> ScopeBuyers(IQueryable<Buyer> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(b => b.TenantId == scope.TenantId)
            : query.Where(b => b.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(b => b.OwnerUserId == u);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<Machinery> ScopeMachinery(IQueryable<Machinery> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(m => m.TenantId == scope.TenantId)
            : query.Where(m => m.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(m => m.OwnerUserId == u);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<Labour> ScopeLabours(IQueryable<Labour> query, FinanceCallerScope scope)
    {
        if (!scope.IsAuthenticated) return query;
        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(l => l.TenantId == scope.TenantId)
            : query.Where(l => l.TenantId == null);

        if (scope.RequiresOwnerFilter)
        {
            if (scope.UserId.HasValue)
            {
                var u = scope.UserId.Value;
                query = query.Where(l => l.OwnerUserId == u);
            }
            else
            {
                query = query.Where(_ => false);
            }
        }
        return query;
    }

    private static IQueryable<AiProConversation> ScopeConversations(
        IQueryable<AiProConversation> query,
        FinanceCallerScope scope)
    {
        query = query.Where(c => !c.IsDeleted);
        if (!scope.IsAuthenticated) return query;

        query = !string.IsNullOrWhiteSpace(scope.TenantId)
            ? query.Where(c => c.TenantId == scope.TenantId)
            : query.Where(c => c.TenantId == null);

        if (scope.UserId.HasValue)
        {
            var uid = scope.UserId.Value;
            query = query.Where(c => c.UserId == uid);
        }
        else
        {
            query = query.Where(_ => false);
        }

        return query;
    }

    // =========================================================================
    // External LLM Enrichment (OpenAI-Compatible & Google Gemini)
    // =========================================================================

    private bool ShouldUseOpenAiCompatible(out string? configuredEndpoint, out string? configuredModel)
    {
        var configuredProvider = FirstNonEmpty(_configuration["AiPro:Provider"]);
        configuredEndpoint = FirstNonEmpty(_configuration["AiPro:Endpoint"]);
        configuredModel = FirstNonEmpty(_configuration["AiPro:Model"]);

        return (configuredEndpoint != null &&
                (configuredEndpoint.Contains("/chat/completions", StringComparison.OrdinalIgnoreCase) ||
                 configuredEndpoint.Contains("/openai/", StringComparison.OrdinalIgnoreCase))) ||
               (string.Equals(configuredProvider, "openai", StringComparison.OrdinalIgnoreCase) &&
                (configuredEndpoint == null || !configuredEndpoint.Contains("generativelanguage.googleapis.com", StringComparison.OrdinalIgnoreCase)));
    }

    private sealed record ResolvedLlmConfiguration(
        string? ApiKey,
        bool UseOpenAiCompatible,
        string Provider,
        string? ConfiguredEndpoint,
        string? ConfiguredModel);

    private ResolvedLlmConfiguration ResolveLlmConfiguration()
    {
        var useOpenAi = ShouldUseOpenAiCompatible(out var configuredEndpoint, out var configuredModel);
        var configuredProvider = FirstNonEmpty(_configuration["AiPro:Provider"]);

        if (useOpenAi)
        {
            var openAiKey = FirstNonEmpty(
                _configuration["AiPro:ApiKey"],
                Environment.GetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY"),
                Environment.GetEnvironmentVariable("OPENAI_API_KEY"));

            return new ResolvedLlmConfiguration(
                openAiKey,
                true,
                configuredProvider ?? "OpenAI",
                configuredEndpoint,
                configuredModel);
        }

        var geminiKey = FirstNonEmpty(
            _configuration["AiPro:ApiKey"],
            Environment.GetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY"),
            Environment.GetEnvironmentVariable("GEMINI_API_KEY"));

        if (!string.IsNullOrWhiteSpace(geminiKey))
        {
            return new ResolvedLlmConfiguration(
                geminiKey,
                false,
                configuredProvider ?? "Gemini",
                configuredEndpoint,
                configuredModel);
        }

        var fallbackOpenAiKey = FirstNonEmpty(Environment.GetEnvironmentVariable("OPENAI_API_KEY"));
        if (!string.IsNullOrWhiteSpace(fallbackOpenAiKey))
        {
            return new ResolvedLlmConfiguration(
                fallbackOpenAiKey,
                true,
                "OpenAI",
                configuredEndpoint,
                configuredModel);
        }

        return new ResolvedLlmConfiguration(
            null,
            false,
            configuredProvider ?? "Gemini",
            configuredEndpoint,
            configuredModel);
    }

    private static string ResolveGeminiEndpoint(string? configuredEndpoint, string model)
    {
        if (string.IsNullOrWhiteSpace(configuredEndpoint))
        {
            return $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(model)}:generateContent";
        }

        var trimmed = configuredEndpoint.Trim().TrimEnd('/');
        if (trimmed.Contains(":generateContent", StringComparison.OrdinalIgnoreCase) ||
            trimmed.Contains(":streamGenerateContent", StringComparison.OrdinalIgnoreCase))
        {
            return trimmed;
        }

        if (trimmed.EndsWith("/models", StringComparison.OrdinalIgnoreCase))
        {
            return $"{trimmed}/{Uri.EscapeDataString(model)}:generateContent";
        }

        return $"{trimmed}/models/{Uri.EscapeDataString(model)}:generateContent";
    }

    private static bool IsInvalidApiKeyResponse(HttpStatusCode statusCode, string responseBody)
    {
        if (statusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
        {
            return true;
        }

        return statusCode == HttpStatusCode.BadRequest &&
               (responseBody.Contains("API_KEY_INVALID", StringComparison.OrdinalIgnoreCase) ||
                responseBody.Contains("invalid_api_key", StringComparison.OrdinalIgnoreCase) ||
                responseBody.Contains("API key not valid", StringComparison.OrdinalIgnoreCase));
    }

    private static string BuildVisionFallbackNotice(
        NormalizedImageAttachment attachment,
        string? fallbackReason,
        string lang)
    {
        if (!attachment.HasImage)
        {
            return string.Empty;
        }

        var typeLabel = string.IsNullOrWhiteSpace(attachment.MimeType) ? "image" : attachment.MimeType;
        return fallbackReason switch
        {
            "invalid_api_key" => lang == "te"
                ? $"\n\nగమనిక: మీ ఫోటో ({typeLabel}) అందింది, కానీ కాన్ఫిగర్ చేసిన AI API కీ చెల్లనిది లేదా అనుమతి లేదు. దయచేసి `appsettings.Local.json` లేదా ఎన్విరాన్‌మెంట్ వేరియబుల్‌లోని `AiPro:ApiKey` ను తనిఖీ చేయండి."
                : $"\n\nNote: Your photo ({typeLabel}) was received, but the configured AI API key was rejected by the provider. Please verify `AiPro:ApiKey` in `appsettings.Local.json` or your environment variable.",
            "timeout" => lang == "te"
                ? $"\n\nగమనిక: మీ ఫోటో ({typeLabel}) అందింది, కానీ AI విజన్ విశ్లేషణ టైమ్‌అవుట్ అయ్యింది. దయచేసి కాసేపటి తర్వాత మళ్లీ ప్రయత్నించండి."
                : $"\n\nNote: Your photo ({typeLabel}) was received, but the AI vision request timed out. Please try again shortly.",
            "provider_error" => lang == "te"
                ? $"\n\nగమనిక: మీ ఫోటో ({typeLabel}) అందింది, కానీ ప్రస్తుతం AI విజన్ సేవ అందుబాటులో లేదు. ప్రస్తుతం మీ పంటలకు సంబంధించిన సాధారణ సూచనలు చూపబడుతున్నాయి."
                : $"\n\nNote: Your photo ({typeLabel}) was received, but the AI vision provider returned an error. Showing live database guidance in the meantime.",
            _ => lang == "te"
                ? $"\n\nగమనిక: మీ ఫోటో ({typeLabel}) అందింది, కానీ ప్రత్యక్ష AI ఫోటో విశ్లేషణకు `AiPro:ApiKey` ను `appsettings.Local.json` లో లేదా `AGRIMAN_AIPRO_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` ఎన్విరాన్‌మెంట్ వేరియబుల్‌లో సెట్ చేయాలి. ప్రస్తుతం మీ పంటలకు సంబంధించిన సాధారణ సూచనలు చూపబడుతున్నాయి."
                : $"\n\nNote: Your photo ({typeLabel}) was received, but live AI visual inspection requires configuring `AiPro:ApiKey` in `appsettings.Local.json` or via the `AGRIMAN_AIPRO_API_KEY`, `OPENAI_API_KEY`, or `GEMINI_API_KEY` environment variable. Showing live database guidance in the meantime."
        };
    }

    private async Task<ExternalLlmResult> TryExternalLlmAsync(
        string prompt,
        string language,
        string? attachmentName,
        NormalizedImageAttachment attachment,
        List<AiProChatHistoryItemDto>? history,
        AiProIntelligenceResponse intelligence,
        CropProfitabilityOverviewDto cropProfitability,
        ProfitAndLossReportDto pnl,
        CashFlowReportDto cashFlow,
        int totalFarmers,
        int totalFarms,
        CancellationToken cancellationToken)
    {
        var llmConfig = ResolveLlmConfiguration();
        var useOpenAiCompatible = llmConfig.UseOpenAiCompatible;
        var configuredEndpoint = llmConfig.ConfiguredEndpoint;
        var configuredModel = llmConfig.ConfiguredModel;
        var apiKey = llmConfig.ApiKey;

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            _logger.LogInformation("AiPro external LLM key is not configured; using live database fallback.");
            return new ExternalLlmResult(null, "missing_api_key");
        }

        var contextSnapshot = new
        {
            farmersCount = totalFarmers,
            farmsCount = totalFarms,
            financial = new
            {
                totalIncome = pnl.TotalRevenue,
                totalExpenses = pnl.TotalExpenses,
                netProfit = pnl.NetProfit,
                profitMarginPercent = pnl.ProfitMarginPercent,
                netCashFlow = cashFlow.NetCashFlow,
                outstandingLoans = intelligence.Financial.OutstandingLoans,
                activeLoansCount = intelligence.Financial.ActiveLoansCount
            },
            crops = cropProfitability.Crops.Take(10).Select(c => new
            {
                c.Crop,
                c.AreaAcres,
                c.TotalIncome,
                c.TotalExpenses,
                c.NetProfit,
                c.Metrics.CostPerAcre,
                c.Metrics.IncomePerAcre,
                c.Metrics.ProfitPerAcre,
                c.Metrics.CostPerKg,
                c.Metrics.SellingPricePerKg,
                c.Metrics.RoiPercent
            }),
            inventory = new
            {
                intelligence.Inventory.TrackedProducts,
                intelligence.Inventory.LowStockCount,
                intelligence.Inventory.StockValue,
                lowStockItems = intelligence.Inventory.LowStockItems.Take(6)
            },
            sales = new
            {
                intelligence.Sales.TotalSales,
                intelligence.Sales.TotalOrders,
                intelligence.Sales.CollectedAmount,
                intelligence.Sales.PendingReceivables,
                topBuyers = intelligence.Sales.Customers.Take(5)
            }
        };

        var visionInstructions = attachment.HasImage
            ? " An agricultural photo is attached. Carefully inspect the image and organize your response with these sections (when applicable): " +
              "1) Crop identification (where possible), " +
              "2) Plant disease identification, " +
              "3) Pest identification, " +
              "4) Visible symptoms and damage analysis, " +
              "5) Possible causes, " +
              "6) Recommended treatment and preventive measures, " +
              "7) Organic and chemical treatment suggestions with appropriate safety precautions (PPE, dosage label compliance, pre-harvest interval, avoiding pollinator harm). " +
              "If the image is blurry, poorly lit, too far away, or does not clearly show a plant/pest, state clearly that a confident diagnosis cannot be made and ask for a clearer close-up photo or local agronomist confirmation."
            : string.Empty;

        var systemPrompt =
            $"You are AGRIMAN AI Pro, the live farm financial & agricultural assistant for AGRIMAN. " +
            $"Respond in {(language == "te" ? "Telugu (te-IN) with clear INR ₹ formatting" : "clear concise English with INR ₹ formatting")}. " +
            $"ALWAYS ground numbers strictly in this live database snapshot (never invent data): " +
            JsonSerializer.Serialize(contextSnapshot) +
            visionInstructions;

        var userText = string.IsNullOrWhiteSpace(attachmentName)
            ? prompt
            : $"{prompt}\n[User attached file: {attachmentName}]";

        try
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = attachment.HasImage ? TimeSpan.FromSeconds(45) : TimeSpan.FromSeconds(20);

            if (!useOpenAiCompatible)
            {
                var geminiModel = string.IsNullOrWhiteSpace(configuredModel) ||
                                  configuredModel.StartsWith("gpt-", StringComparison.OrdinalIgnoreCase)
                    ? DefaultGeminiModel
                    : configuredModel;
                var geminiUrl = ResolveGeminiEndpoint(configuredEndpoint, geminiModel);

                var normalizedHistory = new List<(string Role, string Text)>();
                if (history != null)
                {
                    foreach (var h in history.TakeLast(6))
                    {
                        if (string.IsNullOrWhiteSpace(h.Text)) continue;
                        var role = string.Equals(h.Role, "assistant", StringComparison.OrdinalIgnoreCase) ? "model" : "user";
                        if (normalizedHistory.Count == 0 && role != "user") continue;
                        if (normalizedHistory.Count > 0 && normalizedHistory[^1].Role == role)
                        {
                            var prev = normalizedHistory[^1];
                            normalizedHistory[^1] = (prev.Role, $"{prev.Text}\n{h.Text.Trim()}");
                        }
                        else
                        {
                            normalizedHistory.Add((role, h.Text.Trim()));
                        }
                    }
                    if (normalizedHistory.Count > 0 && normalizedHistory[^1].Role == "user")
                    {
                        normalizedHistory.RemoveAt(normalizedHistory.Count - 1);
                    }
                }

                var contents = new List<object>();
                foreach (var (role, text) in normalizedHistory)
                {
                    contents.Add(new { role, parts = new object[] { new { text } } });
                }

                var userParts = new List<object> { new { text = userText } };
                if (attachment.HasImage && attachment.IsValid && !string.IsNullOrWhiteSpace(attachment.Base64Data))
                {
                    userParts.Add(new
                    {
                        inline_data = new
                        {
                            mime_type = attachment.MimeType ?? "image/jpeg",
                            data = attachment.Base64Data
                        }
                    });
                }
                contents.Add(new { role = "user", parts = userParts });

                using var geminiReq = new HttpRequestMessage(HttpMethod.Post, geminiUrl);
                geminiReq.Headers.Add("x-goog-api-key", apiKey.Trim());
                geminiReq.Content = new StringContent(
                    JsonSerializer.Serialize(new
                    {
                        systemInstruction = new { parts = new object[] { new { text = systemPrompt } } },
                        contents,
                        generationConfig = new { temperature = 0.25 }
                    }),
                    Encoding.UTF8,
                    "application/json");

                using var geminiResp = await client.SendAsync(geminiReq, cancellationToken);
                var geminiJson = await geminiResp.Content.ReadAsStringAsync(cancellationToken);
                if (!geminiResp.IsSuccessStatusCode)
                {
                    var isBadKey = IsInvalidApiKeyResponse(geminiResp.StatusCode, geminiJson);
                    _logger.LogWarning(
                        "AiPro Gemini LLM returned status {StatusCode} (invalidKey={InvalidKey}, hasImage={HasImage}); falling back to live database engine.",
                        geminiResp.StatusCode,
                        isBadKey,
                        attachment.HasImage);
                    return new ExternalLlmResult(null, isBadKey ? "invalid_api_key" : "provider_error");
                }

                using var geminiDoc = JsonDocument.Parse(geminiJson);
                if (!geminiDoc.RootElement.TryGetProperty("candidates", out var candidates) ||
                    candidates.ValueKind != JsonValueKind.Array ||
                    candidates.GetArrayLength() == 0)
                {
                    _logger.LogWarning("AiPro Gemini LLM returned no candidates; falling back to live database engine.");
                    return new ExternalLlmResult(null, "provider_error");
                }

                if (!candidates[0].TryGetProperty("content", out var content) ||
                    !content.TryGetProperty("parts", out var parts) ||
                    parts.ValueKind != JsonValueKind.Array)
                {
                    return new ExternalLlmResult(null, "provider_error");
                }

                var textSegments = new List<string>();
                foreach (var part in parts.EnumerateArray())
                {
                    if (part.TryGetProperty("thought", out var thoughtProp) && thoughtProp.ValueKind == JsonValueKind.True)
                    {
                        continue;
                    }
                    if (part.TryGetProperty("text", out var textProp) && textProp.ValueKind == JsonValueKind.String)
                    {
                        var segment = textProp.GetString();
                        if (!string.IsNullOrWhiteSpace(segment))
                        {
                            textSegments.Add(segment.Trim());
                        }
                    }
                }

                var geminiReply = string.Join("\n", textSegments).Trim();
                return string.IsNullOrWhiteSpace(geminiReply)
                    ? new ExternalLlmResult(null, "provider_error")
                    : new ExternalLlmResult(geminiReply, null);
            }

            var endpoint = !string.IsNullOrWhiteSpace(configuredEndpoint) &&
                           !configuredEndpoint.Contains("generativelanguage.googleapis.com", StringComparison.OrdinalIgnoreCase)
                ? configuredEndpoint
                : "https://api.openai.com/v1/chat/completions";
            var model = !string.IsNullOrWhiteSpace(configuredModel) &&
                        !configuredModel.StartsWith("gemini-", StringComparison.OrdinalIgnoreCase)
                ? configuredModel
                : DefaultOpenAiModel;

            var messages = new List<object>
            {
                new { role = "system", content = systemPrompt }
            };

            if (history != null)
            {
                foreach (var h in history.TakeLast(6))
                {
                    if (string.IsNullOrWhiteSpace(h.Text)) continue;
                    var role = string.Equals(h.Role, "assistant", StringComparison.OrdinalIgnoreCase) ? "assistant" : "user";
                    messages.Add(new { role, content = h.Text });
                }
            }

            object userContent = attachment.HasImage && attachment.IsValid && !string.IsNullOrWhiteSpace(attachment.Base64Data)
                ? new object[]
                {
                    new { type = "text", text = userText },
                    new
                    {
                        type = "image_url",
                        image_url = new
                        {
                            url = $"data:{attachment.MimeType ?? "image/jpeg"};base64,{attachment.Base64Data}"
                        }
                    }
                }
                : userText;

            messages.Add(new { role = "user", content = userContent });

            using var req = new HttpRequestMessage(HttpMethod.Post, endpoint);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey.Trim());
            req.Content = new StringContent(
                JsonSerializer.Serialize(new { model, messages, temperature = 0.25 }),
                Encoding.UTF8,
                "application/json");

            using var resp = await client.SendAsync(req, cancellationToken);
            var json = await resp.Content.ReadAsStringAsync(cancellationToken);
            if (!resp.IsSuccessStatusCode)
            {
                var isBadKey = IsInvalidApiKeyResponse(resp.StatusCode, json);
                _logger.LogWarning(
                    "AiPro external LLM returned status {StatusCode} (invalidKey={InvalidKey}, hasImage={HasImage}); falling back to live database engine.",
                    resp.StatusCode,
                    isBadKey,
                    attachment.HasImage);
                return new ExternalLlmResult(null, isBadKey ? "invalid_api_key" : "provider_error");
            }

            using var doc = JsonDocument.Parse(json);
            var reply = doc.RootElement
                .GetProperty("choices")[0]
                .GetProperty("message")
                .GetProperty("content")
                .GetString();

            return string.IsNullOrWhiteSpace(reply)
                ? new ExternalLlmResult(null, "provider_error")
                : new ExternalLlmResult(reply.Trim(), null);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException)
        {
            _logger.LogWarning("AiPro external LLM request timed out (hasImage={HasImage}); falling back to live database engine.", attachment.HasImage);
            return new ExternalLlmResult(null, "timeout");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AiPro external LLM call failed (hasImage={HasImage}); falling back to live database engine.", attachment.HasImage);
            return new ExternalLlmResult(null, "provider_error");
        }
    }

    // =========================================================================
    // Action Intent Parsing, Topic Detection, Highlights & Follow-Ups
    // =========================================================================

    public static AiProPendingActionDto? ParseChatActionIntent(string prompt, IEnumerable<string>? knownCrops = null)
    {
        var raw = (prompt ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(raw)) return null;

        var lower = raw.ToLowerInvariant();
        var isActionVerb = Regex.IsMatch(lower, @"\b(add|record|log|create|register|enter|save|generate|open)\b|నమోదు|జోడించ");
        var todayIso = DateTime.UtcNow.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        if (Regex.IsMatch(lower, @"\b(expense|spend)\b|ఖర్చు") && isActionVerb)
        {
            var amountMatch = Regex.Match(raw, @"(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)", RegexOptions.IgnoreCase);
            var amount = amountMatch.Success && decimal.TryParse(amountMatch.Groups[1].Value, NumberStyles.Number, CultureInfo.InvariantCulture, out var parsed)
                ? parsed
                : 0m;

            var categories = new[] { "Seeds", "Fertilizers", "Labour", "Fuel", "Repairs" };
            var matchedCat = categories.FirstOrDefault(c => lower.Contains(c.TrimEnd('s').ToLowerInvariant()))
                ?? (Regex.IsMatch(lower, @"diesel|petrol") ? "Fuel"
                    : Regex.IsMatch(lower, @"pesticid|spray") ? "Seeds"
                    : null);

            var cropPool = new List<string> { "Cotton", "Paddy", "Rice", "Chilli", "Groundnut", "Maize", "Corn", "Tomato", "Sugarcane" };
            if (knownCrops != null)
            {
                cropPool.AddRange(knownCrops.Where(c => !string.IsNullOrWhiteSpace(c)).Select(c => c.Split('(')[0].Trim()));
            }
            var matchedCrop = cropPool.Distinct(StringComparer.OrdinalIgnoreCase)
                .FirstOrDefault(c => lower.Contains(c.ToLowerInvariant()));

            if (amount > 0m)
            {
                var category = matchedCat ?? "Fertilizers";
                var mode = Regex.IsMatch(lower, @"\bupi\b") ? "UPI"
                    : Regex.IsMatch(lower, @"\bbank\b") ? "Bank Transfer"
                    : "Cash";

                return new AiProPendingActionDto
                {
                    WorkflowKey = "expense",
                    ReadyToSave = true,
                    Summary = $"Add Expense: {category} — {FormatInr(amount)}{(matchedCrop != null ? $" ({matchedCrop})" : "")} on {todayIso}",
                    Values = new Dictionary<string, string>
                    {
                        ["category"] = category,
                        ["amount"] = amount.ToString("0.##", CultureInfo.InvariantCulture),
                        ["date"] = todayIso,
                        ["crop"] = matchedCrop ?? string.Empty,
                        ["mode"] = mode,
                        ["notes"] = raw
                    }
                };
            }

            return new AiProPendingActionDto { WorkflowKey = "expense", ReadyToSave = false };
        }

        if (Regex.IsMatch(lower, @"\bincome\b|ఆదాయం") && isActionVerb)
        {
            var amountMatch = Regex.Match(raw, @"(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)", RegexOptions.IgnoreCase);
            var amount = amountMatch.Success && decimal.TryParse(amountMatch.Groups[1].Value, NumberStyles.Number, CultureInfo.InvariantCulture, out var parsed)
                ? parsed
                : 0m;

            if (amount > 0m)
            {
                var sourceText = Regex.Replace(raw, @"\b(add|record|log|create|enter|save|income|for|of|rs\.?|inr|upi|cash|bank|transfer)\b", "", RegexOptions.IgnoreCase);
                sourceText = Regex.Replace(sourceText, @"(?:₹)?\s*\d+(?:\.\d+)?", "").Trim();
                if (string.IsNullOrWhiteSpace(sourceText)) sourceText = "Crop Sales (via AI Pro Chat)";

                var mode = Regex.IsMatch(lower, @"\bupi\b") ? "UPI"
                    : Regex.IsMatch(lower, @"\bcash\b") ? "Cash"
                    : "Bank Transfer";

                return new AiProPendingActionDto
                {
                    WorkflowKey = "income",
                    ReadyToSave = true,
                    Summary = $"Add Income: {sourceText} — {FormatInr(amount)} on {todayIso}",
                    Values = new Dictionary<string, string>
                    {
                        ["source"] = sourceText,
                        ["amount"] = amount.ToString("0.##", CultureInfo.InvariantCulture),
                        ["date"] = todayIso,
                        ["mode"] = mode
                    }
                };
            }

            return new AiProPendingActionDto { WorkflowKey = "income", ReadyToSave = false };
        }

        if (Regex.IsMatch(lower, @"\bfarmer\b|రైతు") && isActionVerb)
            return new AiProPendingActionDto { WorkflowKey = "farmer", ReadyToSave = false };

        if (Regex.IsMatch(lower, @"\bpurchase\b|కొనుగోలు") && isActionVerb)
            return new AiProPendingActionDto { WorkflowKey = "purchase", ReadyToSave = false };

        if (Regex.IsMatch(lower, @"\bsale\b|అమ్మకం") && isActionVerb)
            return new AiProPendingActionDto { WorkflowKey = "sale", ReadyToSave = false };

        if (Regex.IsMatch(lower, @"\breport\b|రిపోర్ట్") && Regex.IsMatch(lower, @"\b(generate|create|download|export|open|view|show)\b|రిపోర్ట్"))
            return new AiProPendingActionDto { WorkflowKey = "report", ReadyToSave = false };

        return null;
    }

    private static string DetectTopic(
        string prompt,
        IEnumerable<string> knownCrops,
        AiProPendingActionDto? actionIntent)
    {
        var lower = (prompt ?? string.Empty).Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(lower)) return "overview";

        if (Regex.IsMatch(lower, @"^(hi|hello|hey|namaste|good morning|good afternoon|good evening|హలో|నమస్తే)(\s+guys|\s+team|\s+all|\s+agriman|\s+bot|\s+ai)?[!.\s]*$"))
            return "greeting";

        if (Regex.IsMatch(lower, @"^(thanks|thank you|ok|okay|nice|great|cool|thnx|ధన్యవాదాలు)[!.\s]*$"))
            return "thanks";

        if (Regex.IsMatch(lower, @"\b(help|what can you do|capabilities|features|how to use|commands)\b|సహాయం|ఏమి చేయగలవు"))
            return "help";

        if (actionIntent != null)
            return "action";

        if (IsAdvisoryQuestion(lower))
            return "advisory";

        if (knownCrops.Any(c => !string.IsNullOrWhiteSpace(c) && lower.Contains(c.Split('(')[0].Trim().ToLowerInvariant())))
            return "profitability";

        if (Regex.IsMatch(lower, @"farmer|farmers|రైతు|రైతులు"))
            return "farmers";

        if (Regex.IsMatch(lower, @"farms\b|my farm|farm area|farm list|acres|land|ఫామ్|భూమి") &&
            !Regex.IsMatch(lower, @"overview|summary|profit|income|expense|stock|sales"))
            return "farms";

        if (Regex.IsMatch(lower, @"roi|profit/acre|cost/acre|income/acre|cost/kg|selling price|profitability|లాభం|ఎకరా"))
            return "profitability";

        if (Regex.IsMatch(lower, @"pest|disease|leaf|folder|whitefly|bollworm|armyworm|spray|పురుగు|తెగులు"))
            return "pest";

        if (Regex.IsMatch(lower, @"purchase|purchases|supplier|suppliers|dealer|vendor|కొనుగోలు"))
            return "purchases";

        if (Regex.IsMatch(lower, @"stock|inventory|urea|dap|reorder|warehouse|godown|product|స్టాక్|నిల్వ"))
            return "inventory";

        if (Regex.IsMatch(lower, @"sale|sales|buyer|customer|receivable|mandi|collection|అమ్మకా|బకాయి"))
            return "sales";

        if (Regex.IsMatch(lower, @"labour|labor|worker|wage|attendance|machinery|tractor|diesel|కూలీ|యంత్ర"))
            return "operations";

        if (Regex.IsMatch(lower, @"loan|loans|emi|borrowing|credit|రుణ"))
            return "loans";

        if (Regex.IsMatch(lower, @"expense|expenses|spending|cost|ఖర్చు") && !Regex.IsMatch(lower, @"income|profit"))
            return "expenses";

        if (Regex.IsMatch(lower, @"report|reports|p&l|cash flow|రిపోర్ట్"))
            return "reports";

        if (Regex.IsMatch(lower, @"income|profit|loss|cash|finance|bank|revenue|ఆదాయం|ఆర్థిక"))
            return "finance";

        if (Regex.IsMatch(lower, @"crop|crops|kharif|rabi|variety|soil|irrigat|sowing|harvest|పంట|ఖరీఫ్|రబీ"))
            return "crop";

        return "overview";
    }

    private static bool IsAdvisoryQuestion(string lower)
    {
        if (Regex.IsMatch(lower, @"\b(pest|disease|whitefly|bollworm|armyworm|thrips|blight|spray)\b|పురుగు|తెగులు") &&
            !Regex.IsMatch(lower, @"\b(suggest|recommend|recommendation|tips|guide|how to prevent|prevent|schedule)\b|సూచించ|సలహా"))
        {
            return false;
        }

        var hasQuestionCue = Regex.IsMatch(lower, @"\b(suggest|recommend|recommendation|advice|tips|guide|best|which|what|how to|when to|schedule|improve|control|prevent|reduce|increase|manage)\b|సూచించ|సలహా|ఎలా|ఏ పంట");
        var hasDataLookupCue = Regex.IsMatch(lower, @"\b(my|show|list|pnl|p&l|roi|balance|status|report|total|how much|add|record|create|enter|log)\b|నా\s|మొత్తం");
        var hasAgronomyTopic = Regex.IsMatch(lower, @"\b(winter|rabi|summer|zaid|kharif|monsoon|crop|crops|variety|seed|fertilizer|urea|dap|mop|potash|npk|soil|irrigat|water|drip|pest|disease|whitefly|bollworm|armyworm|thrips|blight|spray|harvest|storage|mandi|selling)\b|పంట|రబీ|ఖరీఫ్|ఎరువు|నీరు|పురుగు");
        return (hasQuestionCue && hasAgronomyTopic && !hasDataLookupCue) ||
               Regex.IsMatch(lower, @"\b(suggest|recommend)\b.*\b(crop|crops|winter|rabi|summer|kharif)\b");
    }

    private static bool IsImageAdvisoryPrompt(string rawPrompt)
    {
        var lower = rawPrompt.ToLowerInvariant();
        if (Regex.IsMatch(lower, @"\b(pest|insect|bug|worm|caterpillar|whitefly|bollworm|armyworm|thrips|mite|aphid|disease|blight|spot|fungus|rot|wilt|virus|curl)\b|పురుగు|తెగులు"))
        {
            return false;
        }

        return Regex.IsMatch(lower, @"\b(suggest|recommend|recommendation|advice|tips|guide|how to|what to do|help with|treatment|treat|remedy|cure|care|prevent|improve|diagnose|identify|explain|what should)\b|సూచించ|సలహా|ఎలా|ఏమి చేయాలి");
    }

    private static string BuildAdvisoryReply(string prompt, string lang, AiProIntelligenceResponse intel, CropProfitabilityOverviewDto cropOverview)
    {
        var lower = (prompt ?? string.Empty).ToLowerInvariant();
        var topCrop = cropOverview.Crops
            .OrderByDescending(c => c.NetProfit)
            .FirstOrDefault();
        var liveContext = topCrop != null && (topCrop.TotalIncome > 0 || topCrop.TotalExpenses > 0)
            ? (lang == "te"
                ? $"\n\nమీ ఫామ్ లైవ్ డేటా: ఇప్పటివరకు అత్యధిక లాభం {topCrop.Crop} (నికర లాభం {FormatInr(topCrop.NetProfit)})."
                : $"\n\nYour Farm Context: Top performer so far is {topCrop.Crop} (Net Profit {FormatInr(topCrop.NetProfit)}, ROI {topCrop.Metrics.RoiPercent:0.##}%).")
            : "";

        if (Regex.IsMatch(lower, @"winter|rabi|cold|november|december|january|రబీ|చలికాలం"))
        {
            return lang == "te"
                ? $"శీతాకాలం (రబీ సీజన్) కోసం ఉత్తమమైన మరియు లాభదాయకమైన పంటలు:\n• శనగ (Bengal Gram - JG-11 / NBeG-3): 95–105 రోజులు, తక్కువ నీటితో మంచి దిగుబడి (₹5,400–₹6,200/క్వింటాల్).\n• రబీ మొక్కజొన్న (Maize - Pioneer 3396): 105–115 రోజులు, పౌల్ట్రీ & ఫీడ్ డిమాండ్ ఎక్కువ (₹2,100–₹2,400/క్వింటాల్).\n• వేరుశనగ (Groundnut - TAG-24): 105–115 రోజులు, నూనెగింజల ధర ₹6,200–₹6,800/క్వింటాల్.\n• కూరగాయలు (టమాటో US-440 / ఉల్లిపాయ Agrifound Dark Red): 85–120 రోజులు, త్వరగా నగదు వస్తుంది.{liveContext}"
                : $"Best Crops to Grow in Winter (Rabi Season) — Practical Recommendations:\n• Bengal Gram / Chickpea (JG-11 / NBeG-3): 95–105 days, low irrigation need, strong mandi demand (₹5,400–₹6,200/Qtl).\n• Rabi Maize / Corn (Pioneer 3396 / NK 6240): 105–115 days, high poultry/starch demand, yields 32–38 Qtl/acre (₹2,100–₹2,400/Qtl).\n• Rabi Groundnut (TAG-24 / Kadiri-6): 105–115 days, ideal for red/sandy loam soils (₹6,200–₹6,800/Qtl).\n• Short-Duration Vegetables (Tomato US-440: 90 days | Onion Agrifound Dark Red: 120 days | Potato Kufri Jyoti: 85 days): Quick cash cycle if drip/borewell water is available.{liveContext}";
        }

        if (Regex.IsMatch(lower, @"summer|zaid|hot|march|april|may|వేసవి"))
        {
            return $"Best Crops for Summer (Zaid Season — March to May):\n• Green Gram / Moong (IPM 2-3): 60–65 days, improves soil nitrogen, low risk (₹7,500–₹8,500/Qtl).\n• Black Gram / Urad (PU-31): 70–75 days, strong summer pulse market.\n• Sesame / Til (GT-2): 80–90 days, drought-tolerant high-value oilseed (₹9,000–₹11,000/Qtl).\n• Okra / Bhendi (Arka Anamika) or Watermelon: 55–80 days with drip irrigation for steady summer cash flow.{liveContext}";
        }

        if (Regex.IsMatch(lower, @"kharif|monsoon|rainy|june|july|ఖరీఫ్|వర్షాకాలం"))
        {
            return $"Best Crops for Monsoon (Kharif Season — June to October):\n• Paddy / Rice (BPT 5204 / MTU 1010): 135–145 days, best for canal/tank irrigated black or clay-loam soils.\n• Cotton (BT Bollgard II): 150–165 days, suits medium-to-deep black cotton soils.\n• Soybean (JS 335) or Groundnut (TAG-24): 95–110 days, rainfed-friendly oilseeds.\n• Turmeric (Salem / Duggirala): 210–240 days, high-value spice for well-drained loams.{liveContext}";
        }

        if (Regex.IsMatch(lower, @"fertilizer|urea|dap|mop|potash|npk|soil|nutrient|manure|compost|ఎరువు|నేల"))
        {
            return $"Practical Fertilizer & Soil Health Guide:\n• Basal Dose (At Sowing): Apply FYM/compost (4–5 tons/acre) + full Phosphorus (DAP/SSP) and Potash (MOP) into root zone.\n• Split Nitrogen (Urea): Never apply all Urea at once — split into 3 equal doses (Basal, Vegetative/Tillering, Panicle/Flowering) to cut leaching loss by 25–30%.\n• Micronutrients: Apply Zinc Sulphate (10 kg/acre) for Paddy/Maize, and Boron + Calcium foliar spray at flowering for Cotton, Chilli, and Tomato.\n• Live Inventory Check: You currently have {intel.Inventory.LowStockCount} low-stock item(s) across {intel.Inventory.TrackedProducts} tracked products.{liveContext}";
        }

        if (Regex.IsMatch(lower, @"irrigat|water|drip|sprinkler|moisture|నీరు"))
        {
            return $"Smart Irrigation & Water Management Tips:\n• Critical Stages Never to Miss: Seedling establishment, active tillering/branching, flowering, and grain/fruit filling.\n• Paddy (AWD Method): Use Alternate Wetting & Drying (allow 2–3 days of hairline crack-free drying between irrigations) to save 20–25% water and prevent BPH.\n• Row Crops (Cotton, Chilli, Maize, Vegetables): Drip irrigation + fertigation cuts water use by 40% and reduces weed growth.\n• Timing: Irrigate early morning or late evening to minimize evaporation loss.{liveContext}";
        }

        if (Regex.IsMatch(lower, @"pest|disease|whitefly|bollworm|armyworm|thrips|blight|spray|పురుగు|తెగులు"))
        {
            var pestLines = intel.Agricultural.PestAdvisories.Take(4)
                .Select(p => $"• {p.Crop} — {p.Name}: {p.Signs}. Action: {p.Action}");
            return $"Integrated Pest & Disease Management (IPM):\n• Preventive First: Install 5–8 pheromone or yellow/blue sticky traps per acre and scout twice weekly.\n• Safe Spraying: Use Neem Oil (1500 ppm) at early stage; spray during cool morning/evening hours and rotate chemical modes of action.\n{string.Join("\n", pestLines)}{liveContext}";
        }

        return $"Practical Farm Advisory & Planning:\n• Crop Selection: Match variety duration to your water availability (short 65–95 day pulses/vegetables for limited water; 110–145 day cereals/oilseeds for assured irrigation).\n• Cost Control: Track per-acre input cost (Seeds + Fertilizer + Labour) and buy basal inputs before peak sowing.\n• Marketing: Avoid selling all produce at peak harvest glut; check mandi prices before booking.{liveContext}";
    }

    private static List<AiProChatActionDto> BuildChatActions(string topic, AiProPendingActionDto? actionIntent)
    {
        if (actionIntent != null)
        {
            var label = actionIntent.WorkflowKey switch
            {
                "income" => "Open Add Income Form",
                "expense" => "Open Add Expense Form",
                "farmer" => "Open Register Farmer Form",
                "purchase" => "Open Record Purchase Form",
                "sale" => "Open Record Sale Form",
                "report" => "Open Report Generator",
                _ => "Open Action Form"
            };

            return new()
            {
                new() { Type = "navigate", Target = "actions", WorkflowKey = actionIntent.WorkflowKey, Label = label }
            };
        }

        return topic switch
        {
            "profitability" or "crop" or "farmers" or "farms" => new()
            {
                new() { Type = "navigate", Target = "intelligence", SubTab = "agri", Label = "Open Crop Intelligence" }
            },
            "finance" or "expenses" or "loans" => new()
            {
                new() { Type = "navigate", Target = "intelligence", SubTab = "finance", Label = "Open Financial Charts" },
                new()
                {
                    Type = "navigate",
                    Target = "actions",
                    WorkflowKey = topic == "expenses" ? "expense" : "income",
                    Label = topic == "expenses" ? "Add Expense" : "Add Income"
                }
            },
            "inventory" or "purchases" => new()
            {
                new() { Type = "navigate", Target = "intelligence", SubTab = "inventory", Label = "Open Inventory Alerts" },
                new() { Type = "navigate", Target = "actions", WorkflowKey = "purchase", Label = "Record Purchase" }
            },
            "sales" => new()
            {
                new() { Type = "navigate", Target = "intelligence", SubTab = "sales", Label = "Open Sales & Receivables" },
                new() { Type = "navigate", Target = "actions", WorkflowKey = "sale", Label = "Record Sale" }
            },
            "reports" => new()
            {
                new() { Type = "navigate", Target = "actions", WorkflowKey = "report", Label = "Open Report Generator" }
            },
            _ => new()
            {
                new() { Type = "navigate", Target = "intelligence", SubTab = "agri", Label = "Open Intelligence Dashboard" }
            }
        };
    }

    private static List<AiProMetricHighlightDto> BuildHighlights(
        string topic,
        AiProIntelligenceResponse intel,
        ProfitAndLossReportDto pnl,
        ReceivablesReportSummaryDto receivables,
        int totalFarmers,
        int totalFarms)
    {
        return topic switch
        {
            "farmers" or "farms" => new()
            {
                new() { Label = "Farmers", Value = totalFarmers.ToString(IndianCulture), Tone = "neutral" },
                new() { Label = "Farms", Value = totalFarms.ToString(IndianCulture), Tone = "neutral" },
                new() { Label = "Cultivated Area", Value = $"{intel.Agricultural.TotalCultivatedAcres:0.##} Acres", Tone = "positive" }
            },
            "loans" => new()
            {
                new() { Label = "Active Loans", Value = intel.Financial.ActiveLoansCount.ToString(IndianCulture), Tone = "neutral" },
                new() { Label = "Outstanding Principal", Value = FormatInr(intel.Financial.OutstandingLoans), Tone = intel.Financial.OutstandingLoans > 0 ? "warning" : "positive" },
                new() { Label = "Net Profit", Value = FormatInr(pnl.NetProfit), Tone = pnl.NetProfit >= 0 ? "positive" : "warning" }
            },
            "inventory" or "purchases" => new()
            {
                new() { Label = "Tracked Products", Value = intel.Inventory.TrackedProducts.ToString(IndianCulture), Tone = "neutral" },
                new() { Label = "Low Stock Alerts", Value = intel.Inventory.LowStockCount.ToString(IndianCulture), Tone = intel.Inventory.LowStockCount > 0 ? "warning" : "positive" },
                new() { Label = "Stock Value", Value = FormatInr(intel.Inventory.StockValue), Tone = "positive" }
            },
            "sales" => new()
            {
                new() { Label = "Total Sales", Value = FormatInr(intel.Sales.TotalSales), Tone = "positive" },
                new() { Label = "Collected", Value = FormatInr(intel.Sales.CollectedAmount), Tone = "positive" },
                new() { Label = "Pending Receivables", Value = FormatInr(receivables.TotalOutstanding), Tone = receivables.TotalOutstanding > 0 ? "warning" : "positive" }
            },
            "crop" or "profitability" => new()
            {
                new() { Label = "Active Crops", Value = intel.Agricultural.TotalCrops.ToString(IndianCulture), Tone = "neutral" },
                new() { Label = "Cultivated Area", Value = $"{intel.Agricultural.TotalCultivatedAcres:0.##} Acres", Tone = "neutral" },
                new() { Label = "Net Profit", Value = FormatInr(pnl.NetProfit), Tone = pnl.NetProfit >= 0 ? "positive" : "warning" }
            },
            _ => new()
            {
                new() { Label = "Total Income", Value = FormatInr(pnl.TotalRevenue), Tone = "positive" },
                new() { Label = "Total Expenses", Value = FormatInr(pnl.TotalExpenses), Tone = "neutral" },
                new() { Label = "Net Profit", Value = FormatInr(pnl.NetProfit), Tone = pnl.NetProfit >= 0 ? "positive" : "warning" },
                new() { Label = "Low Stock", Value = intel.Inventory.LowStockCount.ToString(IndianCulture), Tone = intel.Inventory.LowStockCount > 0 ? "warning" : "positive" }
            }
        };
    }

    private static List<string> BuildSuggestedFollowUps(
        string topic,
        string lang,
        List<CropProfitabilityItemDto> crops)
    {
        var topCrop = crops.FirstOrDefault(c => c.TotalIncome > 0 || c.TotalExpenses > 0)?.Crop ?? "Cotton";
        if (lang == "te")
        {
            return topic switch
            {
                "help" => new() { "ఎంత మంది రైతులు ఉన్నారు?", "పంటల లాభాలు & ROI చూపండి", "అమ్మకాలు & బకాయిలు చూపండి" },
                "farmers" or "farms" => new() { "పంటల లాభాలు & ROI చూపండి", "మొత్తం ఆదాయం మరియు ఖర్చులు చూపండి", "రైతును నమోదు చేయండి" },
                "loans" => new() { "మొత్తం ఆదాయం మరియు ఖర్చులు చూపండి", "బాకీ ఉన్న అమ్మకాలు (Receivables) చూపండి", $"{topCrop} పంట లాభం ఎంత?" },
                "expenses" => new() { "add expense Fertilizer 4500", $"{topCrop} పంట లాభం ఎంత?", "మొత్తం ఆదాయం మరియు ఖర్చులు చూపండి" },
                "inventory" or "purchases" => new() { "మొత్తం ఆదాయం మరియు ఖర్చులు చూపండి", $"{topCrop} పంట లాభం ఎంత?", "బాకీ ఉన్న అమ్మకాలు (Receivables) చూపండి" },
                "sales" => new() { $"{topCrop} ROI % ఎంత?", "తక్కువ స్టాక్ ఉన్న వస్తువులు ఏవి?", "నగదు ప్రవాహం (Cash Flow) చూపండి" },
                _ => new() { $"{topCrop} పంట లాభ నష్టాల వివరాలు", "తక్కువ స్టాక్ ఉన్న వస్తువులు ఏవి?", "పెండింగ్ బకాయిలు (Receivables) ఎంత?" }
            };
        }

        return topic switch
        {
            "help" => new() { "How many farmers do we have?", "Show crop profitability & ROI", "Show loans summary" },
            "action" => new() { "Give me a live farm overview", "Summarize farm income vs expenses" },
            "farmers" => new() { "List registered farms", "Show crop profitability & ROI", "Register a farmer" },
            "farms" => new() { "How many farmers do we have?", "Show crop profitability & ROI" },
            "loans" => new() { "Summarize farm income vs expenses", "Summarize sales & pending receivables" },
            "expenses" => new() { "add expense Fertilizer 4500", $"Show {topCrop} profitability & ROI", "Summarize farm income vs expenses" },
            "purchases" => new() { "Which inventory items are low in stock?", "Record Purchase" },
            "operations" => new() { "Show expenses breakdown", $"Show {topCrop} profitability & ROI" },
            "reports" => new() { "Open Report Generator", $"Show {topCrop} profitability & ROI" },
            "inventory" => new() { "Summarize farm income vs expenses", $"Show {topCrop} profitability & ROI", "Show pending buyer receivables" },
            "sales" => new() { $"Show {topCrop} profitability & ROI", "Which inventory items are low in stock?", "Show net profit & cash flow" },
            _ => new() { $"Show {topCrop} profitability, cost/acre & ROI", "How many farmers do we have?", "Which inventory items are low in stock?" }
        };
    }

    private static string BuildDeterministicLiveReply(
        string prompt,
        string lang,
        int variantIndex,
        string? attachmentName,
        string topic,
        AiProPendingActionDto? actionIntent,
        AiProIntelligenceResponse intel,
        CropProfitabilityOverviewDto cropOverview,
        ProfitAndLossReportDto pnl,
        CashFlowReportDto cashFlow,
        ReceivablesReportSummaryDto receivables,
        List<Farmer> farmers,
        List<Farm> farms,
        List<Loan> activeLoans,
        List<ExpenseTransaction>? scopedExpenses,
        List<Purchase>? scopedPurchases,
        List<Supplier>? scopedSuppliers,
        int totalMachinery,
        int totalWorkers)
    {
        var prefix = string.IsNullOrWhiteSpace(attachmentName)
            ? string.Empty
            : (lang == "te"
                ? $"[అటాచ్‌మెంట్: {attachmentName}] "
                : $"[Attached: {attachmentName}] ");

        var lower = prompt.ToLowerInvariant();
        var topActiveCrops = cropOverview.Crops
            .Where(c => c.TotalIncome > 0m || c.TotalExpenses > 0m || c.AreaAcres > 0m)
            .ToList();

        if (topic == "thanks")
        {
            return prefix + (lang == "te"
                ? "మీకు ఎల్లప్పుడూ సహాయం చేయడానికి సిద్ధంగా ఉన్నాను! పంటలు, ఆదాయం, ఖర్చులు లేదా స్టాక్ గురించి ఏదైనా అడగండి."
                : "You're welcome! Ask anytime about crops, farmers, income, expenses, loans, inventory, or quick actions like \"add expense Fertilizer 4500\".");
        }

        if (topic == "help")
        {
            return prefix + (lang == "te"
                ? "నేను AGRIMAN AI Pro Chatbot. మీ లైవ్ డేటాతో ఇవి చేయగలను:\n" +
                  "• ఫామ్, రైతులు & పంటల వివరాలు (Cotton, Paddy, Chilli P&L & ROI)\n" +
                  "• ఆదాయం, ఖర్చులు, రుణాలు & సేల్స్ బకాయిలు\n" +
                  "• లో-స్టాక్ అలర్ట్స్, కొనుగోళ్లు & సప్లయర్స్\n" +
                  "• డైరెక్ట్ చాట్ యాక్షన్స్: ఉదా. \"add expense Fertilizer 4500\""
                : "I'm your live AGRIMAN AI Pro Chatbot! Here's what I can do right here in chat:\n" +
                  "• Farm & People: farmers list, farms & cultivated acres\n" +
                  "• Crops & P&L: profitability, cost/acre, profit/acre, ROI %\n" +
                  "• Finance: live income, expenses breakdown, loans & reports\n" +
                  "• Inventory & Sales: low stock alerts, suppliers, buyers & receivables\n" +
                  "• Direct Chat Actions: type \"add expense Fertilizer 4500\" or \"add income Cotton Sales 50000\" to save directly!");
        }

        if (topic == "action" && actionIntent != null)
        {
            if (actionIntent.ReadyToSave)
            {
                return prefix + (lang == "te"
                    ? $"మీ వివరాలను సిద్ధం చేశాను:\n• {actionIntent.Summary}\nక్రింద ఉన్న \"Confirm & Save\" బటన్ నొక్కితే AGRIMAN డేటాబేస్ లో సేవ్ అవుతుంది."
                    : $"Ready to save this to your live AGRIMAN database:\n• {actionIntent.Summary}\nClick \"Confirm & Save to AGRIMAN\" below, or open the full form to edit more fields.");
            }

            var example = actionIntent.WorkflowKey switch
            {
                "expense" => "add expense Fertilizer 4500 Cotton",
                "income" => "add income Cotton Sales 50000",
                "farmer" => "Click \"Open Register Farmer Form\" below",
                "purchase" => "Click \"Open Record Purchase Form\" below",
                "sale" => "Click \"Open Record Sale Form\" below",
                "report" => "Click \"Open Report Generator\" below",
                _ => "Open Action Centre"
            };

            return prefix + (lang == "te"
                ? $"{actionIntent.WorkflowKey} నమోదు చేయడానికి క్రింది ఫారమ్ బటన్ నొక్కండి, లేదా చాట్ లో ఇలా టైప్ చేయండి:\n• \"{example}\""
                : $"You can open the guided \"{actionIntent.WorkflowKey}\" workflow directly using the button below, or type it in chat like:\n• \"{example}\"");
        }

        if (topic == "farmers")
        {
            var farmerLines = farmers.Take(8).Select(f =>
            {
                var village = !string.IsNullOrWhiteSpace(f.Village) ? f.Village : (!string.IsNullOrWhiteSpace(f.District) ? f.District : "—");
                var landText = f.TotalLand > 0m ? $", {f.TotalLand:0.##} Acres" : string.Empty;
                return $"• {f.FarmerName} ({village}{landText})";
            }).ToList();

            var body = farmerLines.Count > 0
                ? string.Join("\n", farmerLines)
                : (lang == "te" ? "• రైతుల వివరాలు ఇంకా లేవు." : "• No farmer records found yet.");

            return prefix + (lang == "te"
                ? $"లైవ్ రైతుల వివరాలు: మొత్తం {farmers.Count} మంది రైతులు నమోదయ్యారు.\n{body}"
                : $"Live Farmers Registry: {farmers.Count} registered farmer(s) across {farms.Count} farm(s):\n{body}");
        }

        if (topic == "farms")
        {
            var farmLines = farms.Take(8).Select(f =>
            {
                var loc = !string.IsNullOrWhiteSpace(f.Village) ? f.Village : f.District;
                var area = f.LandDetails?.Sum(l => l.LandArea) ?? 0m;
                var locPart = !string.IsNullOrWhiteSpace(loc) ? $" ({loc})" : string.Empty;
                var areaPart = area > 0m ? $" — {area:0.##} Acres" : string.Empty;
                return $"• {f.FarmName}{locPart}{areaPart}";
            }).ToList();

            var body = farmLines.Count > 0
                ? string.Join("\n", farmLines)
                : (lang == "te" ? "• ఫామ్స్ వివరాలు ఇంకా లేవు." : "• No farm records found yet.");

            return prefix + (lang == "te"
                ? $"లైవ్ ఫామ్స్ వివరాలు ({farms.Count} ఫామ్స్, సాగు భూమి {intel.Agricultural.TotalCultivatedAcres:0.##} ఎకరాలు):\n{body}"
                : $"Live Farms Summary ({farms.Count} farm(s), {intel.Agricultural.TotalCultivatedAcres:0.##} cultivated acres):\n{body}");
        }

        if (topic == "loans")
        {
            var loanLines = activeLoans.Take(5)
                .Select(l => $"• {l.BankLender} ({l.LoanType}): Outstanding {FormatInr(l.OutstandingPrincipal)} | EMI {FormatInr(l.EmiAmount)} ({l.Status})")
                .ToList();
            var loanBody = loanLines.Count > 0 ? "\n" + string.Join("\n", loanLines) : string.Empty;

            return prefix + (lang == "te"
                ? $"లైవ్ రుణాల (Loans) సారాంశం:\n• బాకీ ఉన్న మొత్తం రుణం: {FormatInr(intel.Financial.OutstandingLoans)}\n• యాక్టివ్ రుణాలు: {intel.Financial.ActiveLoansCount}\n• మొత్తం నికర లాభం: {FormatInr(pnl.NetProfit)}{loanBody}"
                : $"Live Loans Summary:\n• Outstanding Loan Principal: {FormatInr(intel.Financial.OutstandingLoans)}\n• Active Loans: {intel.Financial.ActiveLoansCount}\n• Current Net Profit: {FormatInr(pnl.NetProfit)} ({pnl.ProfitMarginPercent:0.#}% margin){loanBody}");
        }

        if (topic == "expenses")
        {
            var rows = scopedExpenses ?? new List<ExpenseTransaction>();
            var catLines = rows
                .GroupBy(e => string.IsNullOrWhiteSpace(e.ExpenseCategory) ? "Other" : e.ExpenseCategory, StringComparer.OrdinalIgnoreCase)
                .Select(g => new { Category = g.Key, Total = g.Sum(x => x.Amount) })
                .OrderByDescending(x => x.Total)
                .Take(6)
                .Select(x => $"• {x.Category}: {FormatInr(x.Total)}")
                .ToList();

            var body = catLines.Count > 0
                ? string.Join("\n", catLines)
                : (lang == "te" ? "• ఇటీవలి ఖర్చులు లేవు." : "• No expense transactions recorded yet.");

            return prefix + (lang == "te"
                ? $"లైవ్ ఖర్చుల సారాంశం (మొత్తం {FormatInr(pnl.TotalExpenses)}):\n{body}"
                : $"Live Expenses Breakdown (Total: {FormatInr(pnl.TotalExpenses)} across {rows.Count} entries):\n{body}");
        }

        if (topic == "purchases")
        {
            var purchases = scopedPurchases ?? new List<Purchase>();
            var suppliers = scopedSuppliers ?? new List<Supplier>();
            var supNames = suppliers
                .Take(5)
                .Select(s => !string.IsNullOrEmpty(s.SupplierName) ? s.SupplierName : s.Name)
                .Where(n => !string.IsNullOrWhiteSpace(n))
                .ToList();
            var supSummary = supNames.Count > 0 ? $" — {string.Join(", ", supNames)}" : string.Empty;

            return prefix + (lang == "te"
                ? $"లైవ్ కొనుగోళ్లు & సప్లయర్స్:\n• మొత్తం కొనుగోళ్లు: {FormatInr(intel.Inventory.TotalPurchases)} ({purchases.Count} బిల్లులు)\n• నమోదైన సప్లయర్స్: {suppliers.Count}{supSummary}"
                : $"Live Purchases & Suppliers:\n• Total Purchases: {FormatInr(intel.Inventory.TotalPurchases)} ({purchases.Count} order(s))\n• Registered Suppliers: {suppliers.Count}{supSummary}");
        }

        if (topic == "reports")
        {
            return prefix + (lang == "te"
                ? $"లైవ్ రిపోర్ట్ సారాంశం:\n• P&L: ఆదాయం {FormatInr(pnl.TotalRevenue)} − ఖర్చులు {FormatInr(pnl.TotalExpenses)} = నికర లాభం {FormatInr(pnl.NetProfit)}\n• నగదు ప్రవాహం: {FormatInr(cashFlow.NetCashFlow)} | స్టాక్ విలువ: {FormatInr(intel.Inventory.StockValue)} | రావాల్సిన బకాయిలు: {FormatInr(receivables.TotalOutstanding)}"
                : $"Live AGRIMAN Report Snapshot:\n• Profit & Loss: Income {FormatInr(pnl.TotalRevenue)} − Expenses {FormatInr(pnl.TotalExpenses)} = Net Profit {FormatInr(pnl.NetProfit)} ({pnl.ProfitMarginPercent:0.#}% margin)\n• Cash Flow: Inflow {FormatInr(cashFlow.TotalCashInflow)} vs Outflow {FormatInr(cashFlow.TotalCashOutflow)} → Net {FormatInr(cashFlow.NetCashFlow)}\n• Crop P&L: {intel.Agricultural.TotalCrops} tracked crops across {intel.Agricultural.TotalCultivatedAcres:0.##} acres\n• Receivables: {FormatInr(receivables.TotalOutstanding)} pending | Stock Value: {FormatInr(intel.Inventory.StockValue)}");
        }

        if (topic == "greeting" || topic == "overview")
        {
            var topCrop = topActiveCrops.FirstOrDefault();
            if (lang == "te")
            {
                return prefix +
                    $"నమస్తే! నేను AGRIMAN AI Pro (Live Farm Data). మీ ప్రస్తుత ఫామ్ సారాంశం:\n" +
                    $"• ఫామ్స్ & రైతులు: {farms.Count} ఫామ్స్, {farmers.Count} మంది రైతులు, {intel.Agricultural.TotalCrops} పంటలు ({intel.Agricultural.TotalCultivatedAcres:0.##} ఎకరాలు)\n" +
                    $"• ఆదాయం vs ఖర్చులు: ఆదాయం {FormatInr(pnl.TotalRevenue)} | ఖర్చులు {FormatInr(pnl.TotalExpenses)} | నికర లాభం {FormatInr(pnl.NetProfit)} ({pnl.ProfitMarginPercent:0.#}%)\n" +
                    $"• అమ్మకాలు & బకాయిలు: అమ్మకాలు {FormatInr(intel.Sales.TotalSales)} | రావాల్సిన బకాయిలు {FormatInr(receivables.TotalOutstanding)}\n" +
                    $"• స్టాక్ అలర్ట్స్: {intel.Inventory.LowStockCount} వస్తువులు రీఆర్డర్ స్థాయి కంటే తక్కువగా ఉన్నాయి" +
                    (topCrop != null ? $"\n• టాప్ పంట: {topCrop.Crop} (లాభం {FormatInr(topCrop.NetProfit)}, ROI {topCrop.Metrics.RoiPercent:0.##}%)" : "");
            }

            if (variantIndex % 2 == 1)
            {
                return prefix +
                    $"Hello! Here is your live AGRIMAN operational snapshot across {farms.Count} farms and {farmers.Count} farmers:\n" +
                    $"• Net Profit: {FormatInr(pnl.NetProfit)} ({pnl.ProfitMarginPercent:0.#}% margin) from {FormatInr(pnl.TotalRevenue)} income and {FormatInr(pnl.TotalExpenses)} expenses\n" +
                    $"• Net Cash Flow: {FormatInr(cashFlow.NetCashFlow)} | Active Loans: {intel.Financial.ActiveLoansCount} ({FormatInr(intel.Financial.OutstandingLoans)} outstanding)\n" +
                    $"• Sales & Receivables: {intel.Sales.TotalOrders} orders totaling {FormatInr(intel.Sales.TotalSales)} ({FormatInr(receivables.TotalOutstanding)} pending)\n" +
                    $"• Inventory: {intel.Inventory.TrackedProducts} products ({FormatInr(intel.Inventory.StockValue)} value), {intel.Inventory.LowStockCount} low-stock alert(s).";
            }

            return prefix +
                $"Hello! AGRIMAN AI Pro is connected to your live database ({farms.Count} farms, {farmers.Count} farmers, {intel.Agricultural.TotalCrops} crops):\n" +
                $"• Financial Summary: Income {FormatInr(pnl.TotalRevenue)} | Expenses {FormatInr(pnl.TotalExpenses)} | Net Profit {FormatInr(pnl.NetProfit)}\n" +
                $"• Sales & Collections: {FormatInr(intel.Sales.TotalSales)} sales across {intel.Sales.TotalOrders} orders ({FormatInr(receivables.TotalOutstanding)} receivables pending)\n" +
                $"• Inventory Alerts: {intel.Inventory.LowStockCount} item(s) need restocking (Stock value {FormatInr(intel.Inventory.StockValue)})" +
                (topCrop != null ? $"\n• Top Crop: {topCrop.Crop} — Net Profit {FormatInr(topCrop.NetProfit)}, ROI {topCrop.Metrics.RoiPercent:0.##}%." : "") +
                "\nAsk about any crop (like Cotton or Paddy), expenses, low stock, loans, or receivables — or type \"add expense Fertilizer 4500\"!";
        }

        if (topic == "advisory")
        {
            return prefix + BuildAdvisoryReply(prompt, lang, intel, cropOverview);
        }

        if (topic == "profitability" || topic == "crop")
        {
            var matchedCrop = cropOverview.Crops.FirstOrDefault(c =>
                lower.Contains(c.Crop.Split('(')[0].Trim().ToLowerInvariant()));

            if (matchedCrop != null)
            {
                if (lang == "te")
                {
                    return prefix +
                        $"{matchedCrop.Crop} పంట లైవ్ P&L మరియు యూనిట్ ఎకనామిక్స్:\n" +
                        $"• విస్తీర్ణం: {matchedCrop.AreaDisplay}\n" +
                        $"• మొత్తం ఆదాయం (Crop Sales): {FormatInr(matchedCrop.TotalIncome)}\n" +
                        $"• మొత్తం ఖర్చులు: {FormatInr(matchedCrop.TotalExpenses)} (విత్తనాలు {FormatInr(matchedCrop.ExpensesByCategory.Seeds)}, ఎరువులు {FormatInr(matchedCrop.ExpensesByCategory.Fertilizer)}, పురుగుమందులు {FormatInr(matchedCrop.ExpensesByCategory.Pesticides)}, కూలీ {FormatInr(matchedCrop.ExpensesByCategory.Labour)}, డీజిల్ {FormatInr(matchedCrop.ExpensesByCategory.Diesel)}, మెషినరీ {FormatInr(matchedCrop.ExpensesByCategory.Machinery)}, ట్రాన్స్‌పోర్ట్ {FormatInr(matchedCrop.ExpensesByCategory.Transport)})\n" +
                        $"• నికర లాభం: {FormatInr(matchedCrop.NetProfit)}\n" +
                        $"• ముఖ్యమైన కొలతలు: Cost/Acre {FormatInr(matchedCrop.Metrics.CostPerAcre)} | Income/Acre {FormatInr(matchedCrop.Metrics.IncomePerAcre)} | Profit/Acre {FormatInr(matchedCrop.Metrics.ProfitPerAcre)} | ROI {matchedCrop.Metrics.RoiPercent:0.##}%";
                }

                return prefix +
                    $"{matchedCrop.Crop} — Live Crop P&L & Unit Economics ({matchedCrop.AreaDisplay}):\n" +
                    $"• Income: Crop Sales {FormatInr(matchedCrop.CropSales)}" +
                    (matchedCrop.OtherIncome > 0 ? $" + Other {FormatInr(matchedCrop.OtherIncome)}" : "") +
                    $" = {FormatInr(matchedCrop.TotalIncome)}\n" +
                    $"• Expenses ({FormatInr(matchedCrop.TotalExpenses)}): Seeds {FormatInr(matchedCrop.ExpensesByCategory.Seeds)}, Fertilizer {FormatInr(matchedCrop.ExpensesByCategory.Fertilizer)}, Pesticides {FormatInr(matchedCrop.ExpensesByCategory.Pesticides)}, Labour {FormatInr(matchedCrop.ExpensesByCategory.Labour)}, Diesel {FormatInr(matchedCrop.ExpensesByCategory.Diesel)}, Machinery {FormatInr(matchedCrop.ExpensesByCategory.Machinery)}, Transport {FormatInr(matchedCrop.ExpensesByCategory.Transport)}" +
                    (matchedCrop.ExpensesByCategory.Other > 0 ? $", Other {FormatInr(matchedCrop.ExpensesByCategory.Other)}" : "") + "\n" +
                    $"• Net Profit: {FormatInr(matchedCrop.NetProfit)} ({matchedCrop.ProfitStatus})\n" +
                    $"• Important Metrics: Cost/Acre {FormatInr(matchedCrop.Metrics.CostPerAcre)} | Income/Acre {FormatInr(matchedCrop.Metrics.IncomePerAcre)} | Profit/Acre {FormatInr(matchedCrop.Metrics.ProfitPerAcre)} | Cost/Kg ₹{matchedCrop.Metrics.CostPerKg:0.##} | Selling Price/Kg ₹{matchedCrop.Metrics.SellingPricePerKg:0.##} | ROI {matchedCrop.Metrics.RoiPercent:0.##}%";
            }

            var cropLines = topActiveCrops.Take(4)
                .Select(c => $"• {c.Crop} ({c.AreaDisplay}): Income {FormatInr(c.TotalIncome)}, Expense {FormatInr(c.TotalExpenses)}, Net Profit {FormatInr(c.NetProfit)}, ROI {c.Metrics.RoiPercent:0.##}%")
                .ToList();

            var summaryText = cropLines.Count > 0
                ? string.Join("\n", cropLines)
                : $"• {intel.Agricultural.TotalCrops} master crops registered ({intel.Agricultural.ActiveSeason}). Add crop seasons, expenses, or sales to compute crop-wise P&L.";

            return prefix + (lang == "te"
                ? $"మీ పంటల లైవ్ పనితీరు ({intel.Agricultural.ActiveSeason}, {intel.Agricultural.TotalCultivatedAcres:0.##} ఎకరాలు):\n{summaryText}"
                : $"Live Crop Performance ({intel.Agricultural.ActiveSeason}, {intel.Agricultural.TotalCultivatedAcres:0.##} Acres cultivated):\n{summaryText}");
        }

        if (topic == "finance")
        {
            if (lang == "te")
            {
                return prefix +
                    $"లైవ్ ఆర్థిక నివేదిక (P&L & Cash Flow):\n" +
                    $"• మొత్తం ఆదాయం: {FormatInr(pnl.TotalRevenue)} (పంట అమ్మకాలు {FormatInr(pnl.CropSalesRevenue)}, ఇతర ఆదాయం {FormatInr(pnl.OtherFarmIncome)})\n" +
                    $"• మొత్తం ఖర్చులు: {FormatInr(pnl.TotalExpenses)} (ఆపరేటింగ్ {FormatInr(pnl.OperatingExpenses)}, కూలీ {FormatInr(pnl.LabourWages)}, మెషినరీ {FormatInr(pnl.MachineryExpenses)}, కొనుగోళ్లు {FormatInr(pnl.InputPurchases)})\n" +
                    $"• నికర లాభం: {FormatInr(pnl.NetProfit)} ({pnl.ProfitMarginPercent:0.#}% మార్జిన్)\n" +
                    $"• నగదు ప్రవాహం (Net Cash Flow): {FormatInr(cashFlow.NetCashFlow)} | యాక్టివ్ రుణాలు: {intel.Financial.ActiveLoansCount} ({FormatInr(intel.Financial.OutstandingLoans)} బకాయి)";
            }

            return prefix +
                $"Live Financial Summary (P&L, Cash Flow & Loans):\n" +
                $"• Total Revenue: {FormatInr(pnl.TotalRevenue)} (Crop Sales {FormatInr(pnl.CropSalesRevenue)}, Other Income {FormatInr(pnl.OtherFarmIncome)})\n" +
                $"• Total Expenses: {FormatInr(pnl.TotalExpenses)} (Operating {FormatInr(pnl.OperatingExpenses)}, Purchases {FormatInr(pnl.InputPurchases)}, Labour {FormatInr(pnl.LabourWages)}, Machinery {FormatInr(pnl.MachineryExpenses)}, Loan Interest {FormatInr(pnl.LoanInterestPaid)})\n" +
                $"• Net Profit: {FormatInr(pnl.NetProfit)} ({pnl.ProfitMarginPercent:0.#}% margin)\n" +
                $"• Cash Flow: Inflow {FormatInr(cashFlow.TotalCashInflow)} vs Outflow {FormatInr(cashFlow.TotalCashOutflow)} → Net {FormatInr(cashFlow.NetCashFlow)}\n" +
                $"• Loans: {intel.Financial.ActiveLoansCount} active loan(s) with {FormatInr(intel.Financial.OutstandingLoans)} outstanding principal.";
        }

        if (topic == "inventory")
        {
            var lowItems = intel.Inventory.LowStockItems
                .Where(i => !string.Equals(i.Status, "Healthy", StringComparison.OrdinalIgnoreCase) && !string.Equals(i.Status, "In Stock", StringComparison.OrdinalIgnoreCase))
                .Take(5)
                .ToList();

            var itemText = lowItems.Count > 0
                ? string.Join("\n", lowItems.Select(i => $"• {i.Item}: {i.Stock} {i.Unit} left (Reorder level: {i.Reorder} — {i.Status})"))
                : "• All tracked inventory items are currently above reorder thresholds.";

            return prefix + (lang == "te"
                ? $"లైవ్ ఇన్వెంటరీ సారాంశం ({intel.Inventory.TrackedProducts} వస్తువులు, మొత్తం విలువ {FormatInr(intel.Inventory.StockValue)}):\n• తక్కువ స్టాక్ అలర్ట్స్: {intel.Inventory.LowStockCount}\n{itemText}"
                : $"Live Inventory Snapshot ({intel.Inventory.TrackedProducts} products, stock value {FormatInr(intel.Inventory.StockValue)}, total purchases {FormatInr(intel.Inventory.TotalPurchases)}):\n• Low Stock Alerts: {intel.Inventory.LowStockCount}\n{itemText}");
        }

        if (topic == "sales")
        {
            var buyerLines = intel.Sales.Customers.Take(4)
                .Select(b => $"• {b.Name}: {b.Orders} order(s), Total {b.Total}, Pending {b.Pending} ({b.Status})")
                .ToList();
            var buyersText = buyerLines.Count > 0 ? string.Join("\n", buyerLines) : "• No customer sales recorded yet.";

            return prefix + (lang == "te"
                ? $"లైవ్ అమ్మకాలు & బకాయిలు:\n• మొత్తం అమ్మకాలు: {FormatInr(intel.Sales.TotalSales)} ({intel.Sales.TotalOrders} ఆర్డర్లు, {intel.Sales.ActiveCustomers} మంది కొనుగోలుదారులు)\n• వసూలైన మొత్తం: {FormatInr(intel.Sales.CollectedAmount)} ({intel.Sales.CollectionRatePercent:0.#}%) | పెండింగ్ బకాయిలు: {FormatInr(receivables.TotalOutstanding)}\n{buyersText}"
                : $"Live Sales & Receivables Summary:\n• Total Sales: {FormatInr(intel.Sales.TotalSales)} across {intel.Sales.TotalOrders} order(s) and {intel.Sales.ActiveCustomers} buyer(s)\n• Collections: {FormatInr(intel.Sales.CollectedAmount)} received ({intel.Sales.CollectionRatePercent:0.#}%) | Pending Receivables: {FormatInr(receivables.TotalOutstanding)}\n{buyersText}");
        }

        if (topic == "operations")
        {
            return prefix + (lang == "te"
                ? $"కూలీ & మెషినరీ లైవ్ వివరాలు:\n• రిజిస్టర్డ్ కూలీలు: {totalWorkers} | మొత్తం కూలీ చెల్లింపులు: {FormatInr(pnl.LabourWages)}\n• యంత్రాలు (Machinery Fleet): {totalMachinery} | మెషినరీ ఖర్చులు: {FormatInr(pnl.MachineryExpenses)}"
                : $"Live Labour & Machinery Operations:\n• Workforce: {totalWorkers} registered worker(s) | Total Labour Wages: {FormatInr(pnl.LabourWages)}\n• Machinery Fleet: {totalMachinery} machine(s) | Operating Expenses: {FormatInr(pnl.MachineryExpenses)}");
        }

        // topic == "pest"
        var pestLines = intel.Agricultural.PestAdvisories
            .Select(p => $"• {p.Name} ({p.Crop}): {p.Signs} — {p.Action}")
            .ToList();
        if (pestLines.Count == 0)
        {
            return prefix + (lang == "te"
                ? $"మీ ప్రస్తుతం నమోదు చేసిన పంటలకు సరిపోయే సస్యరక్షణ (Pest Management) సూచనలు లేవు. ఖచ్చితమైన సూచనల కోసం పంట సీజన్లను జోడించండి లేదా ఆకు/పురుగు ఫోటోను అటాచ్ చేయండి.\n(స్టాక్ తనిఖీ: ప్రస్తుతం ఇన్వెంటరీ విలువ {FormatInr(intel.Inventory.StockValue)}.)"
                : $"No pest advisories match your currently registered crops yet. Add active crop seasons or attach a clear crop/leaf photo for targeted guidance.\n• Current inventory value on hand: {FormatInr(intel.Inventory.StockValue)} ({intel.Inventory.LowStockCount} low-stock alert(s)).");
        }
        return prefix + (lang == "te"
            ? $"మీ పంటలకు సంబంధించిన సస్యరక్షణ (Pest Management) సూచనలు:\n{string.Join("\n", pestLines)}\n(స్టాక్ తనిఖీ: ప్రస్తుతం ఇన్వెంటరీ విలువ {FormatInr(intel.Inventory.StockValue)}.)"
            : $"Pest & Crop Protection Advisory (matched to your active crops):\n{string.Join("\n", pestLines)}\n• Current inventory value on hand: {FormatInr(intel.Inventory.StockValue)} ({intel.Inventory.LowStockCount} low-stock alert(s)).");
    }

    private static List<AiProPestAdvisoryDto> BuildPestAdvisories(IEnumerable<string> farmCrops)
    {
        var cropSet = farmCrops
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c.ToLowerInvariant())
            .ToList();

        var all = new List<AiProPestAdvisoryDto>
        {
            new() { Name = "Whitefly & Bollworm", Crop = "Cotton", Signs = "Honeydew on leaves, curling, bored squares/bolls", Action = "Install yellow sticky & pheromone traps; monitor ETL before neem or recommended spray." },
            new() { Name = "Leaf Folder & BPH", Crop = "Paddy (Rice)", Signs = "Folded leaves with white streaks, hopperburn patches", Action = "Avoid excess nitrogen, maintain alternate wetting/drying, use light traps." },
            new() { Name = "Thrips & Mites", Crop = "Chilli", Signs = "Upward/downward leaf curl and silvering", Action = "Maintain field sanitation, blue/yellow sticky traps, scout apical shoots weekly." },
            new() { Name = "Fall Armyworm", Crop = "Maize", Signs = "Windowpane feeding and ragged whorl leaves", Action = "Scout 20 plants/acre weekly at whorl stage; apply targeted biocontrol early." },
            new() { Name = "Leaf Miner & Fruit Borer", Crop = "Tomato", Signs = "Serpentine leaf tunnels, bored fruits", Action = "Remove affected leaves/fruits promptly and use pheromone traps." }
        };

        var matched = all
            .Where(a => cropSet.Any(c => c.Contains(a.Crop.Split('(')[0].Trim().ToLowerInvariant())))
            .ToList();

        return matched;
    }

    private static string FormatInr(decimal amount)
    {
        var isNeg = amount < 0m;
        var abs = Math.Abs(amount);
        var formatted = abs % 1m == 0m
            ? string.Format(IndianCulture, "₹{0:N0}", abs)
            : string.Format(IndianCulture, "₹{0:N2}", abs);
        return isNeg ? $"-{formatted}" : formatted;
    }
}

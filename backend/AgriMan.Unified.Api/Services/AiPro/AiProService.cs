using System.Globalization;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using AgriMan.Expenses.Api.Data;
using AgriMan.Unified.Api.DTOs.AiPro;
using AgriMan.Unified.Api.DTOs.Crops;
using AgriMan.Unified.Api.Services.Crops;
using Agriman.Machinery.Api.Data;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs.Reports;
using FarmManagementApi.Services.Finance;
using FarmManagementApi.Services.Reports;
using Microsoft.EntityFrameworkCore;
using SalesApi.Data;
using SalesApi.Services;

namespace AgriMan.Unified.Api.Services.AiPro;

public class AiProService : IAiProService
{
    private static readonly CultureInfo IndianCulture = new("en-IN");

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

    public async Task<AiProChatResponse> ChatAsync(
        AiProChatRequest request,
        CancellationToken cancellationToken = default)
    {
        var prompt = (request.Message ?? string.Empty).Trim();
        var lang = string.Equals(request.Language, "te", StringComparison.OrdinalIgnoreCase) ? "te" : "en";
        var intelligence = await GetIntelligenceAsync(cancellationToken);

        var cropProfitability = await _cropProfitability.GetAllCropsProfitabilityAsync(
            new CropProfitabilityQueryParameters { IncludeInactiveOrEmptyCrops = true },
            cancellationToken);

        var pnl = await _reportsService.GetProfitAndLossReportAsync(new ReportQueryParameters());
        var cashFlow = await _reportsService.GetCashFlowReportAsync(new ReportQueryParameters());
        var receivables = await _reportsService.GetReceivablesReportAsync(new ReportQueryParameters { PageSize = 25 });

        var totalFarmers = await _farmDb.Farmers.AsNoTracking().CountAsync(cancellationToken);
        var totalFarms = await _farmDb.Farms.AsNoTracking().CountAsync(cancellationToken);
        var totalMachinery = await _machineryDb.Machineries.AsNoTracking().CountAsync(cancellationToken);
        var totalWorkers = await _farmDb.Labours.AsNoTracking().CountAsync(cancellationToken);

        var topic = DetectTopic(prompt, cropProfitability.Crops.Select(c => c.Crop));
        var highlights = BuildHighlights(topic, intelligence, pnl, receivables.Summary);
        var followUps = BuildSuggestedFollowUps(topic, lang, cropProfitability.Crops);

        // Optional external LLM enrichment when AiPro:ApiKey is configured
        var llmReply = await TryExternalLlmAsync(
            prompt,
            lang,
            request.AttachmentName,
            request.History,
            intelligence,
            cropProfitability,
            pnl,
            cashFlow,
            totalFarmers,
            totalFarms,
            cancellationToken);

        if (!string.IsNullOrWhiteSpace(llmReply))
        {
            return new AiProChatResponse
            {
                Reply = llmReply,
                Topic = topic,
                DataSource = "ai-grounded-live-database",
                IsLiveData = true,
                Language = lang,
                GeneratedAtUtc = DateTime.UtcNow,
                Highlights = highlights,
                SuggestedFollowUps = followUps
            };
        }

        var deterministicReply = BuildDeterministicLiveReply(
            prompt,
            lang,
            request.VariantIndex,
            request.AttachmentName,
            topic,
            intelligence,
            cropProfitability,
            pnl,
            cashFlow,
            receivables.Summary,
            totalFarmers,
            totalFarms,
            totalMachinery,
            totalWorkers);

        return new AiProChatResponse
        {
            Reply = deterministicReply,
            Topic = topic,
            DataSource = "live-database",
            IsLiveData = true,
            Language = lang,
            GeneratedAtUtc = DateTime.UtcNow,
            Highlights = highlights,
            SuggestedFollowUps = followUps
        };
    }

    public async Task<AiProIntelligenceResponse> GetIntelligenceAsync(
        CancellationToken cancellationToken = default)
    {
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

        // Sequential DbContext reads for seasons and loans
        var seasons = await _farmDb.CropSeasons
            .Include(s => s.Crop)
            .AsNoTracking()
            .OrderByDescending(s => s.Id)
            .ToListAsync(cancellationToken);

        var scope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);
        var loansQuery = _farmDb.Loans.AsNoTracking().Where(l => !l.IsDeleted);
        if (scope.IsAuthenticated)
        {
            loansQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                ? loansQuery.Where(l => l.TenantId == scope.TenantId)
                : loansQuery.Where(l => l.TenantId == null);
            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue && scope.FarmerId.HasValue)
                {
                    var u = scope.UserId.Value;
                    var f = scope.FarmerId.Value;
                    loansQuery = loansQuery.Where(l => l.OwnerUserId == u || l.FarmerId == f);
                }
                else if (scope.UserId.HasValue)
                {
                    var u = scope.UserId.Value;
                    loansQuery = loansQuery.Where(l => l.OwnerUserId == u);
                }
                else if (scope.FarmerId.HasValue)
                {
                    var f = scope.FarmerId.Value;
                    loansQuery = loansQuery.Where(l => l.FarmerId == f);
                }
                else
                {
                    loansQuery = loansQuery.Where(_ => false);
                }
            }
        }

        var activeLoans = await loansQuery
            .Where(l => l.Status != "Closed")
            .ToListAsync(cancellationToken);

        var totalLandArea = await _farmDb.FarmLandDetails
            .AsNoTracking()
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

        // Monthly financial points (merge P&L monthly trend with CashFlow monthly trend)
        var cashFlowByPeriod = cashFlow.MonthlyCashFlow
            .ToDictionary(m => $"{m.Year}-{m.Month}", m => m.NetCashFlow);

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

        // Low stock + healthy stock preview rows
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

        // Inventory movement by category (current stock + consumed)
        var consumedByCategory = consumptionReport.Summary.ByCategory
            .ToDictionary(c => c.Category, c => c.Amount, StringComparer.OrdinalIgnoreCase);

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

        // Sales trend & buyer overview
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
        var farmers = await _farmDb.Farmers
            .AsNoTracking()
            .OrderBy(f => f.FarmerName)
            .Select(f => new AiProLookupOptionDto
            {
                Id = f.Id,
                Name = f.FarmerName,
                Code = f.FarmerCode,
                Extra = f.Village
            })
            .ToListAsync(cancellationToken);

        var farms = await _farmDb.Farms
            .AsNoTracking()
            .OrderBy(f => f.FarmName)
            .Select(f => new AiProLookupOptionDto
            {
                Id = f.Id,
                Name = f.FarmName,
                Extra = f.District
            })
            .ToListAsync(cancellationToken);

        var crops = await _farmDb.Crops
            .AsNoTracking()
            .OrderBy(c => c.CropName)
            .Select(c => new AiProLookupOptionDto
            {
                Id = c.Id,
                Name = c.CropName,
                Code = c.CropCode,
                Extra = c.DefaultUnit
            })
            .ToListAsync(cancellationToken);

        var incomeCategories = await _farmDb.IncomeCategories
            .AsNoTracking()
            .Where(c => c.IsActive)
            .OrderBy(c => c.Id)
            .Select(c => new AiProLookupOptionDto
            {
                Id = c.Id,
                Name = c.Name,
                Code = c.Code
            })
            .ToListAsync(cancellationToken);

        var suppliers = await _farmDb.Suppliers
            .AsNoTracking()
            .OrderBy(s => s.SupplierName)
            .Select(s => new AiProLookupOptionDto
            {
                Id = s.Id,
                Name = !string.IsNullOrEmpty(s.SupplierName) ? s.SupplierName : (s.Name ?? "Supplier"),
                Code = s.SupplierCode
            })
            .ToListAsync(cancellationToken);

        var products = await _farmDb.Products
            .Include(p => p.Units)
            .AsNoTracking()
            .Where(p => p.IsActive)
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

        var expenseCategories = await _expenseDb.ExpenseCategories
            .AsNoTracking()
            .Where(c => c.IsActive)
            .OrderBy(c => c.Name)
            .Select(c => new AiProLookupOptionDto
            {
                Id = c.Id,
                Name = c.Name,
                Code = c.Code
            })
            .ToListAsync(cancellationToken);

        var buyers = await _salesDb.Buyers
            .AsNoTracking()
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

    private async Task<string?> TryExternalLlmAsync(
        string prompt,
        string language,
        string? attachmentName,
        List<AiProChatHistoryItemDto>? history,
        AiProIntelligenceResponse intelligence,
        CropProfitabilityOverviewDto cropProfitability,
        ProfitAndLossReportDto pnl,
        CashFlowReportDto cashFlow,
        int totalFarmers,
        int totalFarms,
        CancellationToken cancellationToken)
    {
        var apiKey = _configuration["AiPro:ApiKey"] ?? Environment.GetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY");
        if (string.IsNullOrWhiteSpace(apiKey))
        {
            return null;
        }

        var endpoint = _configuration["AiPro:Endpoint"] ?? "https://api.openai.com/v1/chat/completions";
        var model = _configuration["AiPro:Model"] ?? "gpt-4o-mini";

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

        var messages = new List<object>
        {
            new
            {
                role = "system",
                content =
                    $"You are AGRIMAN AI Pro, the live farm financial & agricultural assistant for AGRIMAN. " +
                    $"Respond in {(language == "te" ? "Telugu (te-IN) with clear INR ₹ formatting" : "clear concise English with INR ₹ formatting")}. " +
                    $"ALWAYS ground numbers strictly in this live database snapshot (never invent data): " +
                    JsonSerializer.Serialize(contextSnapshot)
            }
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

        var userContent = string.IsNullOrWhiteSpace(attachmentName)
            ? prompt
            : $"{prompt}\n[User attached file: {attachmentName}]";
        messages.Add(new { role = "user", content = userContent });

        try
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(15);
            using var req = new HttpRequestMessage(HttpMethod.Post, endpoint);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey.Trim());
            req.Content = new StringContent(
                JsonSerializer.Serialize(new { model, messages, temperature = 0.25 }),
                Encoding.UTF8,
                "application/json");

            using var resp = await client.SendAsync(req, cancellationToken);
            if (!resp.IsSuccessStatusCode)
            {
                _logger.LogWarning("AiPro external LLM returned status {StatusCode}; falling back to live database engine.", resp.StatusCode);
                return null;
            }

            var json = await resp.Content.ReadAsStringAsync(cancellationToken);
            using var doc = JsonDocument.Parse(json);
            var reply = doc.RootElement
                .GetProperty("choices")[0]
                .GetProperty("message")
                .GetProperty("content")
                .GetString();

            return string.IsNullOrWhiteSpace(reply) ? null : reply.Trim();
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "AiPro external LLM call failed; falling back to live database engine.");
            return null;
        }
    }

    private static string DetectTopic(string prompt, IEnumerable<string> knownCrops)
    {
        var lower = (prompt ?? string.Empty).Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(lower)) return "overview";

        if (Regex.IsMatch(lower, @"^(hi|hello|hey|namaste|good morning|good afternoon|good evening|హలో|నమస్తే)(\s+guys|\s+team|\s+all|\s+agriman)?[!.\s]*$"))
            return "greeting";

        if (knownCrops.Any(c => !string.IsNullOrWhiteSpace(c) && lower.Contains(c.Split('(')[0].Trim().ToLowerInvariant())))
            return "profitability";

        if (Regex.IsMatch(lower, @"roi|profit/acre|cost/acre|income/acre|cost/kg|selling price|profitability|లాభం|ఎకరా"))
            return "profitability";

        if (Regex.IsMatch(lower, @"pest|disease|leaf|folder|whitefly|bollworm|armyworm|spray|పురుగు|తెగులు"))
            return "pest";

        if (Regex.IsMatch(lower, @"stock|inventory|urea|dap|reorder|warehouse|godown|purchase|స్టాక్|నిల్వ"))
            return "inventory";

        if (Regex.IsMatch(lower, @"sale|sales|buyer|customer|receivable|mandi|collection|అమ్మకా|బకాయి"))
            return "sales";

        if (Regex.IsMatch(lower, @"labour|labor|worker|wage|attendance|machinery|tractor|diesel|కూలీ|యంత్ర"))
            return "operations";

        if (Regex.IsMatch(lower, @"income|expense|profit|loss|loan|emi|cash|finance|bank|p&l|ఆదాయం|ఖర్చు|రుణ"))
            return "finance";

        if (Regex.IsMatch(lower, @"crop|kharif|rabi|variety|soil|irrigat|sowing|harvest|పంట|ఖరీఫ్|రబీ"))
            return "crop";

        return "overview";
    }

    private static List<AiProMetricHighlightDto> BuildHighlights(
        string topic,
        AiProIntelligenceResponse intel,
        ProfitAndLossReportDto pnl,
        ReceivablesReportSummaryDto receivables)
    {
        return topic switch
        {
            "inventory" => new()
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
                "inventory" => new() { "మొత్తం ఆదాయం మరియు ఖర్చులు చూపండి", $"{topCrop} పంట లాభం ఎంత?", "బాకీ ఉన్న అమ్మకాలు (Receivables) చూపండి" },
                "sales" => new() { $"{topCrop} ROI % ఎంత?", "తక్కువ స్టాక్ ఉన్న వస్తువులు ఏవి?", "నగదు ప్రవాహం (Cash Flow) చూపండి" },
                _ => new() { $"{topCrop} పంట లాభ నష్టాల వివరాలు", "తక్కువ స్టాక్ ఉన్న వస్తువులు ఏవి?", "పెండింగ్ బకాయిలు (Receivables) ఎంత?" }
            };
        }

        return topic switch
        {
            "inventory" => new() { "Summarize farm income vs expenses", $"Show {topCrop} profitability & ROI", "Show pending buyer receivables" },
            "sales" => new() { $"Show {topCrop} profitability & ROI", "Which inventory items are low in stock?", "Show net profit & cash flow" },
            _ => new() { $"Show {topCrop} profitability, cost/acre & ROI", "Which inventory items are low in stock?", "Summarize sales & pending receivables" }
        };
    }

    private static string BuildDeterministicLiveReply(
        string prompt,
        string lang,
        int variantIndex,
        string? attachmentName,
        string topic,
        AiProIntelligenceResponse intel,
        CropProfitabilityOverviewDto cropOverview,
        ProfitAndLossReportDto pnl,
        CashFlowReportDto cashFlow,
        ReceivablesReportSummaryDto receivables,
        int totalFarmers,
        int totalFarms,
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

        if (topic == "greeting" || topic == "overview")
        {
            var topCrop = topActiveCrops.FirstOrDefault();
            if (lang == "te")
            {
                return prefix +
                    $"నమస్తే! నేను AGRIMAN AI Pro (Live Farm Data). మీ ప్రస్తుత ఫామ్ సారాంశం:\n" +
                    $"• ఫామ్స్ & రైతులు: {totalFarms} ఫామ్స్, {totalFarmers} మంది రైతులు, {intel.Agricultural.TotalCrops} పంటలు ({intel.Agricultural.TotalCultivatedAcres:0.##} ఎకరాలు)\n" +
                    $"• ఆదాయం vs ఖర్చులు: ఆదాయం {FormatInr(pnl.TotalRevenue)} | ఖర్చులు {FormatInr(pnl.TotalExpenses)} | నికర లాభం {FormatInr(pnl.NetProfit)} ({pnl.ProfitMarginPercent:0.#}%)\n" +
                    $"• అమ్మకాలు & బకాయిలు: అమ్మకాలు {FormatInr(intel.Sales.TotalSales)} | రావాల్సిన బకాయిలు {FormatInr(receivables.TotalOutstanding)}\n" +
                    $"• స్టాక్ అలర్ట్స్: {intel.Inventory.LowStockCount} వస్తువులు రీఆర్డర్ స్థాయి కంటే తక్కువగా ఉన్నాయి" +
                    (topCrop != null ? $"\n• టాప్ పంట: {topCrop.Crop} (లాభం {FormatInr(topCrop.NetProfit)}, ROI {topCrop.Metrics.RoiPercent:0.##}%)" : "");
            }

            if (variantIndex % 2 == 1)
            {
                return prefix +
                    $"Hello! Here is your live AGRIMAN operational snapshot across {totalFarms} farms and {totalFarmers} farmers:\n" +
                    $"• Net Profit: {FormatInr(pnl.NetProfit)} ({pnl.ProfitMarginPercent:0.#}% margin) from {FormatInr(pnl.TotalRevenue)} income and {FormatInr(pnl.TotalExpenses)} expenses\n" +
                    $"• Net Cash Flow: {FormatInr(cashFlow.NetCashFlow)} | Active Loans: {intel.Financial.ActiveLoansCount} ({FormatInr(intel.Financial.OutstandingLoans)} outstanding)\n" +
                    $"• Sales & Receivables: {intel.Sales.TotalOrders} orders totaling {FormatInr(intel.Sales.TotalSales)} ({FormatInr(receivables.TotalOutstanding)} pending)\n" +
                    $"• Inventory: {intel.Inventory.TrackedProducts} products ({FormatInr(intel.Inventory.StockValue)} value), {intel.Inventory.LowStockCount} low-stock alert(s).";
            }

            return prefix +
                $"Hello! AGRIMAN AI Pro is connected to your live database ({totalFarms} farms, {totalFarmers} farmers, {intel.Agricultural.TotalCrops} crops):\n" +
                $"• Financial Summary: Income {FormatInr(pnl.TotalRevenue)} | Expenses {FormatInr(pnl.TotalExpenses)} | Net Profit {FormatInr(pnl.NetProfit)}\n" +
                $"• Sales & Collections: {FormatInr(intel.Sales.TotalSales)} sales across {intel.Sales.TotalOrders} orders ({FormatInr(receivables.TotalOutstanding)} receivables pending)\n" +
                $"• Inventory Alerts: {intel.Inventory.LowStockCount} item(s) need restocking (Stock value {FormatInr(intel.Inventory.StockValue)})" +
                (topCrop != null ? $"\n• Top Crop: {topCrop.Crop} — Net Profit {FormatInr(topCrop.NetProfit)}, ROI {topCrop.Metrics.RoiPercent:0.##}%." : "") +
                "\nAsk about any crop (like Cotton or Paddy), expenses, low stock, loans, or receivables!";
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
        var pestLines = intel.Agricultural.PestAdvisories.Take(3)
            .Select(p => $"• {p.Name} ({p.Crop}): {p.Signs} — {p.Action}")
            .ToList();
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

        return matched.Count > 0 ? matched : all.Take(3).ToList();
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

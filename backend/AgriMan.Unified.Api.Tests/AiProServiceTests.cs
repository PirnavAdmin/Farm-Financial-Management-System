using System.Net;
using System.Reflection;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.Models;
using AgriMan.Unified.Api.Controllers.AiPro;
using AgriMan.Unified.Api.DTOs.AiPro;
using AgriMan.Unified.Api.Services.AiPro;
using AgriMan.Unified.Api.Services.Crops;
using Agriman.Machinery.Api.Data;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs.Reports;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Reports;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using SalesApi.Data;
using SalesApi.Models;
using SalesApi.Services;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

[Collection("AiProEnvVars")]
public class AiProServiceTests : IDisposable
{
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly HttpContextAccessor _httpContextAccessor;
    private readonly AiProService _service;

    public AiProServiceTests()
    {
        var dbKey = Guid.NewGuid().ToString("N");

        _farmDb = new FarmDbContext(
            new DbContextOptionsBuilder<FarmDbContext>()
                .UseInMemoryDatabase($"aipro_farm_{dbKey}")
                .Options);

        _expenseDb = new ExpenseDbContext(
            new DbContextOptionsBuilder<ExpenseDbContext>()
                .UseInMemoryDatabase($"aipro_expense_{dbKey}")
                .Options);

        _salesDb = new SalesDbContext(
            new DbContextOptionsBuilder<SalesDbContext>()
                .UseInMemoryDatabase($"aipro_sales_{dbKey}")
                .Options);

        _machineryDb = new MachineryDbContext(
            new DbContextOptionsBuilder<MachineryDbContext>()
                .UseInMemoryDatabase($"aipro_machinery_{dbKey}")
                .Options);

        _httpContextAccessor = new HttpContextAccessor();

        var reportsService = new ReportsService(_farmDb, _expenseDb, _salesDb, _machineryDb, _httpContextAccessor);
        var cropProfitability = new CropProfitabilityService(_farmDb, _expenseDb, _salesDb, _machineryDb, _httpContextAccessor);
        var salesService = new SalesService(_salesDb, NullLogger<SalesService>.Instance, _httpContextAccessor);
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["AiPro:Provider"] = "OpenAI",
                ["AiPro:Model"] = "gpt-4o-mini",
                ["AiPro:ApiKey"] = ""
            })
            .Build();

        _service = new AiProService(
            _farmDb,
            _expenseDb,
            _salesDb,
            _machineryDb,
            reportsService,
            cropProfitability,
            salesService,
            _httpContextAccessor,
            new DummyHttpClientFactory(),
            config,
            NullLogger<AiProService>.Instance);

        SeedMultiTenantData();
    }

    private void SetCaller(int userId, string tenantId, string role = "Admin", int? farmerId = null)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new(ClaimTypes.Name, $"user_{userId}"),
            new(ClaimTypes.Role, role),
            new("TenantId", tenantId)
        };
        if (farmerId.HasValue)
        {
            claims.Add(new Claim("FarmerId", farmerId.Value.ToString()));
        }

        _httpContextAccessor.HttpContext = new DefaultHttpContext
        {
            User = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"))
        };
    }

    private void SeedMultiTenantData()
    {
        // Tenant A records
        _farmDb.Farmers.Add(new Farmer
        {
            Id = 1,
            FarmerCode = "FRM-A1",
            FarmerName = "Prathap Reddy",
            Mobile = "9876543210",
            Village = "Guntur",
            TotalLand = 12m,
            TenantId = "tenant-a",
            OwnerUserId = 10,
            Status = "Active"
        });
        _farmDb.Farms.Add(new Farm
        {
            Id = 1,
            FarmerId = 1,
            FarmName = "Green Valley A",
            Village = "Guntur",
            Mandal = "Guntur",
            District = "Guntur",
            TenantId = "tenant-a",
            OwnerUserId = 10
        });
        _farmDb.FarmLandDetails.Add(new FarmLandDetail
        {
            Id = 1,
            FarmId = 1,
            SurveyNumber = "101/A",
            LandArea = 12m,
            AreaUnit = "Acres"
        });
        _farmDb.Crops.Add(new Crop
        {
            Id = 1,
            CropCode = "CRP-001",
            CropName = "Cotton",
            CropType = "Kharif",
            DefaultUnit = "kg",
            TenantId = null,
            Status = "Active"
        });
        _farmDb.CropSeasons.Add(new CropSeason
        {
            Id = 1,
            FarmId = 1,
            CropId = 1,
            SeasonName = "Kharif 2026",
            SowingDate = new DateTime(2026, 6, 10),
            AreaAcres = 10m,
            Status = "Active"
        });
        _farmDb.Loans.Add(new Loan
        {
            Id = 1,
            LoanNo = "LN-A1",
            BankLender = "SBI Agri",
            LoanType = "Crop Loan (KCC)",
            SanctionAmount = 200000m,
            DisbursedAmount = 200000m,
            OutstandingPrincipal = 91931m,
            InterestRate = 7m,
            EmiAmount = 12000m,
            StartDate = new DateTime(2026, 1, 1),
            EndDate = new DateTime(2027, 1, 1),
            Status = "Active",
            TenantId = "tenant-a",
            OwnerUserId = 10
        });
        _farmDb.Suppliers.Add(new Supplier
        {
            Id = 1,
            SupplierCode = "SUP-A1",
            SupplierName = "Coromandel Agro A",
            TenantId = "tenant-a",
            OwnerUserId = 10
        });
        _farmDb.Purchases.Add(new Purchase
        {
            Id = 1,
            PurchaseNo = "PUR-A1",
            FarmerId = 1,
            SupplierId = 1,
            TotalAmount = 32000m,
            TenantId = "tenant-a",
            OwnerUserId = 10
        });

        _expenseDb.ExpenseCategories.Add(new ExpenseCategory
        {
            Id = 1,
            Code = "CAT-FERT",
            Name = "Fertilizers",
            IsActive = true,
            TenantId = null
        });
        _expenseDb.ExpenseTransactions.Add(new ExpenseTransaction
        {
            Id = 1,
            ExpenseNo = "EXP-A1",
            ExpenseDate = new DateTime(2026, 7, 10),
            Farmer = "Prathap Reddy",
            Farm = "Green Valley A",
            Crop = "Cotton",
            ExpenseCategory = "Fertilizers",
            Supplier = "Coromandel Agro A",
            Description = "Urea & DAP",
            Amount = 45000m,
            Status = "Paid",
            TenantId = "tenant-a",
            OwnerUserId = 10
        });

        _salesDb.Buyers.Add(new Buyer
        {
            Id = 1,
            BuyerCode = "BUY-A1",
            BuyerName = "Guntur Cotton Mill",
            TenantId = "tenant-a",
            OwnerUserId = 10
        });
        _salesDb.Sales.Add(new Sale
        {
            Id = 1,
            SalesNo = "SAL-A1",
            SalesDate = new DateTime(2026, 11, 20),
            BuyerId = 1,
            Buyer = "Guntur Cotton Mill",
            Farm = "Green Valley A",
            Crop = "Cotton",
            Quantity = 10000m,
            Unit = "kg",
            Rate = 85m,
            GrossAmount = 850000m,
            NetAmount = 850000m,
            PaymentStatus = "Paid",
            TenantId = "tenant-a",
            OwnerUserId = 10
        });

        // Tenant B records (must NEVER leak to Tenant A)
        _farmDb.Farmers.Add(new Farmer
        {
            Id = 2,
            FarmerCode = "FRM-B1",
            FarmerName = "Secret TenantB Farmer",
            Mobile = "9000000002",
            Village = "Warangal",
            TotalLand = 50m,
            TenantId = "tenant-b",
            OwnerUserId = 20,
            Status = "Active"
        });
        _farmDb.Farms.Add(new Farm
        {
            Id = 2,
            FarmerId = 2,
            FarmName = "Hidden Farm B",
            Village = "Warangal",
            Mandal = "Warangal",
            District = "Warangal",
            TenantId = "tenant-b",
            OwnerUserId = 20
        });
        _farmDb.Loans.Add(new Loan
        {
            Id = 2,
            LoanNo = "LN-B1",
            BankLender = "TenantB Bank",
            LoanType = "Term Loan",
            SanctionAmount = 500000m,
            DisbursedAmount = 500000m,
            OutstandingPrincipal = 400000m,
            InterestRate = 9m,
            EmiAmount = 25000m,
            StartDate = new DateTime(2026, 1, 1),
            EndDate = new DateTime(2028, 1, 1),
            Status = "Active",
            TenantId = "tenant-b",
            OwnerUserId = 20
        });
        _farmDb.Suppliers.Add(new Supplier
        {
            Id = 2,
            SupplierCode = "SUP-B1",
            SupplierName = "Secret Supplier B",
            TenantId = "tenant-b",
            OwnerUserId = 20
        });
        _salesDb.Buyers.Add(new Buyer
        {
            Id = 2,
            BuyerCode = "BUY-B1",
            BuyerName = "Secret Buyer B",
            TenantId = "tenant-b",
            OwnerUserId = 20
        });

        _farmDb.SaveChanges();
        _expenseDb.SaveChanges();
        _salesDb.SaveChanges();
    }

    [Fact]
    public async Task Controller_HasModule22TagAndProperAuthorization()
    {
        var controllerType = typeof(AiProController);
        Assert.NotNull(controllerType.GetCustomAttribute<AuthorizeAttribute>());

        var tagsAttr = controllerType.GetCustomAttribute<TagsAttribute>();
        Assert.NotNull(tagsAttr);
        Assert.Contains("22. AGRIMAN AI Pro (Module 22)", tagsAttr!.Tags);

        var statusMethod = controllerType.GetMethod(nameof(AiProController.GetStatus));
        Assert.NotNull(statusMethod?.GetCustomAttribute<AllowAnonymousAttribute>());

        var status = await _service.GetStatusAsync();
        Assert.Equal("Online", status.Status);
        Assert.Equal("Live", status.Mode);
        Assert.True(status.DatabaseConnected);
        Assert.True(status.SupportsTelugu);
        Assert.False(status.LlmConfigured);
        Assert.False(status.SupportsVision);
        Assert.DoesNotContain("vision", status.Features);
        Assert.Contains("conversation-history", status.Features);
        Assert.Contains("inline-actions", status.Features);
    }

    [Fact]
    public async Task GetStatusEndpoint_Returns503Degraded_WhenDatabasePingFails()
    {
        var controller = new AiProController(new DegradedStatusStubAiProService(), NullLogger<AiProController>.Instance);
        var result = await controller.GetStatus(CancellationToken.None);

        var objectResult = Assert.IsType<ObjectResult>(result.Result);
        Assert.Equal(StatusCodes.Status503ServiceUnavailable, objectResult.StatusCode);
        var payload = Assert.IsType<AiProStatusResponse>(objectResult.Value);
        Assert.Equal("Degraded", payload.Status);
        Assert.Equal("Degraded", payload.Mode);
        Assert.False(payload.DatabaseConnected);
    }

    [Fact]
    public async Task OpenAiApiKeyEnvFallback_WorksEvenWhenGeminiConfiguredWithEmptyKey()
    {
        var prevAipro = Environment.GetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY");
        var prevGemini = Environment.GetEnvironmentVariable("GEMINI_API_KEY");
        var prevOpenAi = Environment.GetEnvironmentVariable("OPENAI_API_KEY");
        Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", null);
        Environment.SetEnvironmentVariable("GEMINI_API_KEY", null);
        Environment.SetEnvironmentVariable("OPENAI_API_KEY", "sk-test-openai-env");

        try
        {
            var openAiBody = JsonSerializer.Serialize(new
            {
                choices = new[] { new { message = new { content = "OpenAI fallback reply." } } }
            });
            var handler = new RecordingHttpHandler(HttpStatusCode.OK, openAiBody);
            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["AiPro:Provider"] = "Gemini",
                    ["AiPro:Endpoint"] = "https://generativelanguage.googleapis.com/v1beta/models",
                    ["AiPro:Model"] = "gemini-3.5-flash-lite",
                    ["AiPro:ApiKey"] = ""
                })
                .Build();

            var service = new AiProService(
                _farmDb,
                _expenseDb,
                _salesDb,
                _machineryDb,
                new ReportsService(_farmDb, _expenseDb, _salesDb, _machineryDb, _httpContextAccessor),
                new CropProfitabilityService(_farmDb, _expenseDb, _salesDb, _machineryDb, _httpContextAccessor),
                new SalesService(_salesDb, NullLogger<SalesService>.Instance, _httpContextAccessor),
                _httpContextAccessor,
                new RecordingHttpClientFactory(handler),
                config,
                NullLogger<AiProService>.Instance);

            var status = await service.GetStatusAsync();
            Assert.True(status.LlmConfigured);
            Assert.True(status.SupportsVision);
            Assert.Contains("vision", status.Features);
            Assert.Equal("OpenAI", status.LlmProvider);

            SetCaller(10, "tenant-a");
            var chat = await service.ChatAsync(new AiProChatRequest
            {
                Message = "Give me a summary",
                PersistHistory = false
            });

            Assert.Equal("ai-grounded-live-database", chat.DataSource);
            Assert.Equal("OpenAI fallback reply.", chat.Reply);
            Assert.DoesNotContain("sk-test-openai-env", chat.Reply);
            Assert.Equal("https://api.openai.com/v1/chat/completions", handler.LastUri!.ToString());
            Assert.Equal("Bearer sk-test-openai-env", handler.LastAuth);
            Assert.Contains("\"model\":\"gpt-4o-mini\"", handler.LastBody);
        }
        finally
        {
            Environment.SetEnvironmentVariable("AGRIMAN_AIPRO_API_KEY", prevAipro);
            Environment.SetEnvironmentVariable("GEMINI_API_KEY", prevGemini);
            Environment.SetEnvironmentVariable("OPENAI_API_KEY", prevOpenAi);
        }
    }

    [Fact]
    public async Task GetIntelligenceAsync_ReturnsNoHardcodedPestAdvisories_WhenNoCropMatches()
    {
        var dbKey = Guid.NewGuid().ToString("N");
        using var farmDb = new FarmDbContext(new DbContextOptionsBuilder<FarmDbContext>().UseInMemoryDatabase($"aipro_nomatch_f_{dbKey}").Options);
        using var expDb = new ExpenseDbContext(new DbContextOptionsBuilder<ExpenseDbContext>().UseInMemoryDatabase($"aipro_nomatch_e_{dbKey}").Options);
        using var salesDb = new SalesDbContext(new DbContextOptionsBuilder<SalesDbContext>().UseInMemoryDatabase($"aipro_nomatch_s_{dbKey}").Options);
        using var machDb = new MachineryDbContext(new DbContextOptionsBuilder<MachineryDbContext>().UseInMemoryDatabase($"aipro_nomatch_m_{dbKey}").Options);

        farmDb.Crops.Add(new Crop { Id = 10, CropCode = "SUG-1", CropName = "Sugarcane", CropType = "Annual", DefaultUnit = "ton", Status = "Active", TenantId = "tenant-z" });
        farmDb.SaveChanges();

        var accessor = new HttpContextAccessor
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(new[]
                {
                    new Claim(ClaimTypes.NameIdentifier, "99"),
                    new Claim(ClaimTypes.Role, "Admin"),
                    new Claim("TenantId", "tenant-z")
                }, "TestAuth"))
            }
        };

        var svc = new AiProService(
            farmDb,
            expDb,
            salesDb,
            machDb,
            new ReportsService(farmDb, expDb, salesDb, machDb, accessor),
            new CropProfitabilityService(farmDb, expDb, salesDb, machDb, accessor),
            new SalesService(salesDb, NullLogger<SalesService>.Instance, accessor),
            accessor,
            new DummyHttpClientFactory(),
            new ConfigurationBuilder().Build(),
            NullLogger<AiProService>.Instance);

        var intel = await svc.GetIntelligenceAsync();
        Assert.Empty(intel.Agricultural.PestAdvisories);
        Assert.Equal(0, intel.Agricultural.PestAdvisoriesCount);

        var pestChat = await svc.ChatAsync(new AiProChatRequest { Message = "what pest spray should I use?", PersistHistory = false });
        Assert.Equal("pest", pestChat.Topic);
        Assert.Contains("No pest advisories match", pestChat.Reply);
        Assert.DoesNotContain("Whitefly & Bollworm", pestChat.Reply);
    }

    [Fact]
    public async Task GetIntelligenceAsync_SumsDuplicateCashFlowMonthsAndCategories_WithoutThrowing()
    {
        var stubReports = new DuplicateRowsReportsService();
        var svc = new AiProService(
            _farmDb,
            _expenseDb,
            _salesDb,
            _machineryDb,
            stubReports,
            new CropProfitabilityService(_farmDb, _expenseDb, _salesDb, _machineryDb, _httpContextAccessor),
            new SalesService(_salesDb, NullLogger<SalesService>.Instance, _httpContextAccessor),
            _httpContextAccessor,
            new DummyHttpClientFactory(),
            new ConfigurationBuilder().Build(),
            NullLogger<AiProService>.Instance);

        SetCaller(10, "tenant-a");
        var intel = await svc.GetIntelligenceAsync();

        var mayPoint = Assert.Single(intel.Financial.MonthlyData);
        Assert.Equal(4500m, mayPoint.CashFlow);
    }

    [Fact]
    public async Task ChatAsync_HandlesInteractiveTopicsAndInlineActions()
    {
        SetCaller(10, "tenant-a");

        var farmerRes = await _service.ChatAsync(new AiProChatRequest { Message = "how many farmers do we have?" });
        Assert.Equal("farmers", farmerRes.Topic);
        Assert.Contains("Prathap Reddy", farmerRes.Reply);
        Assert.DoesNotContain("Secret TenantB Farmer", farmerRes.Reply);
        Assert.NotEmpty(farmerRes.Actions);
        Assert.NotEmpty(farmerRes.SuggestedFollowUps);

        var farmRes = await _service.ChatAsync(new AiProChatRequest { Message = "list my farms" });
        Assert.Equal("farms", farmRes.Topic);
        Assert.Contains("Green Valley A", farmRes.Reply);
        Assert.DoesNotContain("Hidden Farm B", farmRes.Reply);

        var loanRes = await _service.ChatAsync(new AiProChatRequest { Message = "show loans summary" });
        Assert.Equal("loans", loanRes.Topic);
        Assert.Contains("91,931", loanRes.Reply);
        Assert.Contains("SBI Agri", loanRes.Reply);
        Assert.DoesNotContain("TenantB Bank", loanRes.Reply);

        var expRes = await _service.ChatAsync(new AiProChatRequest { Message = "show expenses breakdown" });
        Assert.Equal("expenses", expRes.Topic);
        Assert.Contains("Fertilizers", expRes.Reply);
        Assert.Contains("45,000", expRes.Reply);

        var purchaseRes = await _service.ChatAsync(new AiProChatRequest { Message = "show purchases and suppliers" });
        Assert.Equal("purchases", purchaseRes.Topic);
        Assert.Contains("Coromandel Agro A", purchaseRes.Reply);
        Assert.DoesNotContain("Secret Supplier B", purchaseRes.Reply);

        var helpRes = await _service.ChatAsync(new AiProChatRequest { Message = "what can you do?" });
        Assert.Equal("help", helpRes.Topic);
        Assert.Contains("add expense", helpRes.Reply);

        var thanksRes = await _service.ChatAsync(new AiProChatRequest { Message = "thanks" });
        Assert.Equal("thanks", thanksRes.Topic);

        var actionRes = await _service.ChatAsync(new AiProChatRequest { Message = "add expense Fertilizer 4500 Cotton" });
        Assert.Equal("action", actionRes.Topic);
        Assert.NotNull(actionRes.PendingAction);
        Assert.True(actionRes.PendingAction!.ReadyToSave);
        Assert.Equal("expense", actionRes.PendingAction.WorkflowKey);
        Assert.Equal("4500", actionRes.PendingAction.Values!["amount"]);
        Assert.Equal("Cotton", actionRes.PendingAction.Values["crop"]);
    }

    [Fact]
    public async Task ChatAsync_AutoDetectsTeluguAndPersistsConversationAndFeedback()
    {
        SetCaller(10, "tenant-a");

        var chatRes = await _service.ChatAsync(new AiProChatRequest
        {
            Message = "ఎంత మంది రైతులు ఉన్నారు?",
            ConversationId = "conv-te-1"
        });

        Assert.Equal("te", chatRes.Language);
        Assert.Equal("farmers", chatRes.Topic);
        Assert.Equal("conv-te-1", chatRes.ConversationId);
        Assert.NotNull(chatRes.MessageId);
        Assert.Contains("Prathap Reddy", chatRes.Reply);

        // Save feedback
        var feedbackUpdated = await _service.SetMessageFeedbackAsync(chatRes.MessageId!.Value, "up");
        Assert.True(feedbackUpdated);

        // Read persisted conversations for Tenant A user 10
        var convsA = await _service.GetConversationsAsync();
        Assert.Single(convsA);
        Assert.Equal("conv-te-1", convsA[0].Id);
        Assert.Equal(2, convsA[0].Messages.Count);
        Assert.Equal("up", convsA[0].Messages[1].Feedback);

        // Switch to Tenant B user 20 -> must NOT see Tenant A's conversation or update its feedback
        SetCaller(20, "tenant-b");
        var convsB = await _service.GetConversationsAsync();
        Assert.Empty(convsB);
        Assert.Null(await _service.GetConversationByIdAsync("conv-te-1"));
        Assert.False(await _service.SetMessageFeedbackAsync(chatRes.MessageId.Value, "down"));
        Assert.False(await _service.DeleteConversationAsync("conv-te-1"));

        // Switch back to Tenant A user 10 -> delete works
        SetCaller(10, "tenant-a");
        Assert.True(await _service.DeleteConversationAsync("conv-te-1"));
        Assert.Empty(await _service.GetConversationsAsync());
    }

    [Fact]
    public async Task GetActionLookupsAsync_EnforcesTenantIsolationWhileKeepingSharedMasters()
    {
        SetCaller(10, "tenant-a");

        var lookups = await _service.GetActionLookupsAsync();
        Assert.Single(lookups.Farmers);
        Assert.Equal("Prathap Reddy", lookups.Farmers[0].Name);
        Assert.Single(lookups.Farms);
        Assert.Equal("Green Valley A", lookups.Farms[0].Name);
        Assert.Single(lookups.Suppliers);
        Assert.Equal("Coromandel Agro A", lookups.Suppliers[0].Name);
        Assert.Single(lookups.Buyers);
        Assert.Equal("Guntur Cotton Mill", lookups.Buyers[0].Name);

        // Shared master categories & crops remain visible
        Assert.Contains(lookups.Crops, c => c.Name == "Cotton");
        Assert.Contains(lookups.ExpenseCategories, c => c.Name == "Fertilizers");
    }

    public void Dispose()
    {
        _farmDb.Dispose();
        _expenseDb.Dispose();
        _salesDb.Dispose();
        _machineryDb.Dispose();
    }

    private sealed class DummyHttpClientFactory : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new();
    }

    private sealed class RecordingHttpHandler : HttpMessageHandler
    {
        private readonly HttpStatusCode _statusCode;
        private readonly string _body;
        public Uri? LastUri { get; private set; }
        public string? LastAuth { get; private set; }
        public string? LastBody { get; private set; }

        public RecordingHttpHandler(HttpStatusCode statusCode, string body)
        {
            _statusCode = statusCode;
            _body = body;
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            LastUri = request.RequestUri;
            LastAuth = request.Headers.Authorization?.ToString();
            LastBody = request.Content != null ? await request.Content.ReadAsStringAsync(cancellationToken) : null;
            return new HttpResponseMessage(_statusCode) { Content = new StringContent(_body, Encoding.UTF8, "application/json") };
        }
    }

    private sealed class RecordingHttpClientFactory : IHttpClientFactory
    {
        private readonly HttpMessageHandler _handler;
        public RecordingHttpClientFactory(HttpMessageHandler handler) => _handler = handler;
        public HttpClient CreateClient(string name) => new(_handler, disposeHandler: false);
    }

    private sealed class DegradedStatusStubAiProService : IAiProService
    {
        public Task<AiProStatusResponse> GetStatusAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult(new AiProStatusResponse { Status = "Degraded", Mode = "Degraded", DatabaseConnected = false, LlmConfigured = false });
        public Task<AiProChatResponse> ChatAsync(AiProChatRequest request, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<AiProIntelligenceResponse> GetIntelligenceAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<AiProActionLookupsDto> GetActionLookupsAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<List<AiProConversationDto>> GetConversationsAsync(int limit = 20, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<AiProConversationDto?> GetConversationByIdAsync(string conversationId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<bool> DeleteConversationAsync(string conversationId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<int> ClearConversationsAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<bool> SetMessageFeedbackAsync(long messageId, string? feedback, CancellationToken cancellationToken = default) => throw new NotImplementedException();
    }

    private sealed class DuplicateRowsReportsService : IReportsService
    {
        public List<ReportCatalogItemDto> GetCatalog() => new();
        public Task<ReportResponse<PeriodIncomeSummaryDto, PeriodIncomeRowDto>> GetDailyIncomeReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<PeriodExpenseSummaryDto, PeriodExpenseRowDto>> GetDailyExpenseReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<PeriodIncomeSummaryDto, PeriodIncomeRowDto>> GetMonthlyIncomeReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<PeriodExpenseSummaryDto, PeriodExpenseRowDto>> GetMonthlyExpenseReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<PeriodIncomeSummaryDto, PeriodIncomeRowDto>> GetAnnualIncomeReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<PeriodExpenseSummaryDto, PeriodExpenseRowDto>> GetAnnualExpenseReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ProfitAndLossReportDto> GetProfitAndLossReportAsync(ReportQueryParameters query) => Task.FromResult(new ProfitAndLossReportDto
        {
            MonthlyTrend = new List<MonthlyPnlRowDto>
            {
                new() { Year = 2026, Month = 5, MonthLabel = "May 2026", Revenue = 10000m, Expenses = 5500m, NetProfit = 4500m }
            }
        });
        public Task<CashFlowReportDto> GetCashFlowReportAsync(ReportQueryParameters query) => Task.FromResult(new CashFlowReportDto
        {
            MonthlyCashFlow = new List<MonthlyCashFlowRowDto>
            {
                new() { Year = 2026, Month = 5, MonthLabel = "May 2026", NetCashFlow = 2000m },
                new() { Year = 2026, Month = 5, MonthLabel = "May 2026", NetCashFlow = 2500m }
            }
        });
        public Task<ReportResponse<ReceivablesReportSummaryDto, ReceivableRowDto>> GetReceivablesReportAsync(ReportQueryParameters query) => Task.FromResult(new ReportResponse<ReceivablesReportSummaryDto, ReceivableRowDto> { Summary = new ReceivablesReportSummaryDto() });
        public Task<ReportResponse<PayablesReportSummaryDto, PayableRowDto>> GetPayablesReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<CropIncomeSummaryDto, CropIncomeRowDto>> GetCropIncomeReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<CropExpenseSummaryDto, CropExpenseRowDto>> GetCropExpenseReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<List<CropProfitRowDto>> GetCropProfitReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<List<FarmProfitRowDto>> GetFarmProfitReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<SeasonProfitSummaryDto, SeasonProfitRowDto>> GetSeasonProfitReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<AcreMetricSummaryDto, AcreCostRowDto>> GetAcreCostReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<AcreMetricSummaryDto, AcreRevenueRowDto>> GetAcreRevenueReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<YieldReportSummaryDto, YieldReportRowDto>> GetYieldReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<LabourCostReportDto> GetLabourCostReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<InputCostReportDto> GetInputCostReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<MachineryCostReportDto> GetMachineryCostReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<StockReportSummaryDto, StockReportRowDto>> GetStockReportAsync(ReportQueryParameters query) => Task.FromResult(new ReportResponse<StockReportSummaryDto, StockReportRowDto> { Summary = new StockReportSummaryDto() });
        public Task<ReportResponse<StockLedgerReportSummaryDto, StockLedgerReportRowDto>> GetStockLedgerReportAsync(ReportQueryParameters query) => throw new NotImplementedException();
        public Task<ReportResponse<PurchaseReportSummaryDto, PurchaseReportRowDto>> GetPurchaseReportAsync(ReportQueryParameters query) => Task.FromResult(new ReportResponse<PurchaseReportSummaryDto, PurchaseReportRowDto> { Summary = new PurchaseReportSummaryDto() });
        public Task<ReportResponse<ConsumptionReportSummaryDto, ConsumptionReportRowDto>> GetConsumptionReportAsync(ReportQueryParameters query) => Task.FromResult(new ReportResponse<ConsumptionReportSummaryDto, ConsumptionReportRowDto>
        {
            Summary = new ConsumptionReportSummaryDto
            {
                ByCategory = new List<CategoryBreakdownDto>
                {
                    new() { Category = "Fertilizers", Amount = 1000m },
                    new() { Category = "fertilizers", Amount = 500m }
                }
            }
        });
        public Task<ReportResponse<LowStockReportSummaryDto, LowStockReportRowDto>> GetLowStockReportAsync(ReportQueryParameters query) => Task.FromResult(new ReportResponse<LowStockReportSummaryDto, LowStockReportRowDto> { Summary = new LowStockReportSummaryDto() });
        public Task<object> GetFilterOptionsAsync() => throw new NotImplementedException();
        public Task<(string FileName, byte[] Content)?> ExportReportCsvAsync(string reportKey, ReportQueryParameters query) => throw new NotImplementedException();
        public Task<(string FileName, byte[] Content)?> ExportReportExcelAsync(string reportKey, ReportQueryParameters query) => throw new NotImplementedException();
        public Task<(string FileName, byte[] Content)?> ExportReportPdfAsync(string reportKey, ReportQueryParameters query) => throw new NotImplementedException();
    }
}

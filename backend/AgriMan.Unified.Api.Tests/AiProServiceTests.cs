using System.Reflection;
using System.Security.Claims;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.Models;
using AgriMan.Unified.Api.Controllers.AiPro;
using AgriMan.Unified.Api.DTOs.AiPro;
using AgriMan.Unified.Api.Services.AiPro;
using AgriMan.Unified.Api.Services.Crops;
using Agriman.Machinery.Api.Data;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Reports;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using SalesApi.Data;
using SalesApi.Models;
using SalesApi.Services;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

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
        var cropProfitability = new CropProfitabilityService(_farmDb, _expenseDb, _salesDb, _machineryDb);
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
    public void Controller_HasModule22TagAndProperAuthorization()
    {
        var controllerType = typeof(AiProController);
        Assert.NotNull(controllerType.GetCustomAttribute<AuthorizeAttribute>());

        var tagsAttr = controllerType.GetCustomAttribute<TagsAttribute>();
        Assert.NotNull(tagsAttr);
        Assert.Contains("22. AGRIMAN AI Pro (Module 22)", tagsAttr!.Tags);

        var statusMethod = controllerType.GetMethod(nameof(AiProController.GetStatus));
        Assert.NotNull(statusMethod?.GetCustomAttribute<AllowAnonymousAttribute>());

        var status = _service.GetStatus();
        Assert.Equal("Online", status.Status);
        Assert.True(status.SupportsTelugu);
        Assert.False(status.LlmConfigured);
        Assert.Contains("conversation-history", status.Features);
        Assert.Contains("inline-actions", status.Features);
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
}

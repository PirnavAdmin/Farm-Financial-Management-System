using System.Reflection;
using System.Security.Claims;
using System.Text;
using AgriMan.Api.Controllers;
using AgriMan.Api.Data;
using AgriMan.Api.DTOs;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Data;
using Agriman.Machinery.Api.Controllers;
using Agriman.Machinery.Api.Data;
using Agriman.Machinery.Api.Models;
using AgriMan.Unified.Api.Controllers.Notifications;
using AgriMan.Unified.Api.Controllers.SuperAdmin;
using AgriMan.Unified.Api.Controllers.Support;
using AgriMan.Unified.Api.Controllers.System;
using AgriMan.Unified.Api.Services.Notifications;
using FarmManagementApi.Controllers;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.DTOs.Reports;
using FarmManagementApi.Models;
using FarmManagementApi.Services;
using FarmManagementApi.Services.Reports;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using SalesApi.Controllers;
using SalesApi.Data;
using SalesApi.DTOs;
using SalesApi.Models;
using SalesApi.Services;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public class BackendAuditFixesTests : IDisposable
{
    private readonly ApplicationDbContext _authDb;
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly NoOpAuditService _audit = new();

    public BackendAuditFixesTests()
    {
        var key = Guid.NewGuid().ToString("N");
        _authDb = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>().UseInMemoryDatabase($"auth_audit_{key}").Options);
        _farmDb = new FarmDbContext(new DbContextOptionsBuilder<FarmDbContext>().UseInMemoryDatabase($"farm_audit_{key}").Options);
        _expenseDb = new ExpenseDbContext(new DbContextOptionsBuilder<ExpenseDbContext>().UseInMemoryDatabase($"exp_audit_{key}").Options);
        _salesDb = new SalesDbContext(new DbContextOptionsBuilder<SalesDbContext>().UseInMemoryDatabase($"sales_audit_{key}").Options);
        _machineryDb = new MachineryDbContext(new DbContextOptionsBuilder<MachineryDbContext>().UseInMemoryDatabase($"mach_audit_{key}").Options);
    }

    private static ClaimsPrincipal BuildUser(int userId, string role, string? tenantId = null, int? farmerId = null, string? email = null)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new(ClaimTypes.Role, role),
            new(ClaimTypes.Name, $"User {userId}"),
            new(ClaimTypes.Email, email ?? $"user{userId}@agriman.test")
        };
        if (!string.IsNullOrWhiteSpace(tenantId))
            claims.Add(new Claim("TenantId", tenantId));
        if (farmerId.HasValue)
            claims.Add(new Claim("FarmerId", farmerId.Value.ToString()));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    private static IHttpContextAccessor BuildAccessor(ClaimsPrincipal user) =>
        new HttpContextAccessor { HttpContext = new DefaultHttpContext { User = user } };

    private static T AttachUser<T>(T controller, ClaimsPrincipal user) where T : ControllerBase
    {
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = user }
        };
        return controller;
    }

    // =========================================================================
    // 1. SECURITY: [Authorize] & SUPERADMIN POLICY COVERAGE
    // =========================================================================

    [Fact]
    public void AllHardenedControllers_EnforceAuthorize_AndPlatformControllersEnforceSuperAdminOnly()
    {
        var mustRequireAuth = new[]
        {
            typeof(DashboardController),
            typeof(NotificationsController),
            typeof(FarmerAddressesController),
            typeof(FarmLandDetailsController),
            typeof(FarmDocumentsController),
            typeof(RentalLandsController),
            typeof(CropActivitiesController),
            typeof(CropVarietiesController),
            typeof(MachineryController),
            typeof(MachineryExpensesController),
            typeof(MachineryRentalsController),
            typeof(SupplierTransactionsController),
            typeof(MarketPricesController),
            typeof(SupportController)
        };

        foreach (var ctrl in mustRequireAuth)
        {
            Assert.NotNull(ctrl.GetCustomAttribute<AuthorizeAttribute>());
        }

        var totalDataAuth = typeof(TotalDataController).GetCustomAttribute<AuthorizeAttribute>();
        Assert.NotNull(totalDataAuth);
        Assert.Equal("SuperAdminOnly", totalDataAuth!.Policy);

        var superAdminAuth = typeof(SuperAdminDashboardController).GetCustomAttribute<AuthorizeAttribute>();
        Assert.NotNull(superAdminAuth);
        Assert.Equal("SuperAdminOnly", superAdminAuth!.Policy);
    }

    // =========================================================================
    // 2. AUTH HARDENING: NO SELF-PROMOTION & NO /auth/me ADMIN FALLBACK
    // =========================================================================

    [Fact]
    public async Task AuthController_PublicRegister_CannotSelfPromoteToAdmin_AndMeReturns401Unauthenticated()
    {
        _authDb.Roles.AddRange(
            new Role { Id = 1, Name = "Administrator", IsActive = true },
            new Role { Id = 2, Name = "Viewer", IsActive = true });
        await _authDb.SaveChangesAsync();

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["JwtSettings:SecretKey"] = "TestSuperSecretJwtKeyForUnitTestsOnly_2026_AtLeast32Chars!",
                ["JwtSettings:Issuer"] = "AgriManTest",
                ["JwtSettings:Audience"] = "AgriManTest",
                ["JwtSettings:AccessTokenExpirationMinutes"] = "60",
                ["JwtSettings:RefreshTokenExpirationDays"] = "7"
            })
            .Build();

        var hasher = new PasswordHasher();
        var tokenService = new TokenService(config);
        var emailService = new FakeEmailService();
        var env = new FakeWebHostEnvironment();
        var controller = new AuthController(
            _authDb, hasher, tokenService, emailService, _audit, env, config, NullLogger<AuthController>.Instance);

        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext()
        };

        // Attempt to self-register as Administrator
        var regResult = await controller.Register(new RegisterRequestDto
        {
            Name = "Attacker",
            Email = "attacker@test.local",
            Password = "Password@123",
            Role = "Administrator"
        });

        var created = Assert.IsType<ObjectResult>(regResult);
        Assert.Equal(StatusCodes.Status201Created, created.StatusCode);

        var savedUser = await _authDb.Users
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .FirstAsync(u => u.Email == "attacker@test.local");
        var assignedRoles = savedUser.UserRoles.Select(ur => ur.Role.Name).ToList();
        Assert.DoesNotContain("Administrator", assignedRoles);
        Assert.Contains("Viewer", assignedRoles);

        // /auth/me with no authenticated user must return 401 (never fall back to first admin)
        var meResult = await controller.GetCurrentUser();
        Assert.IsType<UnauthorizedObjectResult>(meResult);
    }

    // =========================================================================
    // 3. EF TRANSLATION CRASH FIXES (Farms & CropActivities)
    // =========================================================================

    [Fact]
    public async Task FarmsAndCropActivities_SearchAndStatusFilters_ExecuteWithoutEfTranslationCrash()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "tenant-1");
        var farmer = new Farmer { FarmerCode = "FRM-01", FarmerName = "Ravi", Mobile = "9999999999", TenantId = "tenant-1", OwnerUserId = 1 };
        _farmDb.Farmers.Add(farmer);
        await _farmDb.SaveChangesAsync();

        _farmDb.Farms.Add(new Farm
        {
            FarmerId = farmer.Id,
            FarmName = "Green Valley Farm",
            Village = "Narsapur",
            Mandal = "Medak",
            District = "Medak",
            TenantId = "tenant-1",
            OwnerUserId = 1
        });
        _farmDb.CropActivities.Add(new CropActivity
        {
            ActivityType = "Sowing",
            Farm = "Green Valley Farm",
            Crop = "Paddy",
            Status = "Completed",
            ActivityDate = DateTime.UtcNow.Date,
            TenantId = "tenant-1",
            OwnerUserId = 1
        });
        await _farmDb.SaveChangesAsync();

        var farmsCtrl = AttachUser(new FarmsController(_farmDb, NullLogger<FarmsController>.Instance), admin);
        var farmsResult = await farmsCtrl.GetFarms(search: "valley");
        Assert.IsType<OkObjectResult>(farmsResult.Result);

        var actCtrl = AttachUser(new CropActivitiesController(_farmDb), admin);
        var actResult = await actCtrl.GetActivities(farm: null, crop: null, season: null, activityType: null, status: "Completed", search: null);
        var activities = Assert.IsAssignableFrom<IEnumerable<CropActivity>>(actResult.Value);
        Assert.Single(activities);
    }

    // =========================================================================
    // 4. LABOUR: ABSENT ZEROES WAGE & DUPLICATE GUARD RETURNS 409 CONFLICT
    // =========================================================================

    [Fact]
    public async Task LabourAttendance_AbsentZeroesWage_AndDuplicateSameDayReturns409()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "tenant-1");
        var worker = new Labour
        {
            Id = 1,
            LabourCode = "LAB-001",
            LabourName = "Suresh",
            Mobile = "9876543210",
            Status = "Active",
            TenantId = "tenant-1",
            OwnerUserId = 1
        };
        _farmDb.Labours.Add(worker);
        await _farmDb.SaveChangesAsync();

        var ctrl = AttachUser(new LabourAttendanceController(_farmDb), admin);
        var day = new DateTime(2026, 6, 15);

        var first = await ctrl.CreateAttendance(new LabourAttendance
        {
            LabourId = 1,
            AttendanceDate = day,
            AttendanceStatus = "Absent",
            UnitsWorked = 1m,
            Rate = 500m,
            Amount = 500m
        });

        var created = Assert.IsType<CreatedAtActionResult>(first.Result);
        var saved = Assert.IsType<LabourAttendance>(created.Value);
        Assert.Equal("Absent", saved.AttendanceStatus);
        Assert.Equal(0m, saved.UnitsWorked);
        Assert.Equal(0m, saved.Amount);

        var duplicate = await ctrl.CreateAttendance(new LabourAttendance
        {
            LabourId = 1,
            AttendanceDate = day,
            AttendanceStatus = "Present",
            UnitsWorked = 1m,
            Rate = 500m
        });

        Assert.IsType<ConflictObjectResult>(duplicate.Result);
    }

    // =========================================================================
    // 5. MACHINERY RENTALS: COMPUTES CHARGE & BLOCKS OVERLAPPING BOOKINGS
    // =========================================================================

    [Fact]
    public async Task MachineryRentals_ComputesCharge_UpdatesMachineStatus_AndBlocksOverlap()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "tenant-1");
        var machine = new Agriman.Machinery.Api.Models.Machinery
        {
            MachineName = "John Deere 5050D",
            MachineType = "Tractor",
            Status = "Available",
            RentalRate = 800m,
            RentalBasis = "Hourly",
            TenantId = "tenant-1",
            OwnerUserId = 1
        };
        _machineryDb.Machineries.Add(machine);
        await _machineryDb.SaveChangesAsync();

        var ctrl = AttachUser(new MachineryRentalsController(_machineryDb), admin);
        var start = new DateTime(2026, 7, 1, 8, 0, 0, DateTimeKind.Utc);
        var end = new DateTime(2026, 7, 1, 13, 0, 0, DateTimeKind.Utc);

        var res1 = await ctrl.Create(new MachineryRental
        {
            MachineryId = machine.Id,
            FarmerName = "Ramesh",
            StartDateTime = start,
            EndDateTime = end,
            UsageBasis = "Hourly",
            Rate = 800m,
            Status = "Active"
        }, CancellationToken.None);

        var created = Assert.IsType<CreatedAtActionResult>(res1);
        var rental = Assert.IsType<MachineryRental>(created.Value);
        Assert.Equal(5m, rental.HourlyDuration);
        Assert.Equal(4000m, rental.TotalCharge);

        var refreshedMachine = await _machineryDb.Machineries.FindAsync(machine.Id);
        Assert.Equal("Rented/In Use", refreshedMachine!.Status);

        // Overlapping booking must be rejected with 409 Conflict
        var res2 = await ctrl.Create(new MachineryRental
        {
            MachineryId = machine.Id,
            FarmerName = "Mahesh",
            StartDateTime = start.AddHours(2),
            EndDateTime = end.AddHours(2),
            UsageBasis = "Hourly",
            Rate = 800m,
            Status = "Active"
        }, CancellationToken.None);

        Assert.IsType<ConflictObjectResult>(res2);
    }

    // =========================================================================
    // 6. INVENTORY & PURCHASES NEXT-NUMBER + LEDGER FILTER + SALES ISOLATION
    // =========================================================================

    [Fact]
    public async Task InventoryAndPurchases_NextNumberEndpoints_AndStockLedgerFilter_Work()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "tenant-1");
        var invCtrl = AttachUser(new InventoryController(_farmDb, _audit), admin);
        var purCtrl = AttachUser(new PurchasesController(_farmDb), admin);

        Assert.IsType<OkObjectResult>(await invCtrl.GetNextStockInNumber());
        Assert.IsType<OkObjectResult>(await invCtrl.GetNextStockOutNumber());
        Assert.IsType<OkObjectResult>(await invCtrl.GetNextStockTransferNumber());
        Assert.IsType<OkObjectResult>(await invCtrl.GetNextStockAdjustmentNumber());
        Assert.IsType<OkObjectResult>(await purCtrl.GetNextPurchaseNumber());

        var cat = new ProductCategory { Name = "Fertilizers", IsActive = true };
        var unit = new Units { Name = "Bag", ShortCode = "bag", IsActive = true };
        _farmDb.ProductCategories.Add(cat);
        _farmDb.Units.Add(unit);
        await _farmDb.SaveChangesAsync();

        var prod = new Products
        {
            Code = "PRD-01",
            Name = "Urea 46%",
            CategoryId = cat.Id,
            UnitId = unit.Id,
            StandardCost = 300m,
            IsActive = true,
            TenantId = "tenant-1",
            OwnerUserId = 1
        };
        _farmDb.Products.Add(prod);
        await _farmDb.SaveChangesAsync();

        _farmDb.InventoryTransactions.Add(new InventoryTransaction
        {
            ReferenceNumber = "IN-2026-0001",
            ProductId = prod.Id,
            TransactionType = "StockIn",
            Quantity = 25m,
            UnitPrice = 300m,
            BalanceAfterTransaction = 25m,
            StorageLocation = "Main Warehouse",
            TransactionDate = DateTime.UtcNow.Date,
            TenantId = "tenant-1",
            OwnerUserId = 1
        });
        await _farmDb.SaveChangesAsync();

        // Filter with space "Stock In" must match persisted "StockIn"
        var ledger = await invCtrl.GetLedger(productId: null, categoryId: null, location: null, transactionType: "Stock In", search: null, fromDate: null, toDate: null);
        var ok = Assert.IsType<OkObjectResult>(ledger);
        var page = Assert.IsType<PaginatedStockLedgerResponse>(ok.Value);
        Assert.Single(page.Items);
    }

    [Fact]
    public async Task SalesService_EscapesCsvFormulas_AndIsolatesBuyerRenameByTenant()
    {
        var userA = BuildUser(1, "Administrator", tenantId: "tenant-a");
        var buyerA = new Buyer { BuyerCode = "BUY-01", BuyerName = "=CMD|'/C calc'!A0", Mobile = "9999999991", Status = "Active", TenantId = "tenant-a", OwnerUserId = 1 };
        var buyerB = new Buyer { BuyerCode = "BUY-01", BuyerName = "=CMD|'/C calc'!A0", Mobile = "9999999992", Status = "Active", TenantId = "tenant-b", OwnerUserId = 2 };
        _salesDb.Buyers.AddRange(buyerA, buyerB);
        await _salesDb.SaveChangesAsync();

        _salesDb.Sales.AddRange(
            new Sale { SalesNo = "SAL-001", BuyerId = buyerA.Id, Buyer = buyerA.BuyerName, Crop = "Paddy", Farm = "Farm A", Quantity = 10, Rate = 2000, GrossAmount = 20000, NetAmount = 20000, SalesDate = DateTime.UtcNow.Date, PaymentStatus = "Pending", TenantId = "tenant-a", OwnerUserId = 1 },
            new Sale { SalesNo = "SAL-001", BuyerId = buyerB.Id, Buyer = buyerB.BuyerName, Crop = "Paddy", Farm = "Farm B", Quantity = 5, Rate = 2000, GrossAmount = 10000, NetAmount = 10000, SalesDate = DateTime.UtcNow.Date, PaymentStatus = "Pending", TenantId = "tenant-b", OwnerUserId = 2 });
        await _salesDb.SaveChangesAsync();

        var serviceA = new SalesService(_salesDb, NullLogger<SalesService>.Instance, BuildAccessor(userA));

        var csv = await serviceA.ExportSalesCsvAsync(new SaleQueryParameters());
        Assert.Contains("'=CMD", csv);

        // Renaming buyerA must NOT touch tenant-b's sale Buyer
        await serviceA.UpdateBuyerAsync(buyerA.Id, new UpdateBuyerDto { BuyerName = "Clean Buyer A", Mobile = "9999999991", Status = "Active" });
        var saleA = await _salesDb.Sales.AsNoTracking().FirstAsync(s => s.TenantId == "tenant-a");
        var saleB = await _salesDb.Sales.AsNoTracking().FirstAsync(s => s.TenantId == "tenant-b");
        Assert.Equal("Clean Buyer A", saleA.Buyer);
        Assert.Equal("=CMD|'/C calc'!A0", saleB.Buyer);
    }

    // =========================================================================
    // 7. LOAN CALCULATION: FLAT VS REDUCING INTEREST
    // =========================================================================

    [Fact]
    public void LoanCalculationService_DistinguishesFlatVsReducingInterest()
    {
        var reducingEmi = LoanCalculationService.CalculateEmi(120000m, 12m, 12, "Monthly", "Reducing");
        var flatEmi = LoanCalculationService.CalculateEmi(120000m, 12m, 12, "Monthly", "Flat");

        // Flat: 120000 + 14400 = 134400 / 12 = 11200.00; Reducing: ~10661.85
        Assert.Equal(11200.00m, flatEmi);
        Assert.True(flatEmi > reducingEmi);

        var flatLoan = new Loan
        {
            SanctionAmount = 120000m,
            DisbursedAmount = 120000m,
            OutstandingPrincipal = 120000m,
            InterestRate = 12m,
            InterestType = "Flat",
            TenureMonths = 12,
            RepaymentFrequency = "Monthly",
            StartDate = new DateTime(2026, 1, 1)
        };
        var schedule = LoanCalculationService.GenerateSchedule(flatLoan);
        Assert.Equal(12, schedule.Count);
        Assert.Equal(14400.00m, schedule.Sum(s => s.InterestAmount));
        Assert.Equal(120000.00m, schedule.Sum(s => s.PrincipalAmount));
    }

    // =========================================================================
    // 8. REPORTS: FRONTEND ALIASES, FILTER OPTIONS, EXCEL & PDF EXPORTS
    // =========================================================================

    [Fact]
    public async Task ReportsService_SupportsFrontendAliases_FilterOptions_ExcelAndPdfExports()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "tenant-1");
        var service = new ReportsService(_farmDb, _expenseDb, _salesDb, _machineryDb, BuildAccessor(admin));

        var filterOpts = await service.GetFilterOptionsAsync();
        Assert.NotNull(filterOpts);

        var aliasKeys = new[]
        {
            "crop-wise-profit",
            "stock-report",
            "low-stock",
            "stock-movement",
            "cash-bank-book",
            "loan-summary",
            "profit-loss",
            "income-expense-summary"
        };

        foreach (var key in aliasKeys)
        {
            var csv = await service.ExportReportCsvAsync(key, new ReportQueryParameters());
            Assert.NotNull(csv);

            var excel = await service.ExportReportExcelAsync(key, new ReportQueryParameters());
            Assert.NotNull(excel);
            Assert.True(excel!.Value.Content.Length > 100);
            Assert.Equal((byte)'P', excel.Value.Content[0]); // ZIP / XLSX magic header PK
            Assert.Equal((byte)'K', excel.Value.Content[1]);

            var pdf = await service.ExportReportPdfAsync(key, new ReportQueryParameters());
            Assert.NotNull(pdf);
            var pdfHeader = Encoding.ASCII.GetString(pdf!.Value.Content, 0, 8);
            Assert.StartsWith("%PDF-1.4", pdfHeader);
        }
    }

    // =========================================================================
    // 9. NOTIFICATIONS: 401 ON MISSING USER ID & SOFT DELETE PERSISTENCE
    // =========================================================================

    [Fact]
    public async Task Notifications_RejectsMissingUserId_AndSoftDeleteHidesAlert()
    {
        var user = BuildUser(42, "Administrator", tenantId: "tenant-1");
        var svc = new NotificationsService(_farmDb, _expenseDb, _salesDb, _authDb, BuildAccessor(user));

        // Controller must return 401 when user principal has no userId claim
        var anonCtrl = AttachUser(new NotificationsController(svc), new ClaimsPrincipal(new ClaimsIdentity()));
        var unauthResult = await anonCtrl.GetNotifications();
        Assert.IsType<UnauthorizedObjectResult>(unauthResult.Result);

        // Seed a persisted notification and verify soft delete hides it
        _farmDb.NotificationRecords.Add(new NotificationRecord
        {
            NotificationKey = "custom-alert-1",
            UserId = 42,
            TenantId = "tenant-1",
            Category = "Security",
            TypeLabel = "Security Alert",
            SourceModule = "Auth",
            TargetNav = "settings",
            Severity = "Warning",
            Priority = 1,
            Icon = "!",
            Title = "Failed login attempt",
            Message = "Detected suspicious login.",
            CreatedAt = DateTime.UtcNow
        });
        await _farmDb.SaveChangesAsync();

        var before = await svc.GetNotificationsAsync(42);
        Assert.Contains(before.Items, n => n.Id == "custom-alert-1");

        await svc.DeleteNotificationAsync(42, "custom-alert-1");

        var after = await svc.GetNotificationsAsync(42);
        Assert.DoesNotContain(after.Items, n => n.Id == "custom-alert-1");
    }

    // =========================================================================
    // 10. SUPERADMIN & SUPPORT CONTROLLERS
    // =========================================================================

    [Fact]
    public async Task SuperAdminAndSupportControllers_ReturnDashboardAndPersistTickets()
    {
        var superAdmin = BuildUser(1, "Super Admin");
        _authDb.TenantCompanies.Add(new AgriMan.Unified.Api.Models.SuperAdmin.TenantCompany
        {
            Code = "CMP-001",
            TenantId = "cmp-001",
            Name = "Green Acres FPO",
            Type = "Organization",
            OwnerName = "Owner One",
            Email = "owner@greenacres.test",
            Phone = "9876543210",
            Address = "Hyderabad",
            Status = "Active",
            RegistrationDate = DateTime.UtcNow
        });
        await _authDb.SaveChangesAsync();

        var saCtrl = AttachUser(new SuperAdminDashboardController(_authDb), superAdmin);
        var dash = await saCtrl.GetDashboard(CancellationToken.None);
        Assert.IsType<OkObjectResult>(dash);

        var config = new ConfigurationBuilder().Build();
        var supportCtrl = AttachUser(
            new SupportController(_authDb, _audit, config, new FakeHttpClientFactory()),
            BuildUser(5, "Farmer", tenantId: "tenant-1"));

        Assert.IsType<OkObjectResult>(supportCtrl.GetFaqs());

        var createTicket = await supportCtrl.CreateTicket(new CreateSupportTicketRequest
        {
            Category = "Billing",
            Subject = "Invoice help",
            Description = "Need help exporting GST invoices.",
            Priority = "High"
        }, CancellationToken.None);

        var createdObj = Assert.IsType<ObjectResult>(createTicket);
        Assert.Equal(StatusCodes.Status201Created, createdObj.StatusCode);

        var ticketsResult = await supportCtrl.GetTickets();
        var okTickets = Assert.IsType<OkObjectResult>(ticketsResult);
        var list = Assert.IsAssignableFrom<IEnumerable<SupportTicket>>(okTickets.Value);
        Assert.Single(list);
    }

    public void Dispose()
    {
        _authDb.Dispose();
        _farmDb.Dispose();
        _expenseDb.Dispose();
        _salesDb.Dispose();
        _machineryDb.Dispose();
    }

    private sealed class NoOpAuditService : IAuditService
    {
        public Task LogActionAsync(int? actorUserId, string? actorName, string action, string entityType, string? entityId = null, string? details = null, string? ipAddress = null)
            => Task.CompletedTask;

        public (int? ActorUserId, string ActorName) GetActorFromPrincipal(ClaimsPrincipal? principal)
            => (1, "Test Admin");
    }

    private sealed class FakeEmailService : IEmailService
    {
        public Task<bool> SendEmailAsync(string toEmail, string subject, string htmlBody, bool isHtml = true) => Task.FromResult(true);
        public Task<bool> SendPasswordResetOtpAsync(string toEmail, string userName, string otpCode) => Task.FromResult(true);
        public Task<bool> SendWelcomeEmailAsync(string toEmail, string userName, string roleName) => Task.FromResult(true);
        public Task<bool> SendPasswordChangedNotificationAsync(string toEmail, string userName) => Task.FromResult(true);
    }

    private sealed class FakeSmsService : ISmsService
    {
        public Task<bool> SendSmsAsync(string phoneNumber, string message, CancellationToken ct = default) => Task.FromResult(true);
        public Task<bool> SendOtpSmsAsync(string phoneNumber, string userName, string otpCode, CancellationToken ct = default) => Task.FromResult(true);
    }

    private sealed class FakeHttpClientFactory : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new();
    }

    private sealed class FakeWebHostEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "AgriMan.Tests";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = Path.GetTempPath();
        public string EnvironmentName { get; set; } = "Development";
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}

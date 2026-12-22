using System.Security.Claims;
using AgriMan.Api.Controllers;
using AgriMan.Api.Data;
using AgriMan.Api.DTOs;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using AgriMan.Unified.Api.Controllers.SuperAdmin;
using AgriMan.Unified.Api.Data.SuperAdmin;
using AgriMan.Unified.Api.DTOs.SuperAdmin;
using FarmManagementApi.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public class SuperAdminModuleTests : IDisposable
{
    private readonly ApplicationDbContext _authDb;
    private readonly FarmDbContext _farmDb;
    private readonly IPasswordHasher _hasher = new PasswordHasher();
    private readonly NoOpAudit _audit = new();
    private readonly IConfiguration _config;

    public SuperAdminModuleTests()
    {
        var key = Guid.NewGuid().ToString("N");
        _authDb = new ApplicationDbContext(
            new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseInMemoryDatabase($"sa_auth_{key}")
                .Options);
        _farmDb = new FarmDbContext(
            new DbContextOptionsBuilder<FarmDbContext>()
                .UseInMemoryDatabase($"sa_farm_{key}")
                .Options);

        _config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Key"] = "TEST_SUPER_SECURE_JWT_KEY_FOR_UNIT_TESTS_2026_1234567890",
                ["Jwt:Issuer"] = "AGRIMAN_TEST",
                ["Jwt:Audience"] = "AGRIMAN_TEST_UI"
            })
            .Build();
    }

    private static ClaimsPrincipal BuildAdminPrincipal(int userId = 1, string role = "SuperAdmin")
    {
        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
            new Claim(ClaimTypes.Name, "Platform SuperAdmin"),
            new Claim(ClaimTypes.Role, role)
        };
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    private static ControllerContext BuildContext(ClaimsPrincipal user) => new()
    {
        HttpContext = new DefaultHttpContext { User = user }
    };

    private async Task SeedStandardRolesAsync()
    {
        if (!await _authDb.Roles.AnyAsync())
        {
            _authDb.Roles.AddRange(
                new Role { Name = "Administrator", Description = "Admin", IsActive = true },
                new Role { Name = "Manager", Description = "Manager", IsActive = true },
                new Role { Name = "Viewer", Description = "Viewer", IsActive = true });
            await _authDb.SaveChangesAsync();
        }
        await SuperAdminDbInitializer.InitializeAsync(_authDb);
    }

    [Fact]
    public void AllSuperAdminControllers_RequireSuperAdminOnlyPolicy()
    {
        var types = new[]
        {
            typeof(SuperAdminDashboardController),
            typeof(SuperAdminCompaniesController),
            typeof(SuperAdminUsersController),
            typeof(SuperAdminRolesController),
            typeof(SuperAdminModulesController),
            typeof(SuperAdminAgriDataController),
            typeof(SuperAdminIntegrationsController),
            typeof(SuperAdminMonitoringController),
            typeof(SuperAdminAuditLogsController),
            typeof(SuperAdminSettingsController)
        };

        foreach (var type in types)
        {
            var attr = type.GetCustomAttributes(typeof(AuthorizeAttribute), inherit: true)
                .OfType<AuthorizeAttribute>()
                .FirstOrDefault();
            Assert.NotNull(attr);
            Assert.Equal("SuperAdminOnly", attr!.Policy);
        }
    }

    [Theory]
    [InlineData("Administrator")]
    [InlineData("SuperAdmin")]
    [InlineData("Manager")]
    public async Task Register_IgnoresElevatedRequestedRole_AndAssignsOnlyViewer(string attemptedRole)
    {
        await SeedStandardRolesAsync();
        var controller = new AuthController(
            _authDb,
            _hasher,
            new TokenService(_config),
            new NoOpEmail(),
            _audit,
            new FakeEnv(),
            _config,
            NullLogger<AuthController>.Instance)
        {
            ControllerContext = BuildContext(new ClaimsPrincipal(new ClaimsIdentity()))
        };

        var result = await controller.Register(new RegisterRequestDto
        {
            Name = "Public User",
            Email = $"user-{attemptedRole.ToLower()}@example.com",
            Password = "Password@123",
            Role = attemptedRole
        });

        var created = Assert.IsType<ObjectResult>(result);
        Assert.Equal(StatusCodes.Status201Created, created.StatusCode);
        var payload = Assert.IsType<AuthResponseDto>(created.Value);
        Assert.NotNull(payload.User);
        Assert.Equal(new[] { "Viewer" }, payload.User!.Roles);
    }

    [Fact]
    public async Task Register_FailsSafelyWith503_WhenViewerRoleIsMissing()
    {
        _authDb.Roles.Add(new Role { Name = "Administrator", IsActive = true });
        await _authDb.SaveChangesAsync();

        var controller = new AuthController(
            _authDb,
            _hasher,
            new TokenService(_config),
            new NoOpEmail(),
            _audit,
            new FakeEnv(),
            _config,
            NullLogger<AuthController>.Instance)
        {
            ControllerContext = BuildContext(new ClaimsPrincipal(new ClaimsIdentity()))
        };

        var result = await controller.Register(new RegisterRequestDto
        {
            Name = "No Viewer User",
            Email = "noviewer@example.com",
            Password = "Password@123",
            Role = "Administrator"
        });

        var obj = Assert.IsType<ObjectResult>(result);
        Assert.Equal(StatusCodes.Status503ServiceUnavailable, obj.StatusCode);
        Assert.Equal(0, await _authDb.Users.CountAsync());
    }

    [Fact]
    public async Task CompanyOnboarding_AndSuspension_RevokesTokensAndBlocksLogin()
    {
        await SeedStandardRolesAsync();
        var cmpCtrl = new SuperAdminCompaniesController(_authDb, _hasher, _audit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(99))
        };

        var createRes = await cmpCtrl.CreateCompany(new CreateSuperAdminCompanyRequestDto
        {
            RegistrationType = "company",
            AutoApprove = true,
            Company = new CompanyOnboardingDto
            {
                Name = "Green Test Farms",
                Email = "contact@greentest.example",
                Phone = "9876543210",
                Address = "Hyderabad, Telangana"
            },
            Owner = new OwnerOnboardingDto
            {
                Name = "Owner One",
                Email = "owner1@greentest.example",
                Mobile = "9876543211",
                Password = "Owner@123"
            }
        }, CancellationToken.None);

        var createdObj = Assert.IsType<ObjectResult>(createRes);
        Assert.Equal(StatusCodes.Status201Created, createdObj.StatusCode);
        var created = Assert.IsType<CreateCompanyResultDto>(createdObj.Value);
        Assert.Equal("CMP-001", created.Company.Code);
        Assert.Equal("Active", created.Company.Status);
        Assert.Equal("Farm Owner", created.OwnerUser.Role);
        Assert.False(created.TempPasswordIssued);

        // Suspend company and verify owner login is blocked with 403
        var suspendRes = await cmpCtrl.UpdateCompanyStatus(
            created.Company.Id,
            new UpdateCompanyStatusRequestDto { Status = "Suspended", Reason = "Policy review" },
            CancellationToken.None);
        Assert.IsType<OkObjectResult>(suspendRes);

        var authCtrl = new AuthController(
            _authDb,
            _hasher,
            new TokenService(_config),
            new NoOpEmail(),
            _audit,
            new FakeEnv(),
            _config,
            NullLogger<AuthController>.Instance)
        {
            ControllerContext = BuildContext(new ClaimsPrincipal(new ClaimsIdentity()))
        };

        var loginRes = await authCtrl.Login(new LoginRequestDto
        {
            Email = "owner1@greentest.example",
            Password = "Owner@123"
        });
        var blocked = Assert.IsType<ObjectResult>(loginRes);
        Assert.Equal(StatusCodes.Status403Forbidden, blocked.StatusCode);
        Assert.Contains(await _authDb.LoginHistories.ToListAsync(), lh => lh.Status == "Blocked");
    }

    [Fact]
    public async Task Users_PreventsSelfDeactivation_AndModulesRolesSettingsWork()
    {
        await SeedStandardRolesAsync();
        var adminUser = new User
        {
            UserCode = "USR-001",
            Name = "Super Admin",
            Email = "super@agriman.example",
            PasswordHash = _hasher.HashPassword("Admin@123"),
            IsActive = true
        };
        _authDb.Users.Add(adminUser);
        await _authDb.SaveChangesAsync();

        var usersCtrl = new SuperAdminUsersController(_authDb, _hasher, _audit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(adminUser.Id))
        };
        var selfSuspend = await usersCtrl.UpdateUserStatus(
            adminUser.Id,
            new UpdateUserStatusRequestDto { IsActive = false },
            CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(selfSuspend);

        var rolesCtrl = new SuperAdminRolesController(_authDb, _audit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(adminUser.Id))
        };
        var togglePerm = await rolesCtrl.TogglePermission(
            "Viewer",
            new UpdateRolePermissionToggleDto { ModuleKey = "sales", Action = "create", Allowed = true },
            CancellationToken.None);
        Assert.IsType<OkObjectResult>(togglePerm);

        var modulesCtrl = new SuperAdminModulesController(_authDb, _audit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(adminUser.Id))
        };
        var toggleMod = await modulesCtrl.ToggleModule(
            "docImport",
            new TogglePlatformModuleRequestDto { Enabled = true },
            CancellationToken.None);
        Assert.IsType<OkObjectResult>(toggleMod);

        var settingsCtrl = new SuperAdminSettingsController(_authDb, _audit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(adminUser.Id))
        };
        var badChannel = await settingsCtrl.UpdateSettings(
            new PlatformSettingsDto { OtpChannel = "pigeon" },
            CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(badChannel);

        var goodSettings = await settingsCtrl.UpdateSettings(
            new PlatformSettingsDto
            {
                OtpChannel = "email",
                OtpExpiryMinutes = 10,
                SessionTimeoutHours = 12,
                DefaultLanguage = "te"
            },
            CancellationToken.None);
        Assert.IsType<OkObjectResult>(goodSettings);

        var agriCtrl = new SuperAdminAgriDataController(_farmDb, _audit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(adminUser.Id))
        };
        var addCrop = await agriCtrl.CreateItem(
            "crops",
            new SaveAgriDataItemRequestDto { Code = "CRP-99", Name = "Millet", Details = "Kharif • Quintal" },
            CancellationToken.None);
        Assert.Equal(StatusCodes.Status201Created, Assert.IsType<ObjectResult>(addCrop).StatusCode);
    }

    public void Dispose()
    {
        _authDb.Dispose();
        _farmDb.Dispose();
    }

    private sealed class NoOpAudit : IAuditService
    {
        public (int? ActorUserId, string ActorName) GetActorFromPrincipal(ClaimsPrincipal? principal) => (1, "Test Admin");
        public Task LogActionAsync(int? actorUserId, string? actorName, string action, string entityType, string? entityId, string? details, string? ipAddress)
            => Task.CompletedTask;
    }

    private sealed class NoOpEmail : IEmailService
    {
        public Task<bool> SendEmailAsync(string toEmail, string subject, string body, bool isHtml = true) => Task.FromResult(true);
        public Task<bool> SendPasswordResetOtpAsync(string toEmail, string userName, string otp) => Task.FromResult(true);
    }

    private sealed class FakeEnv : IWebHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "AgriMan.Unified.Api.Tests";
        public string WebRootPath { get; set; } = string.Empty;
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}

using System.Security.Claims;
using System.Security.Cryptography;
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

    private static string GenerateTestPassword()
    {
        const string upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
        const string lower = "abcdefghijkmnopqrstuvwxyz";
        const string digits = "23456789";
        const string symbols = "!@#$%*?";
        const string all = upper + lower + digits + symbols;

        Span<char> chars = stackalloc char[16];
        chars[0] = upper[RandomNumberGenerator.GetInt32(upper.Length)];
        chars[1] = lower[RandomNumberGenerator.GetInt32(lower.Length)];
        chars[2] = digits[RandomNumberGenerator.GetInt32(digits.Length)];
        chars[3] = symbols[RandomNumberGenerator.GetInt32(symbols.Length)];
        for (var i = 4; i < chars.Length; i++)
        {
            chars[i] = all[RandomNumberGenerator.GetInt32(all.Length)];
        }
        RandomNumberGenerator.Shuffle(chars);
        return new string(chars);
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
            Password = GenerateTestPassword(),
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
            Password = GenerateTestPassword(),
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

        var ownerPassword = GenerateTestPassword();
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
                Password = ownerPassword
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
            Password = ownerPassword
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
            PasswordHash = _hasher.HashPassword(GenerateTestPassword()),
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

    [Fact]
    public async Task ModulesManagement_ProtectionCompanyIsolationAndAuditLogsWork()
    {
        await SeedStandardRolesAsync();
        var recAudit = new RecordingAudit();

        // Seed two companies (one legacy without CompanyModules prior to backfill, one created normally)
        var legacyCompany = new AgriMan.Unified.Api.Models.SuperAdmin.TenantCompany
        {
            Code = "CMP-901",
            TenantId = "TEN-901",
            Name = "Legacy Farms",
            Type = "Organization",
            OwnerName = "Legacy Owner",
            Email = "legacy@example.com",
            Phone = "9000000001",
            Address = "Hyderabad",
            Status = "Active"
        };
        _authDb.TenantCompanies.Add(legacyCompany);
        await _authDb.SaveChangesAsync();

        // Re-run initializer to verify idempotent legacy CompanyModules backfill
        await SuperAdminDbInitializer.InitializeAsync(_authDb);

        var cmpCtrl = new SuperAdminCompaniesController(_authDb, _hasher, recAudit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(99))
        };
        var secondCompanyRes = await cmpCtrl.CreateCompany(new CreateSuperAdminCompanyRequestDto
        {
            RegistrationType = "company",
            AutoApprove = true,
            Company = new CompanyOnboardingDto
            {
                Name = "Modern Farms",
                Email = "modern@example.com",
                Phone = "9000000002",
                Address = "Warangal"
            },
            Owner = new OwnerOnboardingDto
            {
                Name = "Modern Owner",
                Email = "owner@modern.example",
                Mobile = "9000000003",
                Password = GenerateTestPassword()
            }
        }, CancellationToken.None);
        var secondCompany = Assert.IsType<CreateCompanyResultDto>(Assert.IsType<ObjectResult>(secondCompanyRes).Value);

        var modulesCtrl = new SuperAdminModulesController(_authDb, recAudit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(99))
        };

        // 1. Catalog counts reflect real DB companies (2 total companies; inventory enabled for both = 2)
        var initialOk = Assert.IsType<OkObjectResult>(await modulesCtrl.GetModules(null, CancellationToken.None));
        var initialList = Assert.IsAssignableFrom<List<SuperAdminModuleDto>>(initialOk.Value);
        Assert.Equal(9, initialList.Count);
        var invInitial = Assert.Single(initialList, m => m.Key == "inventory");
        Assert.Equal(2, invInitial.TotalCompanies);
        Assert.Equal(2, invInitial.Tenants);
        Assert.Contains("Purchases", invInitial.Submodules);
        Assert.Contains("masters", invInitial.Dependencies);

        // 2. Protected Dashboard cannot be disabled globally or for a company
        var dashGlobalDisable = await modulesCtrl.ToggleModule(
            "dashboard",
            new TogglePlatformModuleRequestDto { Enabled = false },
            CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(dashGlobalDisable);

        var dashCompanyDisable = await cmpCtrl.ToggleCompanyModule(
            secondCompany.Company.Id,
            "dashboard",
            new ToggleCompanyModuleRequestDto { IsEnabled = false },
            CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(dashCompanyDisable);

        // 3. Hard dependency validation: cannot disable inventory while sales/reports depend on it
        var blockedInvDisable = await cmpCtrl.ToggleCompanyModule(
            secondCompany.Company.Id,
            "inventory",
            new ToggleCompanyModuleRequestDto { IsEnabled = false },
            CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(blockedInvDisable);

        var blockedMastersDisable = await cmpCtrl.ToggleCompanyModule(
            secondCompany.Company.Id,
            "masters",
            new ToggleCompanyModuleRequestDto { IsEnabled = false },
            CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(blockedMastersDisable);

        // Disable dependent modules first (reports -> sales -> inventory)
        Assert.IsType<OkObjectResult>(await cmpCtrl.ToggleCompanyModule(
            secondCompany.Company.Id,
            "reports",
            new ToggleCompanyModuleRequestDto { IsEnabled = false },
            CancellationToken.None));
        Assert.IsType<OkObjectResult>(await cmpCtrl.ToggleCompanyModule(
            secondCompany.Company.Id,
            "sales",
            new ToggleCompanyModuleRequestDto { IsEnabled = false },
            CancellationToken.None));

        // 4. Company-level isolation: disable inventory ONLY for Modern Farms; Legacy Farms stays enabled
        var toggleCoRes = await cmpCtrl.ToggleCompanyModule(
            secondCompany.Company.Id,
            "inventory",
            new ToggleCompanyModuleRequestDto { IsEnabled = false },
            CancellationToken.None);
        Assert.IsType<OkObjectResult>(toggleCoRes);

        // Cannot enable sales while its required dependency (inventory) is disabled
        var blockedSalesEnable = await cmpCtrl.ToggleCompanyModule(
            secondCompany.Company.Id,
            "sales",
            new ToggleCompanyModuleRequestDto { IsEnabled = true },
            CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(blockedSalesEnable);

        var scopedOk = Assert.IsType<OkObjectResult>(await modulesCtrl.GetModules(secondCompany.Company.Id, CancellationToken.None));
        var scopedList = Assert.IsAssignableFrom<List<SuperAdminModuleDto>>(scopedOk.Value);
        var invScoped = Assert.Single(scopedList, m => m.Key == "inventory");
        Assert.Equal(1, invScoped.Tenants); // Only Legacy Farms still has effective inventory access
        Assert.False(invScoped.CompanyEnabled);
        Assert.False(invScoped.CompanyAssigned);

        // Audit entry logged with scope and status transition
        Assert.Contains(recAudit.Entries, e => e.Contains("Company Modern Farms") && e.Contains("Enabled -> Disabled"));

        // 5. Globally disabled module blocks enabling per-company until globally re-enabled
        var globalDisableInv = await modulesCtrl.ToggleModule(
            "inventory",
            new TogglePlatformModuleRequestDto { Enabled = false },
            CancellationToken.None);
        Assert.IsType<OkObjectResult>(globalDisableInv);
        Assert.Contains(recAudit.Entries, e => e.Contains("Scope: Global Platform") && e.Contains("Enabled -> Disabled"));

        var blockedCompanyEnable = await cmpCtrl.ToggleCompanyModule(
            secondCompany.Company.Id,
            "inventory",
            new ToggleCompanyModuleRequestDto { IsEnabled = true },
            CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(blockedCompanyEnable);
    }

    [Fact]
    public async Task ModuleAccessMiddleware_EnforcesGlobalAndCompanyModuleAccess()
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
                Name = "Access Test Farms",
                Email = "access@example.com",
                Phone = "9111111111",
                Address = "Guntur"
            },
            Owner = new OwnerOnboardingDto
            {
                Name = "Access Owner",
                Email = "owner@accesstest.example",
                Mobile = "9111111112",
                Password = GenerateTestPassword()
            }
        }, CancellationToken.None);
        var created = Assert.IsType<CreateCompanyResultDto>(Assert.IsType<ObjectResult>(createRes).Value);

        // Disable dependent modules (reports, sales) before disabling inventory ONLY for Access Test Farms
        Assert.IsType<OkObjectResult>(await cmpCtrl.ToggleCompanyModule(
            created.Company.Id,
            "reports",
            new ToggleCompanyModuleRequestDto { IsEnabled = false },
            CancellationToken.None));
        Assert.IsType<OkObjectResult>(await cmpCtrl.ToggleCompanyModule(
            created.Company.Id,
            "sales",
            new ToggleCompanyModuleRequestDto { IsEnabled = false },
            CancellationToken.None));
        Assert.IsType<OkObjectResult>(await cmpCtrl.ToggleCompanyModule(
            created.Company.Id,
            "inventory",
            new ToggleCompanyModuleRequestDto { IsEnabled = false },
            CancellationToken.None));

        var ownerUser = await _authDb.Users.FirstAsync(u => u.Id == created.OwnerUser.Id);
        var enabledForOwner = await SuperAdminModuleCatalog.GetEffectiveEnabledModulesAsync(_authDb, ownerUser);
        Assert.DoesNotContain("inventory", enabledForOwner);
        Assert.Contains("finance", enabledForOwner);

        var nextCalled = false;
        var middleware = new AgriMan.Unified.Api.Services.SuperAdmin.ModuleAccessMiddleware(_ =>
        {
            nextCalled = true;
            return Task.CompletedTask;
        });

        // Company-disabled route -> 403 MODULE_DISABLED_FOR_COMPANY
        var invCtx = new DefaultHttpContext
        {
            User = BuildAdminPrincipal(ownerUser.Id, "Farm Owner")
        };
        invCtx.Request.Path = "/api/v1/purchases";
        await middleware.InvokeAsync(invCtx, _authDb);
        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, invCtx.Response.StatusCode);

        // Enabled route -> passes middleware
        var finCtx = new DefaultHttpContext
        {
            User = BuildAdminPrincipal(ownerUser.Id, "Farm Owner")
        };
        finCtx.Request.Path = "/api/v1/expenses";
        await middleware.InvokeAsync(finCtx, _authDb);
        Assert.True(nextCalled);

        // SuperAdmin management route bypasses tenant module restriction even if globally disabled
        var modulesCtrl = new SuperAdminModulesController(_authDb, _audit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(99))
        };
        await modulesCtrl.ToggleModule("finance", new TogglePlatformModuleRequestDto { Enabled = false }, CancellationToken.None);

        nextCalled = false;
        var saCtx = new DefaultHttpContext
        {
            User = BuildAdminPrincipal(99, "SuperAdmin")
        };
        saCtx.Request.Path = "/api/v1/super-admin/modules";
        await middleware.InvokeAsync(saCtx, _authDb);
        Assert.True(nextCalled);

        // Globally disabled finance blocks tenant endpoint -> 403
        nextCalled = false;
        var finBlockedCtx = new DefaultHttpContext
        {
            User = BuildAdminPrincipal(ownerUser.Id, "Farm Owner")
        };
        finBlockedCtx.Request.Path = "/api/v1/expenses";
        await middleware.InvokeAsync(finBlockedCtx, _authDb);
        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, finBlockedCtx.Response.StatusCode);
    }

    [Fact]
    public async Task CompanyLifecycle_ValidationSummaryAndInactiveRestrictionWork()
    {
        await SeedStandardRolesAsync();
        await AgriMan.Unified.Api.Data.SuperAdmin.SuperAdminDbInitializer.InitializeAsync(_authDb);
        var audit = new RecordingAudit();
        var cmpCtrl = new SuperAdminCompaniesController(_authDb, _hasher, audit)
        {
            ControllerContext = BuildContext(BuildAdminPrincipal(99))
        };

        // Invalid registration type blocked
        var badType = await cmpCtrl.CreateCompany(new CreateSuperAdminCompanyRequestDto
        {
            RegistrationType = "enterprise"
        }, CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(badType);

        // Register Individual Farm Owner
        var indRes = await cmpCtrl.CreateCompany(new CreateSuperAdminCompanyRequestDto
        {
            RegistrationType = "individual",
            AutoApprove = true,
            Individual = new IndividualOnboardingDto
            {
                Name = "Ramesh Farm",
                Email = "ramesh.owner@example.com",
                Mobile = "9876501122",
                AltContact = "9876501199",
                Address = "Guntur, Andhra Pradesh, PIN: 522001"
            }
        }, CancellationToken.None);
        var indObj = Assert.IsType<ObjectResult>(indRes);
        Assert.Equal(StatusCodes.Status201Created, indObj.StatusCode);
        var indCreated = Assert.IsType<CreateCompanyResultDto>(indObj.Value);
        Assert.Equal("Individual", indCreated.Company.Type);
        Assert.Equal("Active", indCreated.Company.Status);
        Assert.Equal(indCreated.Company.Id, indCreated.OwnerUser.CompanyId);
        Assert.Equal("Farm Owner", indCreated.OwnerUser.Role);
        Assert.True(indCreated.Company.EnabledModuleCount > 0);

        // Register Company with RegistrationNumber
        var companyOwnerPassword = GenerateTestPassword();
        var cmpRes = await cmpCtrl.CreateCompany(new CreateSuperAdminCompanyRequestDto
        {
            RegistrationType = "company",
            AutoApprove = true,
            Company = new CompanyOnboardingDto
            {
                Name = "Green Valley Agro Pvt Ltd",
                RegistrationNumber = "CIN-AGR-2026-01",
                Email = "info@greenvalley.example",
                Phone = "9876503344",
                Address = "Warangal, Telangana, PIN: 506001"
            },
            Owner = new OwnerOnboardingDto
            {
                Name = "Sita Devi",
                Email = "sita@greenvalley.example",
                Mobile = "9876503355",
                AltContact = "9876503366",
                Password = companyOwnerPassword
            }
        }, CancellationToken.None);
        var cmpObj = Assert.IsType<ObjectResult>(cmpRes);
        Assert.Equal(StatusCodes.Status201Created, cmpObj.StatusCode);
        var cmpCreated = Assert.IsType<CreateCompanyResultDto>(cmpObj.Value);
        Assert.Equal(cmpCreated.Company.Id, cmpCreated.OwnerUser.CompanyId);

        // Duplicate registration number rejected with 409 Conflict
        var dupReg = await cmpCtrl.CreateCompany(new CreateSuperAdminCompanyRequestDto
        {
            RegistrationType = "company",
            AutoApprove = true,
            Company = new CompanyOnboardingDto
            {
                Name = "Duplicate Reg Co",
                RegistrationNumber = "CIN-AGR-2026-01",
                Email = "dup@greenvalley.example",
                Phone = "9876504455",
                Address = "Khammam, Telangana"
            },
            Owner = new OwnerOnboardingDto
            {
                Name = "Other Owner",
                Email = "other@greenvalley.example",
                Mobile = "9876504466",
                Password = GenerateTestPassword()
            }
        }, CancellationToken.None);
        Assert.IsType<ConflictObjectResult>(dupReg);

        // UpdateCompany blocks changing registration type after onboarding
        var badTypeUpdate = await cmpCtrl.UpdateCompany(cmpCreated.Company.Id, new UpdateSuperAdminCompanyRequestDto
        {
            Name = "Green Valley Agro Pvt Ltd",
            Type = "Individual",
            OwnerName = "Sita Devi",
            Email = "info@greenvalley.example",
            Phone = "9876503344",
            Address = "Warangal, Telangana, PIN: 506001"
        }, CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(badTypeUpdate);

        // Deactivate company -> sets Inactive and blocks owner login & middleware API access
        var deactivateRes = await cmpCtrl.UpdateCompanyStatus(
            cmpCreated.Company.Id,
            new UpdateCompanyStatusRequestDto { Status = "Inactive", Reason = "Account paused" },
            CancellationToken.None);
        Assert.IsType<OkObjectResult>(deactivateRes);

        var authCtrl = new AuthController(
            _authDb,
            _hasher,
            new TokenService(_config),
            new NoOpEmail(),
            audit,
            new FakeEnv(),
            _config,
            NullLogger<AuthController>.Instance)
        {
            ControllerContext = BuildContext(new ClaimsPrincipal(new ClaimsIdentity()))
        };

        var loginBlocked = await authCtrl.Login(new LoginRequestDto
        {
            Email = "sita@greenvalley.example",
            Password = companyOwnerPassword
        });
        var blockedResult = Assert.IsType<ObjectResult>(loginBlocked);
        Assert.Equal(StatusCodes.Status403Forbidden, blockedResult.StatusCode);

        // Summary KPI counts reflect 2 registered accounts (1 Active, 1 Inactive/Suspended, 2 Farm Owners)
        var listRes = Assert.IsType<OkObjectResult>(await cmpCtrl.GetCompanies(type: "Company", cancellationToken: CancellationToken.None));
        var paged = Assert.IsType<SuperAdminPagedResultDto<SuperAdminCompanyDto>>(listRes.Value);
        Assert.Single(paged.Items);
        Assert.NotNull(paged.Summary);
        Assert.Equal(2, paged.Summary!.TotalRegisteredAccounts);
        Assert.Equal(1, paged.Summary.ActiveAccounts);
        Assert.Equal(1, paged.Summary.InactiveOrSuspendedAccounts);
        Assert.Equal(2, paged.Summary.TotalFarmOwners);

        // Reactivate restores owner login
        Assert.IsType<OkObjectResult>(await cmpCtrl.UpdateCompanyStatus(
            cmpCreated.Company.Id,
            new UpdateCompanyStatusRequestDto { Status = "Active" },
            CancellationToken.None));
        var loginOk = Assert.IsType<OkObjectResult>(await authCtrl.Login(new LoginRequestDto
        {
            Email = "sita@greenvalley.example",
            Password = companyOwnerPassword
        }));
        var authPayload = Assert.IsType<AuthResponseDto>(loginOk.Value);
        Assert.True(authPayload.Success);
        Assert.Contains(audit.Entries, e => e.Contains("DEACTIVATE:TenantCompany") && e.Contains("Result: Success"));

        // Soft delete archives company and excludes it from active listing + updates summary counts
        var delRes = await cmpCtrl.DeleteCompany(cmpCreated.Company.Id, CancellationToken.None);
        Assert.IsType<NoContentResult>(delRes);

        var afterDeleteRes = Assert.IsType<OkObjectResult>(await cmpCtrl.GetCompanies(cancellationToken: CancellationToken.None));
        var afterDeletePaged = Assert.IsType<SuperAdminPagedResultDto<SuperAdminCompanyDto>>(afterDeleteRes.Value);
        Assert.Single(afterDeletePaged.Items);
        Assert.Equal(1, afterDeletePaged.Summary!.TotalRegisteredAccounts);
        Assert.Contains(audit.Entries, e => e.Contains("DELETE:TenantCompany"));
    }

    [Fact]
    public async Task SuperAdminLogin_RefreshToken_PersistsCompanyEndToEnd()
    {
        await SeedStandardRolesAsync();
        await AgriMan.Unified.Api.Data.SuperAdmin.SuperAdminDbInitializer.InitializeAsync(_authDb);

        var saRole = await _authDb.Roles.FirstAsync(r => r.Name == "SuperAdmin");
        var saPassword = GenerateTestPassword();
        var saUser = new User
        {
            UserCode = "USR-900",
            Name = "Platform Super Admin",
            Email = "superadmin.test@agriman.local",
            MobileNumber = "9999990001",
            PasswordHash = _hasher.HashPassword(saPassword),
            IsActive = true
        };
        _authDb.Users.Add(saUser);
        await _authDb.SaveChangesAsync();
        _authDb.UserRoles.Add(new UserRole { UserId = saUser.Id, RoleId = saRole.Id });
        await _authDb.SaveChangesAsync();

        var tokenService = new TokenService(_config);
        var authCtrl = new AuthController(
            _authDb,
            _hasher,
            tokenService,
            new NoOpEmail(),
            _audit,
            new FakeEnv(),
            _config,
            NullLogger<AuthController>.Instance)
        {
            ControllerContext = BuildContext(new ClaimsPrincipal(new ClaimsIdentity()))
        };

        var loginOk = Assert.IsType<OkObjectResult>(await authCtrl.Login(new LoginRequestDto
        {
            Identifier = "superadmin.test@agriman.local",
            Password = saPassword,
            RememberMe = false
        }));
        var loginDto = Assert.IsType<AuthResponseDto>(loginOk.Value);
        Assert.True(loginDto.Success);
        Assert.False(string.IsNullOrWhiteSpace(loginDto.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(loginDto.RefreshToken));

        var refreshOk = Assert.IsType<OkObjectResult>(await authCtrl.RefreshToken(new RefreshTokenRequestDto
        {
            RefreshToken = loginDto.RefreshToken
        }));
        var refreshedDto = Assert.IsType<AuthResponseDto>(refreshOk.Value);
        Assert.True(refreshedDto.Success);
        Assert.False(string.IsNullOrWhiteSpace(refreshedDto.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(refreshedDto.RefreshToken));
        Assert.NotEqual(loginDto.RefreshToken, refreshedDto.RefreshToken);

        // Old refresh token replay is rejected and revokes the token family
        var replayResult = Assert.IsType<UnauthorizedObjectResult>(await authCtrl.RefreshToken(new RefreshTokenRequestDto
        {
            RefreshToken = loginDto.RefreshToken
        }));
        Assert.Equal(StatusCodes.Status401Unauthorized, replayResult.StatusCode);

        // Re-login after family revocation and persist company with valid claims
        var reloginOk = Assert.IsType<OkObjectResult>(await authCtrl.Login(new LoginRequestDto
        {
            Identifier = "superadmin.test@agriman.local",
            Password = saPassword
        }));
        var reloginDto = Assert.IsType<AuthResponseDto>(reloginOk.Value);
        var refresh2Ok = Assert.IsType<OkObjectResult>(await authCtrl.RefreshToken(new RefreshTokenRequestDto
        {
            RefreshToken = reloginDto.RefreshToken
        }));
        var refresh2Dto = Assert.IsType<AuthResponseDto>(refresh2Ok.Value);

        var principal = new ClaimsPrincipal(new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, saUser.Id.ToString()),
            new Claim(ClaimTypes.Name, saUser.Name),
            new Claim(ClaimTypes.Role, "SuperAdmin")
        }, "Bearer"));

        var cmpCtrl = new SuperAdminCompaniesController(_authDb, _hasher, _audit)
        {
            ControllerContext = BuildContext(principal)
        };

        var createRes = await cmpCtrl.CreateCompany(new CreateSuperAdminCompanyRequestDto
        {
            RegistrationType = "company",
            AutoApprove = true,
            Company = new CompanyOnboardingDto
            {
                Name = "Token Refreshed Farms Pvt Ltd",
                Email = "contact@tokenrefreshed.example",
                Phone = "9876540001",
                Address = "Hyderabad, Telangana, PIN: 500001"
            },
            Owner = new OwnerOnboardingDto
            {
                Name = "Refreshed Owner",
                Email = "owner@tokenrefreshed.example",
                Mobile = "9876540002",
                Password = GenerateTestPassword()
            }
        }, CancellationToken.None);

        var createdObj = Assert.IsType<ObjectResult>(createRes);
        Assert.Equal(StatusCodes.Status201Created, createdObj.StatusCode);
        var created = Assert.IsType<CreateCompanyResultDto>(createdObj.Value);
        Assert.Equal("Token Refreshed Farms Pvt Ltd", created.Company.Name);
        Assert.Equal(created.Company.Id, created.OwnerUser.CompanyId);
        Assert.Equal("Farm Owner", created.OwnerUser.Role);
        Assert.False(string.IsNullOrWhiteSpace(refresh2Dto.AccessToken));
    }

    public void Dispose()
    {
        _authDb.Dispose();
        _farmDb.Dispose();
    }

    private sealed class RecordingAudit : IAuditService
    {
        public List<string> Entries { get; } = new();
        public (int? ActorUserId, string ActorName) GetActorFromPrincipal(ClaimsPrincipal? principal) => (99, "Super Admin");
        public Task LogActionAsync(int? actorUserId, string? actorName, string action, string entityType, string? entityId, string? details, string? ipAddress)
        {
            Entries.Add($"{action}:{entityType}:{entityId}:{details}");
            return Task.CompletedTask;
        }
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

using System.Reflection;
using System.Security.Claims;
using AgriMan.Api.Controllers;
using AgriMan.Api.Data;
using AgriMan.Api.DTOs;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Controllers;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.Models;
using Agriman.Machinery.Api.Controllers;
using Agriman.Machinery.Api.Data;
using Agriman.Machinery.Api.Models;
using FarmManagementApi.Controllers;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using SalesApi.Controllers;
using SalesApi.Data;
using SalesApi.DTOs;
using SalesApi.Models;
using SalesApi.Services;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public class FarmOwnerRbacTests : IDisposable
{
    private readonly ApplicationDbContext _authDb;
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly IPasswordHasher _hasher = new PasswordHasher();
    private readonly NoOpAudit _audit = new();
    private readonly IConfiguration _config;

    public FarmOwnerRbacTests()
    {
        var key = Guid.NewGuid().ToString("N");
        _authDb = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>().UseInMemoryDatabase($"rbac_auth_{key}").Options);
        _farmDb = new FarmDbContext(new DbContextOptionsBuilder<FarmDbContext>().UseInMemoryDatabase($"rbac_farm_{key}").Options);
        _expenseDb = new ExpenseDbContext(new DbContextOptionsBuilder<ExpenseDbContext>().UseInMemoryDatabase($"rbac_exp_{key}").Options);
        _salesDb = new SalesDbContext(new DbContextOptionsBuilder<SalesDbContext>().UseInMemoryDatabase($"rbac_sales_{key}").Options);
        _machineryDb = new MachineryDbContext(new DbContextOptionsBuilder<MachineryDbContext>().UseInMemoryDatabase($"rbac_mach_{key}").Options);

        _config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Key"] = "TEST_RBAC_SUPER_SECURE_JWT_KEY_2027_1234567890!",
                ["Jwt:Issuer"] = "AGRIMAN_TEST",
                ["Jwt:Audience"] = "AGRIMAN_TEST_UI"
            })
            .Build();
    }

    private static ClaimsPrincipal BuildPrincipal(
        int userId,
        string role,
        string? tenantId = null,
        bool isPrimaryOwner = false,
        string? allowedFarmIds = null,
        string? allowedFarmNames = null)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new(ClaimTypes.Name, $"User {userId}"),
            new(ClaimTypes.Email, $"user{userId}@agriman.test"),
            new(ClaimTypes.Role, role)
        };
        if (!string.IsNullOrWhiteSpace(tenantId))
            claims.Add(new Claim("TenantId", tenantId));
        if (isPrimaryOwner)
            claims.Add(new Claim("is_primary_owner", "true"));
        if (allowedFarmIds != null)
            claims.Add(new Claim("allowed_farm_ids", allowedFarmIds));
        if (allowedFarmNames != null)
            claims.Add(new Claim("allowed_farm_names", allowedFarmNames));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    private static T AttachUser<T>(T controller, ClaimsPrincipal principal, FinanceCallerScope? preResolvedScope = null)
        where T : ControllerBase
    {
        var ctx = new DefaultHttpContext { User = principal };
        if (preResolvedScope != null)
        {
            ctx.Items[FinanceScopeResolver.HttpContextScopeKey] = preResolvedScope;
        }
        controller.ControllerContext = new ControllerContext { HttpContext = ctx };
        return controller;
    }

    // =========================================================================
    // 1. FarmsController POST / PUT / DELETE & CROSS-MODULE ROLE ALIGNMENT
    // =========================================================================

    [Fact]
    public void FarmsController_AndAllOperationalControllers_AllowFarmOwnerAndFarmManager()
    {
        var farmsPost = typeof(FarmsController).GetMethod(nameof(FarmsController.CreateFarm))!.GetCustomAttribute<AuthorizeAttribute>();
        var farmsPut = typeof(FarmsController).GetMethod(nameof(FarmsController.UpdateFarm))!.GetCustomAttribute<AuthorizeAttribute>();
        var farmsDelete = typeof(FarmsController).GetMethod(nameof(FarmsController.DeleteFarm))!.GetCustomAttribute<AuthorizeAttribute>();

        foreach (var attr in new[] { farmsPost, farmsPut, farmsDelete })
        {
            Assert.NotNull(attr?.Roles);
            Assert.Contains("Super Admin", attr!.Roles!);
            Assert.Contains("Farm Owner", attr.Roles!);
            Assert.Contains("Farm Manager", attr.Roles!);
            Assert.Contains("Administrator", attr.Roles!);
        }

        // Verify all key operational controllers include Farm Owner & Farm Manager on write/delete endpoints
        var checks = new (Type Controller, string Method)[]
        {
            (typeof(FarmersController), nameof(FarmersController.CreateFarmer)),
            (typeof(FarmersController), nameof(FarmersController.DeleteFarmer)),
            (typeof(CropController), nameof(CropController.CreateCrop)),
            (typeof(CropController), nameof(CropController.DeleteCrop)),
            (typeof(ExpensesController), nameof(ExpensesController.Create)),
            (typeof(ExpensesController), nameof(ExpensesController.Delete)),
            (typeof(IncomeController), nameof(IncomeController.CreateIncome)),
            (typeof(IncomeController), nameof(IncomeController.DeleteIncome)),
            (typeof(SalesController), nameof(SalesController.Create)),
            (typeof(SalesController), nameof(SalesController.Delete)),
            (typeof(LoanController), nameof(LoanController.CreateLoan)),
            (typeof(PurchasesController), nameof(PurchasesController.CreatePurchase)),
            (typeof(SuppliersController), nameof(SuppliersController.CreateSupplier)),
            (typeof(BuyersController), nameof(BuyersController.Create))
        };

        foreach (var (ctrl, methodName) in checks)
        {
            var method = ctrl.GetMethod(methodName);
            Assert.NotNull(method);
            var attr = method!.GetCustomAttribute<AuthorizeAttribute>();
            Assert.NotNull(attr?.Roles);
            Assert.Contains("Farm Owner", attr!.Roles!);
            Assert.Contains("Farm Manager", attr.Roles!);
        }
    }

    // =========================================================================
    // 2. LOGIN & /auth/me RETURN ALLOWED FARM IDS & EFFECTIVE PERMISSIONS
    // =========================================================================

    [Fact]
    public async Task AuthController_LoginAndMe_ReturnAllowedFarmIds_AndApplyDenyOverride()
    {
        var pView = new Permission { Name = "agriculture.view", Module = "Agriculture" };
        var pCreate = new Permission { Name = "agriculture.create", Module = "Agriculture" };
        var pDelete = new Permission { Name = "agriculture.delete", Module = "Agriculture" };
        _authDb.Permissions.AddRange(pView, pCreate, pDelete);

        var managerRole = new Role { Name = "Farm Manager", IsActive = true, IsSystemRole = true };
        var ownerRole = new Role { Name = "Farm Owner", IsActive = true, IsSystemRole = true };
        _authDb.Roles.AddRange(managerRole, ownerRole);
        await _authDb.SaveChangesAsync();

        _authDb.RolePermissions.AddRange(
            new RolePermission { RoleId = managerRole.Id, PermissionId = pView.Id },
            new RolePermission { RoleId = managerRole.Id, PermissionId = pCreate.Id },
            new RolePermission { RoleId = managerRole.Id, PermissionId = pDelete.Id });

        var farmerA = new Farmer { FarmerCode = "F-A", FarmerName = "Owner A", Mobile = "9000000001", TenantId = "tenant-a" };
        var farmerB = new Farmer { FarmerCode = "F-B", FarmerName = "Owner B", Mobile = "9000000002", TenantId = "tenant-b" };
        _farmDb.Farmers.AddRange(farmerA, farmerB);
        await _farmDb.SaveChangesAsync();

        var farmA1 = new Farm { FarmerId = farmerA.Id, FarmName = "Alpha North", Village = "V1", Mandal = "M1", District = "D1", TenantId = "tenant-a" };
        var farmA2 = new Farm { FarmerId = farmerA.Id, FarmName = "Alpha South", Village = "V2", Mandal = "M2", District = "D2", TenantId = "tenant-a" };
        var farmB1 = new Farm { FarmerId = farmerB.Id, FarmName = "Beta East", Village = "V3", Mandal = "M3", District = "D3", TenantId = "tenant-b" };
        _farmDb.Farms.AddRange(farmA1, farmA2, farmB1);
        await _farmDb.SaveChangesAsync();

        var emp = new User
        {
            UserCode = "USR-101",
            Name = "Employee One",
            Email = "emp1@alpha.test",
            PasswordHash = _hasher.HashPassword("StrongPass@123"),
            IsActive = true,
            TenantId = "tenant-a"
        };
        var owner = new User
        {
            UserCode = "USR-100",
            Name = "Owner Alpha",
            Email = "owner@alpha.test",
            PasswordHash = _hasher.HashPassword("StrongPass@123"),
            IsActive = true,
            IsPrimaryOwner = true,
            TenantId = "tenant-a"
        };
        _authDb.Users.AddRange(emp, owner);
        await _authDb.SaveChangesAsync();

        _authDb.UserRoles.AddRange(
            new UserRole { UserId = emp.Id, RoleId = managerRole.Id },
            new UserRole { UserId = owner.Id, RoleId = ownerRole.Id });

        // Explicitly DENY agriculture.delete for emp (even though Farm Manager role grants it)
        _authDb.UserPermissions.Add(new UserPermission { UserId = emp.Id, PermissionId = pDelete.Id, Effect = EffectivePermissionResolver.EffectDeny });

        // Assign farmA1 AND deliberately inject foreign farmB1 to confirm tenant intersection blocks cross-tenant leak
        _authDb.UserFarmAssignments.AddRange(
            new UserFarmAssignment { UserId = emp.Id, FarmId = farmA1.Id, TenantId = "tenant-a" },
            new UserFarmAssignment { UserId = emp.Id, FarmId = farmB1.Id, TenantId = "tenant-b" });
        await _authDb.SaveChangesAsync();

        var tokenService = new TokenService(_config);
        var authCtrl = new AuthController(
            _authDb, _hasher, tokenService, new FakeEmail(), _audit, new FakeEnv(), _config,
            NullLogger<AuthController>.Instance, farmDb: _farmDb);
        authCtrl.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() };

        var loginResult = await authCtrl.Login(new LoginRequestDto { Email = "emp1@alpha.test", Password = "StrongPass@123" });
        var loginOk = Assert.IsType<OkObjectResult>(loginResult);
        var loginPayload = Assert.IsType<AuthResponseDto>(loginOk.Value);

        // Employee only receives farmA1 (never farmA2 or cross-tenant farmB1)
        Assert.Equal(new[] { farmA1.Id }, loginPayload.User!.AllowedFarmIds);
        // Inherited agriculture.view and agriculture.create remain; agriculture.delete is explicitly denied
        Assert.Contains("agriculture.view", loginPayload.User.Permissions);
        Assert.Contains("agriculture.create", loginPayload.User.Permissions);
        Assert.DoesNotContain("agriculture.delete", loginPayload.User.Permissions);
        Assert.Contains("agriculture.delete", loginPayload.User.DeniedPermissions);

        // Verify /auth/me returns same AllowedFarmIds and effective permissions
        authCtrl.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = BuildPrincipal(emp.Id, "Farm Manager", "tenant-a") }
        };
        var meResult = await authCtrl.GetCurrentUser();
        var meOk = Assert.IsType<OkObjectResult>(meResult);
        var mePayload = Assert.IsType<AuthResponseDto>(meOk.Value);
        Assert.Equal(new[] { farmA1.Id }, mePayload.User!.AllowedFarmIds);
        Assert.DoesNotContain("agriculture.delete", mePayload.User.Permissions);

        // Verify Farm Owner sees ALL farms in tenant-a (and NOT tenant-b)
        authCtrl.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = BuildPrincipal(owner.Id, "Farm Owner", "tenant-a", isPrimaryOwner: true) }
        };
        var ownerMe = Assert.IsType<AuthResponseDto>(Assert.IsType<OkObjectResult>(await authCtrl.GetCurrentUser()).Value);
        Assert.Equal(new[] { farmA1.Id, farmA2.Id }.OrderBy(x => x), ownerMe.User!.AllowedFarmIds.OrderBy(x => x));
        Assert.DoesNotContain(farmB1.Id, ownerMe.User.AllowedFarmIds);
    }

    // =========================================================================
    // 3. EMPLOYEE FARM ASSIGNMENT APIS & CROSS-TENANT PROTECTION
    // =========================================================================

    [Fact]
    public async Task UsersController_FarmAssignmentApis_SupportCrudAndBlockCrossTenant()
    {
        var farmerA = new Farmer { FarmerCode = "FA1", FarmerName = "A", Mobile = "9111111111", TenantId = "tenant-a" };
        var farmerB = new Farmer { FarmerCode = "FB1", FarmerName = "B", Mobile = "9222222222", TenantId = "tenant-b" };
        _farmDb.Farmers.AddRange(farmerA, farmerB);
        await _farmDb.SaveChangesAsync();

        var farmA1 = new Farm { FarmerId = farmerA.Id, FarmName = "Farm A1", Village = "V1", Mandal = "M1", District = "D1", TenantId = "tenant-a" };
        var farmA2 = new Farm { FarmerId = farmerA.Id, FarmName = "Farm A2", Village = "V2", Mandal = "M2", District = "D2", TenantId = "tenant-a" };
        var farmB1 = new Farm { FarmerId = farmerB.Id, FarmName = "Farm B1", Village = "V3", Mandal = "M3", District = "D3", TenantId = "tenant-b" };
        _farmDb.Farms.AddRange(farmA1, farmA2, farmB1);
        await _farmDb.SaveChangesAsync();

        var empA = new User { UserCode = "USR-201", Name = "Emp A", Email = "empa@a.test", PasswordHash = "hash", IsActive = true, TenantId = "tenant-a" };
        var empB = new User { UserCode = "USR-202", Name = "Emp B", Email = "empb@b.test", PasswordHash = "hash", IsActive = true, TenantId = "tenant-b" };
        _authDb.Users.AddRange(empA, empB);
        await _authDb.SaveChangesAsync();

        var ownerA = BuildPrincipal(10, "Farm Owner", "tenant-a", isPrimaryOwner: true);
        var ctrl = AttachUser(new UsersController(_authDb, _hasher, _audit, NullLogger<UsersController>.Instance, _farmDb), ownerA);

        // Assign Farm A1
        var putRes = await ctrl.AssignUserFarms(empA.Id, new AssignUserFarmsDto { FarmIds = new List<int> { farmA1.Id } });
        var putDto = Assert.IsType<UserFarmAssignmentsResponseDto>(Assert.IsType<OkObjectResult>(putRes).Value);
        Assert.Equal(new[] { farmA1.Id }, putDto.AllowedFarmIds);

        // Add Farm A2 incrementally
        var addRes = await ctrl.AddUserFarm(empA.Id, farmA2.Id);
        var addDto = Assert.IsType<UserFarmAssignmentsResponseDto>(Assert.IsType<OkObjectResult>(addRes).Value);
        Assert.Equal(2, addDto.AllowedFarmIds.Count);

        // Remove Farm A1
        var delRes = await ctrl.RemoveUserFarm(empA.Id, farmA1.Id);
        var delDto = Assert.IsType<UserFarmAssignmentsResponseDto>(Assert.IsType<OkObjectResult>(delRes).Value);
        Assert.Equal(new[] { farmA2.Id }, delDto.AllowedFarmIds);

        // Cross-tenant farm assignment MUST be rejected
        var crossFarm = await ctrl.AssignUserFarms(empA.Id, new AssignUserFarmsDto { FarmIds = new List<int> { farmB1.Id } });
        Assert.IsType<BadRequestObjectResult>(crossFarm);

        // Cross-tenant user access MUST return 404 (IDOR protection)
        Assert.IsType<NotFoundObjectResult>(await ctrl.GetUserFarms(empB.Id));
        Assert.IsType<NotFoundObjectResult>(await ctrl.GetUserPermissions(empB.Id));
    }

    // =========================================================================
    // 4. EXPLICIT DENY OVERRIDE IN AUTHORIZATION HANDLER
    // =========================================================================

    [Fact]
    public async Task SettingsAuthorizationHandler_EnforcesExplicitDenyOverInheritedRolePermission()
    {
        var pView = new Permission { Name = "Users.View", Module = "Settings" };
        var pEdit = new Permission { Name = "Users.Edit", Module = "Settings" };
        _authDb.Permissions.AddRange(pView, pEdit);

        var role = new Role { Name = "Farm Owner", IsActive = true, IsSystemRole = true };
        _authDb.Roles.Add(role);
        await _authDb.SaveChangesAsync();

        _authDb.RolePermissions.AddRange(
            new RolePermission { RoleId = role.Id, PermissionId = pView.Id },
            new RolePermission { RoleId = role.Id, PermissionId = pEdit.Id });

        var user = new User { UserCode = "USR-301", Name = "Denied Owner", Email = "denied@test.local", PasswordHash = "hash", IsActive = true, TenantId = "tenant-a" };
        _authDb.Users.Add(user);
        await _authDb.SaveChangesAsync();

        _authDb.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = role.Id });
        _authDb.UserPermissions.Add(new UserPermission { UserId = user.Id, PermissionId = pEdit.Id, Effect = EffectivePermissionResolver.EffectDeny });
        await _authDb.SaveChangesAsync();

        var services = new ServiceCollection();
        services.AddSingleton(_authDb);
        var provider = services.BuildServiceProvider();
        var handler = new SettingsAuthorizationHandler(provider.GetRequiredService<IServiceScopeFactory>());

        var principal = BuildPrincipal(user.Id, "Farm Owner", "tenant-a");

        // Users.View still succeeds
        var viewReq = new SettingsPermissionRequirement("Users.View");
        var viewCtx = new AuthorizationHandlerContext(new[] { viewReq }, principal, null);
        await handler.HandleAsync(viewCtx);
        Assert.True(viewCtx.HasSucceeded);

        // Users.Edit MUST FAIL due to explicit Deny override
        var editReq = new SettingsPermissionRequirement("Users.Edit");
        var editCtx = new AuthorizationHandlerContext(new[] { editReq }, principal, null);
        await handler.HandleAsync(editCtx);
        Assert.False(editCtx.HasSucceeded);
    }

    // =========================================================================
    // 5. ACCOUNT-SPECIFIC ROLE MANAGEMENT (GLOBAL ROLES PROTECTED)
    // =========================================================================

    [Fact]
    public async Task RolesController_IsolatesTenantRoles_BlocksGlobalRoleMutation_AndSupportsClone()
    {
        var pView = new Permission { Name = "agriculture.view", Module = "Agriculture" };
        var pEdit = new Permission { Name = "agriculture.edit", Module = "Agriculture" };
        _authDb.Permissions.AddRange(pView, pEdit);

        var sysRole = new Role { Name = "Manager", Description = "System template", IsActive = true, IsSystemRole = true, TenantId = null };
        _authDb.Roles.Add(sysRole);
        await _authDb.SaveChangesAsync();
        _authDb.RolePermissions.Add(new RolePermission { RoleId = sysRole.Id, PermissionId = pView.Id });
        await _authDb.SaveChangesAsync();

        var ownerA = BuildPrincipal(1, "Farm Owner", "tenant-a", isPrimaryOwner: true);
        var ownerB = BuildPrincipal(2, "Farm Owner", "tenant-b", isPrimaryOwner: true);
        var ctrlA = AttachUser(new RolesController(_authDb, _audit), ownerA);
        var ctrlB = AttachUser(new RolesController(_authDb, _audit), ownerB);

        // Tenant A CANNOT mutate global system role directly
        var mutateSys = await ctrlA.UpdateRole(sysRole.Id, new UpdateRoleDto { Name = "Hacked" });
        var forbidSys = Assert.IsType<ObjectResult>(mutateSys);
        Assert.Equal(StatusCodes.Status403Forbidden, forbidSys.StatusCode);

        // Tenant A CANNOT mutate global system role permissions directly
        var mutateSysPerms = await ctrlA.AssignRolePermissions(sysRole.Id, new AssignRolePermissionsDto { Permissions = new List<string> { "agriculture.edit" } });
        Assert.Equal(StatusCodes.Status403Forbidden, Assert.IsType<ObjectResult>(mutateSysPerms).StatusCode);

        // Tenant A clones system role into its own account-specific role
        var cloneRes = await ctrlA.CloneRole(sysRole.Id, new CreateRoleDto { Name = "Alpha Field Lead" });
        var cloneCreated = Assert.IsType<CreatedAtActionResult>(cloneRes);
        var clonedDto = Assert.IsType<RoleResponseDto>(cloneCreated.Value);
        Assert.Equal("tenant-a", clonedDto.TenantId);
        Assert.False(clonedDto.IsSystemRole);
        Assert.True(clonedDto.IsEditable);

        // Tenant A CAN edit its own custom role
        var editOwn = await ctrlA.UpdateRole(clonedDto.Id, new UpdateRoleDto { Permissions = new List<string> { "agriculture.view", "agriculture.edit" } });
        Assert.IsType<OkObjectResult>(editOwn);

        // Tenant B CANNOT see or edit Tenant A's custom role
        Assert.IsType<NotFoundObjectResult>(await ctrlB.GetRoleById(clonedDto.Id));
        var crossEdit = await ctrlB.UpdateRole(clonedDto.Id, new UpdateRoleDto { Name = "Tampered" });
        Assert.Equal(StatusCodes.Status403Forbidden, Assert.IsType<ObjectResult>(crossEdit).StatusCode);

        // Global system role remains completely intact
        var refreshedSys = await _authDb.Roles.Include(r => r.RolePermissions).FirstAsync(r => r.Id == sysRole.Id);
        Assert.Equal("Manager", refreshedSys.Name);
        Assert.Single(refreshedSys.RolePermissions);
    }

    // =========================================================================
    // 6. SERVER-SIDE FARM-WISE DATA FILTERING ACROSS MODULES
    // =========================================================================

    [Fact]
    public async Task ServerSideFarmFiltering_IsolatesFarmAFromFarmBAcrossModules()
    {
        var farmerA = new Farmer { FarmerCode = "FA", FarmerName = "Alpha Farmer", Mobile = "9800000001", TenantId = "tenant-a", OwnerUserId = 1 };
        _farmDb.Farmers.Add(farmerA);
        await _farmDb.SaveChangesAsync();

        var farmA = new Farm { FarmerId = farmerA.Id, FarmName = "Farm Alpha", Village = "V1", Mandal = "M1", District = "D1", TenantId = "tenant-a", OwnerUserId = 1 };
        var farmB = new Farm { FarmerId = farmerA.Id, FarmName = "Farm Beta", Village = "V2", Mandal = "M2", District = "D2", TenantId = "tenant-a", OwnerUserId = 1 };
        _farmDb.Farms.AddRange(farmA, farmB);
        await _farmDb.SaveChangesAsync();

        _farmDb.FarmLandDetails.AddRange(
            new FarmLandDetail { FarmId = farmA.Id, SurveyNumber = "SY-1", LandArea = 5 },
            new FarmLandDetail { FarmId = farmB.Id, SurveyNumber = "SY-2", LandArea = 8 });

        _farmDb.CropActivities.AddRange(
            new CropActivity { FarmId = farmA.Id, Farm = "Farm Alpha", Crop = "Paddy", ActivityType = "Sowing", TenantId = "tenant-a", OwnerUserId = 1 },
            new CropActivity { FarmId = farmB.Id, Farm = "Farm Beta", Crop = "Cotton", ActivityType = "Sowing", TenantId = "tenant-a", OwnerUserId = 1 });
        await _farmDb.SaveChangesAsync();

        _expenseDb.ExpenseTransactions.AddRange(
            new ExpenseTransaction { ExpenseNo = "EXP-1", ExpenseDate = DateTime.UtcNow.Date, Farmer = "Alpha Farmer", Farm = "Farm Alpha", Crop = "Paddy", ExpenseCategory = "Seeds", Supplier = "S1", Description = "Seeds", Amount = 1000, TenantId = "tenant-a", OwnerUserId = 1 },
            new ExpenseTransaction { ExpenseNo = "EXP-2", ExpenseDate = DateTime.UtcNow.Date, Farmer = "Alpha Farmer", Farm = "Farm Beta", Crop = "Cotton", ExpenseCategory = "Seeds", Supplier = "S1", Description = "Seeds", Amount = 2000, TenantId = "tenant-a", OwnerUserId = 1 });
        await _expenseDb.SaveChangesAsync();

        _salesDb.Sales.AddRange(
            new Sale { SalesNo = "SAL-1", SalesDate = DateTime.UtcNow.Date, Buyer = "B1", Farm = "Farm Alpha", Crop = "Paddy", Quantity = 10, Rate = 100, GrossAmount = 1000, NetAmount = 1000, TenantId = "tenant-a", OwnerUserId = 1 },
            new Sale { SalesNo = "SAL-2", SalesDate = DateTime.UtcNow.Date, Buyer = "B1", Farm = "Farm Beta", Crop = "Cotton", Quantity = 10, Rate = 200, GrossAmount = 2000, NetAmount = 2000, TenantId = "tenant-a", OwnerUserId = 1 });
        await _salesDb.SaveChangesAsync();

        _machineryDb.MachineryExpenses.AddRange(
            new MachineryExpense { FarmId = farmA.Id, ExpenseType = "Fuel", Amount = 500, Date = DateTime.UtcNow.Date, TenantId = "tenant-a", OwnerUserId = 1 },
            new MachineryExpense { FarmId = farmB.Id, ExpenseType = "Fuel", Amount = 900, Date = DateTime.UtcNow.Date, TenantId = "tenant-a", OwnerUserId = 1 });
        await _machineryDb.SaveChangesAsync();

        // Employee restricted strictly to Farm Alpha only
        var empPrincipal = BuildPrincipal(
            userId: 50,
            role: "Farm Manager",
            tenantId: "tenant-a",
            allowedFarmIds: farmA.Id.ToString(),
            allowedFarmNames: "Farm Alpha");

        var farmsCtrl = AttachUser(new FarmsController(_farmDb, NullLogger<FarmsController>.Instance), empPrincipal);
        var farmsList = Assert.IsAssignableFrom<IEnumerable<FarmListItemDto>>(Assert.IsType<OkObjectResult>((await farmsCtrl.GetFarms()).Result).Value).ToList();
        Assert.Single(farmsList);
        Assert.Equal(farmA.Id, farmsList[0].Id);
        // Accessing Farm Beta directly returns 404
        Assert.IsType<NotFoundObjectResult>((await farmsCtrl.GetFarmById(farmB.Id)).Result);

        // LandDetails filtered to Farm Alpha
        var landCtrl = AttachUser(new FarmLandDetailsController(_farmDb), empPrincipal);
        var lands = Assert.IsAssignableFrom<IEnumerable<LandDetailDto>>(Assert.IsType<OkObjectResult>((await landCtrl.GetAllLandDetails()).Result).Value).ToList();
        Assert.Single(lands);
        Assert.Equal(farmA.Id, lands[0].FarmId);

        // CropActivities filtered to Farm Alpha
        var actCtrl = AttachUser(new CropActivitiesController(_farmDb), empPrincipal);
        var acts = Assert.IsAssignableFrom<IEnumerable<CropActivity>>((await actCtrl.GetActivities(null, null, null, null, null, null)).Value).ToList();
        Assert.Single(acts);
        Assert.Equal("Farm Alpha", acts[0].Farm);

        // Sales filtered to Farm Alpha
        var httpCtx = new DefaultHttpContext { User = empPrincipal };
        var salesSvc = new SalesService(_salesDb, NullLogger<SalesService>.Instance, new HttpContextAccessor { HttpContext = httpCtx });
        var sales = await salesSvc.GetSalesAsync(new SaleQueryParameters());
        Assert.Single(sales.Items);
        Assert.Equal("Farm Alpha", sales.Items.First().Farm);

        // MachineryExpenses filtered to Farm Alpha
        var machExpCtrl = AttachUser(new MachineryExpensesController(_machineryDb), empPrincipal);
        var machExpRes = Assert.IsType<OkObjectResult>((await machExpCtrl.GetAll(null, null, null, null, null, null, null, null, CancellationToken.None)).Result);
        var machExpList = Assert.IsType<Agriman.Machinery.Api.DTOs.MachineryExpenseListResponse>(machExpRes.Value);
        Assert.Single(machExpList.Items);
        Assert.Equal(farmA.Id, machExpList.Items[0].FarmId);

        // Unassigned employee fails closed (0 farms)
        var unassignedPrincipal = BuildPrincipal(userId: 99, role: "Farm Manager", tenantId: "tenant-a", allowedFarmIds: "");
        var unassignedFarmsCtrl = AttachUser(new FarmsController(_farmDb, NullLogger<FarmsController>.Instance), unassignedPrincipal);
        var unassignedList = Assert.IsAssignableFrom<IEnumerable<FarmListItemDto>>(Assert.IsType<OkObjectResult>((await unassignedFarmsCtrl.GetFarms()).Result).Value).ToList();
        Assert.Empty(unassignedList);
    }

    public void Dispose()
    {
        _authDb.Dispose();
        _farmDb.Dispose();
        _expenseDb.Dispose();
        _salesDb.Dispose();
        _machineryDb.Dispose();
    }

    private sealed class NoOpAudit : IAuditService
    {
        public Task LogActionAsync(int? actorUserId, string? actorName, string action, string entityType, string? entityId = null, string? details = null, string? ipAddress = null)
            => Task.CompletedTask;
        public (int? ActorUserId, string ActorName) GetActorFromPrincipal(ClaimsPrincipal? principal)
            => (1, "Test");
    }

    private sealed class FakeEmail : IEmailService
    {
        public Task<bool> SendEmailAsync(string toEmail, string subject, string htmlBody, bool isHtml = true) => Task.FromResult(true);
        public Task<bool> SendPasswordResetOtpAsync(string toEmail, string userName, string otpCode) => Task.FromResult(true);
        public Task<bool> SendWelcomeEmailAsync(string toEmail, string userName, string roleName) => Task.FromResult(true);
        public Task<bool> SendPasswordChangedNotificationAsync(string toEmail, string userName) => Task.FromResult(true);
    }

    private sealed class FakeEnv : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "AgriMan.Tests";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = Path.GetTempPath();
        public string EnvironmentName { get; set; } = "Development";
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}

using FarmManagementApi.Controllers;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public sealed class RentalLandAllocationTests
{
    [Fact]
    public async Task Create_RejectsRentalAreaThatExceedsFarmerLand()
    {
        await using var context = CreateContext();
        context.Farmers.Add(CreateFarmer(totalLand: 100m));
        context.RentalLands.Add(new RentalLandRecord
        {
            FarmerId = 1,
            TenantName = "Existing tenant",
            LandArea = 80m,
            AreaUnit = "Acres",
            Status = "Inactive"
        });
        await context.SaveChangesAsync();

        var controller = CreateController(context);
        var result = await controller.Create(new RentalLandRecord
        {
            FarmerId = 1,
            TenantName = "New tenant",
            LandArea = 21m,
            AreaUnit = "Acres"
        });

        Assert.IsType<BadRequestObjectResult>(result.Result);
        Assert.Equal(1, await context.RentalLands.CountAsync());
    }

    [Fact]
    public async Task Update_ExcludesCurrentRecordAndConvertsAreaUnits()
    {
        await using var context = CreateContext();
        context.Farmers.Add(CreateFarmer(totalLand: 100m));
        context.RentalLands.AddRange(
            new RentalLandRecord
            {
                Id = 1,
                FarmerId = 1,
                TenantName = "Current tenant",
                LandArea = 5m,
                AreaUnit = "Hectares"
            },
            new RentalLandRecord
            {
                Id = 2,
                FarmerId = 1,
                TenantName = "Other tenant",
                LandArea = 90m,
                AreaUnit = "Acres"
            });
        await context.SaveChangesAsync();

        var controller = CreateController(context);
        var result = await controller.Update(1, new RentalLandRecord
        {
            FarmerId = 1,
            TenantName = "Current tenant",
            LandArea = 4m,
            AreaUnit = "Hectares"
        });

        Assert.IsType<OkObjectResult>(result.Result);
        Assert.Equal(4m, (await context.RentalLands.FindAsync(1))!.LandArea);
    }

    private static FarmDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<FarmDbContext>()
            .UseInMemoryDatabase($"RentalAllocation_{Guid.NewGuid():N}")
            .Options;
        return new FarmDbContext(options);
    }

    private static Farmer CreateFarmer(decimal totalLand) => new()
    {
        Id = 1,
        FarmerCode = "F-1",
        FarmerName = "Test Farmer",
        Mobile = "1234567890",
        TotalLand = totalLand
    };

    private static RentalLandsController CreateController(FarmDbContext context) =>
        new(context, new TestWebHostEnvironment());

    private sealed class TestWebHostEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "Tests";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = string.Empty;
        public string EnvironmentName { get; set; } = "Testing";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}

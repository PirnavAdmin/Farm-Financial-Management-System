using System.IO.Compression;
using System.Reflection;
using System.Text;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.Models;
using AgriMan.Unified.Api.Controllers.Crops;
using AgriMan.Unified.Api.DTOs.Crops;
using AgriMan.Unified.Api.Services.Crops;
using Agriman.Machinery.Api.Data;
using Agriman.Machinery.Api.Models;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using SalesApi.Data;
using SalesApi.Models;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public class CropProfitabilityServiceTests : IDisposable
{
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly CropProfitabilityService _service;

    public CropProfitabilityServiceTests()
    {
        var dbKey = Guid.NewGuid().ToString("N");

        _farmDb = new FarmDbContext(
            new DbContextOptionsBuilder<FarmDbContext>()
                .UseInMemoryDatabase($"farm_{dbKey}")
                .Options);

        _expenseDb = new ExpenseDbContext(
            new DbContextOptionsBuilder<ExpenseDbContext>()
                .UseInMemoryDatabase($"expense_{dbKey}")
                .Options);

        _salesDb = new SalesDbContext(
            new DbContextOptionsBuilder<SalesDbContext>()
                .UseInMemoryDatabase($"sales_{dbKey}")
                .Options);

        _machineryDb = new MachineryDbContext(
            new DbContextOptionsBuilder<MachineryDbContext>()
                .UseInMemoryDatabase($"machinery_{dbKey}")
                .Options);

        _service = new CropProfitabilityService(_farmDb, _expenseDb, _salesDb, _machineryDb);
        SeedTestData();
    }

    private void SeedTestData()
    {
        // Farmers
        var farmer1 = new Farmer { Id = 1, FarmerCode = "FRM-001", FarmerName = "Shyam Reddy", Mobile = "9876543210", Status = "Active" };
        var farmer2 = new Farmer { Id = 2, FarmerCode = "FRM-002", FarmerName = "Ramesh Kumar", Mobile = "9876543211", Status = "Active" };
        _farmDb.Farmers.AddRange(farmer1, farmer2);

        // Farms
        var farm1 = new Farm { Id = 1, FarmerId = 1, FarmName = "Green Valley Farm", Village = "Guntur", State = "Andhra Pradesh" };
        var farm2 = new Farm { Id = 2, FarmerId = 2, FarmName = "Riverbank Farm", Village = "Khammam", State = "Telangana" };
        _farmDb.Farms.AddRange(farm1, farm2);

        // Crops
        var cotton = new Crop { Id = 1, CropCode = "CRP-001", CropName = "Cotton", CropType = "Cash Crop", DefaultUnit = "kg", Status = "Active" };
        var paddy = new Crop { Id = 2, CropCode = "CRP-002", CropName = "Paddy", CropType = "Cereal", DefaultUnit = "kg", Status = "Active" };
        _farmDb.Crops.AddRange(cotton, paddy);

        // Crop Seasons
        _farmDb.CropSeasons.AddRange(
            new CropSeason
            {
                Id = 1,
                FarmId = 1,
                CropId = 1,
                SeasonName = "Kharif 2026",
                SowingDate = new DateTime(2026, 6, 10),
                ExpectedHarvestDate = new DateTime(2026, 11, 20),
                AreaAcres = 10m,
                Status = "Active"
            },
            new CropSeason
            {
                Id = 2,
                FarmId = 2,
                CropId = 2,
                SeasonName = "Kharif 2026",
                SowingDate = new DateTime(2026, 6, 15),
                ExpectedHarvestDate = new DateTime(2026, 11, 15),
                AreaAcres = 5m,
                Status = "Active"
            }
        );

        // Sales: Cotton 10,000 kg @ 85 = ₹8,50,000; Paddy 5,000 kg @ 24 = ₹1,20,000
        _salesDb.Sales.AddRange(
            new Sale
            {
                Id = 1,
                SalesNo = "SAL-2026-001",
                SalesDate = new DateTime(2026, 11, 25),
                Buyer = "Sri Balaji Cotton Mill",
                Farm = "Green Valley Farm",
                Crop = "Cotton",
                Quantity = 10000m,
                Unit = "kg",
                Rate = 85m,
                GrossAmount = 850000m,
                NetAmount = 850000m,
                PaymentStatus = "Paid"
            },
            new Sale
            {
                Id = 2,
                SalesNo = "SAL-2026-002",
                SalesDate = new DateTime(2026, 11, 18),
                Buyer = "Guntur Rice Traders",
                Farm = "Riverbank Farm",
                Crop = "Paddy",
                Quantity = 5000m,
                Unit = "kg",
                Rate = 24m,
                GrossAmount = 120000m,
                NetAmount = 120000m,
                PaymentStatus = "Paid"
            }
        );

        // Expenses for Cotton matching benchmark totals when combined with MachineryExpenses:
        // Seeds 25k, Fertilizer 45k, Pesticides 38k, Labour 85k, Transport 18k (ExpenseDb)
        // Diesel 25k, Machinery 20k (MachineryDb — tests Module 13 integration!)
        _expenseDb.ExpenseTransactions.AddRange(
            new ExpenseTransaction { Id = 1, ExpenseNo = "EXP-001", ExpenseDate = new DateTime(2026, 6, 12), Farmer = "Shyam Reddy", Farm = "Green Valley Farm", Crop = "Cotton", ExpenseCategory = "Seeds", Supplier = "Seed Co", Description = "BT Cotton Seeds", Amount = 25000m, Status = "Paid" },
            new ExpenseTransaction { Id = 2, ExpenseNo = "EXP-002", ExpenseDate = new DateTime(2026, 7, 10), Farmer = "Shyam Reddy", Farm = "Green Valley Farm", Crop = "Cotton", ExpenseCategory = "Fertilizers", Supplier = "AgriMart", Description = "DAP & Urea", Amount = 45000m, Status = "Paid" },
            new ExpenseTransaction { Id = 3, ExpenseNo = "EXP-003", ExpenseDate = new DateTime(2026, 8, 15), Farmer = "Shyam Reddy", Farm = "Green Valley Farm", Crop = "Cotton", ExpenseCategory = "Pesticides", Supplier = "CropCare", Description = "Spraying", Amount = 38000m, Status = "Paid" },
            new ExpenseTransaction { Id = 4, ExpenseNo = "EXP-004", ExpenseDate = new DateTime(2026, 9, 20), Farmer = "Shyam Reddy", Farm = "Green Valley Farm", Crop = "Cotton", ExpenseCategory = "Labour", Supplier = "Village Team", Description = "Weeding & Picking", Amount = 85000m, Status = "Paid" },
            new ExpenseTransaction { Id = 5, ExpenseNo = "EXP-005", ExpenseDate = new DateTime(2026, 11, 24), Farmer = "Shyam Reddy", Farm = "Green Valley Farm", Crop = "Cotton", ExpenseCategory = "Transportation", Supplier = "Lorry Service", Description = "Market Haulage", Amount = 18000m, Status = "Paid" },
            new ExpenseTransaction { Id = 6, ExpenseNo = "EXP-006", ExpenseDate = new DateTime(2026, 7, 5), Farmer = "Ramesh Kumar", Farm = "Riverbank Farm", Crop = "Paddy", ExpenseCategory = "Seeds", Supplier = "Seed Co", Description = "Paddy Seeds", Amount = 15000m, Status = "Paid" },
            new ExpenseTransaction { Id = 7, ExpenseNo = "EXP-007", ExpenseDate = new DateTime(2026, 8, 12), Farmer = "Ramesh Kumar", Farm = "Riverbank Farm", Crop = "Paddy", ExpenseCategory = "Labour", Supplier = "Village Team", Description = "Transplanting", Amount = 35000m, Status = "Paid" }
        );

        // Machinery Expenses (Module 13 tagged to Cotton / Farmer 1 / Farm 1)
        _machineryDb.MachineryExpenses.AddRange(
            new MachineryExpense
            {
                Id = 1,
                MachineName = "John Deere 5310",
                ExpenseType = "Fuel",
                Date = new DateTime(2026, 7, 22),
                Amount = 25000m,
                Operator = "Suresh",
                FarmerId = 1,
                FarmId = 1,
                FarmName = "Green Valley Farm",
                CropId = 1,
                CropName = "Cotton",
                Remarks = "Diesel for ploughing"
            },
            new MachineryExpense
            {
                Id = 2,
                MachineName = "Rotavator",
                ExpenseType = "Maintenance",
                Date = new DateTime(2026, 8, 5),
                Amount = 20000m,
                Operator = "Suresh",
                FarmerId = 1,
                FarmId = 1,
                FarmName = "Green Valley Farm",
                CropId = 1,
                CropName = "Cotton",
                Remarks = "Blade servicing"
            }
        );

        // Inventory Product & StockOut (opt-in test)
        var fertCategory = new ProductCategory { Id = 1, Name = "Fertilizers", IsActive = true };
        var unitKg = new Units { Id = 1, Name = "Kilogram", ShortCode = "kg" };
        var ureaProduct = new Products { Id = 1, Code = "PRD-001", Name = "Urea 46%", CategoryId = 1, Category = fertCategory, UnitId = 1, Units = unitKg, StandardCost = 300m };
        _farmDb.ProductCategories.Add(fertCategory);
        _farmDb.Units.Add(unitKg);
        _farmDb.Products.Add(ureaProduct);
        _farmDb.InventoryTransactions.Add(new InventoryTransaction
        {
            Id = 1,
            TransactionDate = new DateTime(2026, 7, 15),
            ProductId = 1,
            TransactionType = "StockOut",
            Quantity = -10m,
            UnitPrice = 300m,
            StorageLocation = "Main Warehouse",
            ReferenceType = "FieldUsage",
            ReferenceNumber = "SOUT-2026-001",
            FarmId = 1,
            CropId = 1,
            Notes = "FarmId:1 | CropId:1 | Top dressing",
            BalanceAfterTransaction = 40m
        });

        _farmDb.SaveChanges();
        _expenseDb.SaveChanges();
        _salesDb.SaveChanges();
        _machineryDb.SaveChanges();
    }

    [Fact]
    public async Task CottonBenchmark_ComputesExactPnLAndUnitEconomics_IncludingMachineryExpenses()
    {
        var cotton = await _service.GetCropProfitabilityByNameAsync("Cotton", new CropProfitabilityQueryParameters());

        Assert.NotNull(cotton);
        Assert.Equal("Cotton", cotton!.Crop);
        Assert.Equal(10m, cotton.AreaAcres);
        Assert.Equal(850000m, cotton.TotalIncome);
        Assert.Equal(256000m, cotton.TotalExpenses);
        Assert.Equal(594000m, cotton.NetProfit);
        Assert.Equal("Profit", cotton.ProfitStatus);

        Assert.Equal(25000m, cotton.ExpensesByCategory.Seeds);
        Assert.Equal(45000m, cotton.ExpensesByCategory.Fertilizer);
        Assert.Equal(38000m, cotton.ExpensesByCategory.Pesticides);
        Assert.Equal(85000m, cotton.ExpensesByCategory.Labour);
        Assert.Equal(25000m, cotton.ExpensesByCategory.Diesel);
        Assert.Equal(20000m, cotton.ExpensesByCategory.Machinery);
        Assert.Equal(18000m, cotton.ExpensesByCategory.Transport);
        Assert.Equal(2, cotton.MachineryExpenseCount);

        Assert.Equal(25600m, cotton.Metrics.CostPerAcre);
        Assert.Equal(85000m, cotton.Metrics.IncomePerAcre);
        Assert.Equal(59400m, cotton.Metrics.ProfitPerAcre);
        Assert.Equal(25.60m, cotton.Metrics.CostPerKg);
        Assert.Equal(85m, cotton.Metrics.SellingPricePerKg);
        Assert.Equal(232.03m, cotton.Metrics.RoiPercent);
    }

    [Fact]
    public async Task FarmerFilter_IsolatesCropsForRequestedFarmer()
    {
        var farmer1Overview = await _service.GetAllCropsProfitabilityAsync(new CropProfitabilityQueryParameters
        {
            FarmerId = 1
        });

        Assert.Single(farmer1Overview.Crops);
        Assert.Equal("Cotton", farmer1Overview.Crops[0].Crop);
        Assert.Equal(594000m, farmer1Overview.Summary.TotalNetProfit);

        var farmer2Overview = await _service.GetAllCropsProfitabilityAsync(new CropProfitabilityQueryParameters
        {
            Farmer = "Ramesh"
        });

        Assert.Single(farmer2Overview.Crops);
        Assert.Equal("Paddy", farmer2Overview.Crops[0].Crop);
        Assert.Equal(120000m, farmer2Overview.Crops[0].TotalIncome);
        Assert.Equal(50000m, farmer2Overview.Crops[0].TotalExpenses);
        Assert.Equal(70000m, farmer2Overview.Crops[0].NetProfit);
    }

    [Fact]
    public async Task IncludeInventoryStockOut_AddsFieldUsageCostOnlyWhenEnabled()
    {
        var withoutStockOut = await _service.GetCropProfitabilityByIdAsync(1, new CropProfitabilityQueryParameters
        {
            IncludeInventoryStockOut = false
        });
        Assert.NotNull(withoutStockOut);
        Assert.Equal(45000m, withoutStockOut!.ExpensesByCategory.Fertilizer);
        Assert.Equal(0, withoutStockOut.InventoryStockOutCount);

        var withStockOut = await _service.GetCropProfitabilityByIdAsync(1, new CropProfitabilityQueryParameters
        {
            IncludeInventoryStockOut = true
        });
        Assert.NotNull(withStockOut);
        Assert.Equal(48000m, withStockOut!.ExpensesByCategory.Fertilizer); // 45,000 + (10 * 300)
        Assert.Equal(259000m, withStockOut.TotalExpenses);
        Assert.Equal(1, withStockOut.InventoryStockOutCount);
    }

    [Fact]
    public async Task IncludeMachineryExpenses_False_ExcludesMachineryModuleCosts()
    {
        var withoutMachinery = await _service.GetCropProfitabilityByNameAsync("Cotton", new CropProfitabilityQueryParameters
        {
            IncludeMachineryExpenses = false
        });

        Assert.NotNull(withoutMachinery);
        Assert.Equal(0m, withoutMachinery!.ExpensesByCategory.Diesel);
        Assert.Equal(0m, withoutMachinery.ExpensesByCategory.Machinery);
        Assert.Equal(211000m, withoutMachinery.TotalExpenses);
        Assert.Equal(0, withoutMachinery.MachineryExpenseCount);
    }

    [Fact]
    public async Task DrillDownTransactions_ReturnsItemizedRecordsAndSupportsTypeAndCategoryFilters()
    {
        var allTx = await _service.GetCropTransactionsByNameAsync("Cotton", new CropProfitabilityQueryParameters
        {
            IncludeInventoryStockOut = true
        });

        Assert.NotNull(allTx);
        Assert.Equal(9, allTx!.TotalCount); // 1 Sale + 5 Expenses + 2 Machinery + 1 StockOut
        Assert.Equal(850000m, allTx.TotalIncome);
        Assert.Equal(259000m, allTx.TotalExpenses);

        var dieselOnly = await _service.GetCropTransactionsByIdAsync(1, new CropProfitabilityQueryParameters(), transactionType: "Expense", category: "Diesel");
        Assert.NotNull(dieselOnly);
        Assert.Single(dieselOnly!.Transactions);
        Assert.Equal("Machinery", dieselOnly.Transactions[0].Source);
        Assert.Equal(25000m, dieselOnly.Transactions[0].Amount);
    }

    [Fact]
    public async Task ExportExcelAsync_GeneratesValidMultiSheetXlsxWorkbook()
    {
        var bytes = await _service.ExportExcelAsync(new CropProfitabilityQueryParameters());
        Assert.NotEmpty(bytes);
        Assert.Equal((byte)'P', bytes[0]);
        Assert.Equal((byte)'K', bytes[1]);

        using var ms = new MemoryStream(bytes);
        using var zip = new ZipArchive(ms, ZipArchiveMode.Read);
        Assert.NotNull(zip.GetEntry("xl/workbook.xml"));
        Assert.NotNull(zip.GetEntry("xl/worksheets/sheet1.xml"));
        Assert.NotNull(zip.GetEntry("xl/worksheets/sheet2.xml"));

        using var reader = new StreamReader(zip.GetEntry("xl/worksheets/sheet2.xml")!.Open());
        var sheet2Xml = await reader.ReadToEndAsync();
        Assert.Contains("Cotton", sheet2Xml);
        Assert.Contains("594000", sheet2Xml);
        Assert.Contains("PORTFOLIO TOTAL", sheet2Xml);
    }

    [Fact]
    public async Task ExportPdfAsync_GeneratesValidPdfDocumentWithCropData()
    {
        var bytes = await _service.ExportPdfAsync(new CropProfitabilityQueryParameters());
        Assert.NotEmpty(bytes);
        var ascii = Encoding.ASCII.GetString(bytes);
        Assert.StartsWith("%PDF-1.4", ascii);
        Assert.Contains("xref", ascii);
        Assert.Contains("%%EOF", ascii);
        Assert.Contains("Cotton", ascii);
        Assert.Contains("AGRIMAN", ascii);
    }

    [Fact]
    public void CropProfitabilityController_EnforcesAuthorizeAttribute()
    {
        var authAttr = typeof(CropProfitabilityController).GetCustomAttribute<AuthorizeAttribute>();
        Assert.NotNull(authAttr);
    }

    [Fact]
    public void CalculateScenario_HandlesLossAndZeroAreaSafely()
    {
        var result = _service.CalculateScenario(new CropProfitabilityCalculationRequest
        {
            Crop = "Chilli",
            AreaAcres = 0m,
            QuantityKg = 0m,
            CropSales = 100000m,
            Seeds = 50000m,
            Labour = 75000m
        });

        Assert.Equal(-25000m, result.NetProfit);
        Assert.Equal("Loss", result.ProfitStatus);
        Assert.Equal(0m, result.Metrics.CostPerAcre);
        Assert.Equal(0m, result.Metrics.CostPerKg);
        Assert.Equal(-20m, result.Metrics.RoiPercent);
    }

    public void Dispose()
    {
        _farmDb.Dispose();
        _expenseDb.Dispose();
        _salesDb.Dispose();
        _machineryDb.Dispose();
    }
}

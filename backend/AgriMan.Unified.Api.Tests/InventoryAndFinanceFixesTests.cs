using System.ComponentModel.DataAnnotations;
using System.Reflection;
using System.Security.Claims;
using System.Text;
using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Controllers;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.Models;
using Agriman.Machinery.Api.Data;
using FarmManagementApi.Controllers;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.DTOs.Reports;
using FarmManagementApi.Models;
using FarmManagementApi.Services;
using FarmManagementApi.Services.Finance;
using FarmManagementApi.Services.Reports;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using SalesApi.Data;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public class InventoryAndFinanceFixesTests : IDisposable
{
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly NoOpAuditService _audit = new();

    public InventoryAndFinanceFixesTests()
    {
        var key = Guid.NewGuid().ToString("N");
        _farmDb = new FarmDbContext(new DbContextOptionsBuilder<FarmDbContext>().UseInMemoryDatabase($"farm_fix_{key}").Options);
        _expenseDb = new ExpenseDbContext(new DbContextOptionsBuilder<ExpenseDbContext>().UseInMemoryDatabase($"exp_fix_{key}").Options);
        _salesDb = new SalesDbContext(new DbContextOptionsBuilder<SalesDbContext>().UseInMemoryDatabase($"sales_fix_{key}").Options);
        _machineryDb = new MachineryDbContext(new DbContextOptionsBuilder<MachineryDbContext>().UseInMemoryDatabase($"mach_fix_{key}").Options);
    }

    private static ClaimsPrincipal BuildUser(int userId, string role, string? tenantId = null, int? farmerId = null)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new(ClaimTypes.Role, role),
            new(ClaimTypes.Name, $"User {userId}")
        };
        if (!string.IsNullOrWhiteSpace(tenantId))
            claims.Add(new Claim("TenantId", tenantId));
        if (farmerId.HasValue)
            claims.Add(new Claim("FarmerId", farmerId.Value.ToString()));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    private static IHttpContextAccessor BuildAccessor(ClaimsPrincipal user) =>
        new HttpContextAccessor { HttpContext = new DefaultHttpContext { User = user } };

    // =========================================================================
    // 1. INVENTORY SECURITY & MODEL CONCURRENCY
    // =========================================================================

    [Fact]
    public void InventoryControllers_EnforceAuthorize_AndInventoryHasRowVersionConcurrencyCheck()
    {
        var controllers = new[]
        {
            typeof(InventoryController),
            typeof(ProductsController),
            typeof(ProductCategoriesController),
            typeof(UnitsController)
        };

        foreach (var ctrl in controllers)
        {
            Assert.NotNull(ctrl.GetCustomAttribute<AuthorizeAttribute>());
        }

        Assert.NotNull(typeof(Inventory).GetProperty(nameof(Inventory.RowVersion))!.GetCustomAttribute<ConcurrencyCheckAttribute>());
    }

    // =========================================================================
    // 2. INVENTORY ADJUSTMENT RESERVED GUARD, DELETE SYNC & FILTER ACCURACY
    // =========================================================================

    [Fact]
    public async Task InventoryController_GuardsReservedStock_DeletesPairedAdjustment_FixesIdFilters_SummaryParity_AndCsvEscape()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "tenant-a");
        var cat = new ProductCategory { Name = "Seeds", IsActive = true };
        var unit = new Units { Name = "Kilogram", ShortCode = "kg", IsActive = true };
        _farmDb.ProductCategories.Add(cat);
        _farmDb.Units.Add(unit);
        await _farmDb.SaveChangesAsync();

        var prodActive = new Products
        {
            Code = "PRD-001", Name = "=SUM(A1:A2) Hybrid Seeds", CategoryId = cat.Id, UnitId = unit.Id,
            ReorderLevel = 50m, StandardCost = 100m, IsActive = true
        };
        var prodUninitializedLow = new Products
        {
            Code = "PRD-002", Name = "Uninitialized Low Stock Seed", CategoryId = cat.Id, UnitId = unit.Id,
            ReorderLevel = 25m, StandardCost = 80m, IsActive = true
        };
        var prodInactive = new Products
        {
            Code = "PRD-003", Name = "Discontinued Seed", CategoryId = cat.Id, UnitId = unit.Id,
            ReorderLevel = 10m, StandardCost = 50m, IsActive = false
        };
        _farmDb.Products.AddRange(prodActive, prodUninitializedLow, prodInactive);
        await _farmDb.SaveChangesAsync();

        _farmDb.Inventory.Add(new Inventory
        {
            ProductId = prodActive.Id, StorageLocation = "Main Warehouse",
            CurrentStock = 100m, ReservedStock = 30m, RowVersion = 1
        });
        await _farmDb.SaveChangesAsync();

        var controller = new InventoryController(_farmDb, _audit)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };

        // 1. StockAdjustment rejects inactive product
        var inactiveAdj = await controller.StockAdjustment(new CreateStockAdjustmentDto
        {
            ProductId = prodInactive.Id, StorageLocation = "Main Warehouse", PhysicalStock = 10m, Reason = "Audit"
        });
        Assert.IsType<BadRequestObjectResult>(inactiveAdj);

        // 2. StockAdjustment rejects PhysicalStock < ReservedStock (20 < 30)
        var reservedViolation = await controller.StockAdjustment(new CreateStockAdjustmentDto
        {
            ProductId = prodActive.Id, StorageLocation = "Main Warehouse", PhysicalStock = 20m, Reason = "Damaged"
        });
        Assert.IsType<BadRequestObjectResult>(reservedViolation);

        // 3. Valid StockAdjustment (100 -> 80) creates both StockAdjustment and InventoryTransaction, then DeleteTransaction cleans BOTH
        var okAdj = await controller.StockAdjustment(new CreateStockAdjustmentDto
        {
            ProductId = prodActive.Id, StorageLocation = "Main Warehouse", PhysicalStock = 80m, Reason = "Shrinkage"
        });
        Assert.IsType<OkObjectResult>(okAdj);
        Assert.Single(await _farmDb.StockAdjustments.ToListAsync());
        var adjTx = await _farmDb.InventoryTransactions.SingleAsync(t => t.TransactionType == "Adjustment");

        var delAdjRes = await controller.DeleteTransaction(adjTx.Id);
        Assert.IsType<OkObjectResult>(delAdjRes);
        Assert.Empty(await _farmDb.StockAdjustments.ToListAsync());
        Assert.Equal(100m, (await _farmDb.Inventory.FirstAsync(i => i.ProductId == prodActive.Id)).CurrentStock);

        // 4. StockIn exact SupplierId filter: SupplierId:1 must NOT match SupplierId:10
        Assert.IsType<OkObjectResult>(await controller.StockIn(new StockInDto
        {
            ProductId = prodActive.Id, StorageLocation = "Main Warehouse", Quantity = 10m, SupplierId = 1, SupplierName = "Sup 1"
        }));
        Assert.IsType<OkObjectResult>(await controller.StockIn(new StockInDto
        {
            ProductId = prodActive.Id, StorageLocation = "Main Warehouse", Quantity = 15m, SupplierId = 10, SupplierName = "Sup 10"
        }));

        var sup1History = Assert.IsType<OkObjectResult>(await controller.GetStockInHistory(null, null, null, null, null, supplierId: 1, null));
        var totalCountProp = sup1History.Value!.GetType().GetProperty("totalCount")!;
        Assert.Equal(1, (int)totalCountProp.GetValue(sup1History.Value)!);

        // 5. GetInventorySummary LowStockItemCount includes uninitialized active product (parity with GetLowStock)
        var summaryRes = Assert.IsType<OkObjectResult>(await controller.GetInventorySummary());
        var summary = Assert.IsType<InventoryExecutiveSummaryDto>(summaryRes.Value);
        var lowStockRes = Assert.IsType<OkObjectResult>(await controller.GetLowStock(null, null));
        var lowStockAlerts = Assert.IsType<List<LowStockAlertDto>>(lowStockRes.Value);
        Assert.Equal(lowStockAlerts.Count, summary.LowStockItemCount);
        Assert.Equal(1, summary.LowStockItemCount);

        // 6. ExportStockLedgerCsv neutralizes CSV formula injection
        var csvResult = Assert.IsType<FileContentResult>(await controller.ExportStockLedgerCsv(null, null, null, null, null, null, null));
        var csvText = Encoding.UTF8.GetString(csvResult.FileContents);
        Assert.Contains("'=SUM(A1:A2)", csvText);
    }

    // =========================================================================
    // 3. INVENTORY SERVICE MASTER VALIDATION
    // =========================================================================

    [Fact]
    public async Task InventoryService_RejectsInactiveCategoryAndUnit_AndBlocksPermanentDeleteWithStock()
    {
        var inactiveCat = new ProductCategory { Name = "Old Cat", IsActive = false };
        var activeCat = new ProductCategory { Name = "Fertilizers", IsActive = true };
        var inactiveUnit = new Units { Name = "Old Unit", ShortCode = "OU", IsActive = false };
        var activeUnit = new Units { Name = "Bag", ShortCode = "BAG", IsActive = true };
        _farmDb.ProductCategories.AddRange(inactiveCat, activeCat);
        _farmDb.Units.AddRange(inactiveUnit, activeUnit);
        await _farmDb.SaveChangesAsync();

        var svc = new InventoryService(_farmDb, _audit, NullLogger<InventoryService>.Instance);

        var badCat = await svc.CreateProductAsync(new CreateProductDto { Name = "Urea", CategoryId = inactiveCat.Id, UnitId = activeUnit.Id });
        Assert.False(badCat.Success);

        var badUnit = await svc.CreateProductAsync(new CreateProductDto { Name = "Urea", CategoryId = activeCat.Id, UnitId = inactiveUnit.Id });
        Assert.False(badUnit.Success);

        var okProd = await svc.CreateProductAsync(new CreateProductDto { Name = "DAP", CategoryId = activeCat.Id, UnitId = activeUnit.Id, InitialStock = 0m });
        Assert.True(okProd.Success);

        // Put non-zero stock directly (without transactions) and verify permanent delete soft-deactivates instead of wiping stock
        var inv = await _farmDb.Inventory.FirstAsync(i => i.ProductId == okProd.Data!.Id);
        inv.CurrentStock = 25m;
        await _farmDb.SaveChangesAsync();

        var delRes = await svc.DeleteProductAsync(okProd.Data!.Id, permanent: true);
        Assert.True(delRes.Success);
        var persisted = await _farmDb.Products.FindAsync(okProd.Data.Id);
        Assert.NotNull(persisted);
        Assert.False(persisted!.IsActive);
    }

    // =========================================================================
    // 4. FINANCE SOFT-DELETE SEQUENCE NO-COLLISION & DOUBLE-REVERSAL GUARDS
    // =========================================================================

    [Fact]
    public async Task FinanceVouchersAndLoans_SoftDeletedNumbersNotReused_AndLinkedDirectReversalsBlocked()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "tenant-a");
        var bankSvc = new BankAccountService(_farmDb, BuildAccessor(admin));
        var bank = (await bankSvc.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "HDFC", AccountName = "Ops", AccountNumber = "FIN-001", Ifsc = "HDFC0001001", OpeningBalance = 50000m
        })).Data!;

        var prSvc = new PaymentReceiptService(_farmDb, _audit, NullLogger<PaymentReceiptService>.Instance, BuildAccessor(admin), _salesDb, _expenseDb);

        // Soft-delete PAY-YYYY-0001 -> next generated payment number must be PAY-YYYY-0002 (never collide with unique index)
        var p1 = await prSvc.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "Vendor", Amount = 1000m, Status = "Completed", BankAccountId = bank.Id
        }, admin, "127.0.0.1");
        Assert.True(p1.Success);
        Assert.True((await prSvc.DeletePaymentAsync(p1.Data!.Id, admin, "127.0.0.1")).Success);

        var p2 = await prSvc.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "Vendor", Amount = 1000m, Status = "Completed", BankAccountId = bank.Id
        }, admin, "127.0.0.1");
        Assert.True(p2.Success);
        Assert.NotEqual(p1.Data.PaymentNo, p2.Data!.PaymentNo);

        // Soft-delete REC-YYYY-0001 -> next generated receipt number must not collide
        var r1 = await prSvc.CreateReceiptAsync(new CreateFinanceReceiptDto
        {
            From = "Buyer", Amount = 1000m, Status = "Completed", BankAccountId = bank.Id
        }, admin, "127.0.0.1");
        Assert.True(r1.Success);
        Assert.True((await prSvc.DeleteReceiptAsync(r1.Data!.Id, admin, "127.0.0.1")).Success);

        var r2 = await prSvc.CreateReceiptAsync(new CreateFinanceReceiptDto
        {
            From = "Buyer", Amount = 1000m, Status = "Completed", BankAccountId = bank.Id
        }, admin, "127.0.0.1");
        Assert.True(r2.Success);
        Assert.NotEqual(r1.Data.ReceiptNo, r2.Data!.ReceiptNo);

        // Direct reversal of Finance-linked IncomePayment (REC-...), ExpensePayment (PAY-...), LoanPayment (Finance Payment) is blocked
        var incCat = new IncomeCategory { Code = "IC1", Name = "Sales", IsActive = true, TenantId = "tenant-a" };
        _farmDb.IncomeCategories.Add(incCat);
        await _farmDb.SaveChangesAsync();

        var incTx = new IncomeTransaction
        {
            IncomeNo = "INC-2026-0001", IncomeDate = DateTime.UtcNow, CategoryId = incCat.Id,
            Farm = "North", Buyer = "B1", GrossAmount = 2000m, NetAmount = 2000m, Status = "Completed",
            TenantId = "tenant-a", BankAccountId = bank.Id,
            Payments = new List<IncomePayment> { new() { Amount = 2000m, PaymentMode = "Bank", ReferenceNumber = "REC-2026-0099", PaymentDate = DateTime.UtcNow } }
        };
        _farmDb.IncomeTransactions.Add(incTx);
        await _farmDb.SaveChangesAsync();

        var incCtrl = new IncomeController(_farmDb, bankSvc)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };
        var incDelPay = await incCtrl.DeleteIncomePayment(incTx.Id, incTx.Payments.First().Id);
        Assert.IsType<BadRequestObjectResult>(incDelPay);

        var expTx = new ExpenseTransaction
        {
            ExpenseNo = "EXP-2026-0001", ExpenseDate = DateTime.UtcNow, Farmer = "A", Farm = "North", Crop = "Paddy",
            ExpenseCategory = "Seeds", Supplier = "Sup", Description = "Seeds", Amount = 2000m, Status = "Paid",
            TenantId = "tenant-a", BankAccountId = bank.Id,
            Payments = new List<ExpensePayment> { new() { Amount = 2000m, PaymentMode = "Bank", BankOrCash = "Ops", ReferenceNo = "PAY-2026-0099", Status = "Completed", PaymentDate = DateTime.UtcNow } }
        };
        _expenseDb.ExpenseTransactions.Add(expTx);
        await _expenseDb.SaveChangesAsync();

        var expCtrl = new ExpensesController(_expenseDb, NullLogger<ExpensesController>.Instance, bankSvc)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };
        var expDelPay = await expCtrl.DeletePayment(expTx.Id, expTx.Payments.First().Id);
        Assert.IsType<BadRequestObjectResult>(expDelPay);

        var loan = new Loan
        {
            LoanNo = "LOAN-2026-001", BankLender = "SBI", LoanType = "KCC", SanctionAmount = 10000m,
            DisbursedAmount = 10000m, OutstandingPrincipal = 8000m, InterestRate = 10m, TenureMonths = 12,
            Status = "Active", TenantId = "tenant-a",
            Payments = new List<LoanPayment> { new() { VoucherNo = "PAY-2026-0099", PaymentDate = DateTime.UtcNow, Principal = 2000m, Interest = 100m, TotalPayment = 2100m, PaymentMode = "NEFT", PaymentType = "Finance Payment" } }
        };
        _farmDb.Loans.Add(loan);
        await _farmDb.SaveChangesAsync();

        var loanCtrl = new LoanController(_farmDb, new TestWebHostEnvironment(Path.GetTempPath()), bankSvc)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };
        var loanRevPay = await loanCtrl.ReverseLoanPayment(loan.Id, loan.Payments.First().Id);
        Assert.IsType<BadRequestObjectResult>(loanRevPay);
    }

    // =========================================================================
    // 5. REPORTS: CASH FLOW DEDUP, TENANT ISOLATION, CONSUMPTION FARM/CROP & CSV
    // =========================================================================

    [Fact]
    public async Task ReportsService_DeduplicatesCashFlow_EnforcesTenantScoping_ResolvesConsumptionFarmCrop_AndExportsLoanInterest()
    {
        var adminA = BuildUser(1, "Administrator", tenantId: "tenant-a");

        // Tenant A & Tenant B Purchases + Loan + Linked FinancePayment
        var supA = new Supplier { SupplierCode = "SA", SupplierName = "Sup A", Name = "Sup A", TenantId = "tenant-a" };
        var supB = new Supplier { SupplierCode = "SB", SupplierName = "Sup B", Name = "Sup B", TenantId = "tenant-b" };
        _farmDb.Suppliers.AddRange(supA, supB);
        await _farmDb.SaveChangesAsync();

        var purA = new Purchase { PurchaseNo = "PUR-A1", PurchaseDate = new DateTime(2026, 5, 10), SupplierId = supA.Id, SubTotal = 3000m, TotalAmount = 3000m, PaidAmount = 3000m, BalanceAmount = 0m, PaymentStatus = "Paid", TenantId = "tenant-a" };
        var purB = new Purchase { PurchaseNo = "PUR-B1", PurchaseDate = new DateTime(2026, 5, 10), SupplierId = supB.Id, SubTotal = 9000m, TotalAmount = 9000m, PaidAmount = 0m, BalanceAmount = 9000m, PaymentStatus = "Pending", TenantId = "tenant-b" };
        _farmDb.Purchases.AddRange(purA, purB);
        await _farmDb.SaveChangesAsync();

        _farmDb.PurchasePayments.Add(new PurchasePayment
        {
            PurchaseId = purA.Id, PaymentDate = new DateTime(2026, 5, 10), Amount = 3000m,
            PaymentMode = "Bank Transfer", BankOrCash = "Ops", ReferenceNumber = "PAY-2026-0010"
        });
        _farmDb.FinancePayments.Add(new FinancePayment
        {
            PaymentNo = "PAY-2026-0010", Date = new DateTime(2026, 5, 10), Party = "Sup A",
            RefType = "Purchase", ReferenceTransaction = "PUR-A1", Amount = 3000m, TotalAmount = 3000m,
            PaymentMode = "Bank Transfer", BankAccount = "Ops", Status = "Completed", TenantId = "tenant-a"
        });

        var loanA = new Loan
        {
            LoanNo = "LN-A1", BankLender = "SBI", LoanType = "KCC", SanctionAmount = 20000m,
            DisbursedAmount = 20000m, OutstandingPrincipal = 18000m, Status = "Active", TenantId = "tenant-a"
        };
        _farmDb.Loans.Add(loanA);
        await _farmDb.SaveChangesAsync();

        _farmDb.LoanPayments.Add(new LoanPayment
        {
            LoanId = loanA.Id, VoucherNo = "PAY-2026-0011", PaymentDate = new DateTime(2026, 5, 12),
            Principal = 2000m, Interest = 250m, TotalPayment = 2250m, PaymentMode = "NEFT", PaymentType = "Finance Payment"
        });
        _farmDb.FinancePayments.Add(new FinancePayment
        {
            PaymentNo = "PAY-2026-0011", Date = new DateTime(2026, 5, 12), Party = "SBI",
            RefType = "Loan", ReferenceTransaction = "LN-A1", Amount = 2250m, TotalAmount = 2250m,
            PaymentMode = "NEFT", BankAccount = "Ops", Status = "Completed", TenantId = "tenant-a"
        });

        // Farm, Crop, Product & StockOut transaction with FarmId/CropId
        var farm = new Farm { FarmName = "Green Valley", TenantId = "tenant-a" };
        var crop = new Crop { CropName = "Paddy", TenantId = "tenant-a" };
        var cat = new ProductCategory { Name = "Fertilizers", IsActive = true };
        var unit = new Units { Name = "Kilogram", ShortCode = "kg", IsActive = true };
        _farmDb.Farms.Add(farm);
        _farmDb.Crops.Add(crop);
        _farmDb.ProductCategories.Add(cat);
        _farmDb.Units.Add(unit);
        await _farmDb.SaveChangesAsync();

        var prod = new Products { Code = "PRD-100", Name = "Urea", CategoryId = cat.Id, UnitId = unit.Id, StandardCost = 50m, IsActive = true };
        _farmDb.Products.Add(prod);
        await _farmDb.SaveChangesAsync();

        _farmDb.InventoryTransactions.Add(new InventoryTransaction
        {
            ProductId = prod.Id, TransactionDate = new DateTime(2026, 5, 15), TransactionType = "StockOut",
            Quantity = -10m, UnitPrice = 50m, StorageLocation = "Main Warehouse",
            FarmId = farm.Id, CropId = crop.Id, Notes = "FarmId:1 | CropId:1 | IssuedTo:Field Team"
        });
        await _farmDb.SaveChangesAsync();

        var reportsSvc = new ReportsService(_farmDb, _expenseDb, _salesDb, _machineryDb, BuildAccessor(adminA));

        // 1. CashFlow must NOT double-count PurchasePayment or LoanPayment already recorded as FinancePayment!
        var cf = await reportsSvc.GetCashFlowReportAsync(new ReportQueryParameters());
        Assert.Equal(5250m, cf.TotalCashOutflow); // 3000 + 2250 once, NOT 10500!

        // 2. P&L & Payables must exclude Tenant B's 9000 purchase
        var pnl = await reportsSvc.GetProfitAndLossReportAsync(new ReportQueryParameters());
        Assert.Equal(3000m, pnl.InputPurchases);
        var payables = await reportsSvc.GetPayablesReportAsync(new ReportQueryParameters());
        Assert.DoesNotContain(payables.Rows, r => r.ReferenceNo == "PUR-B1");

        // 3. Consumption report resolves Farm & Crop from FarmId/CropId
        var cons = await reportsSvc.GetConsumptionReportAsync(new ReportQueryParameters());
        Assert.Single(cons.Rows);
        Assert.Equal("Green Valley", cons.Rows[0].Farm);
        Assert.Equal("Paddy", cons.Rows[0].Crop);

        // 4. Daily Expense CSV includes Loan Interest column
        var expCsv = await reportsSvc.ExportReportCsvAsync("daily-expense", new ReportQueryParameters());
        Assert.NotNull(expCsv);
        var csvHeader = Encoding.UTF8.GetString(expCsv!.Value.Content).Split('\n')[0];
        Assert.Contains("Loan Interest", csvHeader);
    }

    public void Dispose()
    {
        _farmDb.Dispose();
        _expenseDb.Dispose();
        _salesDb.Dispose();
        _machineryDb.Dispose();
    }

    private sealed class NoOpAuditService : IAuditService
    {
        public Task LogActionAsync(int? actorUserId, string? actorName, string action, string entityType, string? entityId, string? details, string? ipAddress = null)
            => Task.CompletedTask;

        public (int? ActorUserId, string ActorName) GetActorFromPrincipal(ClaimsPrincipal? principal)
            => (1, "Test Admin");
    }

    private sealed class TestWebHostEnvironment : IWebHostEnvironment
    {
        public TestWebHostEnvironment(string root)
        {
            WebRootPath = root;
            ContentRootPath = root;
            WebRootFileProvider = new NullFileProvider();
            ContentRootFileProvider = new NullFileProvider();
        }
        public string WebRootPath { get; set; }
        public IFileProvider WebRootFileProvider { get; set; }
        public string ApplicationName { get; set; } = "Test";
        public IFileProvider ContentRootFileProvider { get; set; }
        public string ContentRootPath { get; set; }
        public string EnvironmentName { get; set; } = "Development";
    }
}

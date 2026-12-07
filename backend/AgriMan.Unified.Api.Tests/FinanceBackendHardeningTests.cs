using System.Reflection;
using System.Security.Claims;
using System.Text;
using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Controllers;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.DTOs;
using AgriMan.Expenses.Api.Models;
using FarmManagementApi.Controllers;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services;
using FarmManagementApi.Services.Finance;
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

public class FinanceBackendHardeningTests : IDisposable
{
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;

    public FinanceBackendHardeningTests()
    {
        var suffix = Guid.NewGuid().ToString("N");

        var farmOpts = new DbContextOptionsBuilder<FarmDbContext>()
            .UseInMemoryDatabase($"FarmHardening_{suffix}")
            .Options;
        var expOpts = new DbContextOptionsBuilder<ExpenseDbContext>()
            .UseInMemoryDatabase($"ExpenseHardening_{suffix}")
            .Options;
        var salesOpts = new DbContextOptionsBuilder<SalesDbContext>()
            .UseInMemoryDatabase($"SalesHardening_{suffix}")
            .Options;

        _farmDb = new FarmDbContext(farmOpts);
        _expenseDb = new ExpenseDbContext(expOpts);
        _salesDb = new SalesDbContext(salesOpts);
    }

    private static ClaimsPrincipal BuildUser(int userId, string role, int? farmerId = null, string? tenantId = null, string? name = null)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new(ClaimTypes.Role, role),
            new(ClaimTypes.Name, name ?? $"user-{userId}")
        };
        if (farmerId.HasValue) claims.Add(new Claim("farmer_id", farmerId.Value.ToString()));
        if (!string.IsNullOrWhiteSpace(tenantId)) claims.Add(new Claim("tenant_id", tenantId));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
    }

    private static IHttpContextAccessor BuildAccessor(ClaimsPrincipal user) =>
        new HttpContextAccessor { HttpContext = new DefaultHttpContext { User = user } };

    // =========================================================================
    // 1. ROLE AUTHORIZATION ATTRIBUTES & SYMMETRIC TENANT ISOLATION
    // =========================================================================

    [Fact]
    public void FinanceControllers_WriteAndDeleteActions_HaveRoleAuthorization()
    {
        static void AssertHasRoles(Type controllerType, string methodName, string expectedRoleFragment)
        {
            var method = controllerType.GetMethod(methodName);
            Assert.NotNull(method);
            var attrs = method!.GetCustomAttributes<AuthorizeAttribute>(inherit: true).ToList();
            Assert.True(
                attrs.Any(a => !string.IsNullOrWhiteSpace(a.Roles) && a.Roles.Contains(expectedRoleFragment, StringComparison.OrdinalIgnoreCase)),
                $"{controllerType.Name}.{methodName} must declare [Authorize(Roles = \"...{expectedRoleFragment}...\")].");
        }

        AssertHasRoles(typeof(BankAccountsController), nameof(BankAccountsController.CreateBankAccount), "Accountant");
        AssertHasRoles(typeof(BankAccountsController), nameof(BankAccountsController.DeleteBankAccount), "Manager");
        AssertHasRoles(typeof(CashAccountsController), nameof(CashAccountsController.CreateCashAccount), "Accountant");
        AssertHasRoles(typeof(CashAccountsController), nameof(CashAccountsController.DeleteCashAccount), "Manager");
        AssertHasRoles(typeof(ExpensesController), nameof(ExpensesController.Create), "Accountant");
        AssertHasRoles(typeof(ExpensesController), nameof(ExpensesController.Delete), "Manager");
        AssertHasRoles(typeof(ExpenseCategoriesController), nameof(ExpenseCategoriesController.Create), "Accountant");
        AssertHasRoles(typeof(ExpenseCategoriesController), nameof(ExpenseCategoriesController.Delete), "Manager");
        AssertHasRoles(typeof(IncomeController), nameof(IncomeController.CreateIncome), "Accountant");
        AssertHasRoles(typeof(IncomeController), nameof(IncomeController.DeleteIncome), "Manager");
        AssertHasRoles(typeof(LoanController), nameof(LoanController.CreateLoan), "Accountant");
        AssertHasRoles(typeof(LoanController), nameof(LoanController.DeleteLoan), "Manager");
        AssertHasRoles(typeof(FinancePaymentsController), nameof(FinancePaymentsController.CreatePayment), "Accountant");
        AssertHasRoles(typeof(FinancePaymentsController), nameof(FinancePaymentsController.UpdatePayment), "Accountant");
        AssertHasRoles(typeof(FinanceReceiptsController), nameof(FinanceReceiptsController.CreateReceipt), "Accountant");
        AssertHasRoles(typeof(FinanceReceiptsController), nameof(FinanceReceiptsController.UpdateReceipt), "Accountant");
    }

    [Fact]
    public void FinanceCallerScope_EnforcesSymmetricTenantIsolation_AndBlocksDisplayNameBypass()
    {
        var nullTenantAdmin = FinanceScopeResolver.FromPrincipal(BuildUser(1, "Administrator", tenantId: null));
        var tenantAAdmin = FinanceScopeResolver.FromPrincipal(BuildUser(2, "Administrator", tenantId: "tenant-a"));
        var farmerSameName = FinanceScopeResolver.FromPrincipal(BuildUser(10, "Farmer", farmerId: 10, tenantId: "tenant-a", name: "Ramesh"));

        // Caller with null TenantId MUST NOT access records owned by explicit tenant-a
        Assert.False(nullTenantAdmin.CanAccessRecord(recordOwnerUserId: 2, recordFarmerId: null, recordTenantId: "tenant-a"));
        Assert.True(nullTenantAdmin.CanAccessRecord(recordOwnerUserId: 2, recordFarmerId: null, recordTenantId: null));

        // Tenant A cannot access Tenant B or null-tenant records
        Assert.False(tenantAAdmin.CanAccessRecord(recordOwnerUserId: 3, recordFarmerId: null, recordTenantId: "tenant-b"));
        Assert.False(tenantAAdmin.CanAccessRecord(recordOwnerUserId: 3, recordFarmerId: null, recordTenantId: null));
        Assert.True(tenantAAdmin.CanAccessRecord(recordOwnerUserId: 3, recordFarmerId: null, recordTenantId: "tenant-a"));

        // Display name alone must NOT grant access to another farmer's record
        Assert.False(farmerSameName.CanAccessRecord(recordOwnerUserId: 99, recordFarmerId: 99, recordTenantId: "tenant-a", recordFarmerName: "Ramesh"));
    }

    // =========================================================================
    // 2. BANK ACCOUNTS & CASH ACCOUNTS HARDENING
    // =========================================================================

    [Fact]
    public async Task BankAccountService_ValidatesKind_BlocksOpeningBalanceInjection_AndHonorsStatementDateReconciliation()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "t1");
        var service = new BankAccountService(_farmDb, BuildAccessor(admin));

        var create = await service.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "SBI",
            AccountName = "Main Ops",
            AccountNumber = "ACC-HARD-001",
            Ifsc = "SBIN0001001",
            OpeningBalance = 10000m,
            CurrentBalance = 10000m,
            Status = "Active"
        });
        Assert.Equal(201, create.StatusCode);
        var bankId = create.Data!.Id;

        // 1. Invalid account kind -> 400
        var badKind = await service.RecordMovementAsync("CryptoWallet", bankId, false, new CreateBankTransactionDto
        {
            Amount = 500m,
            TransactionType = "Direct Deposit"
        });
        Assert.Equal(400, badKind.StatusCode);

        // 2. Opening Balance injection via public movement -> 400
        var openingInject = await service.RecordMovementAsync("Bank", bankId, false, new CreateBankTransactionDto
        {
            Amount = 500m,
            TransactionType = "Opening Balance"
        });
        Assert.Equal(400, openingInject.StatusCode);

        // 3. Statement-date reconciliation filters transactions after StatementDate and ignores Cancelled rows
        var janDeposit = await service.RecordMovementAsync("Bank", bankId, false, new CreateBankTransactionDto
        {
            Amount = 2000m,
            TransactionType = "Direct Deposit",
            TransactionDate = new DateTime(2026, 1, 10)
        });
        Assert.Equal(201, janDeposit.StatusCode);

        var marDeposit = await service.RecordMovementAsync("Bank", bankId, false, new CreateBankTransactionDto
        {
            Amount = 5000m,
            TransactionType = "Direct Deposit",
            TransactionDate = new DateTime(2026, 3, 15)
        });
        Assert.Equal(201, marDeposit.StatusCode);

        // Insert a cancelled txn directly and verify ReconcileTransactionAsync rejects it
        var cancelledTxn = new BankAccountTransaction
        {
            TransactionNo = "TXN-CANC-1",
            AccountKind = "Bank",
            BankAccountId = bankId,
            AccountName = "Main Ops",
            AccountNumber = "ACC-HARD-001",
            TransactionDate = new DateTime(2026, 1, 15),
            TransactionType = "Withdrawal",
            Debit = 999m,
            RunningBalance = 12000m,
            Status = "Cancelled"
        };
        _farmDb.BankAccountTransactions.Add(cancelledTxn);
        await _farmDb.SaveChangesAsync();

        var recCancelled = await service.ReconcileTransactionAsync(cancelledTxn.Id, true);
        Assert.Equal(400, recCancelled.StatusCode);

        // Save reconciliation as of Jan 31 -> historical SystemBalance = 10000 + 2000 = 12000 (not 17000!)
        var recon = await service.SaveReconciliationAsync(bankId, new SaveBankReconciliationDto
        {
            StatementDate = new DateTime(2026, 1, 31),
            StatementOpeningBalance = 10000m,
            StatementClosingBalance = 12000m
        });
        Assert.Equal(201, recon.StatusCode);
        Assert.Equal(12000m, recon.Data!.SystemBalance);
        Assert.Equal(0m, recon.Data.DifferenceAmount);
        Assert.Equal("Balanced", recon.Data.Status);

        // 4. Internal transfer excluded from org-wide TotalMoneyReceived/TotalMoneyPaid in GetSummaryAsync
        var secondBank = await service.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "HDFC",
            AccountName = "Reserve",
            AccountNumber = "ACC-HARD-002",
            Ifsc = "HDFC0001002",
            OpeningBalance = 0m,
            CurrentBalance = 0m,
            Status = "Active"
        });
        Assert.Equal(201, secondBank.StatusCode);

        var summaryBeforeTransfer = await service.GetSummaryAsync();
        var transferRes = await service.RecordTransferAsync(new CreateBankTransferDto
        {
            FromKind = "Bank",
            FromAccountId = bankId,
            ToKind = "Bank",
            ToAccountId = secondBank.Data!.Id,
            Amount = 3000m
        });
        Assert.Equal(201, transferRes.StatusCode);

        var summaryAfterTransfer = await service.GetSummaryAsync();
        Assert.Equal(summaryBeforeTransfer.TotalMoneyReceived, summaryAfterTransfer.TotalMoneyReceived);
        Assert.Equal(summaryBeforeTransfer.TotalMoneyPaid, summaryAfterTransfer.TotalMoneyPaid);
    }

    [Fact]
    public async Task CashAccountsController_PreservesOpeningBalanceOnPut_ValidatesType_AndDeduplicatesIdempotencyKey()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "t1");
        var controller = new CashAccountsController(_farmDb)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };

        var createAction = await controller.CreateCashAccount(new CashAccountUpsertRequest
        {
            AccountCode = "CASH-H1",
            AccountName = "Office Petty Cash",
            OpeningBalance = 5000m,
            Status = "Active"
        });
        Assert.IsType<CreatedAtActionResult>(createAction.Result);
        var cash = await _farmDb.CashAccounts.FirstAsync();
        Assert.Equal(5000m, cash.OpeningBalance);

        // PUT with omitted OpeningBalance (null) must preserve 5000m instead of wiping to 0
        var putRes = Assert.IsType<OkObjectResult>(await controller.UpdateCashAccount(cash.Id, new CashAccountUpsertRequest
        {
            AccountCode = "CASH-H1",
            AccountName = "Office Petty Cash Renamed",
            OpeningBalance = null,
            Status = "Active"
        }));
        var afterPut = await _farmDb.CashAccounts.FindAsync(cash.Id);
        Assert.Equal(5000m, afterPut!.OpeningBalance);
        Assert.Equal(5000m, afterPut.CurrentBalance);

        // Invalid Type on AdjustCashAccount -> 400
        var badAdj = await controller.AdjustCashAccount(cash.Id, new CashAdjustmentRequest
        {
            Type = "ArbitraryBogusType",
            Amount = 100m
        });
        Assert.IsType<BadRequestObjectResult>(badAdj);

        // Valid adjustment with IdempotencyKey executes once; replay returns existing without double debit
        Assert.IsType<OkObjectResult>(await controller.AdjustCashAccount(cash.Id, new CashAdjustmentRequest
        {
            Type = "Cash Out",
            Amount = 1200m,
            IdempotencyKey = "idem-cash-001",
            Description = "Diesel purchase"
        }));
        Assert.Equal(3800m, (await _farmDb.CashAccounts.FindAsync(cash.Id))!.CurrentBalance);

        Assert.IsType<ConflictObjectResult>(await controller.AdjustCashAccount(cash.Id, new CashAdjustmentRequest
        {
            Type = "Cash Out",
            Amount = 1200m,
            IdempotencyKey = "idem-cash-001",
            Description = "Diesel purchase"
        }));
        Assert.Equal(3800m, (await _farmDb.CashAccounts.FindAsync(cash.Id))!.CurrentBalance);
    }

    // =========================================================================
    // 3. EXPENSES & INCOME HARDENING
    // =========================================================================

    [Fact]
    public async Task ExpensesController_Hardening_OverdueAllowed_AccountSwitchAndSoftDeleteReverseBank_CancelledExcludedFromSummary()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "t1");
        var bankService = new BankAccountService(_farmDb, BuildAccessor(admin));
        var bankA = (await bankService.CreateAsync(new BankAccountUpsertDto { BankName = "SBI", AccountName = "Bank A", AccountNumber = "EXP-A", Ifsc = "SBIN0001001", OpeningBalance = 10000m, CurrentBalance = 10000m })).Data!;
        var bankB = (await bankService.CreateAsync(new BankAccountUpsertDto { BankName = "HDFC", AccountName = "Bank B", AccountNumber = "EXP-B", Ifsc = "HDFC0001001", OpeningBalance = 10000m, CurrentBalance = 10000m })).Data!;

        var controller = new ExpensesController(_expenseDb, NullLogger<ExpensesController>.Instance, bankService)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };

        // 1. Overdue status allowed with 0 paid (not forced to Paid)
        var overdueAction = await controller.Create(new ExpenseCreateRequest
        {
            ExpenseDate = DateTime.UtcNow,
            Farmer = "Arjun",
            Farm = "North",
            Crop = "Wheat",
            ExpenseCategory = "Seeds",
            Supplier = "Agro",
            Description = "Overdue seed bill",
            Amount = 1500m,
            Status = "Overdue",
            AmountPaid = 0m
        });
        var overdueRes = Assert.IsType<CreatedAtActionResult>(overdueAction.Result);
        var overdueDetail = Assert.IsType<ExpenseDetailResponse>(overdueRes.Value);
        Assert.Equal("Overdue", overdueDetail.Status);
        Assert.Null(overdueDetail.Remarks);
        Assert.Null(overdueDetail.ReferenceNo);

        // 2. Negative AmountPaid on Pending rejected
        var negRes = await controller.Create(new ExpenseCreateRequest
        {
            ExpenseDate = DateTime.UtcNow, Farmer = "Arjun", Farm = "North", Crop = "Wheat",
            ExpenseCategory = "Seeds", Supplier = "Agro", Description = "Neg paid",
            Amount = 1000m, Status = "Pending", AmountPaid = -50m
        });
        Assert.IsType<BadRequestObjectResult>(negRes.Result);

        // 3. Ambiguous BankAccountId + CashAccountId rejected
        var ambigExp = await controller.Create(new ExpenseCreateRequest
        {
            ExpenseDate = DateTime.UtcNow, Farmer = "Arjun", Farm = "North", Crop = "Wheat",
            ExpenseCategory = "Seeds", Supplier = "Agro", Description = "Ambiguous",
            Amount = 1000m, Status = "Paid", AmountPaid = 1000m,
            BankAccountId = bankA.Id, CashAccountId = 99
        });
        Assert.IsType<BadRequestObjectResult>(ambigExp.Result);

        // 4. Create Paid expense on Bank A -> debits Bank A by 2000
        var paidAction = await controller.Create(new ExpenseCreateRequest
        {
            ExpenseDate = DateTime.UtcNow, Farmer = "Arjun", Farm = "North", Crop = "Wheat",
            ExpenseCategory = "Fertilizers", Supplier = "Agro", Description = "Urea",
            Amount = 2000m, Status = "Paid", AmountPaid = 2000m, BankAccountId = bankA.Id
        });
        var paidRes = Assert.IsType<CreatedAtActionResult>(paidAction.Result);
        var expDetail = Assert.IsType<ExpenseDetailResponse>(paidRes.Value);
        Assert.Equal(8000m, (await _farmDb.BankAccounts.FindAsync(bankA.Id))!.CurrentBalance);

        // 5. Update switching from Bank A to Bank B with new amount 2500 -> refunds Bank A to 10000, debits Bank B to 7500
        var updAction = await controller.Update(expDetail.Id, new ExpenseUpdateRequest
        {
            ExpenseDate = DateTime.UtcNow, Farmer = "Arjun", Farm = "North", Crop = "Wheat",
            ExpenseCategory = "Fertilizers", Supplier = "Agro", Description = "Urea Updated",
            Amount = 2500m, Status = "Paid", AmountPaid = 2500m, BankAccountId = bankB.Id
        });
        Assert.IsType<OkObjectResult>(updAction.Result);
        Assert.Equal(10000m, (await _farmDb.BankAccounts.FindAsync(bankA.Id))!.CurrentBalance);
        Assert.Equal(7500m, (await _farmDb.BankAccounts.FindAsync(bankB.Id))!.CurrentBalance);

        // 6. Soft-delete refunds Bank B back to 10000
        Assert.IsType<OkObjectResult>(await controller.Delete(expDetail.Id));
        Assert.Equal(10000m, (await _farmDb.BankAccounts.FindAsync(bankB.Id))!.CurrentBalance);

        // 7. Cancelled expense excluded from GetSummary().TotalAmount and has PendingAmount = 0
        var cancAction = await controller.Create(new ExpenseCreateRequest
        {
            ExpenseDate = DateTime.UtcNow, Farmer = "Arjun", Farm = "North", Crop = "Wheat",
            ExpenseCategory = "Misc", Supplier = "Agro", Description = "Cancelled item",
            Amount = 5000m, Status = "Cancelled", AmountPaid = 0m
        });
        var cancRes = Assert.IsType<CreatedAtActionResult>(cancAction.Result);
        var cancDetail = Assert.IsType<ExpenseDetailResponse>(cancRes.Value);
        Assert.Equal(0m, cancDetail.PendingAmount);

        var summaryAction = await controller.GetSummary();
        var summaryRes = Assert.IsType<OkObjectResult>(summaryAction.Result);
        var summary = Assert.IsType<ExpenseSummaryMetricsDto>(summaryRes.Value);
        Assert.Equal(1500m, summary.TotalAmount); // Only the 1500 Overdue expense (deleted & cancelled excluded)
    }

    [Fact]
    public async Task IncomeController_Hardening_OverdueAllowed_AccountSwitchAndDeleteReversal_AndSoftDeletedCategoryGuard()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "t1");
        var bankService = new BankAccountService(_farmDb, BuildAccessor(admin));
        var bankA = (await bankService.CreateAsync(new BankAccountUpsertDto { BankName = "SBI", AccountName = "Inc Bank A", AccountNumber = "INC-A", Ifsc = "SBIN0001002", OpeningBalance = 1000m, CurrentBalance = 1000m })).Data!;
        var bankB = (await bankService.CreateAsync(new BankAccountUpsertDto { BankName = "HDFC", AccountName = "Inc Bank B", AccountNumber = "INC-B", Ifsc = "HDFC0001002", OpeningBalance = 1000m, CurrentBalance = 1000m })).Data!;

        var controller = new IncomeController(_farmDb, bankService)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };

        var cat = new IncomeCategory { Code = "INC-C1", Name = "Crop Sales", IsActive = true };
        _farmDb.IncomeCategories.Add(cat);
        await _farmDb.SaveChangesAsync();

        // 1. Overdue income allowed with 0 received
        var overdueRes = await controller.CreateIncome(new CreateIncomeTransactionDto
        {
            IncomeDate = DateTime.UtcNow, CategoryId = cat.Id, Farm = "South", Buyer = "Mandi",
            Quantity = 10, Unit = "kg", Rate = 100, Status = "Overdue", AmountReceived = 0m
        });
        Assert.IsType<CreatedAtActionResult>(overdueRes);

        // 2. Ambiguous Bank + Cash pair rejected
        var ambigRes = await controller.CreateIncome(new CreateIncomeTransactionDto
        {
            IncomeDate = DateTime.UtcNow, CategoryId = cat.Id, Farm = "South", Buyer = "Mandi",
            Quantity = 10, Unit = "kg", Rate = 100, Status = "Completed", AmountReceived = 1000m,
            BankAccountId = bankA.Id, CashAccountId = 5
        });
        Assert.IsType<BadRequestObjectResult>(ambigRes);

        // 3. Create Completed income crediting Bank A (+3000 -> 4000)
        var createRes = await controller.CreateIncome(new CreateIncomeTransactionDto
        {
            IncomeDate = DateTime.UtcNow, CategoryId = cat.Id, Farm = "South", Buyer = "Mandi",
            Quantity = 30, Unit = "kg", Rate = 100, Status = "Completed", AmountReceived = 3000m,
            BankAccountId = bankA.Id
        });
        Assert.IsType<CreatedAtActionResult>(createRes);
        var createdIncome = await _farmDb.IncomeTransactions.OrderByDescending(i => i.Id).FirstAsync();
        Assert.Equal(4000m, (await _farmDb.BankAccounts.FindAsync(bankA.Id))!.CurrentBalance);

        // 4. Update switching from Bank A to Bank B (+3500) -> Bank A back to 1000, Bank B becomes 4500
        var updRes = await controller.UpdateIncome(createdIncome.Id, new CreateIncomeTransactionDto
        {
            IncomeDate = DateTime.UtcNow, CategoryId = cat.Id, Farm = "South", Buyer = "Mandi",
            Quantity = 35, Unit = "kg", Rate = 100, Status = "Completed", AmountReceived = 3500m,
            BankAccountId = bankB.Id
        });
        Assert.IsType<NoContentResult>(updRes);
        Assert.Equal(1000m, (await _farmDb.BankAccounts.FindAsync(bankA.Id))!.CurrentBalance);
        Assert.Equal(4500m, (await _farmDb.BankAccounts.FindAsync(bankB.Id))!.CurrentBalance);

        // 5. Soft-delete reverses Bank B credit back to 1000
        Assert.IsType<NoContentResult>(await controller.DeleteIncome(createdIncome.Id));
        Assert.Equal(1000m, (await _farmDb.BankAccounts.FindAsync(bankB.Id))!.CurrentBalance);

        // 6. Soft-delete overdue income too, then DeleteCategory -> returns 409 & deactivates category instead of FK crash
        var overdueEntity = await _farmDb.IncomeTransactions.FirstAsync(i => !i.IsDeleted);
        Assert.IsType<NoContentResult>(await controller.DeleteIncome(overdueEntity.Id));

        var delCatRes = await controller.DeleteCategory(cat.Id);
        Assert.IsType<ConflictObjectResult>(delCatRes);
        Assert.False((await _farmDb.IncomeCategories.FindAsync(cat.Id))!.IsActive);
    }

    // =========================================================================
    // 4. LOANS HARDENING & AUTHENTICATED DOCUMENT DOWNLOAD
    // =========================================================================

    [Fact]
    public async Task LoanController_Hardening_RejectsNegativeAmortization_SoftDeletes_AndScopesDocumentDownload()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), $"agriman_loan_hard_{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempRoot);
        try
        {
            var env = new TestWebHostEnvironment(tempRoot);
            var tenantAAdmin = BuildUser(1, "Administrator", tenantId: "tenant-a");
            var tenantBAdmin = BuildUser(2, "Administrator", tenantId: "tenant-b");

            var controllerA = new LoanController(_farmDb, env)
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = tenantAAdmin } }
            };
            var controllerB = new LoanController(_farmDb, env)
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = tenantBAdmin } }
            };

            // 1. Negative amortization custom EMI rejected (120,000 @ 12%/yr monthly => first interest = 1200; EMI 1000 <= 1200)
            Assert.IsType<BadRequestObjectResult>(await controllerA.CreateLoan(new CreateLoanDto
            {
                LoanNo = "LN-NEGAMORT",
                BankLender = "SBI",
                LoanType = "Crop Loan (KCC)",
                SanctionAmount = 120000m,
                DisbursedAmount = 120000m,
                InterestRate = 12m,
                TenureMonths = 12,
                Emi = 1000m,
                StartDate = new DateTime(2026, 1, 1)
            }));

            // 2. TenureMonths > 600 rejected
            Assert.IsType<BadRequestObjectResult>(await controllerA.CreateLoan(new CreateLoanDto
            {
                LoanNo = "LN-HUGETENURE",
                BankLender = "SBI",
                LoanType = "Crop Loan (KCC)",
                SanctionAmount = 100000m,
                DisbursedAmount = 0m,
                InterestRate = 10m,
                TenureMonths = 700,
                StartDate = new DateTime(2026, 1, 1)
            }));

            // 3. OutstandingAmount > DisbursedAmount rejected
            Assert.IsType<BadRequestObjectResult>(await controllerA.CreateLoan(new CreateLoanDto
            {
                LoanNo = "LN-OUTGT",
                BankLender = "SBI",
                LoanType = "Crop Loan (KCC)",
                SanctionAmount = 100000m,
                DisbursedAmount = 50000m,
                OutstandingAmount = 75000m,
                InterestRate = 10m,
                TenureMonths = 12,
                StartDate = new DateTime(2026, 1, 1)
            }));

            // 4. Create undisbursed loan -> DeleteLoan soft-deletes cleanly
            Assert.IsType<CreatedAtActionResult>(await controllerA.CreateLoan(new CreateLoanDto
            {
                LoanNo = "LN-UNDISB",
                BankLender = "SBI",
                LoanType = "Crop Loan (KCC)",
                SanctionAmount = 50000m,
                DisbursedAmount = 0m,
                OutstandingAmount = 0m,
                InterestRate = 10m,
                TenureMonths = 12,
                StartDate = new DateTime(2026, 1, 1)
            }));
            var undLoan = await _farmDb.Loans.FirstAsync(l => l.LoanNo == "LN-UNDISB");
            Assert.IsType<OkObjectResult>(await controllerA.DeleteLoan(undLoan.Id));
            var deletedLoan = await _farmDb.Loans.FindAsync(undLoan.Id);
            Assert.True(deletedLoan!.IsDeleted);
            Assert.Equal("Cancelled", deletedLoan.Status);

            // 5. Create disbursed loan -> DeleteLoan blocked with 409 Conflict
            Assert.IsType<CreatedAtActionResult>(await controllerA.CreateLoan(new CreateLoanDto
            {
                LoanNo = "LN-DISB",
                BankLender = "SBI",
                LoanType = "Crop Loan (KCC)",
                SanctionAmount = 100000m,
                DisbursedAmount = 100000m,
                InterestRate = 12m,
                TenureMonths = 12,
                StartDate = new DateTime(2026, 1, 1)
            }));
            var disbLoan = await _farmDb.Loans.FirstAsync(l => l.LoanNo == "LN-DISB");
            Assert.IsType<ConflictObjectResult>(await controllerA.DeleteLoan(disbLoan.Id));

            // 6. Upload document and verify tenant-scoped DownloadDocument
            var pdfBytes = Encoding.ASCII.GetBytes("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
            var pdfFile = new FormFile(new MemoryStream(pdfBytes), 0, pdfBytes.Length, "file", "sanction.pdf")
            {
                Headers = new HeaderDictionary(),
                ContentType = "application/pdf"
            };
            Assert.IsType<OkObjectResult>(await controllerA.UploadDocument(disbLoan.Id, pdfFile, "Sanction Letter"));
            var doc = await _farmDb.LoanDocuments.FirstAsync(d => d.LoanId == disbLoan.Id);

            // Tenant A can download; Tenant B gets 404
            Assert.IsType<PhysicalFileResult>(await controllerA.DownloadDocument(disbLoan.Id, doc.Id));
            Assert.IsType<NotFoundObjectResult>(await controllerB.DownloadDocument(disbLoan.Id, doc.Id));

            // 7. Full principal payment closes loan and marks all remaining installments Paid
            var payRes = Assert.IsType<OkObjectResult>(await controllerA.RecordPayment(disbLoan.Id, new RecordLoanPaymentDto
            {
                PaymentDate = new DateTime(2026, 2, 1),
                Principal = 100000m,
                Interest = 1000m,
                Penalty = 0m,
                PaymentMode = "NEFT"
            }));
            var closedLoan = await _farmDb.Loans.Include(l => l.Installments).FirstAsync(l => l.Id == disbLoan.Id);
            Assert.Equal("Closed", closedLoan.Status);
            Assert.Null(closedLoan.NextEmiDueDate);
            Assert.All(closedLoan.Installments, i => Assert.Equal("Paid", i.Status));
        }
        finally
        {
            if (Directory.Exists(tempRoot)) Directory.Delete(tempRoot, true);
        }
    }

    // =========================================================================
    // 5. PAYMENTS & RECEIPTS HARDENING
    // =========================================================================

    [Fact]
    public async Task PaymentReceiptService_Hardening_CashIdSurvivesRename_LedgerSync_CrossTenantBlocked_SoftDeletes_AndCsvFullExport()
    {
        var adminA = BuildUser(1, "Administrator", tenantId: "tenant-a");
        var farmerA = BuildUser(10, "Farmer", farmerId: 10, tenantId: "tenant-a");

        var cashA = new CashAccount
        {
            AccountCode = "CASH-TA",
            AccountName = "Tenant A Petty Cash",
            OpeningBalance = 10000m,
            CurrentBalance = 10000m,
            Status = "Active",
            TenantId = "tenant-a"
        };
        _farmDb.CashAccounts.Add(cashA);

        // Tenant B expense (must NOT be mutated by Tenant A payment!)
        _expenseDb.ExpenseTransactions.Add(new ExpenseTransaction
        {
            ExpenseNo = "EXP-TENANTB-001",
            ExpenseDate = DateTime.UtcNow,
            Farmer = "Bob",
            Farm = "West",
            Crop = "Cotton",
            ExpenseCategory = "Seeds",
            Supplier = "Vendor B",
            Description = "Tenant B Secret Expense",
            Amount = 3000m,
            Status = "Pending",
            TenantId = "tenant-b"
        });
        await _farmDb.SaveChangesAsync();
        await _expenseDb.SaveChangesAsync();

        var service = new PaymentReceiptService(
            _farmDb, new NoOpAuditService(), NullLogger<PaymentReceiptService>.Instance,
            BuildAccessor(adminA), _salesDb, _expenseDb);

        // 1. Zero-net completed voucher rejected (Discount == Amount)
        var zeroNet = await service.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "Vendor A",
            Amount = 500m,
            Discount = 500m,
            Status = "Completed",
            PaymentMode = "Cash",
            CashAccountId = cashA.Id
        }, adminA, "127.0.0.1");
        Assert.False(zeroNet.Success);
        Assert.Equal(400, zeroNet.StatusCode);

        // 2. Valid Completed payment referencing CashAccountId AND Tenant B's ExpenseNo
        var payRes = await service.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "Vendor A",
            Purpose = "Expense",
            Amount = 3000m,
            Status = "Completed",
            PaymentMode = "Cash",
            CashAccountId = cashA.Id,
            RefType = "Expense",
            RefNo = "EXP-TENANTB-001"
        }, adminA, "127.0.0.1");
        Assert.True(payRes.Success);
        Assert.Equal(cashA.Id, payRes.Data!.CashAccountId);
        Assert.Equal(7000m, (await _farmDb.CashAccounts.FindAsync(cashA.Id))!.CurrentBalance);

        // Verify BankAccountTransaction ledger row was recorded!
        var ledgerRows = await _farmDb.BankAccountTransactions.Where(t => t.CashAccountId == cashA.Id).ToListAsync();
        Assert.Single(ledgerRows);
        Assert.Equal(3000m, ledgerRows[0].Debit);
        Assert.Equal(7000m, ledgerRows[0].RunningBalance);

        // Verify Tenant B's ExpenseTransaction was NOT tampered with!
        var tenantBExp = await _expenseDb.ExpenseTransactions.FirstAsync(e => e.ExpenseNo == "EXP-TENANTB-001");
        Assert.Equal("Pending", tenantBExp.Status);

        // 3. Rename CashAccount -> DeletePaymentAsync STILL reverses balance using persisted CashAccountId AND soft-deletes!
        cashA.AccountName = "Renamed Cash Box";
        await _farmDb.SaveChangesAsync();

        var delRes = await service.DeletePaymentAsync(payRes.Data.Id, adminA, "127.0.0.1");
        Assert.True(delRes.Success);
        Assert.Equal(10000m, (await _farmDb.CashAccounts.FindAsync(cashA.Id))!.CurrentBalance);
        var softDeletedPay = await _farmDb.FinancePayments.FindAsync(payRes.Data.Id);
        Assert.True(softDeletedPay!.IsDeleted);
        Assert.Equal("Cancelled", softDeletedPay.Status);

        // 4. Failed payment excluded from GetPaymentSummaryAsync.TotalPayments & CSV export ignores Page/PageSize
        await service.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "Vendor 1", Amount = 1000m, Status = "Pending", PaymentMode = "Cash", CashAccountId = cashA.Id
        }, adminA, "127.0.0.1");
        await service.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "Vendor 2", Amount = 2000m, Status = "Failed", PaymentMode = "Cash", CashAccountId = cashA.Id
        }, adminA, "127.0.0.1");

        var summary = await service.GetPaymentSummaryAsync(new PaymentQueryParameters());
        Assert.Equal(1, summary.FailedCount);
        Assert.Equal(1000m, summary.TotalPayments); // Excludes the 2000 Failed payment!

        var csv = await service.ExportPaymentsCsvAsync(new PaymentQueryParameters { Page = 1, PageSize = 1 });
        Assert.Contains("Vendor 1", csv);
        Assert.Contains("Vendor 2", csv); // Not truncated to PageSize = 1!

        // 5. Defense-in-depth: Non-privileged Farmer blocked (403) from transitioning Pending -> Completed via UpdatePaymentAsync
        var pendingPay = await _farmDb.FinancePayments.FirstAsync(p => !p.IsDeleted && p.Status == "Pending");
        pendingPay.OwnerUserId = 10;
        pendingPay.FarmerId = 10;
        await _farmDb.SaveChangesAsync();

        var farmerSvc = new PaymentReceiptService(
            _farmDb, new NoOpAuditService(), NullLogger<PaymentReceiptService>.Instance,
            BuildAccessor(farmerA), _salesDb, _expenseDb);
        var forbiddenUpd = await farmerSvc.UpdatePaymentAsync(pendingPay.Id, new UpdateFinancePaymentDto
        {
            Party = "Vendor 1",
            Amount = 1000m,
            Status = "Completed",
            PaymentMode = "Cash",
            CashAccountId = cashA.Id
        }, farmerA, "127.0.0.1");
        Assert.False(forbiddenUpd.Success);
        Assert.Equal(403, forbiddenUpd.StatusCode);
    }

    // =========================================================================
    // 6. POMELO MYSQL 8 FOR UPDATE TOP-LEVEL TRANSLATION FOR ALL NEW LOCKS
    // =========================================================================

    [Fact]
    public void MySqlQueryTranslation_AllNewFinanceForUpdateLocks_AreTopLevel()
    {
        var serverVersion = new MySqlServerVersion(new Version(8, 0, 46));
        var farmOptions = new DbContextOptionsBuilder<FarmDbContext>()
            .UseMySql("Server=localhost;Database=agriman_test;User=root;Password=root;", serverVersion)
            .Options;
        var expOptions = new DbContextOptionsBuilder<ExpenseDbContext>()
            .UseMySql("Server=localhost;Database=agriman_test;User=root;Password=root;", serverVersion)
            .Options;

        using var mySqlFarmDb = new FarmDbContext(farmOptions);
        using var mySqlExpDb = new ExpenseDbContext(expOptions);

        var id = 1;
        long longId = 1L;
        var payPattern = "PAY-2026-%";
        var recPattern = "REC-2026-%";

        var lockQueries = new[]
        {
            mySqlExpDb.ExpenseTransactions.FromSqlInterpolated($"SELECT * FROM `expense_transactions` WHERE `id` = {id} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.IncomeTransactions.FromSqlInterpolated($"SELECT * FROM `income_transactions` WHERE `Id` = {longId} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.FinancePayments.FromSqlInterpolated($"SELECT * FROM `finance_payments` WHERE `Id` = {id} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.FinanceReceipts.FromSqlInterpolated($"SELECT * FROM `finance_receipts` WHERE `Id` = {id} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.Database.SqlQuery<string>($"SELECT `PaymentNo` AS `Value` FROM `finance_payments` WHERE `PaymentNo` LIKE {payPattern} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.Database.SqlQuery<string>($"SELECT `ReceiptNo` AS `Value` FROM `finance_receipts` WHERE `ReceiptNo` LIKE {recPattern} FOR UPDATE").ToQueryString()
        };

        foreach (var sql in lockQueries)
        {
            Assert.Contains("FOR UPDATE", sql);
            Assert.DoesNotContain("FROM (", sql);
        }
    }

    public void Dispose()
    {
        _farmDb.Dispose();
        _expenseDb.Dispose();
        _salesDb.Dispose();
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

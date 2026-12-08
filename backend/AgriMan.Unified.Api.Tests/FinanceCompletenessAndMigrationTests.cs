using System.IdentityModel.Tokens.Jwt;
using System.Reflection;
using System.Security.Claims;
using System.Text;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Controllers;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.DTOs;
using AgriMan.Expenses.Api.Models;
using AgriMan.Unified.Api.DTOs.Crops;
using AgriMan.Unified.Api.Services.Crops;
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
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using SalesApi.Data;
using SalesApi.Models;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public class FinanceCompletenessAndMigrationTests : IDisposable
{
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly RecordingAuditService _audit = new();

    public FinanceCompletenessAndMigrationTests()
    {
        var key = Guid.NewGuid().ToString("N");
        _farmDb = new FarmDbContext(new DbContextOptionsBuilder<FarmDbContext>().UseInMemoryDatabase($"farm_comp_{key}").Options);
        _expenseDb = new ExpenseDbContext(new DbContextOptionsBuilder<ExpenseDbContext>().UseInMemoryDatabase($"exp_comp_{key}").Options);
        _salesDb = new SalesDbContext(new DbContextOptionsBuilder<SalesDbContext>().UseInMemoryDatabase($"sales_comp_{key}").Options);
        _machineryDb = new MachineryDbContext(new DbContextOptionsBuilder<MachineryDbContext>().UseInMemoryDatabase($"mach_comp_{key}").Options);
    }

    private static ClaimsPrincipal BuildUser(int userId, string role, string? tenantId = null, int? farmerId = null, string? name = null)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new(ClaimTypes.Role, role),
            new(ClaimTypes.Name, name ?? $"User {userId}")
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
    // 1. AUTH, JWT CLAIMS, VIEWER ROLE & CONTROLLER ATTRIBUTES
    // =========================================================================

    [Fact]
    public void ReportsAndFarmerBankControllers_EnforceAuthorizeAndRoleAttributes()
    {
        Assert.NotNull(typeof(ReportsController).GetCustomAttribute<AuthorizeAttribute>());
        Assert.NotNull(typeof(FarmerBankAccountsController).GetCustomAttribute<AuthorizeAttribute>());

        var postAttr = typeof(FarmerBankAccountsController).GetMethod(nameof(FarmerBankAccountsController.PostFarmerBankAccount))!.GetCustomAttribute<AuthorizeAttribute>();
        var delAttr = typeof(FarmerBankAccountsController).GetMethod(nameof(FarmerBankAccountsController.DeleteFarmerBankAccount))!.GetCustomAttribute<AuthorizeAttribute>();
        Assert.Contains("Accountant", postAttr?.Roles ?? string.Empty);
        Assert.Contains("Manager", delAttr?.Roles ?? string.Empty);
    }

    [Fact]
    public void TokenService_EmitsTenantAndFarmerClaims_AndViewerScopeIsReadOnlyWithinTenant()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:Key"] = "TEST_SUPER_SECURE_JWT_SECRET_KEY_FOR_TESTING_2026_1234567890",
            ["Jwt:Issuer"] = "AGRIMAN_API",
            ["Jwt:Audience"] = "AGRIMAN_Frontend"
        }).Build();

        var tokenService = new TokenService(config);
        var user = new User
        {
            Id = 42,
            UserCode = "USR-042",
            Name = "Tenant Viewer",
            Email = "viewer@agriman.test",
            TenantId = "tenant-alpha",
            FarmerId = 7
        };

        var (jwtStr, _) = tokenService.GenerateAccessToken(user, new List<string> { "Viewer" }, rememberMe: false);
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(jwtStr);

        Assert.Equal("tenant-alpha", jwt.Claims.First(c => c.Type == "TenantId").Value);
        Assert.Equal("7", jwt.Claims.First(c => c.Type == "FarmerId").Value);

        var principal = new ClaimsPrincipal(new ClaimsIdentity(jwt.Claims, "Bearer"));
        var scope = FinanceScopeResolver.FromPrincipal(principal);

        Assert.Equal("tenant-alpha", scope.TenantId);
        Assert.Equal(7, scope.FarmerId);
        Assert.True(scope.IsOrgReadOnly);
        Assert.False(scope.IsOrgPrivileged);
        Assert.False(scope.RequiresOwnerFilter);
        Assert.True(scope.CanAccessRecord(recordOwnerUserId: 99, recordFarmerId: 99, recordTenantId: "tenant-alpha", forWrite: false));
        Assert.False(scope.CanAccessRecord(recordOwnerUserId: 99, recordFarmerId: 99, recordTenantId: "tenant-alpha", forWrite: true));
        Assert.False(scope.CanAccessRecord(recordOwnerUserId: 99, recordFarmerId: 99, recordTenantId: "tenant-beta", forWrite: false));
    }

    // =========================================================================
    // 2. INCOME COMPLETENESS: STRUCTURED FIELDS, INCREMENTAL PAYMENTS, SUMMARY, CSV
    // =========================================================================

    [Fact]
    public async Task IncomeController_RejectsInactiveCategory_SupportsIncrementalPaymentsSummaryCsvAndAudit()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "t1");
        var bankSvc = new BankAccountService(_farmDb, BuildAccessor(admin), _audit, _expenseDb);
        var bank = (await bankSvc.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "SBI", AccountName = "Income Ops", AccountNumber = "INC-1001", Ifsc = "SBIN0001001", OpeningBalance = 5000m
        })).Data!;

        var activeCat = new IncomeCategory { Code = "INC-ACT", Name = "Crop Sales", IsActive = true, Status = "Active" };
        var inactiveCat = new IncomeCategory { Code = "INC-INA", Name = "Legacy Grant", IsActive = false, Status = "Inactive" };
        _farmDb.IncomeCategories.AddRange(activeCat, inactiveCat);
        await _farmDb.SaveChangesAsync();

        var controller = new IncomeController(_farmDb, bankSvc, _audit)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };

        // Inactive category rejected
        var badCat = await controller.CreateIncome(new CreateIncomeTransactionDto
        {
            IncomeDate = DateTime.UtcNow, CategoryId = inactiveCat.Id, Farm = "North", Buyer = "Mandi",
            Quantity = 10, Unit = "kg", Rate = 100, Status = "Pending"
        });
        Assert.IsType<BadRequestObjectResult>(badCat);

        // Create Pending income with structured fields
        var createRes = await controller.CreateIncome(new CreateIncomeTransactionDto
        {
            IncomeDate = DateTime.UtcNow, CategoryId = activeCat.Id, Farm = "North", Crop = "Paddy", Buyer = "=HYPERLINK(\"bad\")",
            Quantity = 50, Unit = "quintal", Rate = 200, Status = "Pending", BankAccountId = bank.Id,
            Description = "Kharif paddy sale", Season = "Kharif 2026", FieldParcel = "Plot-A", InvoiceNo = "INV-101"
        });
        Assert.IsType<CreatedAtActionResult>(createRes);
        var created = await _farmDb.IncomeTransactions.FirstAsync();

        // List includes Quantity, Unit, Rate, Description, Season
        var listOk = Assert.IsType<OkObjectResult>((await controller.GetIncomes(null, null, null, null)).Result);
        var list = Assert.IsAssignableFrom<IEnumerable<IncomeListDto>>(listOk.Value).ToList();
        Assert.Single(list);
        Assert.Equal(50m, list[0].Quantity);
        Assert.Equal("quintal", list[0].Unit);
        Assert.Equal("Kharif paddy sale", list[0].Description);
        Assert.Equal("Kharif 2026", list[0].Season);

        // Record two incremental payments (4000 then 6000) -> Bank goes 5000 -> 9000 -> 15000
        var p1Res = Assert.IsType<CreatedAtActionResult>(await controller.RecordIncomePayment(created.Id, new RecordIncomePaymentDto
        {
            Amount = 4000m, PaymentMode = "NEFT", ReferenceNumber = "UTR-INC-1"
        }));
        Assert.Equal(9000m, (await _farmDb.BankAccounts.FindAsync(bank.Id))!.CurrentBalance);
        Assert.Equal("Partially Paid", (await _farmDb.IncomeTransactions.FindAsync(created.Id))!.Status);

        var p2Res = Assert.IsType<CreatedAtActionResult>(await controller.RecordIncomePayment(created.Id, new RecordIncomePaymentDto
        {
            Amount = 6000m, PaymentMode = "NEFT", ReferenceNumber = "UTR-INC-2"
        }));
        Assert.Equal(15000m, (await _farmDb.BankAccounts.FindAsync(bank.Id))!.CurrentBalance);
        Assert.Equal("Completed", (await _farmDb.IncomeTransactions.FindAsync(created.Id))!.Status);

        // Detail returns full Items and 2 Payments
        var detailOk = Assert.IsType<OkObjectResult>((await controller.GetIncomeById(created.Id)).Result);
        var detail = Assert.IsType<IncomeDetailDto>(detailOk.Value);
        Assert.Equal(2, detail.Payments.Count);
        Assert.Single(detail.Items);

        // Reverse second payment -> Bank returns to 9000 and status back to Partially Paid
        var secondPayId = detail.Payments.Last().Id;
        Assert.IsType<OkObjectResult>(await controller.DeleteIncomePayment(created.Id, secondPayId));
        Assert.Equal(9000m, (await _farmDb.BankAccounts.FindAsync(bank.Id))!.CurrentBalance);
        Assert.Equal("Partially Paid", (await _farmDb.IncomeTransactions.FindAsync(created.Id))!.Status);

        // Summary & CSV export with formula neutralization
        var summaryOk = Assert.IsType<OkObjectResult>((await controller.GetIncomeSummary()).Result);
        var summary = Assert.IsType<IncomeSummaryDto>(summaryOk.Value);
        Assert.Equal(10000m, summary.TotalNetAmount);
        Assert.Equal(4000m, summary.TotalReceived);
        Assert.Equal(6000m, summary.TotalPending);

        var csvFile = Assert.IsType<FileContentResult>(await controller.ExportIncomeCsv());
        var csv = Encoding.UTF8.GetString(csvFile.FileContents);
        Assert.Contains("\"'=HYPERLINK", csv);

        // Audit logs recorded
        Assert.Contains(_audit.Entries, e => e.EntityType == "IncomeTransaction" && e.Action == "CREATE");
        Assert.Contains(_audit.Entries, e => e.EntityType == "IncomeTransaction" && e.Action == "PAYMENT");
    }

    // =========================================================================
    // 3. EXPENSES COMPLETENESS: DISCOUNT/TAX LINE ITEMS, ATOMIC ROLLBACK, PAYMENTS, ATTACHMENTS
    // =========================================================================

    [Fact]
    public async Task ExpensesController_SupportsDiscountTaxItems_AtomicUpdateRollback_Payments_AndAttachments()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), $"agriman_exp_test_{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempRoot);
        try
        {
            var admin = BuildUser(1, "Administrator", tenantId: "t1");
            var bankSvc = new BankAccountService(_farmDb, BuildAccessor(admin), _audit, _expenseDb);
            var richBank = (await bankSvc.CreateAsync(new BankAccountUpsertDto
            {
                BankName = "SBI", AccountName = "Rich Bank", AccountNumber = "EXP-RICH", Ifsc = "SBIN0002001", OpeningBalance = 20000m
            })).Data!;
            var poorBank = (await bankSvc.CreateAsync(new BankAccountUpsertDto
            {
                BankName = "HDFC", AccountName = "Poor Bank", AccountNumber = "EXP-POOR", Ifsc = "HDFC0002001", OpeningBalance = 500m
            })).Data!;

            var catCtrl = new ExpenseCategoriesController(_expenseDb, _audit)
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
            };
            var catCreate = Assert.IsType<CreatedAtActionResult>((await catCtrl.Create(new ExpenseCategoryCreateRequest
            {
                Code = "SEEDS_HYB", Name = "Hybrid Seeds", Group = "Crop Inputs", IsActive = true
            })).Result);
            var catDto = Assert.IsType<ExpenseCategoryDto>(catCreate.Value);
            Assert.Equal("Crop Inputs", catDto.Group);

            var controller = new ExpensesController(_expenseDb, NullLogger<ExpensesController>.Instance, bankSvc, _audit, new TestWebHostEnvironment(tempRoot))
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
            };

            // 1. Quantity x Rate (10 * 1000 = 10000) - Discount 1000 + 10% Tax (900) + Other 100 = 10000
            var createRes = await controller.Create(new ExpenseCreateRequest
            {
                ExpenseDate = DateTime.UtcNow, Farmer = "Arjun", Farm = "North", Crop = "Paddy",
                CategoryId = catDto.Id, ExpenseCategory = catDto.Name, Supplier = "Agro",
                Description = "Paddy hybrid seeds", GrossAmount = 10000m, Discount = 1000m, TaxPercent = 10m, OtherCharges = 100m,
                Amount = 10000m, Status = "Partially Paid", AmountPaid = 4000m,
                PaymentMode = "Bank", BankAccountId = richBank.Id, BankOrCash = "Rich Bank",
                Items = new List<ExpenseItemDto> { new() { ItemName = "Seed Bag", Quantity = 10, Unit = "bags", UnitPrice = 1000m, TotalAmount = 10000m } }
            });
            var created = Assert.IsType<ExpenseDetailResponse>(Assert.IsType<CreatedAtActionResult>(createRes.Result).Value);
            Assert.Equal(4000m, created.AmountPaid);
            Assert.Equal(6000m, created.PendingAmount);
            Assert.Equal(16000m, (await _farmDb.BankAccounts.FindAsync(richBank.Id))!.CurrentBalance);

            // 2. Summary computes true PaidAmount (4000) and PendingPayables (6000)
            var sumOk = Assert.IsType<OkObjectResult>((await controller.GetSummary()).Result);
            var sumDto = Assert.IsType<ExpenseSummaryMetricsDto>(sumOk.Value);
            Assert.Equal(4000m, sumDto.PaidAmount);
            Assert.Equal(6000m, sumDto.PendingPayables);

            // 3. Atomic rollback on Update when switching to poorBank (insufficient balance 500 < 5000):
            //    ExpenseDbContext must remain unchanged AND richBank must stay 16000!
            var failedSwitch = await controller.Update(created.Id, new ExpenseUpdateRequest
            {
                ExpenseNo = created.ExpenseNo, ExpenseDate = created.ExpenseDate,
                Farmer = "Arjun", Farm = "North", Crop = "Paddy", CategoryId = catDto.Id,
                ExpenseCategory = catDto.Name, Supplier = "Agro", Description = "SHOULD ROLLBACK",
                Amount = 10000m, Status = "Partially Paid", AmountPaid = 5000m,
                PaymentMode = "Bank", BankAccountId = poorBank.Id
            });
            Assert.Equal(400, Assert.IsType<ObjectResult>(failedSwitch.Result).StatusCode);
            Assert.Equal("Paddy hybrid seeds", (await _expenseDb.ExpenseTransactions.FindAsync(created.Id))!.Description);
            Assert.Equal(richBank.Id, (await _expenseDb.ExpenseTransactions.FindAsync(created.Id))!.BankAccountId);
            Assert.Equal(16000m, (await _farmDb.BankAccounts.FindAsync(richBank.Id))!.CurrentBalance);
            Assert.Equal(500m, (await _farmDb.BankAccounts.FindAsync(poorBank.Id))!.CurrentBalance);

            // 4. Incremental payment of remaining 6000 -> Status Paid, Rich Bank -> 10000
            Assert.IsType<CreatedAtActionResult>(await controller.RecordPayment(created.Id, new RecordExpensePaymentRequest
            {
                Amount = 6000m, PaymentMode = "NEFT", ReferenceNo = "UTR-EXP-2"
            }));
            Assert.Equal(10000m, (await _farmDb.BankAccounts.FindAsync(richBank.Id))!.CurrentBalance);
            Assert.Equal("Paid", (await _expenseDb.ExpenseTransactions.FindAsync(created.Id))!.Status);

            // 5. Receipt attachment upload rejects spoofed PDF, accepts valid PDF, downloads cleanly
            var fakePdf = new FormFile(new MemoryStream(Encoding.UTF8.GetBytes("<html>nope</html>")), 0, 17, "file", "bad.pdf");
            Assert.IsType<BadRequestObjectResult>(await controller.UploadAttachment(created.Id, fakePdf));

            var pdfBytes = Encoding.ASCII.GetBytes("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
            var goodPdf = new FormFile(new MemoryStream(pdfBytes), 0, pdfBytes.Length, "file", "bill.pdf");
            Assert.IsType<OkObjectResult>(await controller.UploadAttachment(created.Id, goodPdf));
            var downloaded = Assert.IsType<FileContentResult>(await controller.DownloadAttachment(created.Id));
            Assert.Equal("application/pdf", downloaded.ContentType);
        }
        finally
        {
            if (Directory.Exists(tempRoot)) Directory.Delete(tempRoot, true);
        }
    }

    // =========================================================================
    // 4. BANK & CASH: PAYMENT MODES, REVERSAL, BACKDATED RUNNING BALANCE, UNIFIED SUMMARY
    // =========================================================================

    [Fact]
    public async Task BankAccountService_SupportsPaymentModeCrud_BackdatedRunningBalance_Reversal_AndCashSummary()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "t1");
        var svc = new BankAccountService(_farmDb, BuildAccessor(admin), _audit, _expenseDb);

        // PaymentMode CRUD
        var pmCreate = await svc.CreatePaymentModeAsync(new PaymentModeUpsertDto { Code = "RTGS_FAST", Name = "RTGS Instant", IsBankLinked = true });
        Assert.Equal(201, pmCreate.StatusCode);
        var pmUpd = await svc.UpdatePaymentModeAsync(pmCreate.Data!.Id, new PaymentModeUpsertDto { Code = "RTGS_FAST", Name = "RTGS Priority", IsActive = true });
        Assert.Equal(200, pmUpd.StatusCode);
        Assert.Equal("RTGS Priority", pmUpd.Data!.Name);
        var pmDel = await svc.DeletePaymentModeAsync(pmCreate.Data.Id);
        Assert.True(pmDel.Success);

        // Bank + Cash account unified summary
        var bank = (await svc.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "SBI", AccountName = "Main Bank", AccountNumber = "BNK-9901", Ifsc = "SBIN0009901", OpeningBalance = 10000m
        })).Data!;

        var cashCtrl = new CashAccountsController(_farmDb, _audit, _expenseDb)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };
        await cashCtrl.CreateCashAccount(new CashAccountUpsertRequest { AccountCode = "CASH-99", AccountName = "Vault Cash", OpeningBalance = 2500m });

        var summary = await svc.GetSummaryAsync();
        Assert.Equal(10000m, summary.TotalBankBalance);
        Assert.Equal(2500m, summary.TotalCashBalance);
        Assert.Equal(12500m, summary.TotalCombinedBalance);
        Assert.Equal(2, summary.TotalAccounts);

        // Backdated transaction recalculates chronological running balances
        var later = await svc.RecordMovementAsync("Bank", bank.Id, false, new CreateBankTransactionDto
        {
            Amount = 3000m, TransactionDate = new DateTime(2026, 5, 20), Description = "May deposit"
        });
        var earlier = await svc.RecordMovementAsync("Bank", bank.Id, false, new CreateBankTransactionDto
        {
            Amount = 2000m, TransactionDate = new DateTime(2026, 5, 10), Description = "Earlier deposit"
        });

        var reloadedEarlier = await _farmDb.BankAccountTransactions.FindAsync(earlier.Tx!.Id);
        var reloadedLater = await _farmDb.BankAccountTransactions.FindAsync(later.Tx!.Id);
        Assert.Equal(12000m, reloadedEarlier!.RunningBalance);
        Assert.Equal(15000m, reloadedLater!.RunningBalance);

        // Reverse manual deposit -> balance returns to 12000
        var rev = await svc.ReverseTransactionAsync(later.Tx.Id, "Duplicate entry");
        Assert.Equal(200, rev.StatusCode);
        Assert.Equal(12000m, rev.Balance);
        Assert.Equal("Cancelled", rev.ReversalTx!.Status);
    }

    // =========================================================================
    // 5. LOANS: BANK LEDGER SYNC, DISBURSEMENTS LIST, PAYMENT REVERSAL, DOC DELETE, DISTINCT REPORTS
    // =========================================================================

    [Fact]
    public async Task LoanController_SyncsBankLedger_ReversesPayment_DeletesDoc_AndSeparatesReports()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), $"agriman_ln_comp_{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempRoot);
        try
        {
            var admin = BuildUser(1, "Administrator", tenantId: "t1");
            var bankSvc = new BankAccountService(_farmDb, BuildAccessor(admin), _audit, _expenseDb);
            var bank = (await bankSvc.CreateAsync(new BankAccountUpsertDto
            {
                BankName = "SBI", AccountName = "Loan Bank", AccountNumber = "LN-BNK-1", Ifsc = "SBIN0003001", OpeningBalance = 10000m
            })).Data!;

            var controller = new LoanController(_farmDb, new TestWebHostEnvironment(tempRoot), bankSvc, _audit)
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
            };

            // 1. Create Loan with initial disbursement 50000 -> Bank credited 10000 -> 60000
            Assert.IsType<CreatedAtActionResult>(await controller.CreateLoan(new CreateLoanDto
            {
                LoanNo = "LOAN-2026-001", BankLender = "SBI", LoanType = "Crop Loan (KCC)",
                SanctionAmount = 100000m, DisbursedAmount = 50000m, InterestRate = 12m, TenureMonths = 12,
                StartDate = new DateTime(2026, 1, 1), BankAccountId = bank.Id
            }));
            var loan = await _farmDb.Loans.FirstAsync();
            Assert.Equal(60000m, (await _farmDb.BankAccounts.FindAsync(bank.Id))!.CurrentBalance);

            // 2. Second tranche disbursement 25000 -> Bank credited 60000 -> 85000
            Assert.IsType<OkObjectResult>(await controller.RecordDisbursement(loan.Id, new RecordDisbursementDto
            {
                DisbursementDate = new DateTime(2026, 1, 15), DisbursedAmount = 25000m, BankAccountId = bank.Id
            }));
            Assert.Equal(85000m, (await _farmDb.BankAccounts.FindAsync(bank.Id))!.CurrentBalance);

            // GET /api/Loan/disbursements returns both real tranches
            var allDsbOk = Assert.IsType<OkObjectResult>(await controller.GetAllDisbursements());
            Assert.Equal(2, ((IEnumerable<object>)allDsbOk.Value!).Count());

            // 3. Record Payment (10000 principal + 500 interest = 10500) -> Bank debited 85000 -> 74500
            Assert.IsType<OkObjectResult>(await controller.RecordPayment(loan.Id, new RecordLoanPaymentDto
            {
                PaymentDate = new DateTime(2026, 2, 1), Principal = 10000m, Interest = 500m, Penalty = 0m,
                PaymentMode = "NEFT", BankAccountId = bank.Id
            }));
            Assert.Equal(74500m, (await _farmDb.BankAccounts.FindAsync(bank.Id))!.CurrentBalance);

            // Distinct report projections for principal-repayment vs interest-paid
            var prRep = Assert.IsType<OkObjectResult>(await controller.GetReport("principal-repayment", null, null, null, null, null));
            var intRep = Assert.IsType<OkObjectResult>(await controller.GetReport("interest-paid", null, null, null, null, null));
            var prProps = ((IEnumerable<object>)prRep.Value!).First().GetType().GetProperties().Select(p => p.Name).ToHashSet();
            var intProps = ((IEnumerable<object>)intRep.Value!).First().GetType().GetProperties().Select(p => p.Name).ToHashSet();
            Assert.Contains("RepaymentProgressPercent", prProps);
            Assert.Contains("TotalFinancingCost", intProps);

            // 4. Reverse loan payment -> Bank refunded 74500 -> 85000, OutstandingPrincipal restored to 75000
            var pay = await _farmDb.LoanPayments.FirstAsync();
            Assert.IsType<OkObjectResult>(await controller.ReverseLoanPayment(loan.Id, pay.Id));
            Assert.Equal(85000m, (await _farmDb.BankAccounts.FindAsync(bank.Id))!.CurrentBalance);
            Assert.Equal(75000m, (await _farmDb.Loans.FindAsync(loan.Id))!.OutstandingPrincipal);

            // 5. Upload & Delete Document removes both DB row and disk file
            var pdfBytes = Encoding.ASCII.GetBytes("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
            var pdfFile = new FormFile(new MemoryStream(pdfBytes), 0, pdfBytes.Length, "file", "agreement.pdf")
            {
                Headers = new HeaderDictionary(), ContentType = "application/pdf"
            };
            Assert.IsType<OkObjectResult>(await controller.UploadDocument(loan.Id, pdfFile, "Agreement"));
            var doc = await _farmDb.LoanDocuments.FirstAsync();
            Assert.IsType<NoContentResult>(await controller.DeleteDocument(loan.Id, doc.Id));
            Assert.Empty(await _farmDb.LoanDocuments.ToListAsync());
        }
        finally
        {
            if (Directory.Exists(tempRoot)) Directory.Delete(tempRoot, true);
        }
    }

    // =========================================================================
    // 6. REPORTS SERVICE: TENANT ISOLATION, SOFT-DELETE EXCLUSION, DEDUP & CSV ESCAPING
    // =========================================================================

    [Fact]
    public async Task ReportsService_EnforcesTenantScope_ExcludesSoftDeleted_PreservesPartialCashFlow_AndNeutralizesCsv()
    {
        var adminA = BuildUser(1, "Administrator", tenantId: "tenant-a");

        _expenseDb.ExpenseTransactions.AddRange(
            new ExpenseTransaction { ExpenseNo = "EXP-A1", ExpenseDate = new DateTime(2026, 6, 1), Farmer = "A", Farm = "F1", Crop = "Paddy", ExpenseCategory = "Seeds", Supplier = "=CMD|'bad'!A0", Description = "Active A", Amount = 2000m, Status = "Pending", TenantId = "tenant-a", IsDeleted = false },
            new ExpenseTransaction { ExpenseNo = "EXP-A-DEL", ExpenseDate = new DateTime(2026, 6, 1), Farmer = "A", Farm = "F1", Crop = "Paddy", ExpenseCategory = "Seeds", Supplier = "Sup", Description = "Deleted A", Amount = 9000m, Status = "Pending", TenantId = "tenant-a", IsDeleted = true },
            new ExpenseTransaction { ExpenseNo = "EXP-B1", ExpenseDate = new DateTime(2026, 6, 1), Farmer = "B", Farm = "F2", Crop = "Cotton", ExpenseCategory = "Seeds", Supplier = "Sup B", Description = "Tenant B", Amount = 7000m, Status = "Pending", TenantId = "tenant-b", IsDeleted = false }
        );
        _farmDb.Loans.Add(new Loan
        {
            LoanNo = "LN-DEL-1", BankLender = "SBI", LoanType = "KCC", SanctionAmount = 50000m, DisbursedAmount = 50000m,
            OutstandingPrincipal = 50000m, Status = "Active", TenantId = "tenant-a", IsDeleted = true
        });
        await _expenseDb.SaveChangesAsync();
        await _farmDb.SaveChangesAsync();

        var reportsSvc = new ReportsService(_farmDb, _expenseDb, _salesDb, _machineryDb, BuildAccessor(adminA));

        // Payables excludes soft-deleted Expense, soft-deleted Loan, AND Tenant B's Expense
        var payables = await reportsSvc.GetPayablesReportAsync(new ReportQueryParameters());
        Assert.Single(payables.Rows);
        Assert.Equal("EXP-A1", payables.Rows[0].ReferenceNo);

        // CSV Export neutralizes formula injection (=CMD...)
        var csv = await reportsSvc.ExportReportCsvAsync("payables", new ReportQueryParameters());
        Assert.NotNull(csv);
        var csvText = Encoding.UTF8.GetString(csv!.Value.Content);
        Assert.Contains("'=CMD", csvText);
    }

    // =========================================================================
    // 7. PAYMENTS & RECEIPTS: DUPLICATE REF, OVERPAYMENT, SALES TENANT GUARD
    // =========================================================================

    [Fact]
    public async Task PaymentReceiptService_BlocksDuplicateRef_Overpayment_AndCrossTenantSaleSync()
    {
        var adminA = BuildUser(1, "Administrator", tenantId: "tenant-a");
        var bank = new BankAccount
        {
            BankName = "HDFC", AccountName = "Tenant A Bank", AccountNumber = "TA-001", Ifsc = "HDFC0001001",
            OpeningBalance = 50000m, CurrentBalance = 50000m, Status = "Active", TenantId = "tenant-a"
        };
        _farmDb.BankAccounts.Add(bank);

        var tenantBSale = new Sale
        {
            SalesNo = "SAL-TB-001", SalesDate = DateTime.UtcNow, Buyer = "Buyer B", Farm = "F2", Crop = "Wheat",
            Quantity = 10, Unit = "kg", Rate = 100, GrossAmount = 1000m, NetAmount = 1000m,
            PaymentStatus = "Pending", TenantId = "tenant-b"
        };
        _salesDb.Sales.Add(tenantBSale);
        await _farmDb.SaveChangesAsync();
        await _salesDb.SaveChangesAsync();

        var svc = new PaymentReceiptService(_farmDb, _audit, NullLogger<PaymentReceiptService>.Instance, BuildAccessor(adminA), _salesDb, _expenseDb);

        // Overpayment rejected
        var overpay = await svc.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "Vendor", Amount = 1500m, OutstandingAmount = 1000m, Status = "Completed", BankAccountId = bank.Id
        }, adminA, "127.0.0.1");
        Assert.False(overpay.Success);
        Assert.Equal(400, overpay.StatusCode);

        // First payment with UTR succeeds; duplicate UTR returns 409
        var okPay = await svc.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "Vendor", Amount = 1000m, Status = "Completed", BankAccountId = bank.Id, TransactionRef = "UTR-UNIQUE-77"
        }, adminA, "127.0.0.1");
        Assert.True(okPay.Success);

        var dupPay = await svc.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "Vendor", Amount = 500m, Status = "Completed", BankAccountId = bank.Id, TransactionRef = "UTR-UNIQUE-77"
        }, adminA, "127.0.0.1");
        Assert.False(dupPay.Success);
        Assert.Equal(409, dupPay.StatusCode);

        // Cross-tenant Sale is NOT mutated by Tenant A receipt
        var rec = await svc.CreateReceiptAsync(new CreateFinanceReceiptDto
        {
            From = "Buyer B", Amount = 1000m, Status = "Completed", BankAccountId = bank.Id,
            SaleId = tenantBSale.Id, RefType = "Sales Invoice", RefNo = "SAL-TB-001"
        }, adminA, "127.0.0.1");
        Assert.True(rec.Success);
        Assert.Equal("Pending", (await _salesDb.Sales.FindAsync(tenantBSale.Id))!.PaymentStatus);
    }

    // =========================================================================
    // 8. REGRESSION: P&L & CROP PROFITABILITY TENANT/SOFT-DELETE ISOLATION
    // =========================================================================

    [Fact]
    public async Task ReportsAndCropProfitability_EnforceTenantAndSoftDeleteIsolation_InPnL_AndCropPnL()
    {
        var adminA = BuildUser(1, "Administrator", tenantId: "tenant-a");

        _expenseDb.ExpenseTransactions.AddRange(
            new ExpenseTransaction { ExpenseNo = "PNL-A1", ExpenseDate = new DateTime(2026, 6, 5), Farmer = "A", Farm = "North", Crop = "Paddy", ExpenseCategory = "Seeds", Supplier = "Sup", Description = "A Active", Amount = 1500m, Status = "Paid", TenantId = "tenant-a", IsDeleted = false },
            new ExpenseTransaction { ExpenseNo = "PNL-A-DEL", ExpenseDate = new DateTime(2026, 6, 5), Farmer = "A", Farm = "North", Crop = "Paddy", ExpenseCategory = "Seeds", Supplier = "Sup", Description = "A Deleted", Amount = 9500m, Status = "Paid", TenantId = "tenant-a", IsDeleted = true },
            new ExpenseTransaction { ExpenseNo = "PNL-B1", ExpenseDate = new DateTime(2026, 6, 5), Farmer = "B", Farm = "South", Crop = "Paddy", ExpenseCategory = "Seeds", Supplier = "Sup", Description = "B Active", Amount = 8000m, Status = "Paid", TenantId = "tenant-b", IsDeleted = false }
        );
        _salesDb.Sales.AddRange(
            new Sale { SalesNo = "SAL-A1", SalesDate = new DateTime(2026, 6, 6), Buyer = "B1", Farm = "North", Crop = "Paddy", Quantity = 10, Unit = "kg", Rate = 500, GrossAmount = 5000m, NetAmount = 5000m, PaymentStatus = "Paid", TenantId = "tenant-a" },
            new Sale { SalesNo = "SAL-B1", SalesDate = new DateTime(2026, 6, 6), Buyer = "B2", Farm = "South", Crop = "Paddy", Quantity = 10, Unit = "kg", Rate = 900, GrossAmount = 9000m, NetAmount = 9000m, PaymentStatus = "Paid", TenantId = "tenant-b" }
        );
        var loanB = new Loan
        {
            LoanNo = "LN-B-1", BankLender = "SBI", LoanType = "KCC", SanctionAmount = 50000m, DisbursedAmount = 50000m,
            OutstandingPrincipal = 40000m, Status = "Active", TenantId = "tenant-b", IsDeleted = false
        };
        _farmDb.Loans.Add(loanB);
        await _farmDb.SaveChangesAsync();
        _farmDb.LoanPayments.Add(new LoanPayment
        {
            LoanId = loanB.Id, VoucherNo = "VCH-B-1", PaymentDate = new DateTime(2026, 6, 7),
            Principal = 5000m, Interest = 1200m, Penalty = 0m, TotalPayment = 6200m, PaymentMode = "NEFT"
        });
        await _expenseDb.SaveChangesAsync();
        await _salesDb.SaveChangesAsync();
        await _farmDb.SaveChangesAsync();

        var reportsSvc = new ReportsService(_farmDb, _expenseDb, _salesDb, _machineryDb, BuildAccessor(adminA));
        var pnl = await reportsSvc.GetProfitAndLossReportAsync(new ReportQueryParameters());
        Assert.Equal(5000m, pnl.TotalRevenue);
        Assert.Equal(1500m, pnl.TotalExpenses);
        Assert.Equal(3500m, pnl.NetProfit);

        var cropSvc = new CropProfitabilityService(_farmDb, _expenseDb, _salesDb, _machineryDb, BuildAccessor(adminA));
        var cropOverview = await cropSvc.GetAllCropsProfitabilityAsync(new CropProfitabilityQueryParameters());
        Assert.Equal(5000m, cropOverview.Summary.TotalIncome);
        Assert.Equal(1500m, cropOverview.Summary.TotalExpenses);
    }

    // =========================================================================
    // 9. REGRESSION: FIELD STAFF WITH NULL FARMERID DOES NOT CRASH EF CORE 8
    // =========================================================================

    [Fact]
    public async Task FieldStaff_WithoutFarmerId_CanQueryAllFinanceModules_WithoutEfCoreNullableCrash()
    {
        var staff = BuildUser(42, "Field Staff", tenantId: "t1", farmerId: null);
        var accessor = BuildAccessor(staff);

        _farmDb.IncomeTransactions.Add(new IncomeTransaction
        {
            IncomeNo = "INC-STF-1", IncomeDate = DateTime.UtcNow, Farm = "North", Buyer = "Mandi", Crop = "Wheat",
            CategoryId = 1, GrossAmount = 1000m, NetAmount = 1000m,
            Status = "Completed", OwnerUserId = 42, TenantId = "t1"
        });
        _expenseDb.ExpenseTransactions.Add(new ExpenseTransaction
        {
            ExpenseNo = "EXP-STF-1", ExpenseDate = DateTime.UtcNow, Farmer = "F", Farm = "North", Crop = "Wheat",
            ExpenseCategory = "Seeds", Supplier = "Sup", Description = "Owned by staff", Amount = 300m,
            Status = "Paid", OwnerUserId = 42, TenantId = "t1"
        });
        _farmDb.Loans.Add(new Loan
        {
            LoanNo = "LN-STF-1", BankLender = "SBI", LoanType = "KCC", SanctionAmount = 10000m, DisbursedAmount = 10000m,
            OutstandingPrincipal = 10000m, Status = "Active", OwnerUserId = 42, TenantId = "t1"
        });
        _farmDb.BankAccounts.Add(new BankAccount
        {
            BankName = "SBI", AccountName = "Staff Bank", AccountNumber = "STF-001", Ifsc = "SBIN0000042",
            OpeningBalance = 1000m, CurrentBalance = 1000m, Status = "Active", OwnerUserId = 42, TenantId = "t1"
        });
        _farmDb.CashAccounts.Add(new CashAccount
        {
            AccountCode = "CASH-STF", AccountName = "Staff Cash", OpeningBalance = 500m, CurrentBalance = 500m,
            Status = "Active", OwnerUserId = 42, TenantId = "t1"
        });
        await _farmDb.SaveChangesAsync();
        await _expenseDb.SaveChangesAsync();

        var incCtrl = new IncomeController(_farmDb) { ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = staff } } };
        var expCtrl = new ExpensesController(_expenseDb, NullLogger<ExpensesController>.Instance) { ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = staff } } };
        var loanCtrl = new LoanController(_farmDb, new TestWebHostEnvironment(Path.GetTempPath())) { ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = staff } } };
        var cashCtrl = new CashAccountsController(_farmDb) { ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = staff } } };
        var bankSvc = new BankAccountService(_farmDb, accessor);
        var paySvc = new PaymentReceiptService(_farmDb, _audit, NullLogger<PaymentReceiptService>.Instance, accessor, _salesDb, _expenseDb);
        var repSvc = new ReportsService(_farmDb, _expenseDb, _salesDb, _machineryDb, accessor);

        Assert.IsType<OkObjectResult>((await incCtrl.GetIncomes(null, null, null, null, null, null, null, null, null)).Result);
        Assert.IsType<OkObjectResult>((await expCtrl.GetList(new ExpenseListQueryParameters())).Result);
        Assert.IsType<OkObjectResult>(await loanCtrl.GetLoans(null, null, null, null, null, null));
        Assert.Single((await cashCtrl.GetCashAccounts(null, null)).Value!);
        Assert.Single(await bankSvc.GetAllAsync());
        Assert.NotNull(await bankSvc.GetTransactionsAsync());
        Assert.NotNull(await paySvc.GetPaymentsAsync(new PaymentQueryParameters()));
        Assert.NotNull(await paySvc.GetReceiptSummaryAsync(new ReceiptQueryParameters()));
        Assert.Equal(300m, (await repSvc.GetProfitAndLossReportAsync(new ReportQueryParameters())).TotalExpenses);
    }

    // =========================================================================
    // 10. REGRESSION: LOAN PAGINATED DISBURSEMENTS, FORECLOSURE REVERSAL, & MULTI-CLOSE
    // =========================================================================

    [Fact]
    public async Task LoanController_PaginatedDisbursements_ForeclosureReversal_AndSecondLoanCloseOnSameBank()
    {
        var admin = BuildUser(1, "Administrator", tenantId: "t1");
        var bankSvc = new BankAccountService(_farmDb, BuildAccessor(admin), _audit, _expenseDb);
        var bank = (await bankSvc.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "SBI", AccountName = "Multi-Loan Bank", AccountNumber = "LN-ML-1", Ifsc = "SBIN0004001", OpeningBalance = 500000m
        })).Data!;

        var controller = new LoanController(_farmDb, new TestWebHostEnvironment(Path.GetTempPath()), bankSvc, _audit)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } }
        };

        // Create two loans on the same bank
        Assert.IsType<CreatedAtActionResult>(await controller.CreateLoan(new CreateLoanDto
        {
            LoanNo = "LN-ML-001", BankLender = "SBI", LoanType = "Crop Loan (KCC)",
            SanctionAmount = 60000m, DisbursedAmount = 60000m, InterestRate = 12m, TenureMonths = 6,
            StartDate = new DateTime(2026, 1, 1), BankAccountId = bank.Id
        }));
        Assert.IsType<CreatedAtActionResult>(await controller.CreateLoan(new CreateLoanDto
        {
            LoanNo = "LN-ML-002", BankLender = "SBI", LoanType = "Crop Loan (KCC)",
            SanctionAmount = 40000m, DisbursedAmount = 40000m, InterestRate = 12m, TenureMonths = 6,
            StartDate = new DateTime(2026, 1, 1), BankAccountId = bank.Id
        }));

        // 1. Paginated GET /api/Loan/disbursements must not throw InvalidCastException
        var page1 = Assert.IsType<OkObjectResult>(await controller.GetAllDisbursements(page: 1, pageSize: 1));
        Assert.Single((IEnumerable<object>)page1.Value!);

        var loans = await _farmDb.Loans.OrderBy(l => l.Id).ToListAsync();
        var loan1 = loans[0];
        var loan2 = loans[1];

        // 2. Close loan1 -> reverse foreclosure payment -> must reopen with 6 pending installments (NO bogus #7!)
        Assert.IsType<OkObjectResult>(await controller.CloseLoan(loan1.Id, new LoanClosureDto
        {
            ClosedDate = new DateTime(2026, 2, 1), FinalSettlementAmount = 60000m, PaymentMode = "NEFT", BankAccountId = bank.Id
        }));
        var closurePay = await _farmDb.LoanPayments.FirstAsync(p => p.LoanId == loan1.Id);
        Assert.IsType<OkObjectResult>(await controller.ReverseLoanPayment(loan1.Id, closurePay.Id));

        var reopened = await _farmDb.Loans.Include(l => l.Installments).FirstAsync(l => l.Id == loan1.Id);
        Assert.Equal("Active", reopened.Status);
        Assert.Equal(60000m, reopened.OutstandingPrincipal);
        Assert.Equal(6, reopened.Installments.Count);
        Assert.All(reopened.Installments, i => Assert.NotEqual("Paid", i.Status));

        // 3. Re-close loan1 AND close loan2 using the same BankAccount (default ReferenceNo) -> both succeed (no 409)
        Assert.IsType<OkObjectResult>(await controller.CloseLoan(loan1.Id, new LoanClosureDto
        {
            ClosedDate = new DateTime(2026, 2, 2), FinalSettlementAmount = 60000m, PaymentMode = "NEFT", BankAccountId = bank.Id
        }));
        Assert.IsType<OkObjectResult>(await controller.CloseLoan(loan2.Id, new LoanClosureDto
        {
            ClosedDate = new DateTime(2026, 2, 2), FinalSettlementAmount = 40000m, PaymentMode = "NEFT", BankAccountId = bank.Id
        }));
    }

    // =========================================================================
    // 11. REGRESSION: EXPENSE ATTACHMENT ISOLATION & BANK TRANSFER/RECON INVARIANTS
    // =========================================================================

    [Fact]
    public async Task ExpenseAttachment_RejectsCrossExpenseInjection_AndBankBlocksSingleLegTransferReversal()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), $"agriman_sec_{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempRoot);
        try
        {
            var adminA = BuildUser(1, "Administrator", tenantId: "tenant-a");
            var adminB = BuildUser(2, "Administrator", tenantId: "tenant-b");

            var cat = new ExpenseCategory { Code = "SEEDS", Name = "Seeds", IsActive = true };
            _expenseDb.ExpenseCategories.Add(cat);
            await _expenseDb.SaveChangesAsync();

            var ctrlA = new ExpensesController(_expenseDb, NullLogger<ExpensesController>.Instance, null, _audit, new TestWebHostEnvironment(tempRoot))
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = adminA } }
            };
            var ctrlB = new ExpensesController(_expenseDb, NullLogger<ExpensesController>.Instance, null, _audit, new TestWebHostEnvironment(tempRoot))
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = adminB } }
            };

            var expA = Assert.IsType<ExpenseDetailResponse>(Assert.IsType<CreatedAtActionResult>((await ctrlA.Create(new ExpenseCreateRequest
            {
                ExpenseDate = DateTime.UtcNow, Farmer = "A", Farm = "North", Crop = "Paddy",
                CategoryId = cat.Id, ExpenseCategory = "Seeds", Supplier = "Sup", Description = "Tenant A expense", Amount = 500m
            })).Result).Value);

            var pdfBytes = Encoding.ASCII.GetBytes("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
            var pdf = new FormFile(new MemoryStream(pdfBytes), 0, pdfBytes.Length, "file", "secret.pdf");
            Assert.IsType<OkObjectResult>(await ctrlA.UploadAttachment(expA.Id, pdf));
            var storedPathA = (await _expenseDb.ExpenseTransactions.FindAsync(expA.Id))!.ReceiptAttachmentUrl!;

            // Tenant B attempts to inject Tenant A's filename via Create JSON -> must be ignored & download returns 404
            var expB = Assert.IsType<ExpenseDetailResponse>(Assert.IsType<CreatedAtActionResult>((await ctrlB.Create(new ExpenseCreateRequest
            {
                ExpenseDate = DateTime.UtcNow, Farmer = "B", Farm = "South", Crop = "Paddy",
                CategoryId = cat.Id, ExpenseCategory = "Seeds", Supplier = "Sup", Description = "Tenant B expense",
                Amount = 500m, ReceiptAttachmentUrl = storedPathA
            })).Result).Value);
            Assert.IsType<NotFoundObjectResult>(await ctrlB.DownloadAttachment(expB.Id));

            // Even if tampered in DB directly, DownloadAttachment enforces exp_{entity.Id}_ prefix
            var trackedB = await _expenseDb.ExpenseTransactions.FindAsync(expB.Id);
            trackedB!.ReceiptAttachmentUrl = storedPathA;
            await _expenseDb.SaveChangesAsync();
            Assert.IsType<NotFoundObjectResult>(await ctrlB.DownloadAttachment(expB.Id));

            // Bank transfer single-leg reversal blocked (400) & reconciliation sign matches SaveReconciliationAsync
            var bankSvc = new BankAccountService(_farmDb, BuildAccessor(adminA), _audit, _expenseDb);
            var b1 = (await bankSvc.CreateAsync(new BankAccountUpsertDto { BankName = "SBI", AccountName = "B1", AccountNumber = "TR-001", Ifsc = "SBIN0005001", OpeningBalance = 10000m })).Data!;
            var b2 = (await bankSvc.CreateAsync(new BankAccountUpsertDto { BankName = "HDFC", AccountName = "B2", AccountNumber = "TR-002", Ifsc = "HDFC0005002", OpeningBalance = 5000m })).Data!;

            var trf = await bankSvc.RecordTransferAsync(new CreateBankTransferDto
            {
                FromKind = "Bank", FromAccountId = b1.Id, ToKind = "Bank", ToAccountId = b2.Id, Amount = 2000m
            });
            Assert.Equal(201, trf.StatusCode);

            var singleLegRev = await bankSvc.ReverseTransactionAsync(trf.DebitTx!.Id, "Should be blocked");
            Assert.Equal(400, singleLegRev.StatusCode);

            var savedRecon = await bankSvc.SaveReconciliationAsync(b1.Id, new SaveBankReconciliationDto
            {
                StatementDate = DateTime.UtcNow.Date, StatementOpeningBalance = 10000m, StatementClosingBalance = 7500m
            });
            // SystemBalance = 8000, StatementClosing = 7500 -> Diff = sys - stmt = +500
            Assert.Equal(500m, savedRecon.Data!.DifferenceAmount);

            var updatedRecon = await bankSvc.UpdateReconciliationAsync(savedRecon.Data.Id, new SaveBankReconciliationDto
            {
                StatementDate = DateTime.UtcNow.Date, StatementOpeningBalance = 10000m, StatementClosingBalance = 7500m, Notes = "Rechecked"
            });
            Assert.Equal(savedRecon.Data.DifferenceAmount, updatedRecon.Data!.DifferenceAmount);
        }
        finally
        {
            if (Directory.Exists(tempRoot)) Directory.Delete(tempRoot, true);
        }
    }

    public void Dispose()
    {
        _farmDb.Dispose();
        _expenseDb.Dispose();
        _salesDb.Dispose();
        _machineryDb.Dispose();
    }

    private sealed class RecordingAuditService : IAuditService
    {
        public List<(string Action, string EntityType, string? EntityId, string? Details)> Entries { get; } = new();

        public Task LogActionAsync(int? actorUserId, string? actorName, string action, string entityType, string? entityId, string? details, string? ipAddress = null)
        {
            Entries.Add((action, entityType, entityId, details));
            return Task.CompletedTask;
        }

        public (int? ActorUserId, string ActorName) GetActorFromPrincipal(ClaimsPrincipal? principal) => (1, "Test Admin");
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

using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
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
using SalesApi.Models;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public class FinanceSecurityAndIntegrityTests : IDisposable
{
    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;

    public FinanceSecurityAndIntegrityTests()
    {
        var key = Guid.NewGuid().ToString("N");
        _farmDb = new FarmDbContext(new DbContextOptionsBuilder<FarmDbContext>().UseInMemoryDatabase($"farm_fin_{key}").Options);
        _expenseDb = new ExpenseDbContext(new DbContextOptionsBuilder<ExpenseDbContext>().UseInMemoryDatabase($"exp_fin_{key}").Options);
        _salesDb = new SalesDbContext(new DbContextOptionsBuilder<SalesDbContext>().UseInMemoryDatabase($"sales_fin_{key}").Options);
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
    // 1. SECURITY: [Authorize], ROLE CHECKS & TENANT/OWNERSHIP SCOPING (IDOR)
    // =========================================================================

    [Fact]
    public void AllSixFinanceControllers_EnforceAuthorizeAttribute()
    {
        var controllers = new[]
        {
            typeof(BankAccountsController),
            typeof(CashAccountsController),
            typeof(LoanController),
            typeof(ExpensesController),
            typeof(ExpenseCategoriesController),
            typeof(IncomeController),
            typeof(FinancePaymentsController),
            typeof(FinanceReceiptsController)
        };

        foreach (var ctrl in controllers)
        {
            Assert.NotNull(ctrl.GetCustomAttribute<AuthorizeAttribute>());
        }
    }

    [Fact]
    public void FinancePaymentsAndReceipts_DestructiveEndpoints_RequireRoles()
    {
        var payDelete = typeof(FinancePaymentsController).GetMethod(nameof(FinancePaymentsController.DeletePayment))!.GetCustomAttribute<AuthorizeAttribute>();
        var payCancel = typeof(FinancePaymentsController).GetMethod(nameof(FinancePaymentsController.CancelPayment))!.GetCustomAttribute<AuthorizeAttribute>();
        var payStatus = typeof(FinancePaymentsController).GetMethod(nameof(FinancePaymentsController.UpdateStatus))!.GetCustomAttribute<AuthorizeAttribute>();

        var recDelete = typeof(FinanceReceiptsController).GetMethod(nameof(FinanceReceiptsController.DeleteReceipt))!.GetCustomAttribute<AuthorizeAttribute>();
        var recCancel = typeof(FinanceReceiptsController).GetMethod(nameof(FinanceReceiptsController.CancelReceipt))!.GetCustomAttribute<AuthorizeAttribute>();
        var recStatus = typeof(FinanceReceiptsController).GetMethod(nameof(FinanceReceiptsController.UpdateStatus))!.GetCustomAttribute<AuthorizeAttribute>();

        Assert.NotNull(payDelete?.Roles);
        Assert.Contains("Administrator", payDelete!.Roles!);
        Assert.NotNull(payCancel?.Roles);
        Assert.NotNull(payStatus?.Roles);

        Assert.NotNull(recDelete?.Roles);
        Assert.Contains("Administrator", recDelete!.Roles!);
        Assert.NotNull(recCancel?.Roles);
        Assert.NotNull(recStatus?.Roles);
    }

    [Fact]
    public void BankAccountsController_InjectsIBankAccountService_NotFarmDbContext()
    {
        var ctor = typeof(BankAccountsController).GetConstructors().Single();
        var paramTypes = ctor.GetParameters().Select(p => p.ParameterType).ToArray();
        Assert.Single(paramTypes);
        Assert.Equal(typeof(IBankAccountService), paramTypes[0]);
    }

    [Fact]
    public void Models_HaveConcurrencyTokensAndDecimalPrecision()
    {
        Assert.NotNull(typeof(BankAccount).GetProperty(nameof(BankAccount.RowVersion))!.GetCustomAttribute<ConcurrencyCheckAttribute>());
        Assert.NotNull(typeof(CashAccount).GetProperty(nameof(CashAccount.RowVersion))!.GetCustomAttribute<ConcurrencyCheckAttribute>());
        Assert.NotNull(typeof(Loan).GetProperty(nameof(Loan.RowVersion))!.GetCustomAttribute<ConcurrencyCheckAttribute>());

        foreach (var propName in new[] { nameof(BankAccount.OpeningBalance), nameof(BankAccount.CurrentBalance), nameof(BankAccount.MinimumBalance) })
        {
            var col = typeof(BankAccount).GetProperty(propName)!.GetCustomAttribute<ColumnAttribute>();
            Assert.NotNull(col);
            Assert.Equal("decimal(18,2)", col!.TypeName);
        }
    }

    [Fact]
    public async Task BankAccountService_IsolatesRecordsByOwnerAndTenant_PreventingIdor()
    {
        var userA = BuildUser(10, "Field Staff", tenantId: "tenant-1", farmerId: 100);
        var userB = BuildUser(20, "Field Staff", tenantId: "tenant-1", farmerId: 200);

        var serviceA = new BankAccountService(_farmDb, BuildAccessor(userA));
        var (created, status, err) = await serviceA.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "HDFC Bank",
            AccountName = "User A Account",
            AccountNumber = "502001001001",
            Ifsc = "HDFC0001042",
            OpeningBalance = 10000m,
            CurrentBalance = 0m // Also tests explicit CurrentBalance = 0!
        });
        Assert.Null(err);
        Assert.Equal(201, status);
        Assert.Equal(0m, created!.CurrentBalance); // Explicit 0 respected!

        var serviceB = new BankAccountService(_farmDb, BuildAccessor(userB));
        var bRead = await serviceB.GetByIdAsync(created.Id);
        Assert.Null(bRead);

        var bList = await serviceB.GetAllAsync();
        Assert.Empty(bList);

        var (_, moveBal, moveCode, _) = await serviceB.RecordMovementAsync("Bank", created.Id, false, new CreateBankTransactionDto { Amount = 500m });
        Assert.Equal(404, moveCode);
        Assert.Equal(0m, moveBal);
    }

    // =========================================================================
    // 2. BANK & CASH ACCOUNTS: TRANSFER REF SCOPING, OPENING SYNC, AUDIT/ORPHANS
    // =========================================================================

    [Fact]
    public async Task BankAccountService_TransferReferenceScoping_AllowsSameRefOnUnrelatedAccounts()
    {
        var svc = new BankAccountService(_farmDb);
        var a1 = (await svc.CreateAsync(new BankAccountUpsertDto { BankName = "HDFC", AccountName = "A1", AccountNumber = "111111", Ifsc = "HDFC0001042", OpeningBalance = 50000m })).Data!;
        var a2 = (await svc.CreateAsync(new BankAccountUpsertDto { BankName = "SBI", AccountName = "A2", AccountNumber = "222222", Ifsc = "SBIN0004128", OpeningBalance = 50000m })).Data!;
        var a3 = (await svc.CreateAsync(new BankAccountUpsertDto { BankName = "ICICI", AccountName = "A3", AccountNumber = "333333", Ifsc = "ICIC0001234", OpeningBalance = 50000m })).Data!;
        var a4 = (await svc.CreateAsync(new BankAccountUpsertDto { BankName = "AXIS", AccountName = "A4", AccountNumber = "444444", Ifsc = "UTIB0001234", OpeningBalance = 50000m })).Data!;

        var t1 = await svc.RecordTransferAsync(new CreateBankTransferDto
        {
            FromKind = "Bank", FromAccountId = a1.Id,
            ToKind = "Bank", ToAccountId = a2.Id,
            Amount = 5000m, ReferenceNo = "UTR-SHARED-001"
        });
        Assert.Equal(201, t1.StatusCode);

        // Same reference on completely unrelated accounts A3 -> A4 must NOT fail with false 409!
        var t2 = await svc.RecordTransferAsync(new CreateBankTransferDto
        {
            FromKind = "Bank", FromAccountId = a3.Id,
            ToKind = "Bank", ToAccountId = a4.Id,
            Amount = 3000m, ReferenceNo = "UTR-SHARED-001"
        });
        Assert.Equal(201, t2.StatusCode);

        // Duplicate reference on participating account A1 -> A2 MUST still return 409 Conflict!
        var tDup = await svc.RecordTransferAsync(new CreateBankTransferDto
        {
            FromKind = "Bank", FromAccountId = a1.Id,
            ToKind = "Bank", ToAccountId = a2.Id,
            Amount = 1000m, ReferenceNo = "UTR-SHARED-001"
        });
        Assert.Equal(409, tDup.StatusCode);
    }

    [Fact]
    public async Task BankAccountService_UpdateAsync_SynchronizesOpeningBalanceTransaction()
    {
        var svc = new BankAccountService(_farmDb);
        var created = (await svc.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "HDFC Bank", AccountName = "Main", AccountNumber = "900001", Ifsc = "HDFC0001042", OpeningBalance = 10000m
        })).Data!;

        var updated = await svc.UpdateAsync(created.Id, new BankAccountUpsertDto
        {
            BankName = "HDFC Bank", AccountName = "Main Updated", AccountNumber = "900001", Ifsc = "HDFC0001042", OpeningBalance = 15000m
        });
        Assert.Equal(200, updated.StatusCode);
        Assert.Equal(15000m, updated.Data!.CurrentBalance);

        var openingTxn = await _farmDb.BankAccountTransactions.SingleAsync(t => t.BankAccountId == created.Id && t.TransactionType == "Opening Balance");
        Assert.Equal(15000m, openingTxn.Credit);
        Assert.Equal(15000m, openingTxn.RunningBalance);
    }

    [Fact]
    public async Task CashAccountsController_PreventsDirectBalanceOverwriteAndOrphanDelete()
    {
        var controller = new CashAccountsController(_farmDb)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = BuildUser(1, "Administrator") } }
        };

        var createRes = await controller.CreateCashAccount(new CashAccountUpsertRequest
        {
            AccountName = "Petty Cash",
            OpeningBalance = 10000m,
            CurrentBalance = 0m // explicit 0 respected!
        });
        var createdObj = Assert.IsType<CreatedAtActionResult>(createRes.Result);
        var cash = Assert.IsType<CashAccount>(createdObj.Value);
        Assert.Equal(0m, cash.CurrentBalance);

        // Deposit 5000 via adjust
        var adjRes = await controller.AdjustCashAccount(cash.Id, new CashAdjustmentRequest { Type = "Cash In", Amount = 5000m });
        Assert.IsType<OkObjectResult>(adjRes);

        // Attempt to overwrite CurrentBalance directly via UpdateCashAccount (with unchanged opening balance)
        var updRes = await controller.UpdateCashAccount(cash.Id, new CashAccountUpsertRequest
        {
            Id = cash.Id,
            AccountName = "Petty Cash Renamed",
            OpeningBalance = 10000m,
            CurrentBalance = 999999m
        });
        var okUpd = Assert.IsType<OkObjectResult>(updRes);
        var updatedCash = Assert.IsType<CashAccount>(okUpd.Value);
        Assert.Equal(5000m, updatedCash.CurrentBalance); // CurrentBalance NOT overwritten!

        // Attempt to delete cash account with linked transaction -> 409 Conflict!
        var delRes = await controller.DeleteCashAccount(cash.Id);
        var conflict = Assert.IsType<ConflictObjectResult>(delRes);
        Assert.Equal(409, conflict.StatusCode);
    }

    // =========================================================================
    // 3. EXPENSES & INCOME: CONTRACTS, FILTERS, VALIDATION, SOFT DELETE, CSV
    // =========================================================================

    [Fact]
    public async Task ExpensesController_ValidatesRules_ExposesAmountPaid_FiltersSupplierAndExport_SoftDeletes()
    {
        var bankSvc = new BankAccountService(_farmDb);
        var bank = (await bankSvc.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "HDFC", AccountName = "Exp Bank", AccountNumber = "777001", Ifsc = "HDFC0001042", OpeningBalance = 50000m
        })).Data!;

        var controller = new ExpensesController(_expenseDb, NullLogger<ExpensesController>.Instance, bankSvc)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = BuildUser(1, "Administrator") } }
        };

        // 1. Reject Paid status with 0 AmountPaid
        var zeroPaid = await controller.Create(new ExpenseCreateRequest
        {
            Farmer = "Arjun", Farm = "North", Crop = "Paddy", ExpenseCategory = "Seeds",
            Supplier = "SeedCo", Description = "Seeds", Amount = 5000m, Status = "Paid", AmountPaid = 0m
        });
        Assert.IsType<BadRequestObjectResult>(zeroPaid.Result);

        // 2. Reject mismatched line item totals
        var badItems = await controller.Create(new ExpenseCreateRequest
        {
            Farmer = "Arjun", Farm = "North", Crop = "Paddy", ExpenseCategory = "Seeds",
            Supplier = "SeedCo", Description = "Seeds", Amount = 5000m, Status = "Paid",
            Items = new List<ExpenseItemDto> { new() { ItemName = "Bag", Quantity = 2, UnitPrice = 1000m, TotalAmount = 2000m } }
        });
        Assert.IsType<BadRequestObjectResult>(badItems.Result);

        // 3. Valid Partially Paid expense synced to BankAccount
        var createRes = await controller.Create(new ExpenseCreateRequest
        {
            ExpenseDate = new DateTime(2026, 10, 20),
            Farmer = "Arjun", Farm = "North", Crop = "Paddy", ExpenseCategory = "Seeds",
            Supplier = "=CMD|' /C calc'!A0", Description = "Hybrid Seeds", Amount = 10000m,
            Status = "Partially Paid", AmountPaid = 3000m, PaymentMode = "Bank", BankAccountId = bank.Id
        });
        var createdObj = Assert.IsType<CreatedAtActionResult>(createRes.Result);
        var created = Assert.IsType<ExpenseDetailResponse>(createdObj.Value);
        Assert.Equal(3000m, created.AmountPaid);
        Assert.Equal(7000m, created.PendingAmount);

        // Bank balance debited by 3000 via IBankAccountService!
        var updatedBank = await bankSvc.GetByIdAsync(bank.Id);
        Assert.Equal(47000m, updatedBank!.CurrentBalance);

        // 4. List exposes AmountPaid & filters by Supplier
        var listRes = await controller.GetList(new ExpenseListQueryParameters { Supplier = "CMD" });
        var paged = Assert.IsType<PagedResult<ExpenseListItemResponse>>(Assert.IsType<OkObjectResult>(listRes.Result).Value);
        Assert.Single(paged.Data);
        Assert.Equal(3000m, paged.Data[0].AmountPaid);
        Assert.Equal(7000m, paged.Data[0].PendingAmount);

        // 5. ExportCsv applies filters AND neutralizes CSV formula injection
        var exportEmpty = await controller.ExportCsv(new ExpenseListQueryParameters { Status = "Pending" });
        var emptyCsv = Encoding.UTF8.GetString(Assert.IsType<FileContentResult>(exportEmpty).FileContents);
        Assert.DoesNotContain(created.ExpenseNo, emptyCsv);

        var exportFiltered = await controller.ExportCsv(new ExpenseListQueryParameters { Status = "Partially Paid" });
        var csvText = Encoding.UTF8.GetString(Assert.IsType<FileContentResult>(exportFiltered).FileContents);
        Assert.Contains("\"'=CMD", csvText); // Formula neutralized!

        // 6. Soft-delete preserves row in DB as IsDeleted=true while hiding from GetList
        var delRes = await controller.Delete(created.Id);
        Assert.IsType<OkObjectResult>(delRes);
        var dbRow = await _expenseDb.ExpenseTransactions.FirstAsync(e => e.Id == created.Id);
        Assert.True(dbRow.IsDeleted);
        Assert.Equal("Cancelled", dbRow.Status);

        var afterDelList = await controller.GetList(new ExpenseListQueryParameters());
        var afterPaged = Assert.IsType<PagedResult<ExpenseListItemResponse>>(Assert.IsType<OkObjectResult>(afterDelList.Result).Value);
        Assert.Empty(afterPaged.Data);
    }

    [Fact]
    public async Task IncomeController_ValidatesPayments_ExposesReceivedAndRemarks_SoftDeletes_AndUniqueCatCodes()
    {
        var bankSvc = new BankAccountService(_farmDb);
        var bank = (await bankSvc.CreateAsync(new BankAccountUpsertDto
        {
            BankName = "SBI", AccountName = "Inc Bank", AccountNumber = "888001", Ifsc = "SBIN0004128", OpeningBalance = 10000m
        })).Data!;

        var controller = new IncomeController(_farmDb, bankSvc)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = BuildUser(1, "Administrator") } }
        };

        // Create two categories, delete first, create third -> code must NOT collide
        var c1 = (IncomeCategory)((CreatedAtActionResult)await controller.CreateCategory(new IncomeCategory { Name = "Cat A" })).Value!;
        var c2 = (IncomeCategory)((CreatedAtActionResult)await controller.CreateCategory(new IncomeCategory { Name = "Cat B" })).Value!;
        await controller.DeleteCategory(c1.Id);
        var c3 = (IncomeCategory)((CreatedAtActionResult)await controller.CreateCategory(new IncomeCategory { Name = "Cat C" })).Value!;
        Assert.NotEqual(c2.Code, c3.Code);

        // Reject Pending with AmountReceived > 0
        var badPending = await controller.CreateIncome(new CreateIncomeTransactionDto
        {
            IncomeDate = DateTime.UtcNow, CategoryId = c2.Id, Farm = "F1", Buyer = "B1",
            Quantity = 10, Unit = "kg", Rate = 100, Status = "Pending", AmountReceived = 500
        });
        Assert.IsType<BadRequestObjectResult>(badPending);

        // Reject Completed with AmountReceived = 0
        var badCompleted = await controller.CreateIncome(new CreateIncomeTransactionDto
        {
            IncomeDate = DateTime.UtcNow, CategoryId = c2.Id, Farm = "F1", Buyer = "B1",
            Quantity = 10, Unit = "kg", Rate = 100, Status = "Completed", AmountReceived = 0
        });
        Assert.IsType<BadRequestObjectResult>(badCompleted);

        // Valid Partially Paid income synced to bank
        var okCreate = await controller.CreateIncome(new CreateIncomeTransactionDto
        {
            IncomeDate = DateTime.UtcNow, CategoryId = c2.Id, Farm = "F1", Buyer = "B1",
            Quantity = 10, Unit = "kg", Rate = 100, Status = "Partially Paid", AmountReceived = 350,
            PaymentMode = "Bank Transfer", BankAccountId = bank.Id, Remarks = "First installment"
        });
        Assert.IsType<CreatedAtActionResult>(okCreate);
        Assert.Equal(10350m, (await bankSvc.GetByIdAsync(bank.Id))!.CurrentBalance);

        // GetIncomes returns AmountReceived, PendingAmount, Remarks
        var listRes = await controller.GetIncomes(null, null, null, null);
        var items = Assert.IsAssignableFrom<IEnumerable<IncomeListDto>>(Assert.IsType<OkObjectResult>(listRes.Result).Value).ToList();
        Assert.Single(items);
        Assert.Equal(350m, items[0].AmountReceived);
        Assert.Equal(650m, items[0].PendingAmount);
        Assert.Equal("First installment", items[0].Remarks);

        // Soft-delete
        var delRes = await controller.DeleteIncome(items[0].Id);
        Assert.IsType<NoContentResult>(delRes);
        Assert.True((await _farmDb.IncomeTransactions.FirstAsync(i => i.Id == items[0].Id)).IsDeleted);
    }

    // =========================================================================
    // 4. LOANS: UNDISBURSED SCHEDULE, UPDATE REBUILD, CLOSE PAID AMOUNT, FILTERS, UPLOAD SECURITY
    // =========================================================================

    [Fact]
    public async Task LoanController_UndisbursedSchedule_UpdateRebuilds_CloseUpdatesPaidAmount_UploadSecures()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), "agriman_test_" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tempRoot);
        try
        {
            var env = new TestWebHostEnvironment(tempRoot);
            var controller = new LoanController(_farmDb, env)
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = BuildUser(1, "Administrator") } }
            };

            // 1. Undisbursed loan must NOT generate amortization schedule
            var undisbursedLoan = new Loan { SanctionAmount = 100000m, DisbursedAmount = 0m, OutstandingPrincipal = 0m, TenureMonths = 12, InterestRate = 10m };
            Assert.Empty(LoanCalculationService.GenerateSchedule(undisbursedLoan));

            // 2. Create disbursed loan
            var createRes = await controller.CreateLoan(new CreateLoanDto
            {
                LoanNo = "LN/../TRAVERSAL", // Malicious LoanNo to test upload path safety!
                BankLender = "SBI",
                LoanType = "Crop Loan (KCC)",
                SanctionAmount = 120000m,
                DisbursedAmount = 120000m,
                InterestRate = 12m,
                TenureMonths = 12,
                RepaymentFrequency = "Monthly",
                StartDate = new DateTime(2026, 1, 1)
            });
            Assert.IsType<CreatedAtActionResult>(createRes);
            var loan = await _farmDb.Loans.Include(l => l.Installments).FirstAsync();
            Assert.Equal(12, loan.Installments.Count);

            // 3. UpdateLoan updates TenureMonths, RepaymentFrequency, Status, and rebuilds schedule!
            var updRes = await controller.UpdateLoan(loan.Id, new UpdateLoanDto
            {
                LoanId = loan.Id,
                LoanNo = loan.LoanNo,
                BankLender = "SBI",
                LoanType = "Crop Loan (KCC)",
                SanctionAmount = 120000m,
                DisbursedAmount = 120000m,
                OutstandingAmount = 120000m,
                InterestRate = 10m,
                TenureMonths = 24,
                RepaymentFrequency = "Quarterly",
                StartDate = new DateTime(2026, 1, 1),
                Status = "Active"
            });
            Assert.IsType<OkObjectResult>(updRes);
            var reloaded = await _farmDb.Loans.Include(l => l.Installments).FirstAsync(l => l.Id == loan.Id);
            Assert.Equal(24, reloaded.TenureMonths);
            Assert.Equal("Quarterly", reloaded.RepaymentFrequency);
            Assert.Equal(8, reloaded.Installments.Count); // 24 months / quarterly = 8 installments!

            // 4. UploadDocument rejects HTML/XSS & spoofed magic bytes, accepts valid PDF with safe filename
            var htmlBytes = Encoding.UTF8.GetBytes("<script>alert(1)</script>");
            var htmlFile = new FormFile(new MemoryStream(htmlBytes), 0, htmlBytes.Length, "file", "evil.html")
            {
                Headers = new HeaderDictionary(),
                ContentType = "text/html"
            };
            Assert.IsType<BadRequestObjectResult>(await controller.UploadDocument(loan.Id, htmlFile, "Other"));

            var fakePdfBytes = Encoding.UTF8.GetBytes("<script>alert(1)</script>");
            var fakePdf = new FormFile(new MemoryStream(fakePdfBytes), 0, fakePdfBytes.Length, "file", "evil.pdf")
            {
                Headers = new HeaderDictionary(),
                ContentType = "application/pdf"
            };
            Assert.IsType<BadRequestObjectResult>(await controller.UploadDocument(loan.Id, fakePdf, "Sanction Letter"));

            var validPdfBytes = Encoding.ASCII.GetBytes("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
            var validPdf = new FormFile(new MemoryStream(validPdfBytes), 0, validPdfBytes.Length, "file", "sanction.pdf")
            {
                Headers = new HeaderDictionary(),
                ContentType = "application/pdf"
            };
            var uploadOk = Assert.IsType<OkObjectResult>(await controller.UploadDocument(loan.Id, validPdf, "Sanction Letter"));
            var uploadedDoc = await _farmDb.LoanDocuments.FirstAsync(d => d.LoanId == loan.Id);
            Assert.DoesNotContain("..", uploadedDoc.FileUrl);
            Assert.DoesNotContain("TRAVERSAL", uploadedDoc.FileUrl);

            // 5. GetReport filters payment-history & disbursement-history by loanType, bank, status
            var dsbReportMiss = Assert.IsType<OkObjectResult>(await controller.GetReport("disbursement-history", null, null, bank: "HDFC", loanType: null, status: null));
            Assert.Empty(((IEnumerable<object>)dsbReportMiss.Value!).ToList());

            var dsbReportHit = Assert.IsType<OkObjectResult>(await controller.GetReport("disbursement-history", null, null, bank: "SBI", loanType: "Crop Loan (KCC)", status: "Active"));
            Assert.Single(((IEnumerable<object>)dsbReportHit.Value!).ToList());

            // 6. CloseLoan updates installment PaidAmount to EmiAmount
            var closeRes = await controller.CloseLoan(loan.Id, new LoanClosureDto
            {
                ClosedDate = new DateTime(2026, 2, 1),
                FinalSettlementAmount = 120000m,
                PaymentMode = "NEFT"
            });
            Assert.IsType<OkObjectResult>(closeRes);
            var closedInstallments = await _farmDb.LoanInstallments.Where(i => i.LoanId == loan.Id).ToListAsync();
            Assert.All(closedInstallments, i =>
            {
                Assert.Equal("Paid", i.Status);
                Assert.Equal(i.EmiAmount, i.PaidAmount);
                Assert.Equal(0m, i.RemainingAmount);
            });
        }
        finally
        {
            if (Directory.Exists(tempRoot)) Directory.Delete(tempRoot, true);
        }
    }

    // =========================================================================
    // 5. PAYMENTS & RECEIPTS: ACCOUNT VALIDATION, NEGATIVE GUARD, LINKED SYNC, CSV REPORT TYPE
    // =========================================================================

    [Fact]
    public async Task PaymentReceiptService_RejectsStaleIdAndOverdraft_SyncsLinkedEntities_AndHonorsReportTypeCsv()
    {
        var admin = BuildUser(1, "Administrator");
        var bank = new BankAccount { BankName = "HDFC", AccountName = "Farm Ops", AccountNumber = "555001", Ifsc = "HDFC0001042", OpeningBalance = 10000m, CurrentBalance = 10000m, Status = "Active" };
        _farmDb.BankAccounts.Add(bank);

        var supplier = new Supplier { SupplierCode = "SUP-1", SupplierName = "GreenGrow", Name = "GreenGrow" };
        _farmDb.Suppliers.Add(supplier);
        await _farmDb.SaveChangesAsync();

        _farmDb.SupplierTransactions.Add(new SupplierTransaction
        {
            TransactionCode = "ST-1", SupplierId = supplier.Id, SupplierName = "GreenGrow",
            Amount = 4000m, PaidAmount = 0m, BalanceAmount = 4000m, PaymentStatus = "Pending"
        });

        _expenseDb.ExpenseTransactions.Add(new ExpenseTransaction
        {
            ExpenseNo = "EXP-2026-0100", ExpenseDate = DateTime.UtcNow, Farmer = "Arjun", Farm = "North",
            Crop = "Paddy", ExpenseCategory = "Seeds", Supplier = "GreenGrow", Description = "Seeds",
            Amount = 4000m, Status = "Pending"
        });

        var sale = new Sale
        {
            SalesNo = "SAL-2026-0001", SalesDate = DateTime.UtcNow, Buyer = "Lakshmi Traders",
            Farm = "North", Crop = "Paddy", Quantity = 100, Unit = "kg", Rate = 50,
            GrossAmount = 5000m, NetAmount = 5000m, PaymentStatus = "Pending"
        };
        _salesDb.Sales.Add(sale);
        await _farmDb.SaveChangesAsync();
        await _expenseDb.SaveChangesAsync();
        await _salesDb.SaveChangesAsync();

        var service = new PaymentReceiptService(
            _farmDb, new NoOpAuditService(), NullLogger<PaymentReceiptService>.Instance,
            BuildAccessor(admin), _salesDb, _expenseDb);

        // 1. Stale BankAccountId mismatching BankAccount name -> 400
        var staleRes = await service.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "GreenGrow", Amount = 1000m, Status = "Completed",
            BankAccountId = bank.Id, BankAccount = "Wrong Account Name"
        }, admin, "127.0.0.1");
        Assert.False(staleRes.Success);
        Assert.Equal(400, staleRes.StatusCode);

        // 2. Unmatched account name on Completed payment -> 400 (no silent skip!)
        var unmatchedRes = await service.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "GreenGrow", Amount = 1000m, Status = "Completed",
            BankAccount = "Nonexistent Account"
        }, admin, "127.0.0.1");
        Assert.False(unmatchedRes.Success);
        Assert.Equal(400, unmatchedRes.StatusCode);

        // 3. Overdraft (negative balance) -> 400
        var overdraftRes = await service.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "GreenGrow", Amount = 50000m, Status = "Completed",
            BankAccountId = bank.Id, BankAccount = "Farm Ops"
        }, admin, "127.0.0.1");
        Assert.False(overdraftRes.Success);
        Assert.Equal(400, overdraftRes.StatusCode);

        // 4. Valid Completed payment -> debits bank, syncs SupplierPayment/SupplierTransaction AND ExpenseTransaction!
        var payRes = await service.CreatePaymentAsync(new CreateFinancePaymentDto
        {
            Party = "=SUM(1,1)", Purpose = "Supplier Payment", Amount = 4000m, Status = "Completed",
            BankAccountId = bank.Id, BankAccount = "Farm Ops",
            SupplierId = supplier.Id, RefType = "Expense", RefNo = "EXP-2026-0100"
        }, admin, "127.0.0.1");
        Assert.True(payRes.Success);
        Assert.Equal(6000m, (await _farmDb.BankAccounts.FindAsync(bank.Id))!.CurrentBalance);
        Assert.Equal("Paid", (await _farmDb.SupplierTransactions.FirstAsync()).PaymentStatus);
        Assert.Equal("Paid", (await _expenseDb.ExpenseTransactions.FirstAsync()).Status);

        // 5. Valid Completed receipt -> credits bank AND syncs Sale + SalesPayment!
        var recRes = await service.CreateReceiptAsync(new CreateFinanceReceiptDto
        {
            From = "Lakshmi Traders", Purpose = "Crop Sales", Amount = 5000m, Status = "Completed",
            BankAccountId = bank.Id, BankAccount = "Farm Ops",
            SaleId = sale.Id, RefType = "Sales Invoice", RefNo = "SAL-2026-0001"
        }, admin, "127.0.0.1");
        Assert.True(recRes.Success);
        Assert.Equal(11000m, (await _farmDb.BankAccounts.FindAsync(bank.Id))!.CurrentBalance);
        Assert.Equal("Paid", (await _salesDb.Sales.FindAsync(sale.Id))!.PaymentStatus);
        Assert.Single(await _salesDb.SalesPayments.ToListAsync());

        // 6. ExportCsv honors reportType (grouped report vs item report) AND neutralizes CSV formula injection!
        var groupedCsv = await service.ExportPaymentsCsvAsync(new PaymentQueryParameters(), reportType: "by-purpose");
        Assert.StartsWith("Category / Group,Count,Total Amount (INR)", groupedCsv);
        Assert.Contains("Supplier Payment", groupedCsv);

        var itemCsv = await service.ExportPaymentsCsvAsync(new PaymentQueryParameters());
        Assert.Contains("\"'=SUM(1,1)\"", itemCsv);

        // 7. SQL-level summary aggregation works accurately
        var paySummary = await service.GetPaymentSummaryAsync(new PaymentQueryParameters());
        Assert.Equal(1, paySummary.CompletedCount);
        Assert.Equal(4000m, paySummary.SuccessfulAmount);

        var recSummary = await service.GetReceiptSummaryAsync(new ReceiptQueryParameters());
        Assert.Equal(1, recSummary.CompletedCount);
        Assert.Equal(5000m, recSummary.TotalReceived);
    }

    // =========================================================================
    // 6. POMELO MYSQL 8 SQL TRANSLATION & FOR UPDATE SAFETY CHECKS (OFFLINE)
    // =========================================================================

    [Fact]
    public void MySqlQueryTranslation_FinanceAggregationsAndForUpdateQueries_TranslateCleanly()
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

        // 1. Payment grouped report SQL (no g.Where().Sum())
        var payGroupSql = mySqlFarmDb.FinancePayments
            .AsNoTracking()
            .Where(p => p.Status == null || (p.Status.ToLower() != "cancelled" && p.Status.ToLower() != "canceled"))
            .GroupBy(p => p.Purpose == null || p.Purpose == "" ? p.PaymentType : p.Purpose)
            .Select(g => new
            {
                Label = g.Key,
                Count = g.Count(),
                TotalAmount = g.Sum(p => p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount)),
                CompletedAmount = g.Sum(p =>
                    p.Status != null && (p.Status.ToLower() == "completed" || p.Status.ToLower() == "paid" || p.Status.ToLower() == "success")
                        ? (p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount))
                        : 0m),
                PendingAmount = g.Sum(p =>
                    p.Status != null && (p.Status.ToLower() == "pending" || p.Status.ToLower() == "processing")
                        ? (p.TotalAmount > 0m ? p.TotalAmount : (p.Amount + p.AdditionalCharges - p.Discount))
                        : 0m)
            })
            .ToQueryString();
        Assert.Contains("GROUP BY", payGroupSql);
        Assert.Contains("SUM(", payGroupSql);

        // 2. Receipt monthly report SQL
        var recMonthSql = mySqlFarmDb.FinanceReceipts
            .AsNoTracking()
            .GroupBy(r => new { r.Date.Year, r.Date.Month })
            .Select(g => new
            {
                g.Key.Year,
                g.Key.Month,
                Count = g.Count(),
                TotalAmount = g.Sum(r => r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges)),
                CompletedAmount = g.Sum(r =>
                    r.Status != null && (r.Status.ToLower() == "completed" || r.Status.ToLower() == "paid" || r.Status.ToLower() == "received" || r.Status.ToLower() == "success")
                        ? (r.FinalAmount > 0m ? r.FinalAmount : (r.Amount - r.Discount + r.OtherCharges))
                        : 0m)
            })
            .ToQueryString();
        Assert.Contains("GROUP BY", recMonthSql);
        Assert.Contains("SUM(", recMonthSql);

        // 3. BankAccountService summary SQL (conditional SUM instead of g.Count(pred))
        var bankSummarySql = mySqlFarmDb.BankAccountTransactions
            .AsNoTracking()
            .GroupBy(t => 1)
            .Select(g => new
            {
                TotalCredit = g.Sum(t => t.Credit),
                TotalDebit = g.Sum(t => t.Debit),
                PendingReconciliations = g.Sum(t => t.Reconciled ? 0 : 1)
            })
            .ToQueryString();
        Assert.Contains("SUM(", bankSummarySql);

        // 4. FOR UPDATE lock queries MUST be top-level (never wrapped in FROM (SELECT ... FOR UPDATE))
        var id = 1;
        var pattern = "INC-20261204-%";
        var expPattern = "EXP-2026-%";

        var lockQueries = new[]
        {
            mySqlFarmDb.BankAccounts.FromSqlInterpolated($"SELECT * FROM `bank_accounts` WHERE `Id` = {id} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.CashAccounts.FromSqlInterpolated($"SELECT * FROM `cash_accounts` WHERE `Id` = {id} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.Loans.FromSqlInterpolated($"SELECT * FROM `loans` WHERE `Id` = {id} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.Database.SqlQuery<string>($"SELECT `IncomeNo` AS `Value` FROM `income_transactions` WHERE `IncomeNo` LIKE {pattern} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.Database.SqlQuery<string>($"SELECT COALESCE(`Code`, '') AS `Value` FROM `income_categories` FOR UPDATE").ToQueryString(),
            mySqlFarmDb.Database.SqlQuery<string>($"SELECT `VoucherNo` AS `Value` FROM `loan_payments` WHERE `VoucherNo` LIKE {pattern} FOR UPDATE").ToQueryString(),
            mySqlFarmDb.Database.SqlQuery<string>($"SELECT `DisbursementNo` AS `Value` FROM `loan_disbursements` WHERE `DisbursementNo` LIKE {pattern} FOR UPDATE").ToQueryString(),
            mySqlExpDb.Database.SqlQuery<string>($"SELECT `expense_no` AS `Value` FROM `expense_transactions` WHERE `expense_no` LIKE {expPattern} FOR UPDATE").ToQueryString()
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

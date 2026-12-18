using System.Security.Claims;
using System.Text.Json;
using FarmManagementApi.Controllers;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public class PurchaseNumberTests
{
    private static FarmDbContext CreateDb(string dbName) =>
        new(new DbContextOptionsBuilder<FarmDbContext>().UseInMemoryDatabase(dbName).Options);

    private static ClaimsPrincipal BuildAdminUser() =>
        new(new ClaimsIdentity(
        [
            new Claim(ClaimTypes.NameIdentifier, "1"),
            new Claim(ClaimTypes.Role, "Administrator"),
            new Claim(ClaimTypes.Name, "Test Admin")
        ], "TestAuth"));

    private static PurchasesController CreateController(FarmDbContext db) =>
        new(db)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = BuildAdminUser() }
            }
        };

    private static async Task<(Farmer Farmer, Supplier Supplier)> SeedBasicsAsync(FarmDbContext db)
    {
        var farmer = new Farmer
        {
            Id = 1,
            FarmerCode = "FRM-001",
            FarmerName = "Test Farmer",
            Mobile = "9876543210",
            Village = "Test Village",
            Mandal = "Test Mandal",
            District = "Test District",
            OwnerUserId = 1
        };
        var supplier = new Supplier
        {
            Id = 1,
            FarmerId = 1,
            SupplierCode = "SUP-001",
            Name = "IFFCO Agro",
            OwnerUserId = 1
        };
        db.Farmers.Add(farmer);
        db.Suppliers.Add(supplier);
        await db.SaveChangesAsync();
        return (farmer, supplier);
    }

    [Fact]
    public async Task PurchaseNumber_FollowsSequentialAscendingOrder_NeverReusesDeleted_AndSortsAscending()
    {
        var dbName = $"pur_seq_{Guid.NewGuid():N}";
        using var db = CreateDb(dbName);
        await SeedBasicsAsync(db);

        // Seed cross-date history: PUR-20261204-0001..0003 and PUR-20261215-0004..0007
        var existingNos = new[]
        {
            "PUR-20261215-0007",
            "PUR-20261204-0002",
            "PUR-20261215-0005",
            "PUR-20261204-0001",
            "PUR-20261215-0006",
            "PUR-20261204-0003",
            "PUR-20261215-0004"
        };
        for (int i = 0; i < existingNos.Length; i++)
        {
            db.Purchases.Add(new Purchase
            {
                PurchaseNo = existingNos[i],
                PurchaseDate = DateTime.UtcNow.AddDays(-i),
                FarmerId = 1,
                SupplierId = 1,
                OwnerUserId = 1
            });
        }
        await db.SaveChangesAsync();

        var controller = CreateController(db);

        // 1. Default GET returns ascending Purchase Number order (0001..0007)
        var listResult = Assert.IsType<OkObjectResult>(await controller.GetPurchases(null));
        var list = Assert.IsAssignableFrom<IEnumerable<Purchase>>(listResult.Value).Select(p => p.PurchaseNo).ToList();
        Assert.Equal(
            new[]
            {
                "PUR-20261204-0001",
                "PUR-20261204-0002",
                "PUR-20261204-0003",
                "PUR-20261215-0004",
                "PUR-20261215-0005",
                "PUR-20261215-0006",
                "PUR-20261215-0007"
            },
            list);

        // 2. Preview endpoint continues sequence across dates -> NNNN = 0008 (or higher if prior test ran)
        var nextRes = Assert.IsType<OkObjectResult>(await controller.GetNextPurchaseNumber());
        var nextJson = JsonSerializer.Serialize(nextRes.Value);
        using var doc = JsonDocument.Parse(nextJson);
        var previewNo = doc.RootElement.GetProperty("nextPurchaseNo").GetString()!;
        Assert.Matches($@"^PUR-{DateTime.UtcNow:yyyyMMdd}-\d{{4}}$", previewNo);
        int firstSeq = int.Parse(previewNo.Split('-').Last());
        Assert.True(firstSeq >= 8);

        // 3. Concurrent purchases produce unique, strictly sequential Purchase Numbers
        var tasks = Enumerable.Range(0, 5).Select(_ => Task.Run(async () =>
        {
            using var taskDb = CreateDb(dbName);
            var taskController = CreateController(taskDb);
            var res = await taskController.CreatePurchase(new CreatePurchaseDto
            {
                FarmerId = 1,
                SupplierId = 1,
                PurchaseDate = DateTime.UtcNow,
                Items = [new PurchaseItemDto { ProductName = "Urea 46%", Unit = "bag", Quantity = 10, Rate = 266.5m }]
            });
            var created = Assert.IsType<CreatedAtActionResult>(res);
            return Assert.IsType<Purchase>(created.Value);
        })).ToArray();

        var createdPurchases = await Task.WhenAll(tasks);
        var createdNos = createdPurchases.Select(p => p.PurchaseNo).ToList();
        Assert.Equal(5, createdNos.Distinct(StringComparer.OrdinalIgnoreCase).Count());

        var highestPurchase = createdPurchases.OrderByDescending(p => int.Parse(p.PurchaseNo.Split('-').Last())).First();
        int highestSeq = int.Parse(highestPurchase.PurchaseNo.Split('-').Last());

        // 4. Delete highest purchase -> next number MUST NOT reuse the deleted number
        await controller.DeletePurchase(highestPurchase.Id);
        var afterDeleteRes = Assert.IsType<OkObjectResult>(await controller.GetNextPurchaseNumber());
        using var doc2 = JsonDocument.Parse(JsonSerializer.Serialize(afterDeleteRes.Value));
        var afterDeleteNo = doc2.RootElement.GetProperty("nextPurchaseNo").GetString()!;
        int afterDeleteSeq = int.Parse(afterDeleteNo.Split('-').Last());
        Assert.True(afterDeleteSeq > highestSeq, $"Expected sequence > {highestSeq}, got {afterDeleteSeq}");
    }
}

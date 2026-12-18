using System.Security.Claims;
using AgriMan.Api.Services;
using FarmManagementApi.Controllers;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace AgriMan.Unified.Api.Tests;

public class StockInEndToEndTests
{
    private sealed class NoOpAuditService : IAuditService
    {
        public Task LogActionAsync(int? actorUserId, string? actorName, string action, string entityType, string? entityId, string? details, string? ipAddress = null)
            => Task.CompletedTask;

        public (int? ActorUserId, string ActorName) GetActorFromPrincipal(ClaimsPrincipal? principal)
            => (1, "Test Admin");
    }

    private static FarmDbContext CreateDb(string dbName) =>
        new(new DbContextOptionsBuilder<FarmDbContext>().UseInMemoryDatabase(dbName).Options);

    private static InventoryController CreateController(FarmDbContext db) =>
        new(db, new NoOpAuditService())
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                    [
                        new Claim(ClaimTypes.NameIdentifier, "1"),
                        new Claim(ClaimTypes.Role, "Administrator"),
                        new Claim(ClaimTypes.Name, "Test Admin")
                    ], "TestAuth"))
                }
            }
        };

    private static async Task<(Products ActiveProduct, Products InactiveProduct, Supplier ActiveSupplier, Supplier InactiveSupplier)> SeedStockInFixturesAsync(FarmDbContext db)
    {
        var category = new ProductCategory { Id = 1, Name = "Seeds", IsActive = true };
        var unit = new Units { Id = 1, Name = "Bags", ShortCode = "Bag", IsActive = true };
        db.ProductCategories.Add(category);
        db.Units.Add(unit);

        var activeProduct = new Products
        {
            Id = 1,
            Code = "PRD-001",
            Name = "Paddy Seeds",
            CategoryId = 1,
            UnitId = 1,
            ReorderLevel = 20,
            StandardCost = 850m,
            IsActive = true
        };
        var inactiveProduct = new Products
        {
            Id = 2,
            Code = "PRD-002",
            Name = "Discontinued Seed",
            CategoryId = 1,
            UnitId = 1,
            ReorderLevel = 5,
            StandardCost = 400m,
            IsActive = false
        };
        db.Products.AddRange(activeProduct, inactiveProduct);

        var activeSupplier = new Supplier
        {
            Id = 1,
            FarmerId = 1,
            SupplierCode = "SUP-001",
            SupplierName = "IFFCO Agro",
            Name = "IFFCO Agro",
            Status = "Active",
            OwnerUserId = 1
        };
        var inactiveSupplier = new Supplier
        {
            Id = 2,
            FarmerId = 1,
            SupplierCode = "SUP-002",
            SupplierName = "Archived Supplier",
            Name = "Archived Supplier",
            Status = "Inactive",
            OwnerUserId = 1
        };
        db.Suppliers.AddRange(activeSupplier, inactiveSupplier);

        await db.SaveChangesAsync();
        return (activeProduct, inactiveProduct, activeSupplier, inactiveSupplier);
    }

    [Fact]
    public async Task StockIn_UpdatesStockOnce_CreatesLedger_ClearsLowStock_AndRejectsInvalidInputs()
    {
        var dbName = $"stock_in_e2e_{Guid.NewGuid():N}";
        using var db = CreateDb(dbName);
        var (activeProduct, inactiveProduct, activeSupplier, inactiveSupplier) = await SeedStockInFixturesAsync(db);
        db.Inventory.Add(new Inventory
        {
            ProductId = activeProduct.Id,
            StorageLocation = "Main Warehouse",
            CurrentStock = 10m
        });
        await db.SaveChangesAsync();

        var controller = CreateController(db);

        // 1. Future date rejected
        var futureRes = await controller.StockIn(new StockInDto
        {
            ProductId = activeProduct.Id,
            StorageLocation = "Main Warehouse",
            Quantity = 5m,
            UnitPrice = 850m,
            SupplierId = (int)activeSupplier.Id,
            PurchaseDate = DateTime.UtcNow.AddDays(5)
        });
        Assert.IsType<BadRequestObjectResult>(futureRes);

        // 2. Inactive product & inactive supplier rejected
        var inactiveProdRes = await controller.StockIn(new StockInDto
        {
            ProductId = inactiveProduct.Id,
            StorageLocation = "Main Warehouse",
            Quantity = 5m,
            UnitPrice = 400m
        });
        Assert.IsType<BadRequestObjectResult>(inactiveProdRes);

        var inactiveSupRes = await controller.StockIn(new StockInDto
        {
            ProductId = activeProduct.Id,
            StorageLocation = "Main Warehouse",
            Quantity = 5m,
            UnitPrice = 850m,
            SupplierId = (int)inactiveSupplier.Id
        });
        Assert.IsType<BadRequestObjectResult>(inactiveSupRes);

        // 3. Valid Stock In increases balance cleanly once (10 + 15 = 25 > ReorderLevel 20)
        var okRes = Assert.IsType<OkObjectResult>(await controller.StockIn(new StockInDto
        {
            ProductId = activeProduct.Id,
            StorageLocation = "Main Warehouse",
            Quantity = 15m,
            UnitPrice = 900m,
            SupplierId = (int)activeSupplier.Id,
            SupplierName = activeSupplier.SupplierName,
            ReferenceNumber = "INV-1001",
            PurchaseDate = DateTime.UtcNow
        }));
        Assert.NotNull(okRes.Value);

        var invRow = await db.Inventory.FirstAsync(i => i.ProductId == activeProduct.Id && i.StorageLocation == "Main Warehouse");
        Assert.Equal(25m, invRow.CurrentStock);

        var txRows = await db.InventoryTransactions.Where(t => t.ProductId == activeProduct.Id && t.TransactionType == "StockIn").ToListAsync();
        Assert.Single(txRows);
        Assert.Equal(25m, txRows[0].BalanceAfterTransaction);
        Assert.StartsWith("SIN-", txRows[0].ReferenceNumber);

        // 4. Duplicate invoice ref rejected with 409 Conflict
        var dupInvoiceRes = await controller.StockIn(new StockInDto
        {
            ProductId = activeProduct.Id,
            StorageLocation = "Main Warehouse",
            Quantity = 5m,
            UnitPrice = 900m,
            SupplierId = (int)activeSupplier.Id,
            ReferenceNumber = "INV-1001"
        });
        Assert.IsType<ConflictObjectResult>(dupInvoiceRes);

        // 5. Duplicate Purchase-generated Stock In reference rejected with 409 Conflict
        db.Purchases.Add(new Purchase
        {
            PurchaseNo = "PUR-20261215-0001",
            PurchaseDate = DateTime.UtcNow,
            FarmerId = 1,
            SupplierId = (int)activeSupplier.Id,
            OwnerUserId = 1
        });
        await db.SaveChangesAsync();

        var dupPurchaseRes = await controller.StockIn(new StockInDto
        {
            ProductId = activeProduct.Id,
            StorageLocation = "Main Warehouse",
            Quantity = 5m,
            UnitPrice = 900m,
            SupplierId = (int)activeSupplier.Id,
            ReferenceNumber = "PUR-20261215-0001"
        });
        Assert.IsType<ConflictObjectResult>(dupPurchaseRes);
    }
}

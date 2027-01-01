using System.Globalization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.DTOs;
using FarmManagementApi.Services.Finance;
using AgriMan.Api.Services;

namespace FarmManagementApi.Controllers;

/// <summary>
/// Inventory Movements Engine &amp; Stock Operations Controller.
/// Implements Part 2: Live Stock Directory, Stock In, Stock Out, and Inter-location Transfers.
/// </summary>
[Authorize]
[Route("api/[controller]")]
[ApiController]
[Produces("application/json")]
public class InventoryController : ControllerBase
{
    private readonly FarmDbContext _context;
    private readonly IAuditService _auditService;

    public InventoryController(FarmDbContext context, IAuditService auditService)
    {
        _context = context;
        _auditService = auditService;
    }

    private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

    private IQueryable<Products> ScopedProducts()
    {
        var scope = GetScope();
        var q = _context.Products.AsQueryable();
        if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
        if (!string.IsNullOrWhiteSpace(scope.TenantId))
            return q.Where(p => p.TenantId == null || p.TenantId == scope.TenantId);
        if (scope.UserId.HasValue)
            return q.Where(p => p.OwnerUserId == null || p.OwnerUserId == scope.UserId.Value);
        return q.Where(_ => false);
    }

    private IQueryable<Inventory> ScopedInventory()
    {
        var scope = GetScope();
        var q = _context.Inventory.AsQueryable();
        if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
        if (!string.IsNullOrWhiteSpace(scope.TenantId))
            return q.Where(i => i.TenantId == null || i.TenantId == scope.TenantId);
        if (scope.UserId.HasValue)
            return q.Where(i => i.OwnerUserId == null || i.OwnerUserId == scope.UserId.Value);
        return q.Where(_ => false);
    }

    private IQueryable<InventoryTransaction> ScopedTransactions()
    {
        var scope = GetScope();
        var q = _context.InventoryTransactions.AsQueryable();
        if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
        if (!string.IsNullOrWhiteSpace(scope.TenantId))
            q = q.Where(t => t.TenantId == null || t.TenantId == scope.TenantId);
        else if (scope.UserId.HasValue)
            q = q.Where(t => t.OwnerUserId == null || t.OwnerUserId == scope.UserId.Value);
        else
            return q.Where(_ => false);

        if (scope.HasFarmRestriction)
        {
            var allowedIds = scope.AllowedFarmIds!.ToList();
            return allowedIds.Count == 0
                ? q.Where(_ => false)
                : q.Where(t => !t.FarmId.HasValue || allowedIds.Contains(t.FarmId.Value));
        }
        return q;
    }

    private IQueryable<StockAdjustment> ScopedAdjustments()
    {
        var scope = GetScope();
        var q = _context.StockAdjustments.AsQueryable();
        if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
        if (!string.IsNullOrWhiteSpace(scope.TenantId))
            return q.Where(a => a.TenantId == null || a.TenantId == scope.TenantId);
        if (scope.UserId.HasValue)
            return q.Where(a => a.OwnerUserId == null || a.OwnerUserId == scope.UserId.Value);
        return q.Where(_ => false);
    }

    // =========================================================================
    // 0. NEXT-NUMBER PREVIEW ENDPOINTS (SIN / SOUT / STR / ADJ)
    // =========================================================================

    [HttpGet("stock-in/next-number")]
    public async Task<IActionResult> GetNextStockInNumber()
    {
        var next = await GenerateNextReferenceAsync($"SIN-{DateTime.UtcNow.Year}-", 3);
        return Ok(new { nextNumber = next, transactionNo = next, referenceNumber = next });
    }

    [HttpGet("stock-out/next-number")]
    public async Task<IActionResult> GetNextStockOutNumber()
    {
        var next = await GenerateNextReferenceAsync($"SOUT-{DateTime.UtcNow.Year}-", 3);
        return Ok(new { nextNumber = next, transactionNo = next, referenceNumber = next });
    }

    [HttpGet("stock-transfer/next-number")]
    public async Task<IActionResult> GetNextStockTransferNumber()
    {
        var next = await GenerateNextReferenceAsync($"STR-{DateTime.UtcNow.Year}-", 3);
        return Ok(new { nextNumber = next, transactionNo = next, referenceNumber = next });
    }

    [HttpGet("stock-adjustment/next-number")]
    public async Task<IActionResult> GetNextStockAdjustmentNumber()
    {
        var next = await GenerateNextAdjustmentNumberAsync($"ADJ-{DateTime.UtcNow.Year}-", 4);
        return Ok(new { nextNumber = next, adjustmentNumber = next, referenceNumber = next });
    }

    // =========================================================================
    // 1. LIVE STOCK DIRECTORY (Part 2 - Kalyan kumar vanumu)
    // =========================================================================

    /// <summary>
    /// Lists current stock per product and storage location with search, categoryId, location, and pagination.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(PaginatedStockDirectoryResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLiveStockDirectory(
        [FromQuery] string? search,
        [FromQuery] int? categoryId,
        [FromQuery] string? location,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 20;
        if (pageSize > 100) pageSize = 100;

        var query = ScopedInventory()
            .Include(i => i.Product)
                .ThenInclude(p => p!.Category)
            .Include(i => i.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(i =>
                (i.Product != null && i.Product.Name.ToLower().Contains(term)) ||
                (i.Product != null && i.Product.Code.ToLower().Contains(term)) ||
                i.StorageLocation.ToLower().Contains(term));
        }

        if (categoryId.HasValue)
        {
            query = query.Where(i => i.Product != null && i.Product.CategoryId == categoryId.Value);
        }

        if (!string.IsNullOrWhiteSpace(location))
        {
            var loc = location.Trim().ToLower();
            query = query.Where(i => i.StorageLocation.ToLower() == loc);
        }

        var totalCount = await query.CountAsync();

        var items = await query
            .OrderBy(i => i.Product != null ? i.Product.Name : "")
            .ThenBy(i => i.StorageLocation)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(i => new StockDirectoryItemDto
            {
                InventoryId = i.Id,
                ProductId = i.ProductId,
                ProductCode = i.Product != null ? i.Product.Code : string.Empty,
                ProductName = i.Product != null ? i.Product.Name : string.Empty,
                CategoryId = i.Product != null ? i.Product.CategoryId : 0,
                CategoryName = i.Product != null && i.Product.Category != null ? i.Product.Category.Name : string.Empty,
                StorageLocation = i.StorageLocation,
                CurrentStock = i.CurrentStock,
                ReservedStock = i.ReservedStock,
                Unit = i.Product != null && i.Product.Units != null ? i.Product.Units.ShortCode : "Kg",
                StandardCost = i.Product != null ? i.Product.StandardCost : 0,
                ReorderLevel = i.Product != null ? i.Product.ReorderLevel : 0,
                LastUpdated = i.LastUpdated
            })
            .ToListAsync();

        return Ok(new PaginatedStockDirectoryResponse
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        });
    }

    /// <summary>
    /// Retrieves the stock breakdown across all physical storage locations for a specific product.
    /// </summary>
    [HttpGet("{productId:int}/stock")]
    [ProducesResponseType(typeof(ProductStockBreakdownDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetProductStockBreakdown(int productId)
    {
        var product = await ScopedProducts()
            .Include(p => p.Category)
            .Include(p => p.Units)
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId);

        if (product == null)
        {
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {productId} does not exist." });
        }

        var locations = await ScopedInventory()
            .Where(i => i.ProductId == productId)
            .OrderBy(i => i.StorageLocation)
            .Select(i => new LocationStockBreakdownDto
            {
                StorageLocation = i.StorageLocation,
                CurrentStock = i.CurrentStock,
                ReservedStock = i.ReservedStock,
                UnitPrice = product.StandardCost,
                LastUpdated = i.LastUpdated
            })
            .ToListAsync();

        var totalStock = locations.Sum(l => l.CurrentStock);
        var totalValue = locations.Sum(l => l.TotalValue);

        return Ok(new ProductStockBreakdownDto
        {
            ProductId = product.Id,
            ProductCode = product.Code,
            ProductName = product.Name,
            Description = product.Description,
            CategoryName = product.Category?.Name ?? string.Empty,
            Unit = product.Units?.ShortCode ?? string.Empty,
            ReorderLevel = product.ReorderLevel,
            TotalStockAllLocations = totalStock,
            TotalValueAllLocations = totalValue,
            Locations = locations
        });
    }

    /// <summary>
    /// Lists all active and default physical storage locations with current item and stock summaries.
    /// </summary>
    [HttpGet("locations")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLocations()
    {
        var defaultLocations = new[]
        {
            "Main Warehouse",
            "Central Warehouse",
            "North Field Storage Godown",
            "Lake Farm Depot",
            "South Orchard Shed",
            "Green Valley Farm Store"
        };

        var activeInventories = await ScopedInventory()
            .Include(i => i.Product)
            .AsNoTracking()
            .ToListAsync();

        var txLocations = await ScopedTransactions()
            .AsNoTracking()
            .Where(t => t.StorageLocation != null && t.StorageLocation != "")
            .Select(t => t.StorageLocation)
            .Distinct()
            .ToListAsync();

        var mergedNames = new List<string>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        void AddLocationName(string? name)
        {
            var trimmed = name?.Trim();
            if (!string.IsNullOrWhiteSpace(trimmed) && seen.Add(trimmed))
            {
                mergedNames.Add(trimmed);
            }
        }

        foreach (var d in defaultLocations) AddLocationName(d);
        foreach (var inv in activeInventories) AddLocationName(inv.StorageLocation);
        foreach (var txLoc in txLocations) AddLocationName(txLoc);

        var items = mergedNames.Select(loc =>
        {
            var matches = activeInventories
                .Where(i => string.Equals(i.StorageLocation?.Trim(), loc, StringComparison.OrdinalIgnoreCase))
                .ToList();

            var totalQty = matches.Sum(m => m.CurrentStock);
            var valuation = matches.Sum(m => m.CurrentStock * (m.Product?.StandardCost ?? 0m));

            return new
            {
                name = loc,
                storageLocation = loc,
                location = loc,
                itemCount = matches.Count(m => m.CurrentStock > 0),
                totalStockQuantity = totalQty,
                valuation = Math.Round(valuation, 2),
                isDefault = defaultLocations.Any(d => string.Equals(d, loc, StringComparison.OrdinalIgnoreCase))
            };
        }).ToList();

        return Ok(new
        {
            items,
            locations = mergedNames,
            totalCount = items.Count
        });
    }

    // =========================================================================
    // 2. STOCK IN (Part 2 - Kalyan kumar vanumu)
    // =========================================================================

    /// <summary>
    /// Retrieves historical Stock In transactions with filtering by date, product, location, and supplier.
    /// </summary>
    [HttpGet("stock-in")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStockInHistory(
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        [FromQuery] int? productId,
        [FromQuery] int? categoryId,
        [FromQuery] string? location,
        [FromQuery] int? supplierId,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 20;
        if (pageSize > 100) pageSize = 100;

        var query = ScopedTransactions()
            .Include(t => t.Product)
                .ThenInclude(p => p!.Category)
            .Include(t => t.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .Where(t => t.TransactionType == "StockIn" || t.TransactionType == "Stock In")
            .AsQueryable();

        if (fromDate.HasValue) query = query.Where(t => t.TransactionDate >= fromDate.Value);
        if (toDate.HasValue)
        {
            var endOfDay = toDate.Value.TimeOfDay == TimeSpan.Zero
                ? toDate.Value.Date.AddDays(1).AddTicks(-1)
                : toDate.Value;
            query = query.Where(t => t.TransactionDate <= endOfDay);
        }
        if (productId.HasValue) query = query.Where(t => t.ProductId == productId.Value);
        if (categoryId.HasValue && categoryId.Value > 0)
            query = query.Where(t => t.Product != null && t.Product.CategoryId == categoryId.Value);
        if (!string.IsNullOrWhiteSpace(location))
            query = query.Where(t => t.StorageLocation.ToLower() == location.Trim().ToLower());
        if (supplierId.HasValue)
        {
            var supExact = $"SupplierId:{supplierId.Value}";
            var supPipe = $"SupplierId:{supplierId.Value} |";
            query = query.Where(t => t.Notes != null && (t.Notes == supExact || t.Notes.Contains(supPipe) || t.Notes.EndsWith(supExact)));
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(t =>
                (t.Product != null && (t.Product.Name.ToLower().Contains(term) || t.Product.Code.ToLower().Contains(term))) ||
                (t.ReferenceNumber != null && t.ReferenceNumber.ToLower().Contains(term)) ||
                (t.Notes != null && t.Notes.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync();

        var rawItems = await query
            .OrderByDescending(t => t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new
            {
                t.Id,
                TransactionNo = t.ReferenceNumber,
                t.TransactionDate,
                t.ProductId,
                ProductName = t.Product != null ? t.Product.Name : "",
                ProductCode = t.Product != null ? t.Product.Code : "",
                CategoryName = t.Product != null && t.Product.Category != null ? t.Product.Category.Name : "General",
                Unit = t.Product != null && t.Product.Units != null ? t.Product.Units.ShortCode : "",
                t.Quantity,
                t.UnitPrice,
                TotalValue = Math.Round(t.Quantity * t.UnitPrice, 2),
                t.StorageLocation,
                t.ReferenceType,
                t.ReferenceNumber,
                t.BalanceAfterTransaction,
                t.Notes
            })
            .ToListAsync();

        var items = rawItems.Select(t => new
        {
            t.Id,
            t.TransactionNo,
            t.TransactionDate,
            t.ProductId,
            t.ProductName,
            t.ProductCode,
            t.CategoryName,
            t.Unit,
            t.Quantity,
            t.UnitPrice,
            t.TotalValue,
            t.StorageLocation,
            t.ReferenceType,
            t.ReferenceNumber,
            t.BalanceAfterTransaction,
            SupplierName = ExtractNoteTag(t.Notes, "Supplier") ?? "",
            InvoiceNumber = ExtractNoteTag(t.Notes, "Ref") ?? (t.ReferenceNumber ?? ""),
            Remarks = StripNoteTags(t.Notes),
            t.Notes
        }).ToList();

        return Ok(new
        {
            items,
            totalCount,
            page,
            pageSize,
            totalPages = (int)Math.Ceiling((double)totalCount / pageSize)
        });
    }

    /// <summary>
    /// Receives goods into inventory, validates ProductId, updates stock balance, and auto-generates SIN-YYYY-NNN.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
    [HttpPost("stock-in")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> StockIn([FromBody] StockInDto dto)
    {
        if (dto.Quantity <= 0) return BadRequest(new { error = "INVALID_QUANTITY", message = "Quantity must be greater than zero." });

        var scope = GetScope();
        var product = await ScopedProducts().FirstOrDefaultAsync(p => p.Id == dto.ProductId);
        if (product == null)
        {
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {dto.ProductId} was not found." });
        }
        if (!product.IsActive)
        {
            return BadRequest(new { error = "PRODUCT_INACTIVE", message = $"Product '{product.Name}' is inactive and cannot receive stock." });
        }

        var normalizedLoc = string.IsNullOrWhiteSpace(dto.StorageLocation) ? "Main Warehouse" : dto.StorageLocation.Trim();
        var year = DateTime.UtcNow.Year;
        var prefix = $"SIN-{year}-";
        var unitPrice = dto.UnitPrice ?? product.StandardCost;
        var metadataParts = new List<string>();
        if (!string.IsNullOrWhiteSpace(dto.ReferenceNumber)) metadataParts.Add($"Ref:{dto.ReferenceNumber.Trim()}");
        if (dto.SupplierId.HasValue) metadataParts.Add($"SupplierId:{dto.SupplierId.Value}");
        if (!string.IsNullOrWhiteSpace(dto.SupplierName)) metadataParts.Add($"Supplier:{dto.SupplierName}");
        if (!string.IsNullOrWhiteSpace(dto.Notes)) metadataParts.Add(dto.Notes);
        var notes = metadataParts.Count > 0 ? string.Join(" | ", metadataParts) : "Standard Stock In";
        var txDate = dto.TransactionDate ?? dto.PurchaseDate ?? DateTime.UtcNow;

        var outcome = await ExecuteInTransactionAsync(async () =>
        {
            var inv = await LockInventoryRowAsync(dto.ProductId, normalizedLoc);

            if (inv == null)
            {
                inv = new Inventory
                {
                    ProductId = dto.ProductId,
                    StorageLocation = normalizedLoc,
                    CurrentStock = dto.Quantity,
                    RowVersion = 1,
                    LastUpdated = DateTime.UtcNow,
                    OwnerUserId = scope.UserId,
                    TenantId = scope.TenantId
                };
                _context.Inventory.Add(inv);
            }
            else
            {
                inv.CurrentStock += dto.Quantity;
                inv.RowVersion++;
                inv.LastUpdated = DateTime.UtcNow;
            }

            // Auto-generate collision-safe TransactionNo: SIN-YYYY-NNN
            var transactionNo = await GenerateNextReferenceAsync(prefix, 3);

            var log = new InventoryTransaction
            {
                ProductId = dto.ProductId,
                TransactionDate = txDate,
                TransactionType = "StockIn",
                Quantity = dto.Quantity,
                UnitPrice = unitPrice,
                StorageLocation = normalizedLoc,
                ReferenceType = dto.ReferenceType ?? "Purchase",
                ReferenceNumber = transactionNo,
                Notes = notes,
                BalanceAfterTransaction = inv.CurrentStock,
                OwnerUserId = scope.UserId,
                TenantId = scope.TenantId
            };

            _context.InventoryTransactions.Add(log);
            await _context.SaveChangesAsync();
            await RecalculateRunningBalancesIfBackdatedAsync(dto.ProductId, normalizedLoc, txDate);

            return (true, (TransactionNo: transactionNo, CurrentStock: inv.CurrentStock), (IActionResult?)null);
        });

        if (!outcome.Committed)
        {
            return outcome.ErrorResult!;
        }

        var actor = _auditService.GetActorFromPrincipal(User);
        await _auditService.LogActionAsync(
            actor.ActorUserId,
            actor.ActorName,
            "StockIn",
            "Inventory",
            outcome.Value.TransactionNo,
            $"Received {dto.Quantity} of '{product.Name}' into '{normalizedLoc}'. TransactionNo: {outcome.Value.TransactionNo}");

        return Ok(new
        {
            message = "Stock added successfully",
            transactionNo = outcome.Value.TransactionNo,
            productId = dto.ProductId,
            productName = product.Name,
            quantity = dto.Quantity,
            currentStock = outcome.Value.CurrentStock
        });
    }

    /// <summary>
    /// Updates an existing Stock In transaction and recalculates affected product/location stock balances.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
    [HttpPut("stock-in/{id:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateStockIn(long id, [FromBody] StockInDto dto)
    {
        if (dto.Quantity <= 0)
            return BadRequest(new { error = "INVALID_QUANTITY", message = "Quantity must be greater than zero." });

        var product = await _context.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Id == dto.ProductId);
        if (product == null)
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {dto.ProductId} was not found." });
        if (!product.IsActive)
            return BadRequest(new { error = "PRODUCT_INACTIVE", message = $"Product '{product.Name}' is inactive and cannot receive stock." });

        var targetLoc = string.IsNullOrWhiteSpace(dto.StorageLocation) ? "Main Warehouse" : dto.StorageLocation.Trim();
        var unitPrice = dto.UnitPrice ?? product.StandardCost;
        var notes = BuildStockInNotes(dto);

        var outcome = await ExecuteInTransactionAsync<(string ReferenceNumber, decimal CurrentStock)>(async () =>
        {
            var txEntry = await _context.InventoryTransactions.FirstOrDefaultAsync(t => t.Id == id);
            if (txEntry == null || !IsStockInType(txEntry.TransactionType))
            {
                return (false, default,
                    (IActionResult?)NotFound(new { error = "TRANSACTION_NOT_FOUND", message = $"Stock In transaction {id} was not found." }));
            }

            var oldProductId = txEntry.ProductId;
            var oldLocation = txEntry.StorageLocation;
            var oldInv = await LockInventoryRowAsync(oldProductId, oldLocation);

            var reverseErr = await TryReverseStockInAsync(txEntry, validateBalance: false);
            if (reverseErr != null)
            {
                return (false, default, reverseErr);
            }

            var targetInv = await GetOrCreateInventoryAsync(dto.ProductId, targetLoc);
            targetInv.CurrentStock += dto.Quantity;
            targetInv.RowVersion++;
            targetInv.LastUpdated = DateTime.UtcNow;

            if (oldInv != null && (oldInv.CurrentStock < 0 || oldInv.CurrentStock < oldInv.ReservedStock))
            {
                var minReq = oldInv.ReservedStock;
                return (false, default,
                    (IActionResult?)BadRequest(new
                    {
                        error = "INSUFFICIENT_STOCK",
                        message = $"Cannot update Stock In #{id} because stock at '{oldInv.StorageLocation}' would fall below zero or reserved ({oldInv.CurrentStock} < {minReq})."
                    }));
            }

            txEntry.ProductId = dto.ProductId;
            txEntry.TransactionDate = dto.TransactionDate ?? dto.PurchaseDate ?? txEntry.TransactionDate;
            txEntry.Quantity = dto.Quantity;
            txEntry.UnitPrice = unitPrice;
            txEntry.StorageLocation = targetLoc;
            txEntry.ReferenceType = dto.ReferenceType ?? txEntry.ReferenceType ?? "Purchase";
            txEntry.Notes = notes;
            txEntry.BalanceAfterTransaction = targetInv.CurrentStock;

            await _context.SaveChangesAsync();
            await RecalculateRunningBalancesAsync(oldProductId, oldLocation);
            if (oldProductId != dto.ProductId || !string.Equals(oldLocation, targetLoc, StringComparison.OrdinalIgnoreCase))
            {
                await RecalculateRunningBalancesAsync(dto.ProductId, targetLoc);
            }

            return (true, (ReferenceNumber: txEntry.ReferenceNumber ?? $"TX-{txEntry.Id}", CurrentStock: targetInv.CurrentStock), (IActionResult?)null);
        });

        if (!outcome.Committed) return outcome.ErrorResult!;

        var actor = _auditService.GetActorFromPrincipal(User);
        await _auditService.LogActionAsync(
            actor.ActorUserId,
            actor.ActorName,
            "UpdateStockIn",
            "Inventory",
            outcome.Value.ReferenceNumber,
            $"Updated Stock In #{id} to {dto.Quantity} of '{product.Name}' at '{targetLoc}'. New balance: {outcome.Value.CurrentStock}");

        return Ok(new
        {
            message = "Stock In transaction updated successfully",
            id,
            transactionNo = outcome.Value.ReferenceNumber,
            productId = dto.ProductId,
            productName = product.Name,
            quantity = dto.Quantity,
            storageLocation = targetLoc,
            currentStock = outcome.Value.CurrentStock
        });
    }

    /// <summary>
    /// Deletes a Stock In transaction and deducts the previously added quantity from inventory.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpDelete("stock-in/{id:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<IActionResult> DeleteStockIn(long id) => DeleteTransactionByExpectedTypeAsync(id, expectedCategory: "StockIn");

    // =========================================================================
    // 3. STOCK OUT (Part 2 - Kalyan kumar vanumu)
    // =========================================================================

    /// <summary>
    /// Retrieves historical Stock Out transactions with filtering by date, product, location, and farm/crop.
    /// </summary>
    [HttpGet("stock-out")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStockOutHistory(
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        [FromQuery] int? productId,
        [FromQuery] int? categoryId,
        [FromQuery] string? location,
        [FromQuery] int? farmId,
        [FromQuery] int? cropId,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 20;
        if (pageSize > 100) pageSize = 100;

        var query = ScopedTransactions()
            .Include(t => t.Product)
                .ThenInclude(p => p!.Category)
            .Include(t => t.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .Where(t => t.TransactionType == "StockOut" || t.TransactionType == "Stock Out")
            .AsQueryable();

        if (fromDate.HasValue) query = query.Where(t => t.TransactionDate >= fromDate.Value);
        if (toDate.HasValue)
        {
            var endOfDay = toDate.Value.TimeOfDay == TimeSpan.Zero
                ? toDate.Value.Date.AddDays(1).AddTicks(-1)
                : toDate.Value;
            query = query.Where(t => t.TransactionDate <= endOfDay);
        }
        if (productId.HasValue) query = query.Where(t => t.ProductId == productId.Value);
        if (categoryId.HasValue && categoryId.Value > 0)
            query = query.Where(t => t.Product != null && t.Product.CategoryId == categoryId.Value);
        if (!string.IsNullOrWhiteSpace(location))
            query = query.Where(t => t.StorageLocation.ToLower() == location.Trim().ToLower());
        if (farmId.HasValue)
        {
            var farmExact = $"FarmId:{farmId.Value}";
            var farmPipe = $"FarmId:{farmId.Value} |";
            query = query.Where(t =>
                t.FarmId == farmId.Value ||
                (t.Notes != null && (t.Notes == farmExact || t.Notes.Contains(farmPipe) || t.Notes.EndsWith(farmExact))));
        }
        if (cropId.HasValue)
        {
            var cropExact = $"CropId:{cropId.Value}";
            var cropPipe = $"CropId:{cropId.Value} |";
            query = query.Where(t =>
                t.CropId == cropId.Value ||
                (t.Notes != null && (t.Notes == cropExact || t.Notes.Contains(cropPipe) || t.Notes.EndsWith(cropExact))));
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(t =>
                (t.Product != null && (t.Product.Name.ToLower().Contains(term) || t.Product.Code.ToLower().Contains(term))) ||
                (t.ReferenceNumber != null && t.ReferenceNumber.ToLower().Contains(term)) ||
                (t.Notes != null && t.Notes.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync();

        var rawItems = await query
            .OrderByDescending(t => t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new
            {
                t.Id,
                TransactionNo = t.ReferenceNumber,
                t.TransactionDate,
                t.ProductId,
                ProductName = t.Product != null ? t.Product.Name : "",
                ProductCode = t.Product != null ? t.Product.Code : "",
                CategoryName = t.Product != null && t.Product.Category != null ? t.Product.Category.Name : "General",
                Unit = t.Product != null && t.Product.Units != null ? t.Product.Units.ShortCode : "",
                Quantity = Math.Abs(t.Quantity),
                t.StorageLocation,
                t.ReferenceType,
                t.ReferenceNumber,
                t.BalanceAfterTransaction,
                t.Notes
            })
            .ToListAsync();

        var items = rawItems.Select(t => new
        {
            t.Id,
            t.TransactionNo,
            t.TransactionDate,
            t.ProductId,
            t.ProductName,
            t.ProductCode,
            t.CategoryName,
            t.Unit,
            t.Quantity,
            t.StorageLocation,
            t.ReferenceType,
            t.ReferenceNumber,
            t.BalanceAfterTransaction,
            IssuedTo = ExtractNoteTag(t.Notes, "IssuedTo") ?? "",
            Purpose = ExtractNoteTag(t.Notes, "Purpose") ?? "",
            Reference = ExtractNoteTag(t.Notes, "Ref") ?? (t.ReferenceNumber ?? ""),
            Remarks = StripNoteTags(t.Notes),
            t.Notes
        }).ToList();

        return Ok(new
        {
            items,
            totalCount,
            page,
            pageSize,
            totalPages = (int)Math.Ceiling((double)totalCount / pageSize)
        });
    }

    /// <summary>
    /// Issues goods out of inventory with strict insufficient-stock validation and auto-generates SOUT-YYYY-NNN.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
    [HttpPost("stock-out")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> StockOut([FromBody] StockOutDto dto)
    {
        if (dto.Quantity <= 0) return BadRequest(new { error = "INVALID_QUANTITY", message = "Quantity must be greater than zero." });

        var scope = GetScope();
        var product = await ScopedProducts().FirstOrDefaultAsync(p => p.Id == dto.ProductId);
        if (product == null)
        {
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {dto.ProductId} was not found." });
        }

        if (dto.FarmId.HasValue && !await _context.Farms.AsNoTracking().AnyAsync(f => f.Id == dto.FarmId.Value))
        {
            return BadRequest(new { error = "FARM_NOT_FOUND", message = $"Farm with ID {dto.FarmId.Value} was not found." });
        }

        if (dto.CropId.HasValue && !await _context.Crops.AsNoTracking().AnyAsync(c => c.Id == dto.CropId.Value))
        {
            return BadRequest(new { error = "CROP_NOT_FOUND", message = $"Crop with ID {dto.CropId.Value} was not found." });
        }

        var normalizedLoc = string.IsNullOrWhiteSpace(dto.StorageLocation) ? "Main Warehouse" : dto.StorageLocation.Trim();
        var year = DateTime.UtcNow.Year;
        var prefix = $"SOUT-{year}-";
        var metadataParts = new List<string>();
        if (!string.IsNullOrWhiteSpace(dto.ReferenceNumber)) metadataParts.Add($"Ref:{dto.ReferenceNumber.Trim()}");
        if (dto.FarmId.HasValue) metadataParts.Add($"FarmId:{dto.FarmId.Value}");
        if (dto.CropId.HasValue) metadataParts.Add($"CropId:{dto.CropId.Value}");
        if (!string.IsNullOrWhiteSpace(dto.IssuedTo)) metadataParts.Add($"IssuedTo:{dto.IssuedTo}");
        if (!string.IsNullOrWhiteSpace(dto.Purpose)) metadataParts.Add($"Purpose:{dto.Purpose}");
        if (!string.IsNullOrWhiteSpace(dto.Notes)) metadataParts.Add(dto.Notes);
        var notes = metadataParts.Count > 0 ? string.Join(" | ", metadataParts) : "Standard Stock Out";
        var txDate = dto.TransactionDate ?? dto.IssueDate ?? DateTime.UtcNow;

        var outcome = await ExecuteInTransactionAsync(async () =>
        {
            var inv = await LockInventoryRowAsync(dto.ProductId, normalizedLoc);

            // Strict Insufficient-stock validation (respecting ReservedStock)
            var available = inv != null ? Math.Max(0, inv.CurrentStock - inv.ReservedStock) : 0;
            if (inv == null || available < dto.Quantity)
            {
                return (false, default((string TransactionNo, decimal PreviousStock, decimal CurrentStock)), (IActionResult?)BadRequest(new
                {
                    error = "INSUFFICIENT_STOCK",
                    message = $"Insufficient available stock for '{product.Name}' in '{normalizedLoc}'. Available: {available}, Requested: {dto.Quantity}"
                }));
            }

            var previousStock = inv.CurrentStock;
            inv.CurrentStock -= dto.Quantity;
            inv.RowVersion++;
            inv.LastUpdated = DateTime.UtcNow;

            // Auto-generate collision-safe TransactionNo: SOUT-YYYY-NNN
            var transactionNo = await GenerateNextReferenceAsync(prefix, 3);

            var log = new InventoryTransaction
            {
                ProductId = dto.ProductId,
                TransactionDate = txDate,
                TransactionType = "StockOut",
                Quantity = -dto.Quantity,
                UnitPrice = product.StandardCost,
                StorageLocation = normalizedLoc,
                ReferenceType = dto.ReferenceType ?? "FieldUsage",
                ReferenceNumber = transactionNo,
                FarmId = dto.FarmId,
                CropId = dto.CropId,
                Notes = notes,
                BalanceAfterTransaction = inv.CurrentStock,
                OwnerUserId = scope.UserId,
                TenantId = scope.TenantId
            };

            _context.InventoryTransactions.Add(log);
            await _context.SaveChangesAsync();
            await RecalculateRunningBalancesIfBackdatedAsync(dto.ProductId, normalizedLoc, txDate);

            return (true, (TransactionNo: transactionNo, PreviousStock: previousStock, CurrentStock: inv.CurrentStock), (IActionResult?)null);
        });

        if (!outcome.Committed)
        {
            return outcome.ErrorResult!;
        }

        var actor = _auditService.GetActorFromPrincipal(User);
        await _auditService.LogActionAsync(
            actor.ActorUserId,
            actor.ActorName,
            "StockOut",
            "Inventory",
            outcome.Value.TransactionNo,
            $"Issued {dto.Quantity} of '{product.Name}' from '{normalizedLoc}'. Previous: {outcome.Value.PreviousStock}, Remaining: {outcome.Value.CurrentStock}");

        return Ok(new
        {
            message = "Stock deducted successfully",
            transactionNo = outcome.Value.TransactionNo,
            productId = dto.ProductId,
            productName = product.Name,
            quantity = dto.Quantity,
            currentStock = outcome.Value.CurrentStock
        });
    }

    /// <summary>
    /// Updates an existing Stock Out transaction, restoring the previous deduction before applying the updated deduction.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
    [HttpPut("stock-out/{id:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateStockOut(long id, [FromBody] StockOutDto dto)
    {
        if (dto.Quantity <= 0)
            return BadRequest(new { error = "INVALID_QUANTITY", message = "Quantity must be greater than zero." });

        var product = await _context.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Id == dto.ProductId);
        if (product == null)
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {dto.ProductId} was not found." });

        if (dto.FarmId.HasValue && !await _context.Farms.AsNoTracking().AnyAsync(f => f.Id == dto.FarmId.Value))
            return BadRequest(new { error = "FARM_NOT_FOUND", message = $"Farm with ID {dto.FarmId.Value} was not found." });

        if (dto.CropId.HasValue && !await _context.Crops.AsNoTracking().AnyAsync(c => c.Id == dto.CropId.Value))
            return BadRequest(new { error = "CROP_NOT_FOUND", message = $"Crop with ID {dto.CropId.Value} was not found." });

        var targetLoc = string.IsNullOrWhiteSpace(dto.StorageLocation) ? "Main Warehouse" : dto.StorageLocation.Trim();
        var notes = BuildStockOutNotes(dto);

        var outcome = await ExecuteInTransactionAsync<(string ReferenceNumber, decimal CurrentStock)>(async () =>
        {
            var txEntry = await _context.InventoryTransactions.FirstOrDefaultAsync(t => t.Id == id);
            if (txEntry == null || !IsStockOutType(txEntry.TransactionType))
            {
                return (false, default,
                    (IActionResult?)NotFound(new { error = "TRANSACTION_NOT_FOUND", message = $"Stock Out transaction {id} was not found." }));
            }

            var oldProductId = txEntry.ProductId;
            var oldLocation = txEntry.StorageLocation;

            await ReverseStockOutAsync(txEntry);

            var targetInv = await LockInventoryRowAsync(dto.ProductId, targetLoc);

            var available = targetInv != null ? Math.Max(0, targetInv.CurrentStock - targetInv.ReservedStock) : 0;
            if (targetInv == null || available < dto.Quantity)
            {
                return (false, default,
                    (IActionResult?)BadRequest(new
                    {
                        error = "INSUFFICIENT_STOCK",
                        message = $"Insufficient available stock for '{product.Name}' in '{targetLoc}'. Available: {available}, Requested: {dto.Quantity}"
                    }));
            }

            targetInv.CurrentStock -= dto.Quantity;
            targetInv.RowVersion++;
            targetInv.LastUpdated = DateTime.UtcNow;

            txEntry.ProductId = dto.ProductId;
            txEntry.TransactionDate = dto.TransactionDate ?? dto.IssueDate ?? txEntry.TransactionDate;
            txEntry.Quantity = -dto.Quantity;
            txEntry.UnitPrice = product.StandardCost;
            txEntry.StorageLocation = targetLoc;
            txEntry.ReferenceType = dto.ReferenceType ?? txEntry.ReferenceType ?? "FieldUsage";
            txEntry.FarmId = dto.FarmId;
            txEntry.CropId = dto.CropId;
            txEntry.Notes = notes;
            txEntry.BalanceAfterTransaction = targetInv.CurrentStock;

            await _context.SaveChangesAsync();
            await RecalculateRunningBalancesAsync(oldProductId, oldLocation);
            if (oldProductId != dto.ProductId || !string.Equals(oldLocation, targetLoc, StringComparison.OrdinalIgnoreCase))
            {
                await RecalculateRunningBalancesAsync(dto.ProductId, targetLoc);
            }

            return (true, (ReferenceNumber: txEntry.ReferenceNumber ?? $"TX-{txEntry.Id}", CurrentStock: targetInv.CurrentStock), (IActionResult?)null);
        });

        if (!outcome.Committed) return outcome.ErrorResult!;

        var actor = _auditService.GetActorFromPrincipal(User);
        await _auditService.LogActionAsync(
            actor.ActorUserId,
            actor.ActorName,
            "UpdateStockOut",
            "Inventory",
            outcome.Value.ReferenceNumber,
            $"Updated Stock Out #{id} to {dto.Quantity} of '{product.Name}' from '{targetLoc}'. Remaining: {outcome.Value.CurrentStock}");

        return Ok(new
        {
            message = "Stock Out transaction updated successfully",
            id,
            transactionNo = outcome.Value.ReferenceNumber,
            productId = dto.ProductId,
            productName = product.Name,
            quantity = dto.Quantity,
            storageLocation = targetLoc,
            currentStock = outcome.Value.CurrentStock
        });
    }

    /// <summary>
    /// Deletes a Stock Out transaction and restores the issued quantity back into inventory.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpDelete("stock-out/{id:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<IActionResult> DeleteStockOut(long id) => DeleteTransactionByExpectedTypeAsync(id, expectedCategory: "StockOut");

    // =========================================================================
    // 4. STOCK TRANSFER (Part 2 - Kalyan kumar vanumu)
    // =========================================================================

    /// <summary>
    /// Retrieves historical inter-warehouse/location stock transfer transactions.
    /// </summary>
    [HttpGet("stock-transfer")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStockTransferHistory(
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        [FromQuery] int? productId,
        [FromQuery] string? fromLocation,
        [FromQuery] string? toLocation,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 20;
        if (pageSize > 100) pageSize = 100;

        var query = ScopedTransactions()
            .Include(t => t.Product)
                .ThenInclude(p => p!.Category)
            .Include(t => t.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .Where(t => t.TransactionType == "TransferOut" || t.TransactionType == "TransferIn")
            .AsQueryable();

        if (fromDate.HasValue) query = query.Where(t => t.TransactionDate >= fromDate.Value);
        if (toDate.HasValue)
        {
            var endOfDay = toDate.Value.TimeOfDay == TimeSpan.Zero
                ? toDate.Value.Date.AddDays(1).AddTicks(-1)
                : toDate.Value;
            query = query.Where(t => t.TransactionDate <= endOfDay);
        }
        if (productId.HasValue) query = query.Where(t => t.ProductId == productId.Value);
        if (!string.IsNullOrWhiteSpace(fromLocation))
        {
            var fromLocLower = fromLocation.Trim().ToLower();
            var fromExact = $"from:{fromLocLower}";
            var fromPipe = $"from:{fromLocLower} |";
            query = query.Where(t =>
                (t.TransactionType == "TransferOut" && t.StorageLocation.ToLower() == fromLocLower) ||
                (t.TransactionType == "TransferIn" && t.Notes != null &&
                 (t.Notes.ToLower() == fromExact || t.Notes.ToLower().Contains(fromPipe) || t.Notes.ToLower().EndsWith(fromExact))));
        }
        if (!string.IsNullOrWhiteSpace(toLocation))
        {
            var toLocLower = toLocation.Trim().ToLower();
            var toExact = $"to:{toLocLower}";
            var toPipe = $"to:{toLocLower} |";
            query = query.Where(t =>
                (t.TransactionType == "TransferIn" && t.StorageLocation.ToLower() == toLocLower) ||
                (t.TransactionType == "TransferOut" && t.Notes != null &&
                 (t.Notes.ToLower() == toExact || t.Notes.ToLower().Contains(toPipe) || t.Notes.ToLower().EndsWith(toExact))));
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(t =>
                (t.Product != null && (t.Product.Name.ToLower().Contains(term) || t.Product.Code.ToLower().Contains(term))) ||
                t.StorageLocation.ToLower().Contains(term) ||
                (t.ReferenceNumber != null && t.ReferenceNumber.ToLower().Contains(term)) ||
                (t.Notes != null && t.Notes.ToLower().Contains(term)));
        }

        var totalCount = await query.CountAsync();

        var rawItems = await query
            .OrderByDescending(t => t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new
            {
                t.Id,
                t.TransactionDate,
                t.TransactionType,
                t.ProductId,
                ProductName = t.Product != null ? t.Product.Name : "",
                ProductCode = t.Product != null ? t.Product.Code : "",
                CategoryName = t.Product != null && t.Product.Category != null ? t.Product.Category.Name : "General",
                Unit = t.Product != null && t.Product.Units != null ? t.Product.Units.ShortCode : "",
                Quantity = Math.Abs(t.Quantity),
                t.StorageLocation,
                t.ReferenceNumber,
                t.BalanceAfterTransaction,
                t.Notes
            })
            .ToListAsync();

        var items = rawItems.Select(t =>
        {
            var fromLoc = t.TransactionType == "TransferOut" ? t.StorageLocation : (ExtractNoteTag(t.Notes, "From") ?? "");
            var toLoc = t.TransactionType == "TransferIn" ? t.StorageLocation : (ExtractNoteTag(t.Notes, "To") ?? "");
            return new
            {
                t.Id,
                t.TransactionDate,
                t.TransactionType,
                t.ProductId,
                t.ProductName,
                t.ProductCode,
                t.CategoryName,
                t.Unit,
                t.Quantity,
                t.StorageLocation,
                FromLocation = fromLoc,
                ToLocation = toLoc,
                Reference = ExtractNoteTag(t.Notes, "Ref") ?? (t.ReferenceNumber ?? ""),
                Remarks = StripNoteTags(t.Notes),
                t.ReferenceNumber,
                t.BalanceAfterTransaction,
                t.Notes
            };
        }).ToList();

        return Ok(new
        {
            items,
            totalCount,
            page,
            pageSize,
            totalPages = (int)Math.Ceiling((double)totalCount / pageSize)
        });
    }

    /// <summary>
    /// Executes an atomic stock transfer between two locations with paired TransferOut and TransferIn ledger entries.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
    [HttpPost("stock-transfer")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> StockTransfer([FromBody] StockTransferDto dto)
    {
        if (dto.Quantity <= 0) return BadRequest(new { error = "INVALID_QUANTITY", message = "Quantity must be greater than zero." });

        var fromLoc = dto.FromLocation?.Trim() ?? "";
        var toLoc = dto.ToLocation?.Trim() ?? "";

        if (string.IsNullOrWhiteSpace(fromLoc) || string.IsNullOrWhiteSpace(toLoc))
            return BadRequest(new { error = "INVALID_LOCATIONS", message = "Source and target locations are required." });

        if (string.Equals(fromLoc, toLoc, StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { error = "INVALID_LOCATIONS", message = "Source and target locations must be different." });

        var scope = GetScope();
        var product = await ScopedProducts().FirstOrDefaultAsync(p => p.Id == dto.ProductId);
        if (product == null)
        {
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {dto.ProductId} was not found." });
        }

        var year = DateTime.UtcNow.Year;
        var prefix = $"STR-{year}-";
        var cleanNotes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();
        var cleanRef = string.IsNullOrWhiteSpace(dto.ReferenceNumber) ? null : dto.ReferenceNumber.Trim();
        var txDate = dto.TransactionDate ?? dto.TransferDate ?? DateTime.UtcNow;

        var outcome = await ExecuteInTransactionAsync(async () =>
        {
            // Deterministic lock ordering by location name to prevent deadlocks between concurrent opposite transfers
            var orderedLocs = new[] { fromLoc, toLoc }.OrderBy(l => l, StringComparer.OrdinalIgnoreCase).ToList();
            Inventory? fromInv = null;
            Inventory? toInv = null;
            foreach (var loc in orderedLocs)
            {
                var locked = await LockInventoryRowAsync(dto.ProductId, loc);
                if (string.Equals(loc, fromLoc, StringComparison.OrdinalIgnoreCase)) fromInv = locked;
                else toInv = locked;
            }

            var availableFrom = fromInv != null ? Math.Max(0, fromInv.CurrentStock - fromInv.ReservedStock) : 0;
            if (fromInv == null || availableFrom < dto.Quantity)
            {
                return (false, default((string BaseSequence, string TransferOutNumber, string TransferInNumber, decimal FromStock, decimal ToStock)), (IActionResult?)BadRequest(new
                {
                    error = "INSUFFICIENT_SOURCE_STOCK",
                    message = $"Insufficient available stock for '{product.Name}' at {fromLoc}. Available: {availableFrom}, Requested: {dto.Quantity}"
                }));
            }

            if (toInv == null)
            {
                toInv = new Inventory
                {
                    ProductId = dto.ProductId,
                    StorageLocation = toLoc,
                    CurrentStock = dto.Quantity,
                    RowVersion = 1,
                    LastUpdated = DateTime.UtcNow,
                    OwnerUserId = scope.UserId,
                    TenantId = scope.TenantId
                };
                _context.Inventory.Add(toInv);
            }
            else
            {
                toInv.CurrentStock += dto.Quantity;
                toInv.RowVersion++;
                toInv.LastUpdated = DateTime.UtcNow;
            }

            fromInv.CurrentStock -= dto.Quantity;
            fromInv.RowVersion++;
            fromInv.LastUpdated = DateTime.UtcNow;

            var baseSequence = await GenerateNextReferenceAsync(prefix, 3);
            var transferOutNumber = $"{baseSequence}-OUT";
            var transferInNumber = $"{baseSequence}-IN";

            // Paired Ledger Entry 1: TransferOut
            var outTags = new List<string> { $"To:{toLoc}" };
            if (cleanRef != null) outTags.Add($"Ref:{cleanRef}");
            if (cleanNotes != null) outTags.Add(cleanNotes);

            _context.InventoryTransactions.Add(new InventoryTransaction
            {
                ProductId = dto.ProductId,
                TransactionDate = txDate,
                TransactionType = "TransferOut",
                Quantity = -dto.Quantity,
                UnitPrice = product.StandardCost,
                StorageLocation = fromLoc,
                ReferenceType = "Transfer",
                ReferenceNumber = transferOutNumber,
                Notes = string.Join(" | ", outTags),
                BalanceAfterTransaction = fromInv.CurrentStock,
                OwnerUserId = scope.UserId,
                TenantId = scope.TenantId
            });

            // Paired Ledger Entry 2: TransferIn
            var inTags = new List<string> { $"From:{fromLoc}" };
            if (cleanRef != null) inTags.Add($"Ref:{cleanRef}");
            if (cleanNotes != null) inTags.Add(cleanNotes);

            _context.InventoryTransactions.Add(new InventoryTransaction
            {
                ProductId = dto.ProductId,
                TransactionDate = txDate,
                TransactionType = "TransferIn",
                Quantity = dto.Quantity,
                UnitPrice = product.StandardCost,
                StorageLocation = toLoc,
                ReferenceType = "Transfer",
                ReferenceNumber = transferInNumber,
                Notes = string.Join(" | ", inTags),
                BalanceAfterTransaction = toInv.CurrentStock,
                OwnerUserId = scope.UserId,
                TenantId = scope.TenantId
            });

            await _context.SaveChangesAsync();
            await RecalculateRunningBalancesIfBackdatedAsync(dto.ProductId, fromLoc, txDate);
            await RecalculateRunningBalancesIfBackdatedAsync(dto.ProductId, toLoc, txDate);

            return (true, (BaseSequence: baseSequence, TransferOutNumber: transferOutNumber, TransferInNumber: transferInNumber, FromStock: fromInv.CurrentStock, ToStock: toInv.CurrentStock), (IActionResult?)null);
        });

        if (!outcome.Committed)
        {
            return outcome.ErrorResult!;
        }

        var actor = _auditService.GetActorFromPrincipal(User);
        await _auditService.LogActionAsync(
            actor.ActorUserId,
            actor.ActorName,
            "StockTransfer",
            "Inventory",
            outcome.Value.BaseSequence,
            $"Transferred {dto.Quantity} of '{product.Name}' from '{fromLoc}' to '{toLoc}'");

        return Ok(new
        {
            message = "Transfer completed successfully",
            transferOutNumber = outcome.Value.TransferOutNumber,
            transferInNumber = outcome.Value.TransferInNumber,
            fromStock = outcome.Value.FromStock,
            toStock = outcome.Value.ToStock
        });
    }

    /// <summary>
    /// Updates an existing paired Stock Transfer transaction and recalculates source and destination stock balances.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
    [HttpPut("stock-transfer/{id:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateStockTransfer(long id, [FromBody] StockTransferDto dto)
    {
        if (dto.Quantity <= 0)
            return BadRequest(new { error = "INVALID_QUANTITY", message = "Quantity must be greater than zero." });

        var fromLoc = dto.FromLocation?.Trim() ?? string.Empty;
        var toLoc = dto.ToLocation?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(fromLoc) || string.IsNullOrWhiteSpace(toLoc))
            return BadRequest(new { error = "INVALID_LOCATIONS", message = "Source and target locations are required." });
        if (string.Equals(fromLoc, toLoc, StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { error = "INVALID_LOCATIONS", message = "Source and target locations must be different." });

        var product = await _context.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Id == dto.ProductId);
        if (product == null)
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {dto.ProductId} was not found." });

        var cleanNotes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();
        var cleanRef = string.IsNullOrWhiteSpace(dto.ReferenceNumber) ? null : dto.ReferenceNumber.Trim();

        var outcome = await ExecuteInTransactionAsync<(string BaseRef, decimal FromStock, decimal ToStock)>(async () =>
        {
            var anchorTx = await _context.InventoryTransactions.FirstOrDefaultAsync(t => t.Id == id);
            if (anchorTx == null || !IsTransferType(anchorTx.TransactionType))
            {
                return (false, default,
                    (IActionResult?)NotFound(new { error = "TRANSACTION_NOT_FOUND", message = $"Stock Transfer transaction {id} was not found." }));
            }

            var baseRef = ExtractTransferBaseRef(anchorTx.ReferenceNumber);
            var pairedRows = await FindPairedTransferRowsAsync(anchorTx, baseRef);
            var outRow = pairedRows.FirstOrDefault(r => string.Equals(r.TransactionType, "TransferOut", StringComparison.OrdinalIgnoreCase));
            var inRow = pairedRows.FirstOrDefault(r => string.Equals(r.TransactionType, "TransferIn", StringComparison.OrdinalIgnoreCase));
            if (outRow == null || inRow == null)
            {
                return (false, default,
                    (IActionResult?)BadRequest(new
                    {
                        error = "BROKEN_TRANSFER_PAIR",
                        message = $"Stock Transfer transaction #{id} is missing its paired TransferOut/TransferIn ledger row and cannot be safely updated."
                    }));
            }

            var affectedPairs = new List<(int ProductId, string Location)>
            {
                (outRow.ProductId, outRow.StorageLocation),
                (inRow.ProductId, inRow.StorageLocation),
                (dto.ProductId, fromLoc),
                (dto.ProductId, toLoc)
            };

            // Pre-lock all affected inventory rows in deterministic sorted order to prevent deadlocks
            var uniqueSortedLocks = affectedPairs
                .GroupBy(p => $"{p.ProductId}|{p.Location.ToLowerInvariant()}")
                .Select(g => g.First())
                .OrderBy(p => p.ProductId)
                .ThenBy(p => p.Location, StringComparer.OrdinalIgnoreCase)
                .ToList();
            foreach (var lockKey in uniqueSortedLocks)
            {
                await LockInventoryRowAsync(lockKey.ProductId, lockKey.Location);
            }

            var oldToInv = await LockInventoryRowAsync(inRow.ProductId, inRow.StorageLocation);
            if (oldToInv == null && Math.Abs(inRow.Quantity) > 0)
            {
                return (false, default,
                    (IActionResult?)BadRequest(new
                    {
                        error = "INSUFFICIENT_STOCK",
                        message = $"Cannot update Transfer #{id} because inventory record at previous destination '{inRow.StorageLocation}' was not found."
                    }));
            }

            var reverseErr = await TryReverseTransferRowsAsync(pairedRows, removeRows: false, validateBalance: false);
            if (reverseErr != null)
            {
                return (false, default, reverseErr);
            }

            var fromInv = await LockInventoryRowAsync(dto.ProductId, fromLoc);

            var availableFrom = fromInv != null ? Math.Max(0, fromInv.CurrentStock - fromInv.ReservedStock) : 0;
            if (fromInv == null || availableFrom < dto.Quantity)
            {
                return (false, default,
                    (IActionResult?)BadRequest(new
                    {
                        error = "INSUFFICIENT_SOURCE_STOCK",
                        message = $"Insufficient available stock for '{product.Name}' at {fromLoc}. Available: {availableFrom}, Requested: {dto.Quantity}"
                    }));
            }

            var toInv = await GetOrCreateInventoryAsync(dto.ProductId, toLoc);
            fromInv.CurrentStock -= dto.Quantity;
            fromInv.RowVersion++;
            fromInv.LastUpdated = DateTime.UtcNow;
            toInv.CurrentStock += dto.Quantity;
            toInv.RowVersion++;
            toInv.LastUpdated = DateTime.UtcNow;

            if (oldToInv != null && (oldToInv.CurrentStock < 0 || oldToInv.CurrentStock < oldToInv.ReservedStock))
            {
                return (false, default,
                    (IActionResult?)BadRequest(new
                    {
                        error = "INSUFFICIENT_STOCK",
                        message = $"Cannot update Transfer #{id} because stock at previous destination '{oldToInv.StorageLocation}' has already been consumed/reserved."
                    }));
            }

            var txDate = dto.TransactionDate ?? dto.TransferDate ?? anchorTx.TransactionDate;

            var outTags = new List<string> { $"To:{toLoc}" };
            if (cleanRef != null) outTags.Add($"Ref:{cleanRef}");
            if (cleanNotes != null) outTags.Add(cleanNotes);

            outRow.ProductId = dto.ProductId;
            outRow.TransactionDate = txDate;
            outRow.Quantity = -dto.Quantity;
            outRow.UnitPrice = product.StandardCost;
            outRow.StorageLocation = fromLoc;
            outRow.Notes = string.Join(" | ", outTags);
            outRow.BalanceAfterTransaction = fromInv.CurrentStock;

            var inTags = new List<string> { $"From:{fromLoc}" };
            if (cleanRef != null) inTags.Add($"Ref:{cleanRef}");
            if (cleanNotes != null) inTags.Add(cleanNotes);

            inRow.ProductId = dto.ProductId;
            inRow.TransactionDate = txDate;
            inRow.Quantity = dto.Quantity;
            inRow.UnitPrice = product.StandardCost;
            inRow.StorageLocation = toLoc;
            inRow.Notes = string.Join(" | ", inTags);
            inRow.BalanceAfterTransaction = toInv.CurrentStock;

            await _context.SaveChangesAsync();

            var recalced = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var pair in affectedPairs)
            {
                if (recalced.Add($"{pair.ProductId}|{pair.Location}"))
                {
                    await RecalculateRunningBalancesAsync(pair.ProductId, pair.Location);
                }
            }

            return (true, (BaseRef: baseRef ?? $"STR-{id}", FromStock: fromInv.CurrentStock, ToStock: toInv.CurrentStock), (IActionResult?)null);
        });

        if (!outcome.Committed) return outcome.ErrorResult!;

        var actor = _auditService.GetActorFromPrincipal(User);
        await _auditService.LogActionAsync(
            actor.ActorUserId,
            actor.ActorName,
            "UpdateStockTransfer",
            "Inventory",
            outcome.Value.BaseRef,
            $"Updated Transfer #{id} to {dto.Quantity} of '{product.Name}' from '{fromLoc}' to '{toLoc}'.");

        return Ok(new
        {
            message = "Transfer updated successfully",
            id,
            reference = outcome.Value.BaseRef,
            fromStock = outcome.Value.FromStock,
            toStock = outcome.Value.ToStock
        });
    }

    /// <summary>
    /// Deletes a paired Stock Transfer transaction and restores stock back from target location to source location.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpDelete("stock-transfer/{id:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<IActionResult> DeleteStockTransfer(long id) => DeleteTransactionByExpectedTypeAsync(id, expectedCategory: "Transfer");

    // =========================================================================
    // 5. PART 3: STOCK ADJUSTMENTS, LEDGER, LOW STOCK & ANALYTICS (Chandana Paparao)
    // =========================================================================

    /// <summary>
    /// Retrieves paginated stock adjustment history with optional filters (productId, location, fromDate, toDate).
    /// </summary>
    [HttpGet("stock-adjustment")]
    [ProducesResponseType(typeof(PaginatedStockAdjustmentsResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStockAdjustmentHistory(
        [FromQuery] int? productId,
        [FromQuery] int? categoryId,
        [FromQuery] string? location,
        [FromQuery] string? search,
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 20;
        if (pageSize > 100) pageSize = 100;

        var query = ScopedAdjustments()
            .Include(sa => sa.Product)
                .ThenInclude(p => p!.Category)
            .Include(sa => sa.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .AsQueryable();

        if (productId.HasValue && productId.Value > 0)
        {
            query = query.Where(sa => sa.ProductId == productId.Value);
        }

        if (categoryId.HasValue && categoryId.Value > 0)
        {
            query = query.Where(sa => sa.Product != null && sa.Product.CategoryId == categoryId.Value);
        }

        if (!string.IsNullOrWhiteSpace(location))
        {
            var loc = location.Trim().ToLower();
            query = query.Where(sa => sa.StorageLocation.ToLower().Contains(loc));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(sa =>
                sa.AdjustmentNumber.ToLower().Contains(term) ||
                sa.Reason.ToLower().Contains(term) ||
                sa.StorageLocation.ToLower().Contains(term) ||
                (sa.Product != null && (sa.Product.Name.ToLower().Contains(term) || sa.Product.Code.ToLower().Contains(term))));
        }

        if (fromDate.HasValue)
        {
            query = query.Where(sa => sa.AdjustmentDate >= fromDate.Value);
        }

        if (toDate.HasValue)
        {
            var endOfDay = toDate.Value.TimeOfDay == TimeSpan.Zero
                ? toDate.Value.Date.AddDays(1).AddTicks(-1)
                : toDate.Value;
            query = query.Where(sa => sa.AdjustmentDate <= endOfDay);
        }

        var totalCount = await query.CountAsync();

        var items = await query
            .OrderByDescending(sa => sa.AdjustmentDate)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(sa => new StockAdjustmentHistoryDto
            {
                Id = sa.Id,
                AdjustmentNumber = sa.AdjustmentNumber,
                ProductId = sa.ProductId,
                ProductCode = sa.Product != null ? sa.Product.Code : string.Empty,
                ProductName = sa.Product != null ? sa.Product.Name : string.Empty,
                CategoryName = sa.Product != null && sa.Product.Category != null ? sa.Product.Category.Name : "General",
                Unit = sa.Product != null && sa.Product.Units != null ? sa.Product.Units.ShortCode : "Kg",
                StorageLocation = sa.StorageLocation,
                BookStock = sa.BookStock,
                PhysicalStock = sa.PhysicalStock,
                DifferenceQty = sa.PhysicalStock - sa.BookStock,
                AdjustmentType = sa.AdjustmentType ?? (sa.PhysicalStock > sa.BookStock ? "Increase" : (sa.PhysicalStock < sa.BookStock ? "Decrease" : "Reconciliation")),
                Reason = sa.Reason,
                ApprovedBy = sa.ApprovedBy,
                Remarks = sa.Remarks,
                AdjustmentDate = sa.AdjustmentDate
            })
            .ToListAsync();

        return Ok(new PaginatedStockAdjustmentsResponse
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        });
    }

    /// <summary>
    /// Records physical inventory count reconciliation with product validation, automatic adjustment type computation, and atomic ledger sync.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff")]
    [HttpPost("stock-adjustment")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> StockAdjustment([FromBody] CreateStockAdjustmentDto dto)
    {
        if (dto.PhysicalStock < 0)
        {
            return BadRequest(new { error = "INVALID_PHYSICAL_STOCK", message = "Physical stock cannot be negative." });
        }

        var scope = GetScope();
        // 1. Product existence & active validation
        var product = await ScopedProducts().FirstOrDefaultAsync(p => p.Id == dto.ProductId);
        if (product == null)
        {
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {dto.ProductId} was not found." });
        }
        if (!product.IsActive)
        {
            return BadRequest(new { error = "PRODUCT_INACTIVE", message = $"Product '{product.Name}' is inactive and cannot be adjusted." });
        }

        var normalizedLoc = string.IsNullOrWhiteSpace(dto.StorageLocation) ? "Main Warehouse" : dto.StorageLocation.Trim();
        var approver = !string.IsNullOrWhiteSpace(dto.ApprovedBy)
            ? dto.ApprovedBy.Trim()
            : _auditService.GetActorFromPrincipal(User).ActorName;

        if (string.IsNullOrWhiteSpace(approver))
        {
            approver = "Warehouse Manager";
        }

        var year = DateTime.UtcNow.Year;
        var prefix = $"ADJ-{year}-";

        var outcome = await ExecuteInTransactionAsync(async () =>
        {
            // 2. Fetch or initialize inventory record
            var inv = await LockInventoryRowAsync(dto.ProductId, normalizedLoc);

            if (inv != null && dto.PhysicalStock < inv.ReservedStock)
            {
                return (false, default((string AdjNumber, decimal BookStock, decimal Diff, string AdjustmentType)), (IActionResult?)BadRequest(new
                {
                    error = "INSUFFICIENT_STOCK",
                    message = $"Physical stock ({dto.PhysicalStock}) cannot be less than reserved stock ({inv.ReservedStock}) for '{product.Name}' at '{normalizedLoc}'."
                }));
            }

            decimal bookStock = inv?.CurrentStock ?? 0;
            decimal diff = dto.PhysicalStock - bookStock;

            // 3. Computed AdjustmentType
            string adjustmentType;
            if (diff > 0)
            {
                adjustmentType = "Increase";
            }
            else if (diff < 0)
            {
                adjustmentType = "Decrease";
            }
            else
            {
                adjustmentType = "Reconciliation (No Change)";
            }

            if (inv == null)
            {
                inv = new Inventory
                {
                    ProductId = dto.ProductId,
                    StorageLocation = normalizedLoc,
                    CurrentStock = dto.PhysicalStock,
                    ReservedStock = 0,
                    RowVersion = 1,
                    LastUpdated = DateTime.UtcNow,
                    OwnerUserId = scope.UserId,
                    TenantId = scope.TenantId
                };
                _context.Inventory.Add(inv);
            }
            else
            {
                inv.CurrentStock = dto.PhysicalStock;
                inv.RowVersion++;
                inv.LastUpdated = DateTime.UtcNow;
            }

            // 4. Generate collision-safe unique adjustment number: ADJ-YYYY-NNNN
            var adjNumber = await GenerateNextAdjustmentNumberAsync(prefix, 4);
            var adjDate = dto.AdjustmentDate ?? DateTime.UtcNow;

            var adjustment = new StockAdjustment
            {
                AdjustmentNumber = adjNumber,
                AdjustmentDate = adjDate,
                ProductId = dto.ProductId,
                StorageLocation = normalizedLoc,
                BookStock = bookStock,
                PhysicalStock = dto.PhysicalStock,
                Reason = dto.Reason,
                Remarks = dto.Remarks,
                AdjustmentType = adjustmentType,
                ApprovedBy = approver,
                OwnerUserId = scope.UserId,
                TenantId = scope.TenantId
            };
            _context.StockAdjustments.Add(adjustment);

            // 5. Atomic sync into InventoryTransaction ledger
            var log = new InventoryTransaction
            {
                ProductId = dto.ProductId,
                TransactionDate = adjDate,
                TransactionType = "Adjustment",
                Quantity = diff,
                UnitPrice = product.StandardCost,
                StorageLocation = normalizedLoc,
                ReferenceType = "StockAdjustment",
                ReferenceNumber = adjNumber,
                Notes = $"Adjustment ({adjustmentType}): Diff {diff:+0.00;-0.00;0.00} | ApprovedBy:{approver} | Reason:{dto.Reason}" + (string.IsNullOrWhiteSpace(dto.Remarks) ? "" : $" | {dto.Remarks.Trim()}"),
                BalanceAfterTransaction = dto.PhysicalStock,
                OwnerUserId = scope.UserId,
                TenantId = scope.TenantId
            };
            _context.InventoryTransactions.Add(log);

            await _context.SaveChangesAsync();
            await RecalculateRunningBalancesIfBackdatedAsync(dto.ProductId, normalizedLoc, adjDate);

            return (true, (AdjNumber: adjNumber, BookStock: bookStock, Diff: diff, AdjustmentType: adjustmentType), (IActionResult?)null);
        });

        if (!outcome.Committed)
        {
            return outcome.ErrorResult!;
        }

        // 6. Audit Logging
        var actor = _auditService.GetActorFromPrincipal(User);
        await _auditService.LogActionAsync(
            actor.ActorUserId,
            approver,
            "StockAdjustment",
            "Inventory",
            outcome.Value.AdjNumber,
            $"Adjusted '{product.Name}' at '{normalizedLoc}' from {outcome.Value.BookStock} to {dto.PhysicalStock} ({outcome.Value.AdjustmentType}, diff: {outcome.Value.Diff})");

        return Ok(new
        {
            message = "Stock adjusted successfully",
            adjustmentNumber = outcome.Value.AdjNumber,
            productId = dto.ProductId,
            productName = product.Name,
            storageLocation = normalizedLoc,
            bookStock = outcome.Value.BookStock,
            physicalStock = dto.PhysicalStock,
            difference = outcome.Value.Diff,
            adjustmentType = outcome.Value.AdjustmentType,
            approvedBy = approver
        });
    }

    /// <summary>
    /// Deletes a stock adjustment by its ID, reverses its stock delta, and removes the linked inventory ledger entry.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpDelete("stock-adjustment/{id:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteStockAdjustment(int id)
    {
        var outcome = await ExecuteInTransactionAsync<(string AdjNumber, string ProductName)>(async () =>
        {
            var adj = await ScopedAdjustments().FirstOrDefaultAsync(a => a.Id == id);
            if (adj == null)
            {
                return (false, default,
                    (IActionResult?)NotFound(new { error = "ADJUSTMENT_NOT_FOUND", message = $"Stock adjustment {id} was not found." }));
            }

            var prodName = await _context.Products
                .AsNoTracking()
                .Where(p => p.Id == adj.ProductId)
                .Select(p => p.Name)
                .FirstOrDefaultAsync() ?? $"Product #{adj.ProductId}";

            var diff = adj.PhysicalStock - adj.BookStock;
            var inv = await LockInventoryRowAsync(adj.ProductId, adj.StorageLocation);
            if (inv == null && diff > 0)
            {
                return (false, default,
                    (IActionResult?)BadRequest(new { error = "INSUFFICIENT_STOCK", message = $"Inventory record at '{adj.StorageLocation}' was not found." }));
            }

            if (inv != null)
            {
                var nextStock = inv.CurrentStock - diff;
                if (nextStock < 0 || nextStock < inv.ReservedStock)
                {
                    return (false, default,
                        (IActionResult?)BadRequest(new
                        {
                            error = "INSUFFICIENT_STOCK",
                            message = $"Cannot delete adjustment #{adj.AdjustmentNumber} because reversing {diff} at '{adj.StorageLocation}' would drop stock below zero/reserved."
                        }));
                }
                inv.CurrentStock = nextStock;
                inv.RowVersion++;
                inv.LastUpdated = DateTime.UtcNow;
            }

            var linkedTxs = await _context.InventoryTransactions
                .Where(t => t.ProductId == adj.ProductId && t.ReferenceNumber == adj.AdjustmentNumber)
                .ToListAsync();
            if (linkedTxs.Count > 0)
            {
                _context.InventoryTransactions.RemoveRange(linkedTxs);
            }

            _context.StockAdjustments.Remove(adj);
            await _context.SaveChangesAsync();
            await RecalculateRunningBalancesAsync(adj.ProductId, adj.StorageLocation);

            return (true, (AdjNumber: adj.AdjustmentNumber, ProductName: prodName), (IActionResult?)null);
        });

        if (!outcome.Committed) return outcome.ErrorResult!;

        var actor = _auditService.GetActorFromPrincipal(User);
        await _auditService.LogActionAsync(
            actor.ActorUserId,
            actor.ActorName,
            "DeleteStockAdjustment",
            "Inventory",
            outcome.Value.AdjNumber,
            $"Deleted stock adjustment #{id} ({outcome.Value.AdjNumber}) for '{outcome.Value.ProductName}' and reversed inventory balance.");

        return Ok(new
        {
            message = "Stock adjustment deleted and stock reversed successfully",
            id,
            adjustmentNumber = outcome.Value.AdjNumber
        });
    }

    private IQueryable<InventoryTransaction> BuildLedgerQuery(
        int? productId,
        int? categoryId,
        string? location,
        string? transactionType,
        string? search,
        DateTime? fromDate,
        DateTime? toDate)
    {
        var query = ScopedTransactions()
            .Include(t => t.Product)
                .ThenInclude(p => p!.Category)
            .Include(t => t.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .AsQueryable();

        if (productId.HasValue && productId.Value > 0)
            query = query.Where(t => t.ProductId == productId.Value);

        if (categoryId.HasValue && categoryId.Value > 0)
            query = query.Where(t => t.Product != null && t.Product.CategoryId == categoryId.Value);

        if (!string.IsNullOrWhiteSpace(location))
        {
            var loc = location.Trim().ToLower();
            query = query.Where(t => t.StorageLocation.ToLower().Contains(loc));
        }

        if (!string.IsNullOrWhiteSpace(transactionType))
        {
            var tt = transactionType.Trim().ToLower();
            var ttCompact = tt.Replace(" ", "");
            if (tt == "opening stock" || tt == "opening" || tt == "initialstock")
            {
                query = query.Where(t => t.TransactionType == "Opening" || t.ReferenceType == "InitialStock");
            }
            else if (tt == "stock transfer" || tt == "stocktransfer" || tt == "transfer")
            {
                query = query.Where(t => t.TransactionType == "TransferOut" || t.TransactionType == "TransferIn");
            }
            else if (tt == "stock adjustment" || tt == "stockadjustment" || tt == "adjustment")
            {
                query = query.Where(t => t.TransactionType == "Adjustment");
            }
            else
            {
                query = query.Where(t => t.TransactionType.ToLower() == tt ||
                                         t.TransactionType.ToLower().Replace(" ", "") == ttCompact);
            }
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(t =>
                (t.Product != null && t.Product.Name.ToLower().Contains(term)) ||
                (t.Product != null && t.Product.Code.ToLower().Contains(term)) ||
                (t.ReferenceNumber != null && t.ReferenceNumber.ToLower().Contains(term)) ||
                (t.Notes != null && t.Notes.ToLower().Contains(term)));
        }

        if (fromDate.HasValue)
            query = query.Where(t => t.TransactionDate >= fromDate.Value);

        if (toDate.HasValue)
        {
            var endOfDay = toDate.Value.TimeOfDay == TimeSpan.Zero
                ? toDate.Value.Date.AddDays(1).AddTicks(-1)
                : toDate.Value;
            query = query.Where(t => t.TransactionDate <= endOfDay);
        }

        return query;
    }

    /// <summary>
    /// Upgraded stock ledger endpoint with transactionType filter, keyword search, pagination, and full reference metadata.
    /// </summary>
    [HttpGet("ledger")]
    [ProducesResponseType(typeof(PaginatedStockLedgerResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLedger(
        [FromQuery] int? productId,
        [FromQuery] int? categoryId,
        [FromQuery] string? location,
        [FromQuery] string? transactionType,
        [FromQuery] string? search,
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 20;
        if (pageSize > 100) pageSize = 100;

        var query = BuildLedgerQuery(productId, categoryId, location, transactionType, search, fromDate, toDate);

        var totalCount = await query.CountAsync();

        var rawItems = await query
            .OrderByDescending(t => t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new
            {
                t.Id,
                t.TransactionDate,
                t.ProductId,
                ProductCode = t.Product != null ? t.Product.Code : string.Empty,
                ProductName = t.Product != null ? t.Product.Name : string.Empty,
                Description = t.Product != null ? t.Product.Description : null,
                CategoryName = t.Product != null && t.Product.Category != null ? t.Product.Category.Name : "General",
                Unit = t.Product != null && t.Product.Units != null ? t.Product.Units.ShortCode : "Kg",
                t.TransactionType,
                t.Quantity,
                t.UnitPrice,
                t.StorageLocation,
                t.ReferenceType,
                t.ReferenceNumber,
                t.BalanceAfterTransaction,
                t.Notes
            })
            .ToListAsync();

        var items = rawItems.Select(t =>
        {
            var party = ExtractNoteTag(t.Notes, "Supplier")
                ?? ExtractNoteTag(t.Notes, "IssuedTo")
                ?? (t.TransactionType == "TransferOut"
                    ? $"{t.StorageLocation} -> {ExtractNoteTag(t.Notes, "To") ?? "Destination"}"
                    : (t.TransactionType == "TransferIn"
                        ? $"{ExtractNoteTag(t.Notes, "From") ?? "Source"} -> {t.StorageLocation}"
                        : ExtractNoteTag(t.Notes, "ApprovedBy")))
                ?? t.StorageLocation;

            return new StockLedgerItemDto
            {
                Id = t.Id,
                TransactionDate = t.TransactionDate,
                ProductId = t.ProductId,
                ProductCode = t.ProductCode,
                ProductName = t.ProductName,
                Description = t.Description,
                CategoryName = t.CategoryName,
                Unit = t.Unit,
                TransactionType = t.TransactionType,
                Quantity = t.Quantity,
                UnitPrice = t.UnitPrice,
                StorageLocation = t.StorageLocation,
                ReferenceType = t.ReferenceType,
                ReferenceNumber = t.ReferenceNumber,
                BalanceAfterTransaction = t.BalanceAfterTransaction,
                PartyOrReference = party,
                CleanRemarks = StripNoteTags(t.Notes),
                Notes = t.Notes
            };
        }).ToList();

        return Ok(new PaginatedStockLedgerResponse
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        });
    }

    /// <summary>
    /// Exports the filtered stock ledger as a formatted CSV spreadsheet.
    /// </summary>
    [HttpGet("ledger/export")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    public async Task<IActionResult> ExportStockLedgerCsv(
        [FromQuery] int? productId,
        [FromQuery] int? categoryId,
        [FromQuery] string? location,
        [FromQuery] string? transactionType,
        [FromQuery] string? search,
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate)
    {
        var query = BuildLedgerQuery(productId, categoryId, location, transactionType, search, fromDate, toDate);

        var records = await query
            .OrderByDescending(t => t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .ToListAsync();

        var sb = new System.Text.StringBuilder();
        sb.AppendLine("ID,Transaction Date,Product Code,Product Name,Transaction Type,Quantity,Unit,Unit Price,Total Cost,Balance After,Storage Location,Reference Type,Reference Number,Notes");

        foreach (var r in records)
        {
            var prodCode = FinanceCsvHelper.Escape(r.Product?.Code ?? string.Empty);
            var prodName = FinanceCsvHelper.Escape(r.Product?.Name ?? string.Empty);
            var unit = FinanceCsvHelper.Escape(r.Product?.Units?.ShortCode ?? string.Empty);
            var transType = FinanceCsvHelper.Escape(r.TransactionType);
            var locationStr = FinanceCsvHelper.Escape(r.StorageLocation);
            var refType = FinanceCsvHelper.Escape(r.ReferenceType ?? string.Empty);
            var refNum = FinanceCsvHelper.Escape(r.ReferenceNumber ?? string.Empty);
            var notes = FinanceCsvHelper.Escape(r.Notes ?? string.Empty);
            var totalCost = Math.Abs(r.Quantity) * r.UnitPrice;

            sb.AppendLine(string.Create(
                CultureInfo.InvariantCulture,
                $"{r.Id},{r.TransactionDate:yyyy-MM-dd HH:mm:ss},{prodCode},{prodName},{transType},{r.Quantity},{unit},{r.UnitPrice:F2},{totalCost:F2},{r.BalanceAfterTransaction},{locationStr},{refType},{refNum},{notes}"));
        }

        var utf8Encoding = new System.Text.UTF8Encoding(true);
        var bytes = utf8Encoding.GetBytes(sb.ToString());
        var fileName = $"stock_ledger_{DateTime.UtcNow:yyyyMMdd_HHmmss}.csv";
        return File(bytes, "text/csv", fileName);
    }

    /// <summary>
    /// Retrieves low stock alerts with location/categoryId filters and calculated deficit and estimated reorder costs.
    /// </summary>
    [HttpGet("low-stock")]
    [ProducesResponseType(typeof(List<LowStockAlertDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetLowStock(
        [FromQuery] string? location,
        [FromQuery] int? categoryId)
    {
        var query = ScopedInventory()
            .Include(i => i.Product)
                .ThenInclude(p => p!.Category)
            .Include(i => i.Product)
                .ThenInclude(p => p!.Units)
            .Where(i => i.Product != null && i.Product.IsActive && i.Product.ReorderLevel > 0 && i.CurrentStock <= i.Product.ReorderLevel)
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(location))
        {
            var loc = location.Trim().ToLower();
            query = query.Where(i => i.StorageLocation.ToLower().Contains(loc));
        }

        if (categoryId.HasValue && categoryId.Value > 0)
        {
            query = query.Where(i => i.Product != null && i.Product.CategoryId == categoryId.Value);
        }

        var lowStockList = await query.ToListAsync();

        var alerts = lowStockList.Select(i => new LowStockAlertDto
        {
            ProductId = i.ProductId,
            ProductCode = i.Product!.Code,
            ProductName = i.Product.Name,
            Description = i.Product.Description,
            CategoryName = i.Product.Category?.Name ?? "General",
            StorageLocation = i.StorageLocation,
            CurrentStock = i.CurrentStock,
            ReorderLevel = i.Product.ReorderLevel,
            StandardCost = i.Product.StandardCost,
            Unit = i.Product.Units?.ShortCode ?? "Kg"
        }).ToList();

        // Also include active products with ReorderLevel > 0 that have zero Inventory rows yet
        if (string.IsNullOrWhiteSpace(location) || "main warehouse".Contains(location.Trim().ToLower()))
        {
            var productsWithInv = await ScopedInventory()
                .Select(i => i.ProductId)
                .Distinct()
                .ToListAsync();

            var missingQuery = ScopedProducts()
                .Include(p => p.Category)
                .Include(p => p.Units)
                .Where(p => p.IsActive && p.ReorderLevel > 0 && !productsWithInv.Contains(p.Id))
                .AsNoTracking()
                .AsQueryable();

            if (categoryId.HasValue && categoryId.Value > 0)
            {
                missingQuery = missingQuery.Where(p => p.CategoryId == categoryId.Value);
            }

            var uninitializedProducts = await missingQuery.ToListAsync();
            foreach (var p in uninitializedProducts)
            {
                alerts.Add(new LowStockAlertDto
                {
                    ProductId = p.Id,
                    ProductCode = p.Code,
                    ProductName = p.Name,
                    Description = p.Description,
                    CategoryName = p.Category?.Name ?? "General",
                    StorageLocation = "Main Warehouse",
                    CurrentStock = 0,
                    ReorderLevel = p.ReorderLevel,
                    StandardCost = p.StandardCost,
                    Unit = p.Units?.ShortCode ?? "Kg"
                });
            }
        }

        alerts = alerts.OrderByDescending(x => x.EstimatedReorderCost).ToList();

        return Ok(alerts);
    }

    /// <summary>
    /// Executive Inventory Summary &amp; KPI Analytics (Total active products, valuation, low stock count, stock-in/out, breakdowns).
    /// </summary>
    [HttpGet("summary")]
    [ProducesResponseType(typeof(InventoryExecutiveSummaryDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetInventorySummary()
    {
        var totalActive = await ScopedProducts()
            .AsNoTracking()
            .CountAsync(p => p.IsActive);

        var activeInventories = await ScopedInventory()
            .Include(i => i.Product)
                .ThenInclude(p => p!.Category)
            .AsNoTracking()
            .Where(i => i.Product != null && i.Product.IsActive)
            .ToListAsync();

        decimal totalValuation = 0;
        int lowStockCount = 0;

        foreach (var inv in activeInventories)
        {
            totalValuation += inv.CurrentStock * inv.Product!.StandardCost;
            if (inv.Product.ReorderLevel > 0 && inv.CurrentStock <= inv.Product.ReorderLevel)
            {
                lowStockCount++;
            }
        }

        // Match GetLowStock: also count active products with ReorderLevel > 0 that have no Inventory rows yet
        var productIdsWithInv = activeInventories.Select(i => i.ProductId).Distinct().ToList();
        var uninitializedLowStockCount = await ScopedProducts()
            .AsNoTracking()
            .CountAsync(p => p.IsActive && p.ReorderLevel > 0 && !productIdsWithInv.Contains(p.Id));
        lowStockCount += uninitializedLowStockCount;

        var stockInTotal = await ScopedTransactions()
            .AsNoTracking()
            .Where(t => t.TransactionType == "StockIn" || t.TransactionType == "Stock In")
            .SumAsync(t => (decimal?)(t.Quantity < 0 ? -t.Quantity : t.Quantity)) ?? 0m;

        var stockOutTotal = await ScopedTransactions()
            .AsNoTracking()
            .Where(t => t.TransactionType == "StockOut" || t.TransactionType == "Stock Out")
            .SumAsync(t => (decimal?)(t.Quantity < 0 ? -t.Quantity : t.Quantity)) ?? 0m;

        var categoryBreakdown = activeInventories
            .GroupBy(i => i.Product!.Category?.Name ?? "Uncategorized")
            .Select(g => new CategoryStockSummaryDto
            {
                CategoryName = g.Key,
                ProductCount = g.Select(x => x.ProductId).Distinct().Count(),
                TotalStockQuantity = g.Sum(x => x.CurrentStock),
                Valuation = g.Sum(x => x.CurrentStock * x.Product!.StandardCost)
            })
            .OrderByDescending(c => c.Valuation)
            .ToList();

        var locationBreakdown = activeInventories
            .GroupBy(i => i.StorageLocation)
            .Select(g => new LocationStockSummaryDto
            {
                StorageLocation = g.Key,
                ItemCount = g.Count(),
                TotalStockQuantity = g.Sum(x => x.CurrentStock),
                Valuation = g.Sum(x => x.CurrentStock * x.Product!.StandardCost)
            })
            .OrderByDescending(l => l.Valuation)
            .ToList();

        return Ok(new InventoryExecutiveSummaryDto
        {
            TotalActiveProducts = totalActive,
            TotalStockValuation = totalValuation,
            LowStockItemCount = lowStockCount,
            TotalStockInQuantity = stockInTotal,
            TotalStockOutQuantity = stockOutTotal,
            CategoryBreakdown = categoryBreakdown,
            LocationBreakdown = locationBreakdown
        });
    }

    /// <summary>
    /// Retrieves a single inventory transaction record by ID.
    /// </summary>
    [HttpGet("transactions/{id:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetTransactionById(long id)
    {
        var tx = await ScopedTransactions()
            .Include(t => t.Product)
                .ThenInclude(p => p!.Category)
            .Include(t => t.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == id);

        if (tx == null)
        {
            return NotFound(new { error = "TRANSACTION_NOT_FOUND", message = $"Inventory transaction {id} was not found." });
        }

        return Ok(new
        {
            tx.Id,
            tx.TransactionDate,
            tx.ProductId,
            ProductName = tx.Product?.Name ?? string.Empty,
            ProductCode = tx.Product?.Code ?? string.Empty,
            CategoryName = tx.Product?.Category?.Name ?? string.Empty,
            Unit = tx.Product?.Units?.ShortCode ?? string.Empty,
            tx.TransactionType,
            tx.Quantity,
            tx.UnitPrice,
            tx.StorageLocation,
            tx.ReferenceType,
            tx.ReferenceNumber,
            tx.BalanceAfterTransaction,
            tx.FarmId,
            tx.CropId,
            tx.Notes
        });
    }

    /// <summary>
    /// Deletes an inventory transaction (StockIn, StockOut, Transfer, or Adjustment) and safely reverses stock balances.
    /// </summary>
    [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
    [HttpDelete("transactions/{id:long}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public Task<IActionResult> DeleteTransaction(long id) => DeleteTransactionByExpectedTypeAsync(id, expectedCategory: null);

    private async Task<IActionResult> DeleteTransactionByExpectedTypeAsync(long id, string? expectedCategory)
    {
        var outcome = await ExecuteInTransactionAsync<(string TxType, string RefNo, string ProductName)>(async () =>
        {
            var txEntry = await ScopedTransactions().FirstOrDefaultAsync(t => t.Id == id);
            if (txEntry == null)
            {
                return (false, default,
                    (IActionResult?)NotFound(new { error = "TRANSACTION_NOT_FOUND", message = $"Inventory transaction {id} was not found." }));
            }

            if (expectedCategory == "StockIn" && !IsStockInType(txEntry.TransactionType))
            {
                return (false, default,
                    (IActionResult?)NotFound(new { error = "TRANSACTION_NOT_FOUND", message = $"Stock In transaction {id} was not found." }));
            }
            if (expectedCategory == "StockOut" && !IsStockOutType(txEntry.TransactionType))
            {
                return (false, default,
                    (IActionResult?)NotFound(new { error = "TRANSACTION_NOT_FOUND", message = $"Stock Out transaction {id} was not found." }));
            }
            if (expectedCategory == "Transfer" && !IsTransferType(txEntry.TransactionType))
            {
                return (false, default,
                    (IActionResult?)NotFound(new { error = "TRANSACTION_NOT_FOUND", message = $"Stock Transfer transaction {id} was not found." }));
            }

            var prodName = await _context.Products
                .AsNoTracking()
                .Where(p => p.Id == txEntry.ProductId)
                .Select(p => p.Name)
                .FirstOrDefaultAsync() ?? $"Product #{txEntry.ProductId}";

            var affectedPairs = new List<(int ProductId, string Location)>();

            if (IsStockInType(txEntry.TransactionType))
            {
                affectedPairs.Add((txEntry.ProductId, txEntry.StorageLocation));
                var err = await TryReverseStockInAsync(txEntry);
                if (err != null) return (false, default, err);
                _context.InventoryTransactions.Remove(txEntry);
            }
            else if (IsStockOutType(txEntry.TransactionType))
            {
                affectedPairs.Add((txEntry.ProductId, txEntry.StorageLocation));
                await ReverseStockOutAsync(txEntry);
                _context.InventoryTransactions.Remove(txEntry);
            }
            else if (IsTransferType(txEntry.TransactionType))
            {
                var baseRef = ExtractTransferBaseRef(txEntry.ReferenceNumber);
                var paired = await FindPairedTransferRowsAsync(txEntry, baseRef);
                foreach (var row in paired)
                {
                    affectedPairs.Add((row.ProductId, row.StorageLocation));
                }
                var err = await TryReverseTransferRowsAsync(paired, removeRows: true);
                if (err != null) return (false, default, err);
            }
            else
            {
                affectedPairs.Add((txEntry.ProductId, txEntry.StorageLocation));
                var inv = await LockInventoryRowAsync(txEntry.ProductId, txEntry.StorageLocation);
                if (inv == null && txEntry.Quantity > 0)
                {
                    return (false, default,
                        (IActionResult?)BadRequest(new
                        {
                            error = "INSUFFICIENT_STOCK",
                            message = $"Cannot delete transaction #{id} because inventory record at '{txEntry.StorageLocation}' was not found."
                        }));
                }

                if (inv != null)
                {
                    var nextStock = inv.CurrentStock - txEntry.Quantity;
                    if (nextStock < 0 || nextStock < inv.ReservedStock)
                    {
                        return (false, default,
                            (IActionResult?)BadRequest(new
                            {
                                error = "INSUFFICIENT_STOCK",
                                message = $"Cannot delete transaction #{id} because reversing {txEntry.Quantity} at '{txEntry.StorageLocation}' would drop stock below zero/reserved."
                            }));
                    }
                    inv.CurrentStock = nextStock;
                    inv.RowVersion++;
                    inv.LastUpdated = DateTime.UtcNow;
                }

                if ((string.Equals(txEntry.TransactionType, "Adjustment", StringComparison.OrdinalIgnoreCase) ||
                     string.Equals(txEntry.ReferenceType, "StockAdjustment", StringComparison.OrdinalIgnoreCase) ||
                     string.Equals(txEntry.ReferenceType, "Adjustment", StringComparison.OrdinalIgnoreCase)) &&
                    !string.IsNullOrWhiteSpace(txEntry.ReferenceNumber))
                {
                    var adjRows = await _context.StockAdjustments
                        .Where(sa => sa.AdjustmentNumber == txEntry.ReferenceNumber && sa.ProductId == txEntry.ProductId)
                        .ToListAsync();
                    if (adjRows.Count > 0)
                    {
                        _context.StockAdjustments.RemoveRange(adjRows);
                    }
                }

                _context.InventoryTransactions.Remove(txEntry);
            }

            await _context.SaveChangesAsync();

            var recalced = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var pair in affectedPairs)
            {
                if (recalced.Add($"{pair.ProductId}|{pair.Location}"))
                {
                    await RecalculateRunningBalancesAsync(pair.ProductId, pair.Location);
                }
            }

            return (true, (TxType: txEntry.TransactionType, RefNo: txEntry.ReferenceNumber ?? $"TX-{id}", ProductName: prodName), (IActionResult?)null);
        });

        if (!outcome.Committed) return outcome.ErrorResult!;

        var actor = _auditService.GetActorFromPrincipal(User);
        await _auditService.LogActionAsync(
            actor.ActorUserId,
            actor.ActorName,
            $"Delete{outcome.Value.TxType}",
            "Inventory",
            outcome.Value.RefNo,
            $"Deleted {outcome.Value.TxType} transaction #{id} for '{outcome.Value.ProductName}' and reversed inventory balance.");

        return Ok(new
        {
            message = "Inventory transaction deleted and stock reversed successfully",
            id,
            transactionType = outcome.Value.TxType,
            referenceNumber = outcome.Value.RefNo
        });
    }

    private static bool IsStockInType(string? type) =>
        string.Equals(type, "StockIn", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(type, "Stock In", StringComparison.OrdinalIgnoreCase);

    private static bool IsStockOutType(string? type) =>
        string.Equals(type, "StockOut", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(type, "Stock Out", StringComparison.OrdinalIgnoreCase);

    private static bool IsTransferType(string? type) =>
        string.Equals(type, "TransferOut", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(type, "TransferIn", StringComparison.OrdinalIgnoreCase);

    private static string BuildStockInNotes(StockInDto dto)
    {
        var metadataParts = new List<string>();
        if (!string.IsNullOrWhiteSpace(dto.ReferenceNumber)) metadataParts.Add($"Ref:{dto.ReferenceNumber.Trim()}");
        if (dto.SupplierId.HasValue) metadataParts.Add($"SupplierId:{dto.SupplierId.Value}");
        if (!string.IsNullOrWhiteSpace(dto.SupplierName)) metadataParts.Add($"Supplier:{dto.SupplierName}");
        if (!string.IsNullOrWhiteSpace(dto.Notes)) metadataParts.Add(dto.Notes);
        return metadataParts.Count > 0 ? string.Join(" | ", metadataParts) : "Standard Stock In";
    }

    private static string BuildStockOutNotes(StockOutDto dto)
    {
        var metadataParts = new List<string>();
        if (!string.IsNullOrWhiteSpace(dto.ReferenceNumber)) metadataParts.Add($"Ref:{dto.ReferenceNumber.Trim()}");
        if (dto.FarmId.HasValue) metadataParts.Add($"FarmId:{dto.FarmId.Value}");
        if (dto.CropId.HasValue) metadataParts.Add($"CropId:{dto.CropId.Value}");
        if (!string.IsNullOrWhiteSpace(dto.IssuedTo)) metadataParts.Add($"IssuedTo:{dto.IssuedTo}");
        if (!string.IsNullOrWhiteSpace(dto.Purpose)) metadataParts.Add($"Purpose:{dto.Purpose}");
        if (!string.IsNullOrWhiteSpace(dto.Notes)) metadataParts.Add(dto.Notes);
        return metadataParts.Count > 0 ? string.Join(" | ", metadataParts) : "Standard Stock Out";
    }

    private async Task<Inventory?> LockInventoryRowAsync(int productId, string location)
    {
        var tracked = _context.Inventory.Local.FirstOrDefault(
            i => i.ProductId == productId && string.Equals(i.StorageLocation, location, StringComparison.OrdinalIgnoreCase));
        if (tracked != null)
        {
            return tracked;
        }

        if (_context.Database.IsRelational() && _context.Database.CurrentTransaction != null)
        {
            var locLower = location.ToLower();
            var rows = await _context.Inventory
                .FromSqlInterpolated($"SELECT * FROM `inventory` WHERE `ProductId` = {productId} AND LOWER(`StorageLocation`) = {locLower} FOR UPDATE")
                .ToListAsync();
            return rows.FirstOrDefault();
        }

        return await _context.Inventory.FirstOrDefaultAsync(
            i => i.ProductId == productId && i.StorageLocation.ToLower() == location.ToLower());
    }

    private async Task<Inventory> GetOrCreateInventoryAsync(int productId, string location)
    {
        var inv = await LockInventoryRowAsync(productId, location);

        if (inv == null)
        {
            var scope = GetScope();
            inv = new Inventory
            {
                ProductId = productId,
                StorageLocation = location,
                CurrentStock = 0,
                RowVersion = 1,
                LastUpdated = DateTime.UtcNow,
                OwnerUserId = scope.UserId,
                TenantId = scope.TenantId
            };
            _context.Inventory.Add(inv);
        }

        return inv;
    }

    private async Task<IActionResult?> TryReverseStockInAsync(InventoryTransaction txEntry, bool validateBalance = true)
    {
        var qty = Math.Abs(txEntry.Quantity);
        var inv = await LockInventoryRowAsync(txEntry.ProductId, txEntry.StorageLocation);

        if (inv == null)
        {
            if (validateBalance && qty > 0)
            {
                return BadRequest(new
                {
                    error = "INSUFFICIENT_STOCK",
                    message = $"Cannot reverse Stock In #{txEntry.Id} ({qty}) because inventory record at '{txEntry.StorageLocation}' was not found."
                });
            }
            return null;
        }

        if (validateBalance)
        {
            var availableToReverse = Math.Max(0, inv.CurrentStock - inv.ReservedStock);
            if (availableToReverse < qty)
            {
                return BadRequest(new
                {
                    error = "INSUFFICIENT_STOCK",
                    message = $"Cannot reverse Stock In #{txEntry.Id} ({qty}) at '{txEntry.StorageLocation}' because available stock is only {availableToReverse}."
                });
            }
        }

        inv.CurrentStock -= qty;
        inv.RowVersion++;
        inv.LastUpdated = DateTime.UtcNow;

        return null;
    }

    private async Task ReverseStockOutAsync(InventoryTransaction txEntry)
    {
        var qty = Math.Abs(txEntry.Quantity);
        var inv = await GetOrCreateInventoryAsync(txEntry.ProductId, txEntry.StorageLocation);
        inv.CurrentStock += qty;
        inv.RowVersion++;
        inv.LastUpdated = DateTime.UtcNow;
    }

    private static string? ExtractTransferBaseRef(string? referenceNumber)
    {
        if (string.IsNullOrWhiteSpace(referenceNumber)) return null;
        if (referenceNumber.EndsWith("-OUT", StringComparison.OrdinalIgnoreCase))
            return referenceNumber.Substring(0, referenceNumber.Length - 4);
        if (referenceNumber.EndsWith("-IN", StringComparison.OrdinalIgnoreCase))
            return referenceNumber.Substring(0, referenceNumber.Length - 3);
        return referenceNumber;
    }

    private async Task<List<InventoryTransaction>> FindPairedTransferRowsAsync(InventoryTransaction anchor, string? baseRef)
    {
        if (!string.IsNullOrWhiteSpace(baseRef))
        {
            var outRef = $"{baseRef}-OUT";
            var inRef = $"{baseRef}-IN";
            var paired = await _context.InventoryTransactions
                .Where(t => t.ReferenceType == "Transfer" && (t.ReferenceNumber == outRef || t.ReferenceNumber == inRef))
                .ToListAsync();
            if (paired.Count > 0) return paired;
        }

        return new List<InventoryTransaction> { anchor };
    }

    private async Task<IActionResult?> TryReverseTransferRowsAsync(List<InventoryTransaction> rows, bool removeRows, bool validateBalance = true)
    {
        foreach (var row in rows)
        {
            if (string.Equals(row.TransactionType, "TransferIn", StringComparison.OrdinalIgnoreCase))
            {
                var qty = Math.Abs(row.Quantity);
                var toInv = await LockInventoryRowAsync(row.ProductId, row.StorageLocation);
                if (validateBalance)
                {
                    var available = toInv != null ? Math.Max(0, toInv.CurrentStock - toInv.ReservedStock) : 0;
                    if (toInv == null || available < qty)
                    {
                        return BadRequest(new
                        {
                            error = "INSUFFICIENT_STOCK",
                            message = $"Cannot reverse transfer at '{row.StorageLocation}' because available stock ({available}) is less than transferred quantity ({qty})."
                        });
                    }
                }

                if (toInv != null)
                {
                    toInv.CurrentStock -= qty;
                    toInv.RowVersion++;
                    toInv.LastUpdated = DateTime.UtcNow;
                }
            }
            else if (string.Equals(row.TransactionType, "TransferOut", StringComparison.OrdinalIgnoreCase))
            {
                var qty = Math.Abs(row.Quantity);
                var fromInv = await GetOrCreateInventoryAsync(row.ProductId, row.StorageLocation);
                fromInv.CurrentStock += qty;
                fromInv.RowVersion++;
                fromInv.LastUpdated = DateTime.UtcNow;
            }
        }

        if (removeRows && rows.Count > 0)
        {
            _context.InventoryTransactions.RemoveRange(rows);
        }

        return null;
    }

    private async Task RecalculateRunningBalancesIfBackdatedAsync(int productId, string location, DateTime txDate)
    {
        var locLower = location.ToLower();
        var hasLater = await _context.InventoryTransactions
            .AsNoTracking()
            .AnyAsync(t => t.ProductId == productId && t.StorageLocation.ToLower() == locLower && t.TransactionDate > txDate);
        if (hasLater)
        {
            await RecalculateRunningBalancesAsync(productId, location);
        }
    }

    private async Task RecalculateRunningBalancesAsync(int productId, string location)
    {
        var locLower = location.ToLower();
        var txs = await _context.InventoryTransactions
            .Where(t => t.ProductId == productId && t.StorageLocation.ToLower() == locLower)
            .OrderBy(t => t.TransactionDate)
            .ThenBy(t => t.Id)
            .ToListAsync();

        if (txs.Count == 0) return;

        var inv = await _context.Inventory.FirstOrDefaultAsync(
            i => i.ProductId == productId && i.StorageLocation.ToLower() == locLower);
        var currentStock = inv?.CurrentStock ?? 0m;
        var netDelta = txs.Sum(t => t.Quantity);
        var running = currentStock - netDelta;
        var modified = false;

        foreach (var tx in txs)
        {
            running += tx.Quantity;
            if (tx.BalanceAfterTransaction != running)
            {
                tx.BalanceAfterTransaction = running;
                modified = true;
            }
        }

        if (modified)
        {
            await _context.SaveChangesAsync();
        }
    }

    private async Task<(bool Committed, T? Value, IActionResult? ErrorResult)> ExecuteInTransactionAsync<T>(
        Func<Task<(bool Commit, T? Value, IActionResult? ErrorResult)>> operation)
    {
        if (!_context.Database.IsRelational())
        {
            var nonRelOutcome = await operation();
            if (!nonRelOutcome.Commit)
            {
                _context.ChangeTracker.Clear();
            }
            return nonRelOutcome;
        }

        const int maxAttempts = 3;
        for (var attempt = 1; attempt <= maxAttempts; attempt++)
        {
            try
            {
                var strategy = _context.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(async () =>
                {
                    _context.ChangeTracker.Clear();
                    await using var tx = await _context.Database.BeginTransactionAsync();
                    try
                    {
                        var outcome = await operation();
                        if (!outcome.Commit)
                        {
                            await tx.RollbackAsync();
                            return outcome;
                        }

                        await tx.CommitAsync();
                        return outcome;
                    }
                    catch
                    {
                        await tx.RollbackAsync();
                        throw;
                    }
                });
            }
            catch (Exception ex) when (attempt < maxAttempts && EfTransactionHelper.IsTransientConcurrencyOrUniqueError(ex))
            {
                _context.ChangeTracker.Clear();
                await Task.Delay(25 * attempt);
            }
        }

        return (false, default, Conflict(new { error = "CONCURRENCY_CONFLICT", message = "Inventory was modified concurrently. Please retry." }));
    }

    private async Task<string> GenerateNextReferenceAsync(string prefix, int padWidth)
    {
        List<string> existingRefs;
        if (_context.Database.IsRelational() && _context.Database.CurrentTransaction != null)
        {
            var pattern = $"{prefix}%";
            existingRefs = await _context.Database
                .SqlQuery<string>($"SELECT `ReferenceNumber` AS `Value` FROM `inventory_transactions` WHERE `ReferenceNumber` LIKE {pattern} FOR UPDATE")
                .ToListAsync();
        }
        else
        {
            existingRefs = await _context.InventoryTransactions
                .AsNoTracking()
                .Where(t => t.ReferenceNumber != null && t.ReferenceNumber.StartsWith(prefix))
                .Select(t => t.ReferenceNumber!)
                .ToListAsync();
        }

        var maxSeq = 0;
        foreach (var r in existingRefs)
        {
            if (string.IsNullOrEmpty(r) || r.Length <= prefix.Length) continue;
            var suffix = r.Substring(prefix.Length);
            var dashIdx = suffix.IndexOf('-');
            if (dashIdx >= 0) suffix = suffix.Substring(0, dashIdx);
            if (int.TryParse(suffix, out var n) && n > maxSeq) maxSeq = n;
        }

        return $"{prefix}{(maxSeq + 1).ToString($"D{padWidth}")}";
    }

    private async Task<string> GenerateNextAdjustmentNumberAsync(string prefix, int padWidth)
    {
        List<string> existingNums;
        if (_context.Database.IsRelational() && _context.Database.CurrentTransaction != null)
        {
            var pattern = $"{prefix}%";
            existingNums = await _context.Database
                .SqlQuery<string>($"SELECT `AdjustmentNumber` AS `Value` FROM `stock_adjustments` WHERE `AdjustmentNumber` LIKE {pattern} FOR UPDATE")
                .ToListAsync();
        }
        else
        {
            existingNums = await _context.StockAdjustments
                .AsNoTracking()
                .Where(sa => sa.AdjustmentNumber.StartsWith(prefix))
                .Select(sa => sa.AdjustmentNumber)
                .ToListAsync();
        }

        var maxSeq = 0;
        foreach (var num in existingNums)
        {
            if (string.IsNullOrEmpty(num) || num.Length <= prefix.Length) continue;
            var suffix = num.Substring(prefix.Length);
            if (int.TryParse(suffix, out var n) && n > maxSeq) maxSeq = n;
        }

        return $"{prefix}{(maxSeq + 1).ToString($"D{padWidth}")}";
    }

    private static string? ExtractNoteTag(string? notes, string tag)
    {
        if (string.IsNullOrWhiteSpace(notes)) return null;
        var prefix = tag + ":";
        foreach (var part in notes.Split('|'))
        {
            var trimmed = part.Trim();
            if (trimmed.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            {
                return trimmed.Substring(prefix.Length).Trim();
            }
        }
        return null;
    }

    private static string StripNoteTags(string? notes)
    {
        if (string.IsNullOrWhiteSpace(notes)) return string.Empty;
        var clean = new List<string>();
        foreach (var part in notes.Split('|'))
        {
            var trimmed = part.Trim();
            if (string.IsNullOrEmpty(trimmed)) continue;
            if (trimmed.StartsWith("Ref:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("SupplierId:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("Supplier:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("FarmId:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("CropId:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("IssuedTo:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("Purpose:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("From:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("To:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("ApprovedBy:", StringComparison.OrdinalIgnoreCase) ||
                trimmed.StartsWith("Reason:", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }
            clean.Add(trimmed);
        }
        return string.Join(" | ", clean);
    }
}

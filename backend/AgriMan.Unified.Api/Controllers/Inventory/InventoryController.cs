using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.DTOs;
using AgriMan.Api.Services;

namespace FarmManagementApi.Controllers;

/// <summary>
/// Inventory Movements Engine &amp; Stock Operations Controller.
/// Implements Part 2: Live Stock Directory, Stock In, Stock Out, and Inter-location Transfers.
/// </summary>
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

        var query = _context.Inventory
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
        var product = await _context.Products
            .Include(p => p.Category)
            .Include(p => p.Units)
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId);

        if (product == null)
        {
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {productId} does not exist." });
        }

        var locations = await _context.Inventory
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
            CategoryName = product.Category?.Name ?? string.Empty,
            Unit = product.Units?.ShortCode ?? string.Empty,
            ReorderLevel = product.ReorderLevel,
            TotalStockAllLocations = totalStock,
            TotalValueAllLocations = totalValue,
            Locations = locations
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

        var query = _context.InventoryTransactions
            .Include(t => t.Product)
                .ThenInclude(p => p!.Category)
            .Include(t => t.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .Where(t => t.TransactionType == "StockIn")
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
            query = query.Where(t => t.Notes != null && t.Notes.Contains($"SupplierId:{supplierId.Value}"));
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
    [HttpPost("stock-in")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> StockIn([FromBody] StockInDto dto)
    {
        if (dto.Quantity <= 0) return BadRequest(new { error = "INVALID_QUANTITY", message = "Quantity must be greater than zero." });

        var product = await _context.Products.FindAsync(dto.ProductId);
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

        var outcome = await ExecuteInTransactionAsync(async () =>
        {
            var inv = await _context.Inventory
                .FirstOrDefaultAsync(i => i.ProductId == dto.ProductId && i.StorageLocation.ToLower() == normalizedLoc.ToLower());

            if (inv == null)
            {
                inv = new Inventory
                {
                    ProductId = dto.ProductId,
                    StorageLocation = normalizedLoc,
                    CurrentStock = dto.Quantity,
                    LastUpdated = DateTime.UtcNow
                };
                _context.Inventory.Add(inv);
            }
            else
            {
                inv.CurrentStock += dto.Quantity;
                inv.LastUpdated = DateTime.UtcNow;
            }

            // Auto-generate collision-safe TransactionNo: SIN-YYYY-NNN
            var transactionNo = await GenerateNextReferenceAsync(prefix, 3);

            var log = new InventoryTransaction
            {
                ProductId = dto.ProductId,
                TransactionDate = dto.TransactionDate ?? dto.PurchaseDate ?? DateTime.UtcNow,
                TransactionType = "StockIn",
                Quantity = dto.Quantity,
                UnitPrice = unitPrice,
                StorageLocation = normalizedLoc,
                ReferenceType = dto.ReferenceType ?? "Purchase",
                ReferenceNumber = transactionNo,
                Notes = notes,
                BalanceAfterTransaction = inv.CurrentStock
            };

            _context.InventoryTransactions.Add(log);
            await _context.SaveChangesAsync();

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

        var query = _context.InventoryTransactions
            .Include(t => t.Product)
                .ThenInclude(p => p!.Category)
            .Include(t => t.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .Where(t => t.TransactionType == "StockOut")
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
            query = query.Where(t => t.Notes != null && t.Notes.Contains($"FarmId:{farmId.Value}"));
        if (cropId.HasValue)
            query = query.Where(t => t.Notes != null && t.Notes.Contains($"CropId:{cropId.Value}"));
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
    [HttpPost("stock-out")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> StockOut([FromBody] StockOutDto dto)
    {
        if (dto.Quantity <= 0) return BadRequest(new { error = "INVALID_QUANTITY", message = "Quantity must be greater than zero." });

        var product = await _context.Products.FindAsync(dto.ProductId);
        if (product == null)
        {
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {dto.ProductId} was not found." });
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

        var outcome = await ExecuteInTransactionAsync(async () =>
        {
            var inv = await _context.Inventory
                .FirstOrDefaultAsync(i => i.ProductId == dto.ProductId && i.StorageLocation.ToLower() == normalizedLoc.ToLower());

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
            inv.LastUpdated = DateTime.UtcNow;

            // Auto-generate collision-safe TransactionNo: SOUT-YYYY-NNN
            var transactionNo = await GenerateNextReferenceAsync(prefix, 3);

            var log = new InventoryTransaction
            {
                ProductId = dto.ProductId,
                TransactionDate = dto.TransactionDate ?? dto.IssueDate ?? DateTime.UtcNow,
                TransactionType = "StockOut",
                Quantity = -dto.Quantity,
                UnitPrice = product.StandardCost,
                StorageLocation = normalizedLoc,
                ReferenceType = dto.ReferenceType ?? "FieldUsage",
                ReferenceNumber = transactionNo,
                FarmId = dto.FarmId,
                CropId = dto.CropId,
                Notes = notes,
                BalanceAfterTransaction = inv.CurrentStock
            };

            _context.InventoryTransactions.Add(log);
            await _context.SaveChangesAsync();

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

        var query = _context.InventoryTransactions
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
            query = query.Where(t =>
                (t.TransactionType == "TransferOut" && t.StorageLocation.ToLower() == fromLocation.Trim().ToLower()) ||
                (t.TransactionType == "TransferIn" && t.Notes != null && t.Notes.Contains($"From:{fromLocation.Trim()}")));
        if (!string.IsNullOrWhiteSpace(toLocation))
            query = query.Where(t =>
                (t.TransactionType == "TransferIn" && t.StorageLocation.ToLower() == toLocation.Trim().ToLower()) ||
                (t.TransactionType == "TransferOut" && t.Notes != null && t.Notes.Contains($"To:{toLocation.Trim()}")));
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

        var product = await _context.Products.FindAsync(dto.ProductId);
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
            var fromInv = await _context.Inventory
                .FirstOrDefaultAsync(i => i.ProductId == dto.ProductId && i.StorageLocation.ToLower() == fromLoc.ToLower());

            var availableFrom = fromInv != null ? Math.Max(0, fromInv.CurrentStock - fromInv.ReservedStock) : 0;
            if (fromInv == null || availableFrom < dto.Quantity)
            {
                return (false, default((string BaseSequence, string TransferOutNumber, string TransferInNumber, decimal FromStock, decimal ToStock)), (IActionResult?)BadRequest(new
                {
                    error = "INSUFFICIENT_SOURCE_STOCK",
                    message = $"Insufficient available stock for '{product.Name}' at {fromLoc}. Available: {availableFrom}, Requested: {dto.Quantity}"
                }));
            }

            var toInv = await _context.Inventory
                .FirstOrDefaultAsync(i => i.ProductId == dto.ProductId && i.StorageLocation.ToLower() == toLoc.ToLower());

            if (toInv == null)
            {
                toInv = new Inventory
                {
                    ProductId = dto.ProductId,
                    StorageLocation = toLoc,
                    CurrentStock = dto.Quantity,
                    LastUpdated = DateTime.UtcNow
                };
                _context.Inventory.Add(toInv);
            }
            else
            {
                toInv.CurrentStock += dto.Quantity;
                toInv.LastUpdated = DateTime.UtcNow;
            }

            fromInv.CurrentStock -= dto.Quantity;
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
                BalanceAfterTransaction = fromInv.CurrentStock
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
                BalanceAfterTransaction = toInv.CurrentStock
            });

            await _context.SaveChangesAsync();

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

        var query = _context.StockAdjustments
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

        // 1. Product existence validation
        var product = await _context.Products.FindAsync(dto.ProductId);
        if (product == null)
        {
            return NotFound(new { error = "PRODUCT_NOT_FOUND", message = $"Product with ID {dto.ProductId} was not found." });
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
            var inv = await _context.Inventory
                .FirstOrDefaultAsync(i => i.ProductId == dto.ProductId && i.StorageLocation.ToLower() == normalizedLoc.ToLower());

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
                    LastUpdated = DateTime.UtcNow
                };
                _context.Inventory.Add(inv);
            }
            else
            {
                inv.CurrentStock = dto.PhysicalStock;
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
                ApprovedBy = approver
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
                BalanceAfterTransaction = dto.PhysicalStock
            };
            _context.InventoryTransactions.Add(log);

            await _context.SaveChangesAsync();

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

    private IQueryable<InventoryTransaction> BuildLedgerQuery(
        int? productId,
        int? categoryId,
        string? location,
        string? transactionType,
        string? search,
        DateTime? fromDate,
        DateTime? toDate)
    {
        var query = _context.InventoryTransactions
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
                                         t.TransactionType.ToLower().Replace(" ", "") == tt);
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
            var prodCode = EscapeCsv(r.Product?.Code ?? string.Empty);
            var prodName = EscapeCsv(r.Product?.Name ?? string.Empty);
            var unit = EscapeCsv(r.Product?.Units?.ShortCode ?? string.Empty);
            var transType = EscapeCsv(r.TransactionType);
            var locationStr = EscapeCsv(r.StorageLocation);
            var refType = EscapeCsv(r.ReferenceType ?? string.Empty);
            var refNum = EscapeCsv(r.ReferenceNumber ?? string.Empty);
            var notes = EscapeCsv(r.Notes ?? string.Empty);
            var totalCost = Math.Abs(r.Quantity) * r.UnitPrice;

            sb.AppendLine($"{r.Id},{r.TransactionDate:yyyy-MM-dd HH:mm:ss},{prodCode},{prodName},{transType},{r.Quantity},{unit},{r.UnitPrice:F2},{totalCost:F2},{r.BalanceAfterTransaction},{locationStr},{refType},{refNum},{notes}");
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
        var query = _context.Inventory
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
            var productsWithInv = await _context.Inventory
                .Select(i => i.ProductId)
                .Distinct()
                .ToListAsync();

            var missingQuery = _context.Products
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
        var totalActive = await _context.Products
            .AsNoTracking()
            .CountAsync(p => p.IsActive);

        var activeInventories = await _context.Inventory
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

        var stockInTotal = await _context.InventoryTransactions
            .AsNoTracking()
            .Where(t => t.TransactionType == "StockIn" || t.TransactionType == "Stock In")
            .SumAsync(t => (decimal?)(t.Quantity < 0 ? -t.Quantity : t.Quantity)) ?? 0m;

        var stockOutTotal = await _context.InventoryTransactions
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

    private async Task<(bool Committed, T? Value, IActionResult? ErrorResult)> ExecuteInTransactionAsync<T>(
        Func<Task<(bool Commit, T? Value, IActionResult? ErrorResult)>> operation)
    {
        if (!_context.Database.IsRelational())
        {
            return await operation();
        }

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

    private async Task<string> GenerateNextReferenceAsync(string prefix, int padWidth)
    {
        var existingRefs = await _context.InventoryTransactions
            .AsNoTracking()
            .Where(t => t.ReferenceNumber != null && t.ReferenceNumber.StartsWith(prefix))
            .Select(t => t.ReferenceNumber!)
            .ToListAsync();

        var maxSeq = 0;
        foreach (var r in existingRefs)
        {
            var suffix = r.Substring(prefix.Length);
            var dashIdx = suffix.IndexOf('-');
            if (dashIdx >= 0) suffix = suffix.Substring(0, dashIdx);
            if (int.TryParse(suffix, out var n) && n > maxSeq) maxSeq = n;
        }

        return $"{prefix}{(maxSeq + 1).ToString($"D{padWidth}")}";
    }

    private async Task<string> GenerateNextAdjustmentNumberAsync(string prefix, int padWidth)
    {
        var existingNums = await _context.StockAdjustments
            .AsNoTracking()
            .Where(sa => sa.AdjustmentNumber.StartsWith(prefix))
            .Select(sa => sa.AdjustmentNumber)
            .ToListAsync();

        var maxSeq = 0;
        foreach (var num in existingNums)
        {
            var suffix = num.Substring(prefix.Length);
            if (int.TryParse(suffix, out var n) && n > maxSeq) maxSeq = n;
        }

        return $"{prefix}{(maxSeq + 1).ToString($"D{padWidth}")}";
    }

    private static string EscapeCsv(string value)
    {
        if (string.IsNullOrEmpty(value)) return "\"\"";
        if (value.Contains(",") || value.Contains("\"") || value.Contains("\n") || value.Contains("\r"))
        {
            return $"\"{value.Replace("\"", "\"\"")}\"";
        }
        return value;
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

using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FarmManagementApi.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class PurchasesController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public PurchasesController(FarmDbContext context)
        {
            _context = context;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromPrincipal(User);

        private static IQueryable<Purchase> ApplyPurchaseScope(IQueryable<Purchase> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(p => p.TenantId == tid);
            }
            else
            {
                query = query.Where(p => p.TenantId == null);
            }

            if (scope.RequiresOwnerFilter)
            {
                var uid = scope.UserId;
                var fid = scope.FarmerId;
                if (uid.HasValue && fid.HasValue)
                {
                    var u = uid.Value;
                    var f = fid.Value;
                    query = query.Where(p => p.OwnerUserId == u || p.FarmerId == f);
                }
                else if (uid.HasValue)
                {
                    var u = uid.Value;
                    query = query.Where(p => p.OwnerUserId == u);
                }
                else if (fid.HasValue)
                {
                    var f = fid.Value;
                    query = query.Where(p => p.FarmerId == f);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }
            return query;
        }

        // GET: api/purchases?farmerId=1&search=&paymentStatus=
        [HttpGet]
        public async Task<IActionResult> GetPurchases(
            [FromQuery] int? farmerId,
            [FromQuery] string? search = null,
            [FromQuery] string? paymentStatus = null)
        {
            var scope = GetScope();
            var query = ApplyPurchaseScope(_context.Purchases
                .Include(p => p.Supplier)
                .Include(p => p.Items)
                .Include(p => p.Payments), scope);

            if (farmerId.HasValue)
                query = query.Where(p => p.FarmerId == farmerId.Value);

            if (!string.IsNullOrWhiteSpace(paymentStatus) && !paymentStatus.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var ps = paymentStatus.Trim().ToLower();
                if (ps == "part paid") ps = "partial";
                query = query.Where(p => p.PaymentStatus.ToLower() == ps);
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim().ToLower();
                query = query.Where(p =>
                    p.PurchaseNo.ToLower().Contains(term) ||
                    (p.Supplier != null && p.Supplier.Name != null && p.Supplier.Name.ToLower().Contains(term)) ||
                    p.Items.Any(i => i.ProductName.ToLower().Contains(term)));
            }

            var purchases = await query.OrderByDescending(p => p.PurchaseDate).ToListAsync();
            return Ok(purchases);
        }

        // GET: api/purchases/5
        [HttpGet("{id:long}")]
        public async Task<IActionResult> GetPurchase(long id)
        {
            var scope = GetScope();
            var purchase = await ApplyPurchaseScope(_context.Purchases
                .Include(p => p.Supplier)
                .Include(p => p.Items)
                .Include(p => p.Payments), scope)
                .FirstOrDefaultAsync(p => p.Id == id);

            if (purchase == null)
                return NotFound(new { message = $"Purchase with ID {id} not found." });

            return Ok(purchase);
        }

        // POST: api/purchases
        [Authorize(Roles = "Administrator,Admin,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<IActionResult> CreatePurchase([FromBody] CreatePurchaseDto dto)
        {
            var scope = GetScope();
            var farmer = await _context.Farmers.AsNoTracking().FirstOrDefaultAsync(f => f.Id == dto.FarmerId);
            if (farmer == null || !scope.CanAccessRecord(farmer.OwnerUserId, farmer.Id, farmer.TenantId, forWrite: true))
                return BadRequest(new { message = $"Farmer with ID {dto.FarmerId} does not exist or access is denied." });

            var supplier = await _context.Suppliers.FirstOrDefaultAsync(s => s.Id == dto.SupplierId);
            if (supplier == null || !scope.CanAccessRecord(supplier.OwnerUserId, supplier.FarmerId, supplier.TenantId, forWrite: true))
                return BadRequest(new { message = $"Supplier with ID {dto.SupplierId} does not exist or access is denied." });

            // Generate unique Purchase Number (e.g., PUR-20261029-XXXX)
            var count = await _context.Purchases.CountAsync();
            var purchaseNo = $"PUR-{DateTime.UtcNow:yyyyMMdd}-{count + 1:D4}";

            var purchase = new Purchase
            {
                PurchaseNo = purchaseNo,
                PurchaseDate = dto.PurchaseDate ?? DateTime.UtcNow,
                FarmerId = dto.FarmerId,
                SupplierId = dto.SupplierId,
                FarmId = dto.FarmId,
                CropId = dto.CropId,
                Notes = dto.Notes,
                OwnerUserId = scope.IsAuthenticated ? scope.UserId : null,
                TenantId = scope.IsAuthenticated ? scope.TenantId : null
            };

            decimal subTotal = 0;
            decimal totalDiscount = 0;
            decimal totalTax = 0;

            foreach (var itemDto in dto.Items)
            {
                var lineSubtotal = itemDto.Quantity * itemDto.Rate;
                var lineTotal = (lineSubtotal - itemDto.Discount) + itemDto.TaxRate;

                subTotal += lineSubtotal;
                totalDiscount += itemDto.Discount;
                totalTax += itemDto.TaxRate;

                purchase.Items.Add(new PurchaseItem
                {
                    ProductName = itemDto.ProductName,
                    Unit = itemDto.Unit,
                    Quantity = itemDto.Quantity,
                    Rate = itemDto.Rate,
                    Discount = itemDto.Discount,
                    TaxRate = itemDto.TaxRate,
                    Total = lineTotal
                });
            }

            purchase.SubTotal = subTotal;
            purchase.DiscountAmount = totalDiscount;
            purchase.TaxAmount = totalTax;
            purchase.TotalAmount = subTotal - totalDiscount + totalTax;

            // Handle optional initial payment / payment status
            decimal initialPayment = dto.PaidAmount ?? 0;
            if (!dto.PaidAmount.HasValue && string.Equals(dto.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
            {
                initialPayment = purchase.TotalAmount;
            }
            if (initialPayment > 0)
            {
                purchase.Payments.Add(new PurchasePayment
                {
                    Amount = initialPayment,
                    PaymentMode = dto.PaymentMode ?? "Cash",
                    BankOrCash = dto.BankOrCash ?? "Cash",
                    ReferenceNumber = dto.ReferenceNumber,
                    PaymentDate = DateTime.UtcNow
                });
            }

            purchase.PaidAmount = initialPayment;
            purchase.BalanceAmount = Math.Max(0, purchase.TotalAmount - initialPayment);
            purchase.PaymentStatus = ComputePaymentStatus(dto.PaymentStatus, purchase.TotalAmount, purchase.PaidAmount, purchase.BalanceAmount);

            var strategy = _context.Database.CreateExecutionStrategy();
            var stockSyncError = await strategy.ExecuteAsync<string?>(async () =>
            {
                await using var tx = await _context.Database.BeginTransactionAsync();
                try
                {
                    _context.Purchases.Add(purchase);
                    await _context.SaveChangesAsync();

                    var defaultLoc = string.IsNullOrWhiteSpace(dto.StorageLocation) ? "Main Warehouse" : dto.StorageLocation.Trim();
                    var txAdded = await ApplyPurchaseStockInAsync(purchase, supplier.Name ?? string.Empty, dto.Items, defaultLoc);
                    if (txAdded)
                    {
                        await _context.SaveChangesAsync();
                    }

                    await tx.CommitAsync();
                    return null;
                }
                catch
                {
                    await tx.RollbackAsync();
                    throw;
                }
            });

            if (stockSyncError != null)
            {
                return BadRequest(new { message = stockSyncError });
            }

            var created = await _context.Purchases
                .Include(p => p.Supplier)
                .Include(p => p.Items)
                .Include(p => p.Payments)
                .FirstOrDefaultAsync(p => p.Id == purchase.Id);

            return CreatedAtAction(nameof(GetPurchase), new { id = purchase.Id }, created ?? purchase);
        }

        // PUT: api/purchases/5
        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPut("{id:long}")]
        public async Task<IActionResult> UpdatePurchase(long id, [FromBody] UpdatePurchaseDto dto)
        {
            var scope = GetScope();
            var purchase = await ApplyPurchaseScope(_context.Purchases
                .Include(p => p.Supplier)
                .Include(p => p.Items)
                .Include(p => p.Payments), scope)
                .FirstOrDefaultAsync(p => p.Id == id);

            if (purchase == null)
                return NotFound(new { message = $"Purchase with ID {id} not found." });

            var farmer = await _context.Farmers.AsNoTracking().FirstOrDefaultAsync(f => f.Id == dto.FarmerId);
            if (farmer == null || !scope.CanAccessRecord(farmer.OwnerUserId, farmer.Id, farmer.TenantId, forWrite: true))
                return BadRequest(new { message = $"Farmer with ID {dto.FarmerId} does not exist or access is denied." });

            var supplier = await _context.Suppliers.FirstOrDefaultAsync(s => s.Id == dto.SupplierId);
            if (supplier == null || !scope.CanAccessRecord(supplier.OwnerUserId, supplier.FarmerId, supplier.TenantId, forWrite: true))
                return BadRequest(new { message = $"Supplier with ID {dto.SupplierId} does not exist or access is denied." });

            purchase.PurchaseDate = dto.PurchaseDate ?? purchase.PurchaseDate;
            purchase.FarmerId = dto.FarmerId;
            purchase.SupplierId = dto.SupplierId;
            purchase.FarmId = dto.FarmId;
            purchase.CropId = dto.CropId;
            purchase.Notes = dto.Notes;

            _context.PurchaseItems.RemoveRange(purchase.Items);
            purchase.Items.Clear();

            decimal subTotal = 0;
            decimal totalDiscount = 0;
            decimal totalTax = 0;

            foreach (var itemDto in dto.Items)
            {
                var lineSubtotal = itemDto.Quantity * itemDto.Rate;
                var lineTotal = (lineSubtotal - itemDto.Discount) + itemDto.TaxRate;

                subTotal += lineSubtotal;
                totalDiscount += itemDto.Discount;
                totalTax += itemDto.TaxRate;

                purchase.Items.Add(new PurchaseItem
                {
                    PurchaseId = purchase.Id,
                    ProductName = itemDto.ProductName,
                    Unit = itemDto.Unit,
                    Quantity = itemDto.Quantity,
                    Rate = itemDto.Rate,
                    Discount = itemDto.Discount,
                    TaxRate = itemDto.TaxRate,
                    Total = lineTotal
                });
            }

            purchase.SubTotal = subTotal;
            purchase.DiscountAmount = totalDiscount;
            purchase.TaxAmount = totalTax;
            purchase.TotalAmount = subTotal - totalDiscount + totalTax;

            if (dto.PaidAmount.HasValue)
            {
                purchase.PaidAmount = Math.Max(0, dto.PaidAmount.Value);
            }
            else if (string.Equals(dto.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase))
            {
                purchase.PaidAmount = purchase.TotalAmount;
            }
            else if (string.Equals(dto.PaymentStatus, "Pending", StringComparison.OrdinalIgnoreCase) ||
                     string.Equals(dto.PaymentStatus, "Overdue", StringComparison.OrdinalIgnoreCase))
            {
                purchase.PaidAmount = 0;
            }
            else if ((string.Equals(dto.PaymentStatus, "Partial", StringComparison.OrdinalIgnoreCase) ||
                      string.Equals(dto.PaymentStatus, "Part Paid", StringComparison.OrdinalIgnoreCase)) &&
                     purchase.PaidAmount >= purchase.TotalAmount)
            {
                purchase.PaidAmount = 0;
            }

            purchase.BalanceAmount = Math.Max(0, purchase.TotalAmount - purchase.PaidAmount);
            purchase.PaymentStatus = ComputePaymentStatus(dto.PaymentStatus, purchase.TotalAmount, purchase.PaidAmount, purchase.BalanceAmount);

            var strategy = _context.Database.CreateExecutionStrategy();
            var stockError = await strategy.ExecuteAsync<string?>(async () =>
            {
                await using var tx = await _context.Database.BeginTransactionAsync();
                try
                {
                    var touchedInventories = await ReversePurchaseStockAsync(purchase.PurchaseNo, clampToZero: false);
                    var defaultLoc = string.IsNullOrWhiteSpace(dto.StorageLocation) ? "Main Warehouse" : dto.StorageLocation.Trim();
                    await ApplyPurchaseStockInAsync(purchase, supplier.Name ?? string.Empty, dto.Items, defaultLoc, touchedInventories);

                    var negativeInv = touchedInventories.FirstOrDefault(i => i.CurrentStock < 0);
                    if (negativeInv != null)
                    {
                        await tx.RollbackAsync();
                        return $"Cannot reduce purchase quantity below already issued stock at '{negativeInv.StorageLocation}' (resulting stock: {negativeInv.CurrentStock}).";
                    }

                    await _context.SaveChangesAsync();
                    await tx.CommitAsync();
                    return null;
                }
                catch
                {
                    await tx.RollbackAsync();
                    throw;
                }
            });

            if (stockError != null)
            {
                return BadRequest(new { error = "INSUFFICIENT_STOCK", message = stockError });
            }

            var updated = await _context.Purchases
                .Include(p => p.Supplier)
                .Include(p => p.Items)
                .Include(p => p.Payments)
                .FirstOrDefaultAsync(p => p.Id == id);

            return Ok(updated ?? purchase);
        }

        private static string ComputePaymentStatus(string? requestedStatus, decimal totalAmount, decimal paidAmount, decimal balanceAmount)
        {
            if (!string.IsNullOrWhiteSpace(requestedStatus))
            {
                if (requestedStatus.Equals("Paid", StringComparison.OrdinalIgnoreCase)) return "Paid";
                if (requestedStatus.Equals("Overdue", StringComparison.OrdinalIgnoreCase)) return "Overdue";
                if (requestedStatus.Equals("Part Paid", StringComparison.OrdinalIgnoreCase) ||
                    requestedStatus.Equals("Partial", StringComparison.OrdinalIgnoreCase)) return "Partial";
                if (requestedStatus.Equals("Pending", StringComparison.OrdinalIgnoreCase)) return "Pending";
            }
            if (balanceAmount <= 0 && totalAmount >= 0) return "Paid";
            return paidAmount > 0 ? "Partial" : "Pending";
        }

        // POST: api/purchases/5/payments
        [Authorize(Roles = "Administrator,Admin,Manager,Accountant")]
        [HttpPost("{id:long}/payments")]
        public async Task<IActionResult> AddPayment(long id, [FromBody] AddPurchasePaymentDto dto)
        {
            var scope = GetScope();
            var purchase = await ApplyPurchaseScope(_context.Purchases
                .Include(p => p.Payments), scope)
                .FirstOrDefaultAsync(p => p.Id == id);

            if (purchase == null)
                return NotFound(new { message = $"Purchase with ID {id} not found." });

            if (purchase.BalanceAmount <= 0)
                return BadRequest(new { message = "This purchase is already fully paid." });

            if (dto.Amount > purchase.BalanceAmount)
                return BadRequest(new { message = $"Payment amount exceeds balance of {purchase.BalanceAmount}." });

            var payment = new PurchasePayment
            {
                PurchaseId = id,
                Amount = dto.Amount,
                PaymentMode = dto.PaymentMode,
                BankOrCash = dto.BankOrCash,
                ReferenceNumber = dto.ReferenceNumber,
                Notes = dto.Notes,
                PaymentDate = DateTime.UtcNow
            };

            purchase.Payments.Add(payment);
            purchase.PaidAmount += dto.Amount;
            purchase.BalanceAmount = purchase.TotalAmount - purchase.PaidAmount;
            purchase.PaymentStatus = purchase.BalanceAmount <= 0 ? "Paid" : "Partial";

            await _context.SaveChangesAsync();
            return Ok(purchase);
        }

        // DELETE: api/purchases/5
        [Authorize(Roles = "Administrator,Admin,Manager")]
        [HttpDelete("{id:long}")]
        public async Task<IActionResult> DeletePurchase(long id)
        {
            var scope = GetScope();
            var purchase = await ApplyPurchaseScope(_context.Purchases, scope).FirstOrDefaultAsync(p => p.Id == id);
            if (purchase == null)
                return NotFound(new { message = $"Purchase with ID {id} not found." });

            // Reverse linked Purchase StockIn ledger entries cleanly if present
            if (_context.Database.IsRelational())
            {
                var strategy = _context.Database.CreateExecutionStrategy();
                var deleteError = await strategy.ExecuteAsync<string?>(async () =>
                {
                    await using var tx = await _context.Database.BeginTransactionAsync();
                    try
                    {
                        var touched = await ReversePurchaseStockAsync(purchase.PurchaseNo, clampToZero: false);
                        var invalidInv = touched.FirstOrDefault(i => i.CurrentStock < 0 || i.CurrentStock < i.ReservedStock);
                        if (invalidInv != null)
                        {
                            await tx.RollbackAsync();
                            return $"Cannot delete purchase '{purchase.PurchaseNo}' because stock at '{invalidInv.StorageLocation}' has already been issued or reserved (resulting stock: {invalidInv.CurrentStock}, reserved: {invalidInv.ReservedStock}).";
                        }

                        _context.Purchases.Remove(purchase);
                        await _context.SaveChangesAsync();
                        await tx.CommitAsync();
                        return null;
                    }
                    catch
                    {
                        await tx.RollbackAsync();
                        throw;
                    }
                });

                if (deleteError != null)
                {
                    return BadRequest(new { error = "INSUFFICIENT_STOCK", message = deleteError });
                }
            }
            else
            {
                var touched = await ReversePurchaseStockAsync(purchase.PurchaseNo, clampToZero: false);
                var invalidInv = touched.FirstOrDefault(i => i.CurrentStock < 0 || i.CurrentStock < i.ReservedStock);
                if (invalidInv != null)
                {
                    _context.ChangeTracker.Clear();
                    return BadRequest(new
                    {
                        error = "INSUFFICIENT_STOCK",
                        message = $"Cannot delete purchase '{purchase.PurchaseNo}' because stock at '{invalidInv.StorageLocation}' has already been issued or reserved (resulting stock: {invalidInv.CurrentStock}, reserved: {invalidInv.ReservedStock})."
                    });
                }

                _context.Purchases.Remove(purchase);
                await _context.SaveChangesAsync();
            }

            return NoContent();
        }

        private async Task<List<Inventory>> ReversePurchaseStockAsync(string purchaseNo, bool clampToZero)
        {
            var touched = new List<Inventory>();
            var purchaseTxs = await _context.InventoryTransactions
                .Where(t => t.ReferenceType == "Purchase" && t.ReferenceNumber == purchaseNo)
                .ToListAsync();

            foreach (var tx in purchaseTxs)
            {
                var inv = _context.Inventory.Local.FirstOrDefault(
                    i => i.ProductId == tx.ProductId && string.Equals(i.StorageLocation, tx.StorageLocation, StringComparison.OrdinalIgnoreCase))
                    ?? await _context.Inventory.FirstOrDefaultAsync(
                        i => i.ProductId == tx.ProductId && i.StorageLocation.ToLower() == tx.StorageLocation.ToLower());
                if (inv != null)
                {
                    var updatedStock = inv.CurrentStock - tx.Quantity;
                    inv.CurrentStock = clampToZero ? Math.Max(0, updatedStock) : updatedStock;
                    inv.RowVersion++;
                    inv.LastUpdated = DateTime.UtcNow;
                    if (!touched.Contains(inv))
                    {
                        touched.Add(inv);
                    }
                }
            }

            if (purchaseTxs.Count > 0)
            {
                _context.InventoryTransactions.RemoveRange(purchaseTxs);
            }

            return touched;
        }

        private async Task<bool> ApplyPurchaseStockInAsync(
            Purchase purchase,
            string supplierName,
            IEnumerable<PurchaseItemDto> items,
            string defaultLocation,
            List<Inventory>? touchedInventories = null)
        {
            var txAdded = false;
            foreach (var itemDto in items)
            {
                Products? matchedProduct = null;
                if (itemDto.ProductId.HasValue && itemDto.ProductId.Value > 0)
                {
                    matchedProduct = await _context.Products.FirstOrDefaultAsync(p => p.Id == itemDto.ProductId.Value);
                }
                if (matchedProduct == null && !string.IsNullOrWhiteSpace(itemDto.ProductName))
                {
                    var pname = itemDto.ProductName.Trim().ToLower();
                    matchedProduct = await _context.Products.FirstOrDefaultAsync(p => p.Name.ToLower() == pname);
                }

                if (matchedProduct == null)
                {
                    continue;
                }

                var loc = string.IsNullOrWhiteSpace(itemDto.StorageLocation) ? defaultLocation : itemDto.StorageLocation.Trim();
                var inv = _context.Inventory.Local.FirstOrDefault(
                    i => i.ProductId == matchedProduct.Id && string.Equals(i.StorageLocation, loc, StringComparison.OrdinalIgnoreCase))
                    ?? await _context.Inventory.FirstOrDefaultAsync(
                        i => i.ProductId == matchedProduct.Id && i.StorageLocation.ToLower() == loc.ToLower());

                if (inv == null)
                {
                    inv = new Inventory
                    {
                        ProductId = matchedProduct.Id,
                        StorageLocation = loc,
                        CurrentStock = itemDto.Quantity,
                        RowVersion = 1,
                        LastUpdated = DateTime.UtcNow
                    };
                    _context.Inventory.Add(inv);
                }
                else
                {
                    inv.CurrentStock += itemDto.Quantity;
                    inv.RowVersion++;
                    inv.LastUpdated = DateTime.UtcNow;
                }

                if (touchedInventories != null && !touchedInventories.Contains(inv))
                {
                    touchedInventories.Add(inv);
                }

                _context.InventoryTransactions.Add(new InventoryTransaction
                {
                    ProductId = matchedProduct.Id,
                    TransactionDate = purchase.PurchaseDate,
                    TransactionType = "StockIn",
                    Quantity = itemDto.Quantity,
                    UnitPrice = itemDto.Rate,
                    StorageLocation = loc,
                    ReferenceType = "Purchase",
                    ReferenceNumber = purchase.PurchaseNo,
                    FarmId = purchase.FarmId.HasValue ? (int?)purchase.FarmId.Value : null,
                    CropId = purchase.CropId.HasValue ? (int?)purchase.CropId.Value : null,
                    Notes = $"Ref:{purchase.PurchaseNo} | Supplier:{supplierName}" + (string.IsNullOrWhiteSpace(purchase.Notes) ? "" : $" | {purchase.Notes}"),
                    BalanceAfterTransaction = inv.CurrentStock
                });
                txAdded = true;
            }

            return txAdded;
        }
    }
}
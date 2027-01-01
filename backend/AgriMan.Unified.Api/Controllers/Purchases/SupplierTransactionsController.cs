using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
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
    [Tags("15. Supplier Management (Module 15)")]
    public class SupplierTransactionsController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public SupplierTransactionsController(FarmDbContext context)
        {
            _context = context;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        private static IQueryable<SupplierTransaction> ApplyTransactionScope(IQueryable<SupplierTransaction> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated) return query;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tid = scope.TenantId;
                query = query.Where(t => t.TenantId == tid || (t.TenantId == null && t.Supplier != null && t.Supplier.TenantId == tid));
            }
            else
            {
                query = query.Where(t => t.TenantId == null);
            }

            if (scope.RequiresOwnerFilter)
            {
                var uid = scope.UserId;
                var fid = scope.FarmerId;
                if (uid.HasValue && fid.HasValue)
                {
                    var u = uid.Value;
                    var f = fid.Value;
                    query = query.Where(t => t.OwnerUserId == u || (t.Supplier != null && (t.Supplier.OwnerUserId == u || t.Supplier.FarmerId == f)));
                }
                else if (uid.HasValue)
                {
                    var u = uid.Value;
                    query = query.Where(t => t.OwnerUserId == u || (t.Supplier != null && t.Supplier.OwnerUserId == u));
                }
                else if (fid.HasValue)
                {
                    var f = fid.Value;
                    query = query.Where(t => t.Supplier != null && t.Supplier.FarmerId == f);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }
            return query;
        }

        // GET: api/SupplierTransactions?supplierId=1&status=Pending
        [HttpGet]
        public async Task<IActionResult> GetTransactions([FromQuery] long? supplierId, [FromQuery] string? status, [FromQuery] string? search)
        {
            var scope = GetScope();
            var query = ApplyTransactionScope(_context.SupplierTransactions.AsNoTracking(), scope);

            if (supplierId.HasValue && supplierId.Value > 0)
                query = query.Where(t => t.SupplierId == supplierId.Value);

            if (!string.IsNullOrWhiteSpace(status))
                query = query.Where(t => t.PaymentStatus == status);

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                query = query.Where(t =>
                    t.TransactionCode.Contains(term) ||
                    t.SupplierName.Contains(term) ||
                    (t.ReferenceNo != null && t.ReferenceNo.Contains(term)) ||
                    (t.Category != null && t.Category.Contains(term)));
            }

            var transactions = await query
                .OrderByDescending(t => t.TransactionDate)
                .ThenByDescending(t => t.Id)
                .Select(t => new SupplierTransactionResponseDto
                {
                    Id = t.Id,
                    TransactionCode = t.TransactionCode,
                    TransactionDate = t.TransactionDate,
                    SupplierId = t.SupplierId,
                    SupplierName = t.SupplierName,
                    TransactionType = t.TransactionType,
                    ReferenceNo = t.ReferenceNo,
                    Category = t.Category,
                    ItemsSummary = t.ItemsSummary,
                    Amount = t.Amount,
                    PaidAmount = t.PaidAmount,
                    BalanceAmount = t.BalanceAmount,
                    PaymentStatus = t.PaymentStatus,
                    Notes = t.Notes,
                    CreatedAt = t.CreatedAt
                })
                .ToListAsync();

            return Ok(transactions);
        }

        // GET: api/SupplierTransactions/5
        [HttpGet("{id:long}")]
        public async Task<IActionResult> GetTransaction(long id)
        {
            var scope = GetScope();
            var t = await ApplyTransactionScope(_context.SupplierTransactions.AsNoTracking(), scope).FirstOrDefaultAsync(x => x.Id == id);
            if (t == null)
                return NotFound(new { message = $"Transaction with ID {id} not found." });

            return Ok(new SupplierTransactionResponseDto
            {
                Id = t.Id,
                TransactionCode = t.TransactionCode,
                TransactionDate = t.TransactionDate,
                SupplierId = t.SupplierId,
                SupplierName = t.SupplierName,
                TransactionType = t.TransactionType,
                ReferenceNo = t.ReferenceNo,
                Category = t.Category,
                ItemsSummary = t.ItemsSummary,
                Amount = t.Amount,
                PaidAmount = t.PaidAmount,
                BalanceAmount = t.BalanceAmount,
                PaymentStatus = t.PaymentStatus,
                Notes = t.Notes,
                CreatedAt = t.CreatedAt
            });
        }

        // POST: api/SupplierTransactions
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant,Field Staff,Farmer")]
        [HttpPost]
        public async Task<IActionResult> CreateTransaction([FromBody] CreateSupplierTransactionDto dto)
        {
            if (dto.Amount <= 0)
                return BadRequest(new { message = "Transaction amount must be greater than zero." });
            if (dto.PaidAmount < 0 || dto.PaidAmount > dto.Amount)
                return BadRequest(new { message = "Paid amount must be between 0 and the total transaction amount." });

            var scope = GetScope();
            var supplier = await _context.Suppliers.FindAsync(dto.SupplierId);
            if (supplier == null || !scope.CanAccessRecord(supplier.OwnerUserId, supplier.FarmerId, supplier.TenantId, forWrite: true))
                return NotFound(new { message = $"Supplier with ID {dto.SupplierId} not found." });

            var supplierName = !string.IsNullOrWhiteSpace(dto.SupplierName)
                ? dto.SupplierName.Trim()
                : (supplier.SupplierName ?? supplier.Name ?? $"Supplier {dto.SupplierId}");

            var code = dto.TransactionCode?.Trim();
            if (string.IsNullOrWhiteSpace(code))
            {
                var existingCodes = await _context.SupplierTransactions
                    .AsNoTracking()
                    .Where(t => t.TransactionCode.StartsWith("STX-"))
                    .Select(t => t.TransactionCode)
                    .ToListAsync();
                var maxSeq = 0;
                foreach (var c in existingCodes)
                {
                    if (c.Length > 4 && int.TryParse(c.Substring(4), out var n) && n > maxSeq) maxSeq = n;
                }
                var maxId = await _context.SupplierTransactions.AsNoTracking().Select(t => (long?)t.Id).MaxAsync() ?? 0;
                code = $"STX-{Math.Max(maxSeq, (int)maxId) + 1:D3}";
            }

            var amount = dto.Amount;
            var paid = dto.PaidAmount;
            var balance = Math.Max(0m, amount - paid);

            var status = dto.PaymentStatus;
            if (paid >= amount && amount > 0)
                status = "Paid";
            else if (paid > 0 && paid < amount)
                status = "Partially Paid";
            else if (paid == 0)
                status = "Pending";

            var tx = new SupplierTransaction
            {
                TransactionCode = code,
                TransactionDate = dto.TransactionDate ?? DateTime.UtcNow.Date,
                SupplierId = dto.SupplierId,
                SupplierName = supplierName,
                TransactionType = string.IsNullOrWhiteSpace(dto.TransactionType) ? "Purchase" : dto.TransactionType.Trim(),
                ReferenceNo = dto.ReferenceNo?.Trim(),
                Category = string.IsNullOrWhiteSpace(dto.Category) ? "General" : dto.Category.Trim(),
                ItemsSummary = dto.ItemsSummary?.Trim(),
                Amount = amount,
                PaidAmount = paid,
                BalanceAmount = balance,
                PaymentStatus = status,
                Notes = dto.Notes?.Trim(),
                OwnerUserId = scope.IsAuthenticated ? scope.UserId : null,
                TenantId = scope.IsAuthenticated ? scope.TenantId : null,
                CreatedAt = DateTime.UtcNow
            };

            _context.SupplierTransactions.Add(tx);
            await _context.SaveChangesAsync();

            var response = new SupplierTransactionResponseDto
            {
                Id = tx.Id,
                TransactionCode = tx.TransactionCode,
                TransactionDate = tx.TransactionDate,
                SupplierId = tx.SupplierId,
                SupplierName = tx.SupplierName,
                TransactionType = tx.TransactionType,
                ReferenceNo = tx.ReferenceNo,
                Category = tx.Category,
                ItemsSummary = tx.ItemsSummary,
                Amount = tx.Amount,
                PaidAmount = tx.PaidAmount,
                BalanceAmount = tx.BalanceAmount,
                PaymentStatus = tx.PaymentStatus,
                Notes = tx.Notes,
                CreatedAt = tx.CreatedAt
            };

            return CreatedAtAction(nameof(GetTransaction), new { id = tx.Id }, response);
        }

        // DELETE: api/SupplierTransactions/5
        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id:long}")]
        public async Task<IActionResult> DeleteTransaction(long id)
        {
            var scope = GetScope();
            var tx = await ApplyTransactionScope(_context.SupplierTransactions, scope).FirstOrDefaultAsync(x => x.Id == id);
            if (tx == null)
                return NotFound(new { message = $"Transaction with ID {id} not found." });

            _context.SupplierTransactions.Remove(tx);
            await _context.SaveChangesAsync();

            return NoContent();
        }
    }
}

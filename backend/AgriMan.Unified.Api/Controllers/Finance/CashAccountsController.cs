using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;

namespace FarmManagementApi.Controllers
{
    public class CashAdjustmentRequest
    {
        public string Type { get; set; } = "Cash In"; // Cash In | Cash Out
        public decimal Amount { get; set; }
        public DateTime? TransactionDate { get; set; }
        public string Category { get; set; } = "Cash Adjustment";
        public string Description { get; set; } = string.Empty;
        public string? ReferenceNo { get; set; }
        public string? Remarks { get; set; }
    }

    [ApiController]
    [Route("api/[controller]")]
    [Tags("11. Finance, Bank Accounts & Reports (Module 11)")]
    public class CashAccountsController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public CashAccountsController(FarmDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<CashAccount>>> GetCashAccounts(
            [FromQuery] string? search,
            [FromQuery] string? status)
        {
            var query = _context.CashAccounts.AsNoTracking().AsQueryable();

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(c => c.Status == status);

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                query = query.Where(c =>
                    c.AccountName.Contains(term) ||
                    c.AccountCode.Contains(term) ||
                    c.Location.Contains(term) ||
                    (c.Custodian != null && c.Custodian.Contains(term)));
            }

            return await query.OrderBy(c => c.Id).ToListAsync();
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<CashAccount>> GetCashAccount(int id)
        {
            var account = await _context.CashAccounts.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id);
            if (account == null) return NotFound(new { message = $"Cash account with ID {id} was not found." });
            return Ok(account);
        }

        [HttpGet("{id:int}/transactions")]
        public async Task<ActionResult<IEnumerable<BankAccountTransaction>>> GetCashAccountTransactions(int id)
        {
            var exists = await _context.CashAccounts.AnyAsync(c => c.Id == id);
            if (!exists) return NotFound(new { message = $"Cash account with ID {id} was not found." });

            var txs = await _context.BankAccountTransactions
                .AsNoTracking()
                .Where(t => t.CashAccountId == id)
                .OrderByDescending(t => t.TransactionDate)
                .ThenByDescending(t => t.Id)
                .ToListAsync();

            return Ok(txs);
        }

        [HttpPost]
        public async Task<ActionResult<CashAccount>> CreateCashAccount([FromBody] CashAccount account)
        {
            if (string.IsNullOrWhiteSpace(account.AccountName))
                return BadRequest(new { message = "Cash account name is required." });

            if (account.OpeningBalance < 0m || account.CurrentBalance < 0m)
                return BadRequest(new { message = "Cash account balances cannot be negative." });

            return await EfTransactionHelper.ExecuteAsync<CashAccount>(_context, async () =>
            {
                var code = string.IsNullOrWhiteSpace(account.AccountCode)
                    ? $"CASH-{(await _context.CashAccounts.CountAsync() + 1):D3}"
                    : account.AccountCode.Trim().ToUpperInvariant();

                var dupCode = await _context.CashAccounts.AnyAsync(c => c.AccountCode.ToLower() == code.ToLower());
                if (dupCode)
                    return (false, BadRequest(new { message = $"Cash account code '{code}' already exists." }));

                var opening = Math.Round(account.OpeningBalance, 2, MidpointRounding.AwayFromZero);
                var current = account.CurrentBalance > 0m
                    ? Math.Round(account.CurrentBalance, 2, MidpointRounding.AwayFromZero)
                    : opening;

                var entity = new CashAccount
                {
                    AccountCode = code,
                    AccountName = account.AccountName.Trim(),
                    Location = string.IsNullOrWhiteSpace(account.Location) ? "Main Farm Office" : account.Location.Trim(),
                    Custodian = string.IsNullOrWhiteSpace(account.Custodian) ? null : account.Custodian.Trim(),
                    OpeningBalance = opening,
                    CurrentBalance = current,
                    Status = string.IsNullOrWhiteSpace(account.Status) ? "Active" : account.Status.Trim(),
                    Remarks = account.Remarks,
                    CreatedAt = DateTime.UtcNow
                };

                _context.CashAccounts.Add(entity);
                await _context.SaveChangesAsync();

                if (current > 0m)
                {
                    _context.BankAccountTransactions.Add(new BankAccountTransaction
                    {
                        TransactionNo = $"CSH-{DateTime.UtcNow:yyyyMMdd}-{entity.Id:D3}-001",
                        AccountKind = "Cash",
                        CashAccountId = entity.Id,
                        AccountName = entity.AccountName,
                        AccountNumber = entity.AccountCode,
                        TransactionDate = DateTime.UtcNow,
                        TransactionType = "Opening Balance",
                        Category = "Cash Account",
                        Description = $"Opening cash balance for {entity.AccountName}",
                        Credit = current,
                        Debit = 0m,
                        Status = "Completed",
                        Reconciled = true,
                        CreatedAt = DateTime.UtcNow
                    });
                    await _context.SaveChangesAsync();
                }

                return (true, CreatedAtAction(nameof(GetCashAccount), new { id = entity.Id }, entity));
            });
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> UpdateCashAccount(int id, [FromBody] CashAccount updated)
        {
            if (id != updated.Id && updated.Id != 0)
                return BadRequest(new { message = "Route ID does not match payload ID." });

            if (string.IsNullOrWhiteSpace(updated.AccountName))
                return BadRequest(new { message = "Cash account name is required." });

            if (updated.OpeningBalance < 0m || updated.CurrentBalance < 0m)
                return BadRequest(new { message = "Cash account balances cannot be negative." });

            var entity = await _context.CashAccounts.FirstOrDefaultAsync(c => c.Id == id);
            if (entity == null) return NotFound(new { message = $"Cash account with ID {id} was not found." });

            var newCode = string.IsNullOrWhiteSpace(updated.AccountCode)
                ? entity.AccountCode
                : updated.AccountCode.Trim().ToUpperInvariant();

            if (!newCode.Equals(entity.AccountCode, StringComparison.OrdinalIgnoreCase))
            {
                var dupCode = await _context.CashAccounts.AnyAsync(c => c.Id != id && c.AccountCode.ToLower() == newCode.ToLower());
                if (dupCode)
                    return BadRequest(new { message = $"Cash account code '{newCode}' already exists." });
                entity.AccountCode = newCode;
            }

            entity.AccountName = updated.AccountName.Trim();
            entity.Location = string.IsNullOrWhiteSpace(updated.Location) ? entity.Location : updated.Location.Trim();
            entity.Custodian = string.IsNullOrWhiteSpace(updated.Custodian) ? null : updated.Custodian.Trim();
            entity.OpeningBalance = Math.Round(updated.OpeningBalance, 2, MidpointRounding.AwayFromZero);
            entity.CurrentBalance = Math.Round(updated.CurrentBalance, 2, MidpointRounding.AwayFromZero);
            entity.Status = string.IsNullOrWhiteSpace(updated.Status) ? entity.Status : updated.Status.Trim();
            entity.Remarks = updated.Remarks;
            entity.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return Ok(entity);
        }

        [HttpPost("{id:int}/adjust")]
        public async Task<IActionResult> AdjustCashAccount(int id, [FromBody] CashAdjustmentRequest req)
        {
            var amount = Math.Round(req.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return BadRequest(new { message = "Adjustment amount must be greater than zero." });

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var entity = await _context.CashAccounts.FirstOrDefaultAsync(c => c.Id == id);
                if (entity == null) return (false, NotFound(new { message = $"Cash account with ID {id} was not found." }));

                if (!string.Equals(entity.Status, "Active", StringComparison.OrdinalIgnoreCase))
                    return (false, BadRequest(new { message = "Cannot adjust balance on an inactive cash account." }));

                bool isCashOut = string.Equals(req.Type?.Trim(), "Cash Out", StringComparison.OrdinalIgnoreCase)
                    || string.Equals(req.Type?.Trim(), "Withdrawal", StringComparison.OrdinalIgnoreCase);

                if (isCashOut && entity.CurrentBalance < amount)
                    return (false, BadRequest(new { message = $"Insufficient balance in '{entity.AccountName}' (available ₹{entity.CurrentBalance:N2})." }));

                entity.CurrentBalance = Math.Round(isCashOut ? entity.CurrentBalance - amount : entity.CurrentBalance + amount, 2, MidpointRounding.AwayFromZero);
                entity.UpdatedAt = DateTime.UtcNow;

                var txCount = await _context.BankAccountTransactions.CountAsync() + 1;
                var tx = new BankAccountTransaction
                {
                    TransactionNo = $"CSH-{DateTime.UtcNow:yyyyMMdd}-{txCount:D4}",
                    AccountKind = "Cash",
                    CashAccountId = entity.Id,
                    AccountName = entity.AccountName,
                    AccountNumber = entity.AccountCode,
                    TransactionDate = req.TransactionDate ?? DateTime.UtcNow,
                    TransactionType = isCashOut ? "Cash Withdrawal" : "Cash Deposit",
                    Category = string.IsNullOrWhiteSpace(req.Category) ? "Cash Adjustment" : req.Category.Trim(),
                    Description = string.IsNullOrWhiteSpace(req.Description)
                        ? (isCashOut ? $"Cash out from {entity.AccountName}" : $"Cash added to {entity.AccountName}")
                        : req.Description.Trim(),
                    ReferenceNo = req.ReferenceNo?.Trim(),
                    Credit = isCashOut ? 0m : amount,
                    Debit = isCashOut ? amount : 0m,
                    Status = "Completed",
                    Reconciled = false,
                    Remarks = req.Remarks,
                    CreatedAt = DateTime.UtcNow
                };

                _context.BankAccountTransactions.Add(tx);
                await _context.SaveChangesAsync();

                return (true, Ok(new { account = entity, transaction = tx }));
            });
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteCashAccount(int id)
        {
            var entity = await _context.CashAccounts.FindAsync(id);
            if (entity == null) return NotFound(new { message = $"Cash account with ID {id} was not found." });

            _context.CashAccounts.Remove(entity);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}

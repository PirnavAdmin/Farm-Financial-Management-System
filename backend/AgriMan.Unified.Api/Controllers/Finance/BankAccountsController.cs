using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;

namespace FarmManagementApi.Controllers
{
    public class AccountMovementRequest
    {
        public string AccountKind { get; set; } = "Bank"; // Bank | Cash
        public int AccountId { get; set; }
        public decimal Amount { get; set; }
        public DateTime? TransactionDate { get; set; }
        public string? Category { get; set; }
        public string? Description { get; set; }
        public string? ReferenceNo { get; set; }
        public string? Remarks { get; set; }
    }

    public class AccountTransferRequest
    {
        public string FromKind { get; set; } = "Bank"; // Bank | Cash
        public int FromAccountId { get; set; }
        public string ToKind { get; set; } = "Bank"; // Bank | Cash
        public int ToAccountId { get; set; }
        public decimal Amount { get; set; }
        public DateTime? TransactionDate { get; set; }
        public string? Description { get; set; }
        public string? ReferenceNo { get; set; }
        public string? Remarks { get; set; }
    }

    [ApiController]
    [Route("api/[controller]")]
    [Tags("11. Finance, Bank Accounts & Reports (Module 11)")]
    public class BankAccountsController : ControllerBase
    {
        private readonly FarmDbContext _context;

        public BankAccountsController(FarmDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<BankAccount>>> GetBankAccounts(
            [FromQuery] string? search,
            [FromQuery] string? accountType,
            [FromQuery] string? status)
        {
            var query = _context.BankAccounts.AsNoTracking().AsQueryable();

            if (!string.IsNullOrWhiteSpace(accountType) && !accountType.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(b => b.AccountType == accountType);

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(b => b.Status == status);

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                query = query.Where(b => b.BankName.Contains(term) || b.AccountName.Contains(term) || b.AccountNumber.Contains(term) || b.Branch.Contains(term));
            }

            return await query.OrderBy(b => b.Id).ToListAsync();
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<BankAccount>> GetBankAccount(int id)
        {
            var account = await _context.BankAccounts.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id);
            if (account == null) return NotFound(new { message = $"Bank account with ID {id} was not found." });
            return account;
        }

        [HttpPost]
        public async Task<ActionResult<BankAccount>> CreateBankAccount([FromBody] BankAccount account)
        {
            if (string.IsNullOrWhiteSpace(account.AccountName) || string.IsNullOrWhiteSpace(account.BankName))
                return BadRequest(new { message = "Bank name and account name are required." });

            if (string.IsNullOrWhiteSpace(account.AccountNumber))
                return BadRequest(new { message = "Account number is required." });

            if (account.OpeningBalance < 0m || account.CurrentBalance < 0m)
                return BadRequest(new { message = "Opening and current balances cannot be negative." });

            var trimmedAccNo = account.AccountNumber.Trim();
            var dupAccNo = await _context.BankAccounts.AnyAsync(b => b.AccountNumber.ToLower() == trimmedAccNo.ToLower());
            if (dupAccNo)
                return BadRequest(new { message = $"Account number '{trimmedAccNo}' is already registered." });

            return await EfTransactionHelper.ExecuteAsync<BankAccount>(_context, async () =>
            {
                account.BankName = account.BankName.Trim();
                account.AccountName = account.AccountName.Trim();
                account.AccountNumber = trimmedAccNo;
                account.OpeningBalance = Math.Round(account.OpeningBalance, 2, MidpointRounding.AwayFromZero);
                account.CurrentBalance = account.CurrentBalance > 0m
                    ? Math.Round(account.CurrentBalance, 2, MidpointRounding.AwayFromZero)
                    : account.OpeningBalance;
                account.Status = string.IsNullOrWhiteSpace(account.Status) ? "Active" : account.Status.Trim();
                account.CreatedAt = DateTime.UtcNow;

                _context.BankAccounts.Add(account);
                await _context.SaveChangesAsync();

                if (account.CurrentBalance > 0m)
                {
                    _context.BankAccountTransactions.Add(new BankAccountTransaction
                    {
                        TransactionNo = $"BNK-{DateTime.UtcNow:yyyyMMdd}-{account.Id:D3}-001",
                        AccountKind = "Bank",
                        BankAccountId = account.Id,
                        AccountName = account.AccountName,
                        AccountNumber = account.AccountNumber,
                        TransactionDate = DateTime.UtcNow,
                        TransactionType = "Opening Balance",
                        Category = "Bank Account",
                        Description = $"Opening balance for {account.BankName} - {account.AccountName}",
                        Credit = account.CurrentBalance,
                        Debit = 0m,
                        Status = "Completed",
                        Reconciled = true,
                        CreatedAt = DateTime.UtcNow
                    });
                    await _context.SaveChangesAsync();
                }

                return (true, CreatedAtAction(nameof(GetBankAccount), new { id = account.Id }, account));
            });
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> UpdateBankAccount(int id, [FromBody] BankAccount updated)
        {
            if (updated.Id != 0 && id != updated.Id)
                return BadRequest(new { message = "Route ID does not match payload ID." });

            if (string.IsNullOrWhiteSpace(updated.AccountName) || string.IsNullOrWhiteSpace(updated.BankName))
                return BadRequest(new { message = "Bank name and account name are required." });

            if (string.IsNullOrWhiteSpace(updated.AccountNumber))
                return BadRequest(new { message = "Account number is required." });

            if (updated.OpeningBalance < 0m || updated.CurrentBalance < 0m)
                return BadRequest(new { message = "Opening and current balances cannot be negative." });

            var entity = await _context.BankAccounts.FirstOrDefaultAsync(b => b.Id == id);
            if (entity == null) return NotFound(new { message = $"Bank account with ID {id} was not found." });

            var trimmedAccNo = updated.AccountNumber.Trim();
            if (!trimmedAccNo.Equals(entity.AccountNumber, StringComparison.OrdinalIgnoreCase))
            {
                var dupAccNo = await _context.BankAccounts.AnyAsync(b => b.Id != id && b.AccountNumber.ToLower() == trimmedAccNo.ToLower());
                if (dupAccNo)
                    return BadRequest(new { message = $"Account number '{trimmedAccNo}' is already used by another account." });
                entity.AccountNumber = trimmedAccNo;
            }

            entity.BankName = updated.BankName.Trim();
            entity.AccountName = updated.AccountName.Trim();
            entity.Ifsc = updated.Ifsc?.Trim() ?? string.Empty;
            entity.Branch = updated.Branch?.Trim() ?? string.Empty;
            entity.AccountType = string.IsNullOrWhiteSpace(updated.AccountType) ? entity.AccountType : updated.AccountType.Trim();
            entity.OpeningBalance = Math.Round(updated.OpeningBalance, 2, MidpointRounding.AwayFromZero);
            entity.CurrentBalance = Math.Round(updated.CurrentBalance, 2, MidpointRounding.AwayFromZero);
            entity.Status = string.IsNullOrWhiteSpace(updated.Status) ? entity.Status : updated.Status.Trim();
            entity.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return Ok(entity);
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteBankAccount(int id)
        {
            var account = await _context.BankAccounts.FindAsync(id);
            if (account == null) return NotFound(new { message = $"Bank account with ID {id} was not found." });
            _context.BankAccounts.Remove(account);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpGet("payment-modes")]
        public async Task<ActionResult<IEnumerable<PaymentMode>>> GetPaymentModes()
        {
            return await _context.PaymentModes
                .AsNoTracking()
                .Where(m => m.IsActive)
                .OrderBy(m => m.Id)
                .ToListAsync();
        }

        [HttpGet("transactions")]
        public async Task<ActionResult<IEnumerable<BankAccountTransaction>>> GetTransactions(
            [FromQuery] int? bankAccountId,
            [FromQuery] int? cashAccountId,
            [FromQuery] string? accountKind,
            [FromQuery] DateTime? fromDate,
            [FromQuery] DateTime? toDate,
            [FromQuery] string? search)
        {
            var query = _context.BankAccountTransactions.AsNoTracking().AsQueryable();

            if (bankAccountId.HasValue)
                query = query.Where(t => t.BankAccountId == bankAccountId.Value);

            if (cashAccountId.HasValue)
                query = query.Where(t => t.CashAccountId == cashAccountId.Value);

            if (!string.IsNullOrWhiteSpace(accountKind) && !accountKind.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(t => t.AccountKind == accountKind);

            if (fromDate.HasValue)
                query = query.Where(t => t.TransactionDate >= fromDate.Value.Date);

            if (toDate.HasValue)
            {
                var inclusiveEnd = toDate.Value.TimeOfDay == TimeSpan.Zero
                    ? toDate.Value.Date.AddDays(1).AddTicks(-1)
                    : toDate.Value;
                query = query.Where(t => t.TransactionDate <= inclusiveEnd);
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                query = query.Where(t =>
                    t.TransactionNo.Contains(term) ||
                    t.AccountName.Contains(term) ||
                    t.Description.Contains(term) ||
                    (t.ReferenceNo != null && t.ReferenceNo.Contains(term)));
            }

            return await query
                .OrderByDescending(t => t.TransactionDate)
                .ThenByDescending(t => t.Id)
                .ToListAsync();
        }

        [HttpPost("deposit")]
        public async Task<IActionResult> Deposit([FromBody] AccountMovementRequest req)
        {
            return await ExecuteMovementAsync(req, isWithdrawal: false);
        }

        [HttpPost("withdraw")]
        public async Task<IActionResult> Withdraw([FromBody] AccountMovementRequest req)
        {
            return await ExecuteMovementAsync(req, isWithdrawal: true);
        }

        [HttpPost("transfer")]
        public async Task<IActionResult> Transfer([FromBody] AccountTransferRequest req)
        {
            var amount = Math.Round(req.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return BadRequest(new { message = "Transfer amount must be greater than zero." });

            var fromKind = NormalizeKind(req.FromKind);
            var toKind = NormalizeKind(req.ToKind);

            if (fromKind == toKind && req.FromAccountId == req.ToAccountId)
                return BadRequest(new { message = "Source and destination accounts must be different." });

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var (fromOk, fromErr, fromName, fromNumber, fromBalance, applyFrom) = await ResolveTargetAccountAsync(fromKind, req.FromAccountId);
                if (!fromOk) return (false, NotFound(new { message = fromErr }));

                var (toOk, toErr, toName, toNumber, _, applyTo) = await ResolveTargetAccountAsync(toKind, req.ToAccountId);
                if (!toOk) return (false, NotFound(new { message = toErr }));

                if (fromBalance < amount)
                    return (false, BadRequest(new { message = $"Insufficient balance in '{fromName}' (available ₹{fromBalance:N2})." }));

                applyFrom(-amount);
                applyTo(amount);

                var baseSeq = await _context.BankAccountTransactions.CountAsync() + 1;
                var txDate = req.TransactionDate ?? DateTime.UtcNow;
                var transferRef = $"TRF-{DateTime.UtcNow:yyyyMMdd}-{baseSeq:D4}";
                var desc = string.IsNullOrWhiteSpace(req.Description)
                    ? $"Transfer from {fromName} to {toName}"
                    : req.Description.Trim();

                var outTx = new BankAccountTransaction
                {
                    TransactionNo = $"{transferRef}-OUT",
                    AccountKind = fromKind,
                    BankAccountId = fromKind == "Bank" ? req.FromAccountId : null,
                    CashAccountId = fromKind == "Cash" ? req.FromAccountId : null,
                    AccountName = fromName,
                    AccountNumber = fromNumber,
                    TransactionDate = txDate,
                    TransactionType = "Transfer Out",
                    Category = "Internal Transfer",
                    Description = desc,
                    ReferenceNo = string.IsNullOrWhiteSpace(req.ReferenceNo) ? transferRef : req.ReferenceNo.Trim(),
                    LinkedRef = toNumber,
                    Debit = amount,
                    Credit = 0m,
                    Status = "Completed",
                    Remarks = req.Remarks,
                    CreatedAt = DateTime.UtcNow
                };

                var inTx = new BankAccountTransaction
                {
                    TransactionNo = $"{transferRef}-IN",
                    AccountKind = toKind,
                    BankAccountId = toKind == "Bank" ? req.ToAccountId : null,
                    CashAccountId = toKind == "Cash" ? req.ToAccountId : null,
                    AccountName = toName,
                    AccountNumber = toNumber,
                    TransactionDate = txDate,
                    TransactionType = "Transfer In",
                    Category = "Internal Transfer",
                    Description = desc,
                    ReferenceNo = string.IsNullOrWhiteSpace(req.ReferenceNo) ? transferRef : req.ReferenceNo.Trim(),
                    LinkedRef = fromNumber,
                    Credit = amount,
                    Debit = 0m,
                    Status = "Completed",
                    Remarks = req.Remarks,
                    CreatedAt = DateTime.UtcNow
                };

                _context.BankAccountTransactions.AddRange(outTx, inTx);
                await _context.SaveChangesAsync();

                return (true, Ok(new { message = "Transfer completed successfully.", transferRef, debitTransaction = outTx, creditTransaction = inTx }));
            });
        }

        [HttpPatch("transactions/{txId:int}/reconcile")]
        public async Task<IActionResult> ToggleReconcile(int txId, [FromQuery] bool? reconciled)
        {
            var tx = await _context.BankAccountTransactions.FirstOrDefaultAsync(t => t.Id == txId);
            if (tx == null) return NotFound(new { message = $"Transaction ID {txId} was not found." });

            tx.Reconciled = reconciled ?? !tx.Reconciled;
            tx.ReconciledDate = tx.Reconciled ? DateTime.UtcNow : null;
            await _context.SaveChangesAsync();
            return Ok(tx);
        }

        private async Task<IActionResult> ExecuteMovementAsync(AccountMovementRequest req, bool isWithdrawal)
        {
            var amount = Math.Round(req.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return BadRequest(new { message = "Transaction amount must be greater than zero." });

            var kind = NormalizeKind(req.AccountKind);
            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var (ok, err, accName, accNum, currentBalance, applyDelta) = await ResolveTargetAccountAsync(kind, req.AccountId);
                if (!ok) return (false, NotFound(new { message = err }));

                if (isWithdrawal && currentBalance < amount)
                    return (false, BadRequest(new { message = $"Insufficient balance in '{accName}' (available ₹{currentBalance:N2})." }));

                var newBalance = applyDelta(isWithdrawal ? -amount : amount);
                var nextSeq = await _context.BankAccountTransactions.CountAsync() + 1;
                var txNo = $"{(kind == "Cash" ? "CSH" : "BNK")}-{DateTime.UtcNow:yyyyMMdd}-{nextSeq:D4}";

                var tx = new BankAccountTransaction
                {
                    TransactionNo = txNo,
                    AccountKind = kind,
                    BankAccountId = kind == "Bank" ? req.AccountId : null,
                    CashAccountId = kind == "Cash" ? req.AccountId : null,
                    AccountName = accName,
                    AccountNumber = accNum,
                    TransactionDate = req.TransactionDate ?? DateTime.UtcNow,
                    TransactionType = isWithdrawal ? "Direct Withdrawal" : "Direct Deposit",
                    Category = string.IsNullOrWhiteSpace(req.Category) ? "General" : req.Category.Trim(),
                    Description = string.IsNullOrWhiteSpace(req.Description)
                        ? $"{(isWithdrawal ? "Withdrawal from" : "Deposit to")} {accName}"
                        : req.Description.Trim(),
                    ReferenceNo = req.ReferenceNo?.Trim(),
                    Credit = isWithdrawal ? 0m : amount,
                    Debit = isWithdrawal ? amount : 0m,
                    Status = "Completed",
                    Remarks = req.Remarks,
                    CreatedAt = DateTime.UtcNow
                };

                _context.BankAccountTransactions.Add(tx);
                await _context.SaveChangesAsync();

                return (true, Ok(new { message = "Transaction recorded successfully.", balance = newBalance, transaction = tx }));
            });
        }

        private async Task<(bool Ok, string Error, string Name, string Number, decimal Balance, Func<decimal, decimal> ApplyDelta)>
            ResolveTargetAccountAsync(string kind, int accountId)
        {
            if (kind == "Cash")
            {
                var cash = await _context.CashAccounts.FirstOrDefaultAsync(c => c.Id == accountId);
                if (cash == null)
                    return (false, $"Cash account ID {accountId} was not found.", string.Empty, string.Empty, 0m, _ => 0m);

                return (true, string.Empty, cash.AccountName, cash.AccountCode, cash.CurrentBalance, delta =>
                {
                    cash.CurrentBalance = Math.Round(cash.CurrentBalance + delta, 2, MidpointRounding.AwayFromZero);
                    cash.UpdatedAt = DateTime.UtcNow;
                    return cash.CurrentBalance;
                });
            }

            var bank = await _context.BankAccounts.FirstOrDefaultAsync(b => b.Id == accountId);
            if (bank == null)
                return (false, $"Bank account ID {accountId} was not found.", string.Empty, string.Empty, 0m, _ => 0m);

            return (true, string.Empty, $"{bank.BankName} - {bank.AccountName}", bank.AccountNumber, bank.CurrentBalance, delta =>
            {
                bank.CurrentBalance = Math.Round(bank.CurrentBalance + delta, 2, MidpointRounding.AwayFromZero);
                bank.UpdatedAt = DateTime.UtcNow;
                return bank.CurrentBalance;
            });
        }

        private static string NormalizeKind(string? kind) =>
            string.Equals(kind?.Trim(), "Cash", StringComparison.OrdinalIgnoreCase) ? "Cash" : "Bank";
    }
}

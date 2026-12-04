using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;

namespace FarmManagementApi.Controllers
{
    public class CashAccountUpsertRequest
    {
        public int Id { get; set; }
        public int? FarmerId { get; set; }
        public string? AccountCode { get; set; }
        public string AccountName { get; set; } = string.Empty;
        public string? Location { get; set; }
        public string? Custodian { get; set; }
        public decimal OpeningBalance { get; set; } = 0m;
        public decimal? CurrentBalance { get; set; }
        public string? Status { get; set; }
        public string? Remarks { get; set; }
    }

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

    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    [Tags("11. Finance, Bank Accounts & Reports (Module 11)")]
    public class CashAccountsController : ControllerBase
    {
        private readonly FarmDbContext _context;

        private static readonly HashSet<string> AllowedStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Active",
            "Inactive",
            "Closed"
        };

        public CashAccountsController(FarmDbContext context)
        {
            _context = context;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromPrincipal(User);

        private IQueryable<CashAccount> ApplyCashScope(IQueryable<CashAccount> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated)
                return query;

            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tenantId = scope.TenantId;
                query = query.Where(c => c.TenantId == tenantId);
            }

            if (scope.RequiresOwnerFilter)
            {
                var uid = scope.UserId;
                var fid = scope.FarmerId;
                query = query.Where(c =>
                    (uid.HasValue && c.OwnerUserId == uid.Value) ||
                    (fid.HasValue && c.FarmerId == fid.Value));
            }

            return query;
        }

        private async Task<CashAccount?> LoadCashAccountForUpdateAsync(int id)
        {
            if (_context.Database.IsRelational())
            {
                var rows = await _context.CashAccounts
                    .FromSqlInterpolated($"SELECT * FROM `cash_accounts` WHERE `Id` = {id} FOR UPDATE")
                    .ToListAsync();
                return rows.FirstOrDefault();
            }

            return await _context.CashAccounts.FirstOrDefaultAsync(c => c.Id == id);
        }

        private async Task<string> GenerateNextCashCodeAsync()
        {
            var existingCodes = await _context.CashAccounts
                .AsNoTracking()
                .Where(c => c.AccountCode.StartsWith("CASH-"))
                .Select(c => c.AccountCode)
                .ToListAsync();

            int maxSeq = 0;
            foreach (var code in existingCodes)
            {
                var suffix = code["CASH-".Length..];
                if (int.TryParse(suffix, out var seq) && seq > maxSeq)
                    maxSeq = seq;
            }

            return $"CASH-{(maxSeq + 1):D3}";
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<CashAccount>>> GetCashAccounts(
            [FromQuery] string? search,
            [FromQuery] string? status)
        {
            var scope = GetScope();
            var query = ApplyCashScope(_context.CashAccounts.AsNoTracking(), scope);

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
            var scope = GetScope();
            var account = await ApplyCashScope(_context.CashAccounts.AsNoTracking(), scope)
                .FirstOrDefaultAsync(c => c.Id == id);
            if (account == null) return NotFound(new { message = $"Cash account with ID {id} was not found." });
            return Ok(account);
        }

        [HttpGet("{id:int}/transactions")]
        public async Task<ActionResult<IEnumerable<BankAccountTransaction>>> GetCashAccountTransactions(int id)
        {
            var scope = GetScope();
            var exists = await ApplyCashScope(_context.CashAccounts.AsNoTracking(), scope)
                .AnyAsync(c => c.Id == id);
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
        public async Task<ActionResult<CashAccount>> CreateCashAccount([FromBody] CashAccountUpsertRequest account)
        {
            if (account == null || string.IsNullOrWhiteSpace(account.AccountName))
                return BadRequest(new { message = "Cash account name is required." });

            if (account.OpeningBalance < 0m || (account.CurrentBalance.HasValue && account.CurrentBalance.Value < 0m))
                return BadRequest(new { message = "Cash account balances cannot be negative." });

            if (!string.IsNullOrWhiteSpace(account.Status) &&
                !AllowedStatuses.Contains(account.Status.Trim()))
                return BadRequest(new { message = $"Invalid status '{account.Status}'. Allowed values: Active, Inactive, Closed." });

            var scope = GetScope();
            var autoGenerateCode = string.IsNullOrWhiteSpace(account.AccountCode);

            return await EfTransactionHelper.ExecuteWithRetryAsync<CashAccount>(
                _context,
                async _ =>
                {
                    var code = autoGenerateCode
                        ? await GenerateNextCashCodeAsync()
                        : account.AccountCode!.Trim().ToUpperInvariant();

                    var dupCode = await _context.CashAccounts.AnyAsync(c => c.AccountCode.ToLower() == code.ToLower());
                    if (dupCode)
                    {
                        if (autoGenerateCode)
                            throw new DbUpdateException("Duplicate entry for generated cash account code.");
                        return (false, Conflict(new { message = $"Cash account code '{code}' already exists." }));
                    }

                    var opening = Math.Round(account.OpeningBalance, 2, MidpointRounding.AwayFromZero);
                    // Respect explicit CurrentBalance = 0 when provided; default to opening when null
                    var current = account.CurrentBalance.HasValue
                        ? Math.Round(account.CurrentBalance.Value, 2, MidpointRounding.AwayFromZero)
                        : opening;

                    var entity = new CashAccount
                    {
                        FarmerId = account.FarmerId ?? scope.FarmerId,
                        OwnerUserId = scope.UserId,
                        TenantId = scope.TenantId,
                        AccountCode = code,
                        AccountName = account.AccountName.Trim(),
                        Location = string.IsNullOrWhiteSpace(account.Location) ? "Main Farm Office" : account.Location.Trim(),
                        Custodian = string.IsNullOrWhiteSpace(account.Custodian) ? null : account.Custodian.Trim(),
                        OpeningBalance = opening,
                        CurrentBalance = current,
                        Status = string.IsNullOrWhiteSpace(account.Status) ? "Active" : account.Status.Trim(),
                        Remarks = account.Remarks,
                        RowVersion = 1,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.CashAccounts.Add(entity);
                    await _context.SaveChangesAsync();

                    if (current > 0m)
                    {
                        _context.BankAccountTransactions.Add(new BankAccountTransaction
                        {
                            TransactionNo = $"CSH-{DateTime.UtcNow:yyyyMMdd}-{entity.Id:D3}-001-{Guid.NewGuid().ToString("N")[..4].ToUpperInvariant()}",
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
                            RunningBalance = current,
                            Status = "Completed",
                            Reconciled = true,
                            CreatedAt = DateTime.UtcNow
                        });
                        await _context.SaveChangesAsync();
                    }

                    return (true, CreatedAtAction(nameof(GetCashAccount), new { id = entity.Id }, entity));
                },
                maxAttempts: autoGenerateCode ? 5 : 1,
                onConflictExhausted: () => Conflict(new { message = "A cash account with this code already exists." }));
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> UpdateCashAccount(int id, [FromBody] CashAccountUpsertRequest updated)
        {
            if (updated == null)
                return BadRequest(new { message = "Request body is required." });

            if (id != updated.Id && updated.Id != 0)
                return BadRequest(new { message = "Route ID does not match payload ID." });

            if (string.IsNullOrWhiteSpace(updated.AccountName))
                return BadRequest(new { message = "Cash account name is required." });

            if (updated.OpeningBalance < 0m || (updated.CurrentBalance.HasValue && updated.CurrentBalance.Value < 0m))
                return BadRequest(new { message = "Cash account balances cannot be negative." });

            if (!string.IsNullOrWhiteSpace(updated.Status) &&
                !AllowedStatuses.Contains(updated.Status.Trim()))
                return BadRequest(new { message = $"Invalid status '{updated.Status}'. Allowed values: Active, Inactive, Closed." });

            var scope = GetScope();

            return await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var entity = await LoadCashAccountForUpdateAsync(id);
                    if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId))
                        return (false, NotFound(new { message = $"Cash account with ID {id} was not found." }));

                    var newCode = string.IsNullOrWhiteSpace(updated.AccountCode)
                        ? entity.AccountCode
                        : updated.AccountCode.Trim().ToUpperInvariant();

                    if (!newCode.Equals(entity.AccountCode, StringComparison.OrdinalIgnoreCase))
                    {
                        var dupCode = await _context.CashAccounts.AnyAsync(c => c.Id != id && c.AccountCode.ToLower() == newCode.ToLower());
                        if (dupCode)
                            return (false, Conflict(new { message = $"Cash account code '{newCode}' already exists." }));
                        entity.AccountCode = newCode;
                    }

                    var newOpening = Math.Round(updated.OpeningBalance, 2, MidpointRounding.AwayFromZero);
                    var openingDelta = Math.Round(newOpening - entity.OpeningBalance, 2, MidpointRounding.AwayFromZero);
                    var adjustedBalance = Math.Round(entity.CurrentBalance + openingDelta, 2, MidpointRounding.AwayFromZero);

                    if (adjustedBalance < 0m)
                        return (false, BadRequest(new { message = "Updating opening balance to this value would result in a negative current balance." }));

                    entity.AccountName = updated.AccountName.Trim();
                    entity.Location = string.IsNullOrWhiteSpace(updated.Location) ? entity.Location : updated.Location.Trim();
                    entity.Custodian = string.IsNullOrWhiteSpace(updated.Custodian) ? null : updated.Custodian.Trim();
                    entity.OpeningBalance = newOpening;
                    // Never blindly overwrite CurrentBalance without a ledger entry; adjust by openingDelta only
                    entity.CurrentBalance = adjustedBalance;
                    entity.Status = string.IsNullOrWhiteSpace(updated.Status) ? entity.Status : updated.Status.Trim();
                    entity.Remarks = updated.Remarks;
                    entity.RowVersion++;
                    entity.UpdatedAt = DateTime.UtcNow;

                    // Keep Opening Balance ledger transaction in sync
                    var openingTxn = await _context.BankAccountTransactions
                        .FirstOrDefaultAsync(t => t.CashAccountId == entity.Id && t.TransactionType == "Opening Balance");

                    if (newOpening > 0m)
                    {
                        if (openingTxn != null)
                        {
                            openingTxn.AccountName = entity.AccountName;
                            openingTxn.AccountNumber = entity.AccountCode;
                            openingTxn.Description = $"Opening cash balance for {entity.AccountName}";
                            openingTxn.Credit = newOpening;
                            openingTxn.Debit = 0m;
                            openingTxn.RunningBalance = newOpening;
                            openingTxn.UpdatedAt = DateTime.UtcNow;
                        }
                        else if (openingDelta != 0m)
                        {
                            _context.BankAccountTransactions.Add(new BankAccountTransaction
                            {
                                TransactionNo = $"CSH-{DateTime.UtcNow:yyyyMMdd}-{entity.Id:D3}-OPN-{Guid.NewGuid().ToString("N")[..4].ToUpperInvariant()}",
                                AccountKind = "Cash",
                                CashAccountId = entity.Id,
                                AccountName = entity.AccountName,
                                AccountNumber = entity.AccountCode,
                                TransactionDate = DateTime.UtcNow,
                                TransactionType = "Opening Balance",
                                Category = "Cash Account",
                                Description = $"Opening cash balance for {entity.AccountName}",
                                Credit = newOpening,
                                Debit = 0m,
                                RunningBalance = newOpening,
                                Status = "Completed",
                                Reconciled = true,
                                CreatedAt = DateTime.UtcNow
                            });
                        }
                    }
                    else if (openingTxn != null)
                    {
                        _context.BankAccountTransactions.Remove(openingTxn);
                    }

                    await _context.SaveChangesAsync();
                    return (true, Ok(entity));
                },
                maxAttempts: 5);
        }

        [HttpPost("{id:int}/adjust")]
        public async Task<IActionResult> AdjustCashAccount(int id, [FromBody] CashAdjustmentRequest req)
        {
            var amount = Math.Round(req.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return BadRequest(new { message = "Adjustment amount must be greater than zero." });

            var scope = GetScope();

            return await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var entity = await LoadCashAccountForUpdateAsync(id);
                    if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId))
                        return (false, NotFound(new { message = $"Cash account with ID {id} was not found." }));

                    if (!string.Equals(entity.Status, "Active", StringComparison.OrdinalIgnoreCase))
                        return (false, BadRequest(new { message = "Cannot adjust balance on an inactive cash account." }));

                    bool isCashOut = string.Equals(req.Type?.Trim(), "Cash Out", StringComparison.OrdinalIgnoreCase)
                        || string.Equals(req.Type?.Trim(), "Withdrawal", StringComparison.OrdinalIgnoreCase);

                    if (isCashOut && entity.CurrentBalance < amount)
                        return (false, BadRequest(new { message = $"Insufficient balance in '{entity.AccountName}' (available ₹{entity.CurrentBalance:N2})." }));

                    var newBalance = Math.Round(isCashOut ? entity.CurrentBalance - amount : entity.CurrentBalance + amount, 2, MidpointRounding.AwayFromZero);
                    entity.CurrentBalance = newBalance;
                    entity.RowVersion++;
                    entity.UpdatedAt = DateTime.UtcNow;

                    var maxId = await _context.BankAccountTransactions.MaxAsync(t => (int?)t.Id) ?? 0;
                    var txDate = req.TransactionDate ?? DateTime.UtcNow;
                    var txNo = $"CSH-{txDate:yyyyMMdd}-{(maxId + 1):D4}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";

                    var tx = new BankAccountTransaction
                    {
                        TransactionNo = txNo,
                        AccountKind = "Cash",
                        CashAccountId = entity.Id,
                        AccountName = entity.AccountName,
                        AccountNumber = entity.AccountCode,
                        TransactionDate = txDate,
                        TransactionType = isCashOut ? "Cash Withdrawal" : "Cash Deposit",
                        Category = string.IsNullOrWhiteSpace(req.Category) ? "Cash Adjustment" : req.Category.Trim(),
                        Description = string.IsNullOrWhiteSpace(req.Description)
                            ? (isCashOut ? $"Cash out from {entity.AccountName}" : $"Cash added to {entity.AccountName}")
                            : req.Description.Trim(),
                        ReferenceNo = req.ReferenceNo?.Trim(),
                        Credit = isCashOut ? 0m : amount,
                        Debit = isCashOut ? amount : 0m,
                        RunningBalance = newBalance,
                        Status = "Completed",
                        Reconciled = false,
                        Remarks = req.Remarks,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.BankAccountTransactions.Add(tx);
                    await _context.SaveChangesAsync();

                    return (true, Ok(new { account = entity, transaction = tx }));
                },
                maxAttempts: 5);
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteCashAccount(int id)
        {
            var scope = GetScope();

            return await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var entity = await LoadCashAccountForUpdateAsync(id);
                if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId))
                    return (false, NotFound(new { message = $"Cash account with ID {id} was not found." }));

                var hasActivityTxns = await _context.BankAccountTransactions.AsNoTracking()
                    .AnyAsync(t => t.CashAccountId == id && t.TransactionType != "Opening Balance");
                if (hasActivityTxns)
                    return (false, Conflict(new { message = "Cannot delete cash account because it has linked ledger transactions. Set its status to Inactive instead." }));

                var accNameLower = entity.AccountName.Trim().ToLowerInvariant();
                var accCodeLower = entity.AccountCode.Trim().ToLowerInvariant();
                var hasPayments = await _context.FinancePayments.AsNoTracking()
                    .AnyAsync(p => p.BankAccount.ToLower() == accNameLower || p.BankAccount.ToLower() == accCodeLower);
                if (hasPayments)
                    return (false, Conflict(new { message = "Cannot delete cash account because it is linked to payment records." }));

                var hasReceipts = await _context.FinanceReceipts.AsNoTracking()
                    .AnyAsync(r => r.BankAccount.ToLower() == accNameLower || r.BankAccount.ToLower() == accCodeLower);
                if (hasReceipts)
                    return (false, Conflict(new { message = "Cannot delete cash account because it is linked to receipt records." }));

                var openingTxns = await _context.BankAccountTransactions
                    .Where(t => t.CashAccountId == id && t.TransactionType == "Opening Balance")
                    .ToListAsync();
                if (openingTxns.Count > 0)
                    _context.BankAccountTransactions.RemoveRange(openingTxns);

                _context.CashAccounts.Remove(entity);
                await _context.SaveChangesAsync();
                return (true, NoContent());
            });
        }
    }
}

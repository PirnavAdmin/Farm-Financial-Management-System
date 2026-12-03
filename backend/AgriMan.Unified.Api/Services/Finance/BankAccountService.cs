using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using Microsoft.EntityFrameworkCore;

namespace FarmManagementApi.Services
{
    public class BankAccountService : IBankAccountService
    {
        private readonly FarmDbContext _context;
        private static readonly SemaphoreSlim _schemaLock = new(1, 1);
        private static volatile bool _schemaEnsured;

        private static readonly Regex IfscRegex = new(@"^[A-Z]{4}0[A-Z0-9]{6}$", RegexOptions.Compiled);

        private static readonly HashSet<string> AllowedAccountTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "Current",
            "Current Account",
            "Savings",
            "Savings Account",
            "Agricultural Business Account",
            "Cash",
            "Cash Account",
            "Overdraft",
            "KCC",
            "Other"
        };

        private static readonly HashSet<string> AllowedStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Active",
            "Inactive",
            "Closed"
        };

        public BankAccountService(FarmDbContext context)
        {
            _context = context;
        }

        private async Task EnsureSchemaAsync()
        {
            if (_schemaEnsured) return;
            await _schemaLock.WaitAsync();
            try
            {
                if (_schemaEnsured) return;
                await FarmDbContext.EnsureBankAccountsSchemaAsync(_context);
                _schemaEnsured = true;
            }
            finally
            {
                _schemaLock.Release();
            }
        }

        private static bool IsCashAccount(string? bankName, string? accountType) =>
            (!string.IsNullOrWhiteSpace(bankName) && bankName.Contains("cash", StringComparison.OrdinalIgnoreCase))
            || (!string.IsNullOrWhiteSpace(accountType) && accountType.Contains("cash", StringComparison.OrdinalIgnoreCase));

        private static string NormalizeKind(string? kind) =>
            string.Equals(kind?.Trim(), "Cash", StringComparison.OrdinalIgnoreCase) ? "Cash" : "Bank";

        private static string? ValidateAccountDto(BankAccountUpsertDto dto)
        {
            if (dto == null) return "Request body is required.";
            if (string.IsNullOrWhiteSpace(dto.BankName)) return "Bank name is required.";
            if (string.IsNullOrWhiteSpace(dto.AccountName)) return "Account name is required.";
            if (string.IsNullOrWhiteSpace(dto.AccountNumber)) return "Account number is required.";

            var accType = string.IsNullOrWhiteSpace(dto.AccountType) ? "Current" : dto.AccountType.Trim();
            if (!AllowedAccountTypes.Contains(accType))
                return $"Invalid account type '{accType}'. Allowed values: {string.Join(", ", AllowedAccountTypes)}.";

            if (!string.IsNullOrWhiteSpace(dto.Status) && !AllowedStatuses.Contains(dto.Status.Trim()))
                return $"Invalid status '{dto.Status}'. Allowed values: Active, Inactive, Closed.";

            if (dto.OpeningBalance.HasValue && dto.OpeningBalance.Value < 0m)
                return "Opening balance cannot be negative.";
            if (dto.CurrentBalance.HasValue && dto.CurrentBalance.Value < 0m)
                return "Current balance cannot be negative.";
            if (dto.MinimumBalance.HasValue && dto.MinimumBalance.Value < 0m)
                return "Minimum balance cannot be negative.";

            var isCash = IsCashAccount(dto.BankName, accType);
            var ifsc = (dto.Ifsc ?? string.Empty).Trim().ToUpperInvariant();
            if (!isCash)
            {
                if (string.IsNullOrWhiteSpace(ifsc))
                    return "IFSC code is required for bank accounts.";
                if (!IfscRegex.IsMatch(ifsc))
                    return $"Invalid IFSC code '{ifsc}'. Expected 11-character format like HDFC0001042.";
            }
            else if (!string.IsNullOrWhiteSpace(ifsc) && ifsc != "CASH0000001" && !IfscRegex.IsMatch(ifsc))
            {
                return $"Invalid IFSC code '{ifsc}'.";
            }

            return null;
        }

        public async Task<List<BankAccount>> GetAllAsync(
            string? search = null,
            string? accountType = null,
            string? status = null,
            string? bankName = null,
            CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var query = _context.BankAccounts.AsNoTracking().AsQueryable();

            if (!string.IsNullOrWhiteSpace(accountType) && !accountType.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(b => b.AccountType == accountType.Trim());

            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(b => b.Status == status.Trim());

            if (!string.IsNullOrWhiteSpace(bankName) && !bankName.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(b => b.BankName == bankName.Trim());

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim().ToLowerInvariant();
                query = query.Where(b =>
                    b.BankName.ToLower().Contains(term) ||
                    b.AccountName.ToLower().Contains(term) ||
                    b.AccountNumber.ToLower().Contains(term) ||
                    b.Branch.ToLower().Contains(term) ||
                    b.AccountHolderName.ToLower().Contains(term));
            }

            return await query.OrderBy(b => b.Id).ToListAsync(ct);
        }

        public async Task<BankAccount?> GetByIdAsync(int id, CancellationToken ct = default)
        {
            await EnsureSchemaAsync();
            return await _context.BankAccounts.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id, ct);
        }

        public async Task<(BankAccount? Data, int StatusCode, string? Error)> CreateAsync(BankAccountUpsertDto dto, CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var err = ValidateAccountDto(dto);
            if (err != null) return (null, StatusCodes.Status400BadRequest, err);

            var accNo = dto.AccountNumber.Trim();
            var dup = await _context.BankAccounts.AsNoTracking()
                .AnyAsync(b => b.AccountNumber.ToLower() == accNo.ToLower(), ct);
            if (dup)
                return (null, StatusCodes.Status409Conflict, $"A bank account with account number '{accNo}' already exists.");

            var accType = string.IsNullOrWhiteSpace(dto.AccountType) ? "Current" : dto.AccountType.Trim();
            var isCash = IsCashAccount(dto.BankName, accType);
            var ifsc = (dto.Ifsc ?? string.Empty).Trim().ToUpperInvariant();
            if (isCash && string.IsNullOrWhiteSpace(ifsc))
                ifsc = "CASH0000001";

            var opening = Math.Round(dto.OpeningBalance ?? 0m, 2, MidpointRounding.AwayFromZero);
            var initialCurrent = dto.CurrentBalance.HasValue && dto.CurrentBalance.Value > 0m
                ? Math.Round(dto.CurrentBalance.Value, 2, MidpointRounding.AwayFromZero)
                : opening;

            var strategy = _context.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<(BankAccount? Data, int StatusCode, string? Error)>(async () =>
            {
                await using var dbTx = await _context.Database.BeginTransactionAsync(ct);

                var account = new BankAccount
                {
                    FarmerId = dto.FarmerId,
                    AccountHolderName = (dto.AccountHolderName ?? string.Empty).Trim(),
                    BankName = dto.BankName.Trim(),
                    AccountName = dto.AccountName.Trim(),
                    AccountNumber = accNo,
                    Ifsc = ifsc,
                    Branch = string.IsNullOrWhiteSpace(dto.Branch) ? (isCash ? "Main Office" : "Main Branch") : dto.Branch.Trim(),
                    BranchAddress = (dto.BranchAddress ?? string.Empty).Trim(),
                    AccountType = accType,
                    OpeningBalance = opening,
                    OpeningBalanceDate = dto.OpeningBalanceDate ?? DateTime.UtcNow.Date,
                    CurrentBalance = initialCurrent,
                    MinimumBalance = Math.Round(dto.MinimumBalance ?? 0m, 2, MidpointRounding.AwayFromZero),
                    Status = string.IsNullOrWhiteSpace(dto.Status) ? "Active" : dto.Status.Trim(),
                    Remarks = (dto.Remarks ?? string.Empty).Trim(),
                    CreatedAt = DateTime.UtcNow
                };

                _context.BankAccounts.Add(account);
                await _context.SaveChangesAsync(ct);

                if (account.CurrentBalance > 0m)
                {
                    _context.BankAccountTransactions.Add(new BankAccountTransaction
                    {
                        TransactionNo = $"BNK-{DateTime.UtcNow:yyyyMMdd}-{account.Id:D3}-001",
                        AccountKind = isCash ? "Cash" : "Bank",
                        BankAccountId = account.Id,
                        AccountName = $"{account.BankName} - {account.AccountName}",
                        AccountNumber = account.AccountNumber,
                        TransactionDate = account.OpeningBalanceDate ?? DateTime.UtcNow,
                        TransactionType = "Opening Balance",
                        Category = "Bank Account",
                        Mode = "Opening",
                        Description = $"Opening balance for {account.BankName} - {account.AccountName}",
                        Credit = account.CurrentBalance,
                        Debit = 0m,
                        RunningBalance = account.CurrentBalance,
                        Status = "Completed",
                        Reconciled = true,
                        ReconciledDate = DateTime.UtcNow,
                        CreatedAt = DateTime.UtcNow
                    });
                    await _context.SaveChangesAsync(ct);
                }

                await dbTx.CommitAsync(ct);
                return (account, StatusCodes.Status201Created, (string?)null);
            });
        }

        public async Task<(BankAccount? Data, int StatusCode, string? Error)> UpdateAsync(int id, BankAccountUpsertDto dto, CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            if (dto.Id.HasValue && dto.Id.Value > 0 && dto.Id.Value != id)
                return (null, StatusCodes.Status400BadRequest, "Route ID does not match payload ID.");

            var err = ValidateAccountDto(dto);
            if (err != null) return (null, StatusCodes.Status400BadRequest, err);

            var existing = await _context.BankAccounts.FirstOrDefaultAsync(b => b.Id == id, ct);
            if (existing == null)
                return (null, StatusCodes.Status404NotFound, $"Bank account with ID {id} was not found.");

            var accNo = dto.AccountNumber.Trim();
            var dup = await _context.BankAccounts.AsNoTracking()
                .AnyAsync(b => b.Id != id && b.AccountNumber.ToLower() == accNo.ToLower(), ct);
            if (dup)
                return (null, StatusCodes.Status409Conflict, $"Another bank account with account number '{accNo}' already exists.");

            var accType = string.IsNullOrWhiteSpace(dto.AccountType) ? existing.AccountType : dto.AccountType.Trim();
            var isCash = IsCashAccount(dto.BankName, accType);
            var ifsc = (dto.Ifsc ?? string.Empty).Trim().ToUpperInvariant();
            if (isCash && string.IsNullOrWhiteSpace(ifsc))
                ifsc = string.IsNullOrWhiteSpace(existing.Ifsc) ? "CASH0000001" : existing.Ifsc;

            var newOpening = dto.OpeningBalance.HasValue
                ? Math.Round(dto.OpeningBalance.Value, 2, MidpointRounding.AwayFromZero)
                : existing.OpeningBalance;
            var openingDelta = Math.Round(newOpening - existing.OpeningBalance, 2, MidpointRounding.AwayFromZero);
            var adjustedBalance = Math.Round(existing.CurrentBalance + openingDelta, 2, MidpointRounding.AwayFromZero);
            if (adjustedBalance < 0m)
                return (null, StatusCodes.Status400BadRequest, "Updating opening balance to this value would result in a negative current balance.");

            existing.FarmerId = dto.FarmerId ?? existing.FarmerId;
            if (dto.AccountHolderName != null) existing.AccountHolderName = dto.AccountHolderName.Trim();
            existing.BankName = dto.BankName.Trim();
            existing.AccountName = dto.AccountName.Trim();
            existing.AccountNumber = accNo;
            existing.Ifsc = ifsc;
            existing.Branch = string.IsNullOrWhiteSpace(dto.Branch) ? existing.Branch : dto.Branch.Trim();
            if (dto.BranchAddress != null) existing.BranchAddress = dto.BranchAddress.Trim();
            existing.AccountType = accType;
            existing.OpeningBalance = newOpening;
            existing.OpeningBalanceDate = dto.OpeningBalanceDate ?? existing.OpeningBalanceDate;
            existing.CurrentBalance = adjustedBalance;
            if (dto.MinimumBalance.HasValue)
                existing.MinimumBalance = Math.Round(dto.MinimumBalance.Value, 2, MidpointRounding.AwayFromZero);
            existing.Status = string.IsNullOrWhiteSpace(dto.Status) ? existing.Status : dto.Status.Trim();
            if (dto.Remarks != null) existing.Remarks = dto.Remarks.Trim();
            existing.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync(ct);
            return (existing, StatusCodes.Status200OK, null);
        }

        public async Task<(bool Success, int StatusCode, string? Error)> DeleteAsync(int id, CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var existing = await _context.BankAccounts.FirstOrDefaultAsync(b => b.Id == id, ct);
            if (existing == null)
                return (false, StatusCodes.Status404NotFound, $"Bank account with ID {id} was not found.");

            var hasActivityTxns = await _context.BankAccountTransactions.AsNoTracking()
                .AnyAsync(t => t.BankAccountId == id && t.TransactionType != "Opening Balance", ct);
            if (hasActivityTxns)
                return (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it has linked bank transactions. Set its status to Inactive or Closed instead.");

            var hasRecons = await _context.BankReconciliations.AsNoTracking()
                .AnyAsync(r => r.BankAccountId == id, ct);
            if (hasRecons)
                return (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it has saved reconciliation history.");

            var accNameLower = existing.AccountName.Trim().ToLowerInvariant();
            var hasPayments = await _context.FinancePayments.AsNoTracking()
                .AnyAsync(p => p.BankAccountId == id || p.BankAccount.ToLower() == accNameLower, ct);
            if (hasPayments)
                return (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it is linked to payment records.");

            var hasReceipts = await _context.FinanceReceipts.AsNoTracking()
                .AnyAsync(r => r.BankAccountId == id || r.BankAccount.ToLower() == accNameLower, ct);
            if (hasReceipts)
                return (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it is linked to receipt records.");

            var openingTxns = await _context.BankAccountTransactions
                .Where(t => t.BankAccountId == id && t.TransactionType == "Opening Balance")
                .ToListAsync(ct);
            if (openingTxns.Count > 0)
                _context.BankAccountTransactions.RemoveRange(openingTxns);

            _context.BankAccounts.Remove(existing);
            await _context.SaveChangesAsync(ct);
            return (true, StatusCodes.Status204NoContent, null);
        }

        public async Task<List<PaymentMode>> GetPaymentModesAsync(CancellationToken ct = default)
        {
            await EnsureSchemaAsync();
            return await _context.PaymentModes
                .AsNoTracking()
                .Where(m => m.IsActive)
                .OrderBy(m => m.Id)
                .ToListAsync(ct);
        }

        public async Task<List<BankAccountTransaction>> GetTransactionsAsync(
            int? bankAccountId = null,
            int? cashAccountId = null,
            string? accountKind = null,
            string? accountNumber = null,
            string? type = null,
            string? direction = null,
            DateTime? fromDate = null,
            DateTime? toDate = null,
            bool? reconciled = null,
            string? search = null,
            CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var query = _context.BankAccountTransactions.AsNoTracking().AsQueryable();

            if (bankAccountId.HasValue)
                query = query.Where(t => t.BankAccountId == bankAccountId.Value);

            if (cashAccountId.HasValue)
                query = query.Where(t => t.CashAccountId == cashAccountId.Value);

            if (!string.IsNullOrWhiteSpace(accountKind) && !accountKind.Equals("All", StringComparison.OrdinalIgnoreCase))
                query = query.Where(t => t.AccountKind == accountKind.Trim());

            if (!string.IsNullOrWhiteSpace(accountNumber) && !accountNumber.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var accNo = accountNumber.Trim().ToLowerInvariant();
                query = query.Where(t => t.AccountNumber.ToLower() == accNo);
            }

            if (!string.IsNullOrWhiteSpace(type) && !type.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var tp = type.Trim().ToLowerInvariant();
                query = query.Where(t => t.TransactionType.ToLower() == tp);
            }

            if (!string.IsNullOrWhiteSpace(direction) && !direction.Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                if (direction.Equals("Credit", StringComparison.OrdinalIgnoreCase))
                    query = query.Where(t => t.Credit > 0);
                else if (direction.Equals("Debit", StringComparison.OrdinalIgnoreCase))
                    query = query.Where(t => t.Debit > 0);
            }

            if (fromDate.HasValue)
                query = query.Where(t => t.TransactionDate >= fromDate.Value.Date);

            if (toDate.HasValue)
            {
                var inclusiveEnd = toDate.Value.TimeOfDay == TimeSpan.Zero
                    ? toDate.Value.Date.AddDays(1).AddTicks(-1)
                    : toDate.Value;
                query = query.Where(t => t.TransactionDate <= inclusiveEnd);
            }

            if (reconciled.HasValue)
                query = query.Where(t => t.Reconciled == reconciled.Value);

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim().ToLowerInvariant();
                query = query.Where(t =>
                    t.TransactionNo.ToLower().Contains(term) ||
                    t.AccountName.ToLower().Contains(term) ||
                    t.AccountNumber.ToLower().Contains(term) ||
                    t.Description.ToLower().Contains(term) ||
                    (t.ReferenceNo != null && t.ReferenceNo.ToLower().Contains(term)));
            }

            return await query
                .OrderByDescending(t => t.TransactionDate)
                .ThenByDescending(t => t.Id)
                .ToListAsync(ct);
        }

        public async Task<(List<BankAccountTransaction>? Data, int StatusCode, string? Error)> GetTransactionsByAccountIdAsync(
            int accountId,
            string? type = null,
            string? direction = null,
            DateTime? fromDate = null,
            DateTime? toDate = null,
            bool? reconciled = null,
            CancellationToken ct = default)
        {
            await EnsureSchemaAsync();
            var exists = await _context.BankAccounts.AsNoTracking().AnyAsync(b => b.Id == accountId, ct);
            if (!exists)
                return (null, StatusCodes.Status404NotFound, $"Bank account with ID {accountId} was not found.");

            var list = await GetTransactionsAsync(
                bankAccountId: accountId,
                type: type,
                direction: direction,
                fromDate: fromDate,
                toDate: toDate,
                reconciled: reconciled,
                ct: ct);

            return (list, StatusCodes.Status200OK, null);
        }

        public async Task<(BankAccountTransaction? Tx, decimal Balance, int StatusCode, string? Error)> RecordMovementAsync(
            string kind,
            int accountId,
            bool isWithdrawal,
            CreateBankTransactionDto dto,
            CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var amount = Math.Round(dto.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return (null, 0m, StatusCodes.Status400BadRequest, "Transaction amount must be greater than zero.");

            var normKind = NormalizeKind(kind);

            var strategy = _context.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<(BankAccountTransaction? Tx, decimal Balance, int StatusCode, string? Error)>(async () =>
            {
                await using var dbTx = await _context.Database.BeginTransactionAsync(ct);

                string accName;
                string accNum;
                decimal currentBalance;
                string accStatus;
                BankAccount? bank = null;
                CashAccount? cash = null;

                if (normKind == "Cash")
                {
                    cash = await _context.CashAccounts.FirstOrDefaultAsync(c => c.Id == accountId, ct);
                    if (cash == null)
                        return ((BankAccountTransaction?)null, 0m, StatusCodes.Status404NotFound, $"Cash account ID {accountId} was not found.");
                    accName = cash.AccountName;
                    accNum = cash.AccountCode;
                    currentBalance = cash.CurrentBalance;
                    accStatus = cash.Status;
                }
                else
                {
                    bank = await _context.BankAccounts.FirstOrDefaultAsync(b => b.Id == accountId, ct);
                    if (bank == null)
                        return ((BankAccountTransaction?)null, 0m, StatusCodes.Status404NotFound, $"Bank account ID {accountId} was not found.");
                    accName = $"{bank.BankName} - {bank.AccountName}";
                    accNum = bank.AccountNumber;
                    currentBalance = bank.CurrentBalance;
                    accStatus = bank.Status;
                }

                if (!string.Equals(accStatus, "Active", StringComparison.OrdinalIgnoreCase))
                    return ((BankAccountTransaction?)null, currentBalance, StatusCodes.Status400BadRequest, $"Cannot record transaction on {accStatus} account '{accName}'.");

                if (!string.IsNullOrWhiteSpace(dto.IdempotencyKey))
                {
                    var key = dto.IdempotencyKey.Trim();
                    var dupIdem = await _context.BankAccountTransactions.AsNoTracking()
                        .FirstOrDefaultAsync(t => t.IdempotencyKey == key, ct);
                    if (dupIdem != null)
                        return ((BankAccountTransaction?)null, currentBalance, StatusCodes.Status409Conflict, $"Duplicate transaction detected (IdempotencyKey: {key}).");
                }

                var refNo = string.IsNullOrWhiteSpace(dto.ReferenceNo) ? null : dto.ReferenceNo.Trim();
                if (refNo != null)
                {
                    var refLower = refNo.ToLowerInvariant();
                    var dupRef = await _context.BankAccountTransactions.AsNoTracking()
                        .AnyAsync(t =>
                            (normKind == "Cash" ? t.CashAccountId == accountId : t.BankAccountId == accountId) &&
                            t.ReferenceNo != null && t.ReferenceNo.ToLower() == refLower, ct);
                    if (dupRef)
                        return ((BankAccountTransaction?)null, currentBalance, StatusCodes.Status409Conflict, $"Duplicate transaction reference '{refNo}' already recorded for this account.");
                }

                if (isWithdrawal && currentBalance < amount)
                    return ((BankAccountTransaction?)null, currentBalance, StatusCodes.Status400BadRequest, $"Insufficient balance in '{accName}' (available ₹{currentBalance:N2}).");

                var newBalance = Math.Round(currentBalance + (isWithdrawal ? -amount : amount), 2, MidpointRounding.AwayFromZero);
                if (bank != null)
                {
                    bank.CurrentBalance = newBalance;
                    bank.UpdatedAt = DateTime.UtcNow;
                }
                else if (cash != null)
                {
                    cash.CurrentBalance = newBalance;
                    cash.UpdatedAt = DateTime.UtcNow;
                }

                var nextSeq = await _context.BankAccountTransactions.CountAsync(ct) + 1;
                var txDate = dto.TransactionDate ?? dto.Date ?? DateTime.UtcNow;
                var txNo = $"{(normKind == "Cash" ? "CSH" : "BNK")}-{txDate:yyyyMMdd}-{nextSeq:D4}-{Guid.NewGuid().ToString("N")[..4].ToUpperInvariant()}";

                var tx = new BankAccountTransaction
                {
                    TransactionNo = txNo,
                    AccountKind = normKind,
                    BankAccountId = normKind == "Bank" ? accountId : null,
                    CashAccountId = normKind == "Cash" ? accountId : null,
                    AccountName = accName,
                    AccountNumber = accNum,
                    TransactionDate = txDate,
                    TransactionType = string.IsNullOrWhiteSpace(dto.TransactionType ?? dto.Type)
                        ? (isWithdrawal ? "Direct Withdrawal" : "Direct Deposit")
                        : (dto.TransactionType ?? dto.Type)!.Trim(),
                    Category = string.IsNullOrWhiteSpace(dto.Category) ? (isWithdrawal ? "Withdrawal" : "Deposit") : dto.Category.Trim(),
                    Mode = (dto.Mode ?? string.Empty).Trim(),
                    Description = string.IsNullOrWhiteSpace(dto.Description)
                        ? $"{(isWithdrawal ? "Withdrawal from" : "Deposit to")} {accName}"
                        : dto.Description.Trim(),
                    ReferenceNo = refNo ?? txNo,
                    LinkedRef = string.IsNullOrWhiteSpace(dto.LinkedRef) ? null : dto.LinkedRef.Trim(),
                    Credit = isWithdrawal ? 0m : amount,
                    Debit = isWithdrawal ? amount : 0m,
                    RunningBalance = newBalance,
                    Status = "Completed",
                    Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim(),
                    IdempotencyKey = string.IsNullOrWhiteSpace(dto.IdempotencyKey) ? null : dto.IdempotencyKey.Trim(),
                    CreatedAt = DateTime.UtcNow
                };

                _context.BankAccountTransactions.Add(tx);
                await _context.SaveChangesAsync(ct);
                await dbTx.CommitAsync(ct);

                return (tx, newBalance, StatusCodes.Status201Created, (string?)null);
            });
        }

        public async Task<(string TransferRef, decimal FromBalance, decimal ToBalance, BankAccountTransaction? DebitTx, BankAccountTransaction? CreditTx, int StatusCode, string? Error)> RecordTransferAsync(
            CreateBankTransferDto dto,
            CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var amount = Math.Round(dto.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return (string.Empty, 0m, 0m, null, null, StatusCodes.Status400BadRequest, "Transfer amount must be greater than zero.");

            var fromKind = NormalizeKind(dto.FromKind);
            var toKind = NormalizeKind(dto.ToKind);

            if (fromKind == toKind && dto.FromAccountId == dto.ToAccountId)
                return (string.Empty, 0m, 0m, null, null, StatusCodes.Status400BadRequest, "Source and destination accounts must be different.");

            var strategy = _context.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync<(string TransferRef, decimal FromBalance, decimal ToBalance, BankAccountTransaction? DebitTx, BankAccountTransaction? CreditTx, int StatusCode, string? Error)>(async () =>
            {
                await using var dbTx = await _context.Database.BeginTransactionAsync(ct);

                string fromName, fromNumber, fromStatus;
                decimal fromBalance;
                BankAccount? fromBank = null;
                CashAccount? fromCash = null;

                if (fromKind == "Cash")
                {
                    fromCash = await _context.CashAccounts.FirstOrDefaultAsync(c => c.Id == dto.FromAccountId, ct);
                    if (fromCash == null)
                        return (string.Empty, 0m, 0m, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status404NotFound, $"Source cash account ID {dto.FromAccountId} was not found.");
                    fromName = fromCash.AccountName;
                    fromNumber = fromCash.AccountCode;
                    fromBalance = fromCash.CurrentBalance;
                    fromStatus = fromCash.Status;
                }
                else
                {
                    fromBank = await _context.BankAccounts.FirstOrDefaultAsync(b => b.Id == dto.FromAccountId, ct);
                    if (fromBank == null)
                        return (string.Empty, 0m, 0m, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status404NotFound, $"Source bank account ID {dto.FromAccountId} was not found.");
                    fromName = $"{fromBank.BankName} - {fromBank.AccountName}";
                    fromNumber = fromBank.AccountNumber;
                    fromBalance = fromBank.CurrentBalance;
                    fromStatus = fromBank.Status;
                }

                string toName, toNumber, toStatus;
                decimal toBalance;
                BankAccount? toBank = null;
                CashAccount? toCash = null;

                if (toKind == "Cash")
                {
                    toCash = await _context.CashAccounts.FirstOrDefaultAsync(c => c.Id == dto.ToAccountId, ct);
                    if (toCash == null)
                        return (string.Empty, 0m, 0m, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status404NotFound, $"Destination cash account ID {dto.ToAccountId} was not found.");
                    toName = toCash.AccountName;
                    toNumber = toCash.AccountCode;
                    toBalance = toCash.CurrentBalance;
                    toStatus = toCash.Status;
                }
                else
                {
                    toBank = await _context.BankAccounts.FirstOrDefaultAsync(b => b.Id == dto.ToAccountId, ct);
                    if (toBank == null)
                        return (string.Empty, 0m, 0m, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status404NotFound, $"Destination bank account ID {dto.ToAccountId} was not found.");
                    toName = $"{toBank.BankName} - {toBank.AccountName}";
                    toNumber = toBank.AccountNumber;
                    toBalance = toBank.CurrentBalance;
                    toStatus = toBank.Status;
                }

                if (!string.Equals(fromStatus, "Active", StringComparison.OrdinalIgnoreCase))
                    return (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status400BadRequest, $"Source account '{fromName}' is not Active.");
                if (!string.Equals(toStatus, "Active", StringComparison.OrdinalIgnoreCase))
                    return (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status400BadRequest, $"Destination account '{toName}' is not Active.");

                if (!string.IsNullOrWhiteSpace(dto.IdempotencyKey))
                {
                    var key = dto.IdempotencyKey.Trim();
                    var dupIdem = await _context.BankAccountTransactions.AsNoTracking()
                        .AnyAsync(t => t.IdempotencyKey == key || t.IdempotencyKey == key + "-OUT", ct);
                    if (dupIdem)
                        return (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status409Conflict, $"Duplicate transfer detected (IdempotencyKey: {key}).");
                }

                if (!string.IsNullOrWhiteSpace(dto.ReferenceNo))
                {
                    var refLower = dto.ReferenceNo.Trim().ToLowerInvariant();
                    var dupRef = await _context.BankAccountTransactions.AsNoTracking()
                        .AnyAsync(t => t.ReferenceNo != null && t.ReferenceNo.ToLower() == refLower, ct);
                    if (dupRef)
                        return (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status409Conflict, $"Duplicate transfer reference '{dto.ReferenceNo.Trim()}' already exists.");
                }

                if (fromBalance < amount)
                    return (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status400BadRequest, $"Insufficient balance in '{fromName}' (available ₹{fromBalance:N2}).");

                var newFromBalance = Math.Round(fromBalance - amount, 2, MidpointRounding.AwayFromZero);
                var newToBalance = Math.Round(toBalance + amount, 2, MidpointRounding.AwayFromZero);

                if (fromBank != null) { fromBank.CurrentBalance = newFromBalance; fromBank.UpdatedAt = DateTime.UtcNow; }
                else if (fromCash != null) { fromCash.CurrentBalance = newFromBalance; fromCash.UpdatedAt = DateTime.UtcNow; }

                if (toBank != null) { toBank.CurrentBalance = newToBalance; toBank.UpdatedAt = DateTime.UtcNow; }
                else if (toCash != null) { toCash.CurrentBalance = newToBalance; toCash.UpdatedAt = DateTime.UtcNow; }

                var baseSeq = await _context.BankAccountTransactions.CountAsync(ct) + 1;
                var txDate = dto.TransferDate ?? dto.TransactionDate ?? dto.Date ?? DateTime.UtcNow;
                var transferRef = $"TRF-{txDate:yyyyMMdd}-{baseSeq:D4}-{Guid.NewGuid().ToString("N")[..4].ToUpperInvariant()}";
                var referenceNo = string.IsNullOrWhiteSpace(dto.ReferenceNo) ? transferRef : dto.ReferenceNo.Trim();
                var desc = string.IsNullOrWhiteSpace(dto.Description) ? $"Transfer from {fromName} to {toName}" : dto.Description.Trim();
                var idem = string.IsNullOrWhiteSpace(dto.IdempotencyKey) ? null : dto.IdempotencyKey.Trim();

                var outTx = new BankAccountTransaction
                {
                    TransactionNo = $"{transferRef}-OUT",
                    AccountKind = fromKind,
                    BankAccountId = fromKind == "Bank" ? dto.FromAccountId : null,
                    CashAccountId = fromKind == "Cash" ? dto.FromAccountId : null,
                    AccountName = fromName,
                    AccountNumber = fromNumber,
                    TransactionDate = txDate,
                    TransactionType = "Transfer Out",
                    Category = "Internal Transfer",
                    Mode = "Bank Transfer",
                    Description = desc,
                    ReferenceNo = referenceNo,
                    LinkedRef = toNumber,
                    Debit = amount,
                    Credit = 0m,
                    RunningBalance = newFromBalance,
                    Status = "Completed",
                    Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim(),
                    IdempotencyKey = idem != null ? idem + "-OUT" : null,
                    CreatedAt = DateTime.UtcNow
                };

                var inTx = new BankAccountTransaction
                {
                    TransactionNo = $"{transferRef}-IN",
                    AccountKind = toKind,
                    BankAccountId = toKind == "Bank" ? dto.ToAccountId : null,
                    CashAccountId = toKind == "Cash" ? dto.ToAccountId : null,
                    AccountName = toName,
                    AccountNumber = toNumber,
                    TransactionDate = txDate,
                    TransactionType = "Transfer In",
                    Category = "Internal Transfer",
                    Mode = "Bank Transfer",
                    Description = desc,
                    ReferenceNo = referenceNo,
                    LinkedRef = fromNumber,
                    Credit = amount,
                    Debit = 0m,
                    RunningBalance = newToBalance,
                    Status = "Completed",
                    Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : dto.Remarks.Trim(),
                    IdempotencyKey = idem != null ? idem + "-IN" : null,
                    CreatedAt = DateTime.UtcNow
                };

                _context.BankAccountTransactions.AddRange(outTx, inTx);
                await _context.SaveChangesAsync(ct);
                await dbTx.CommitAsync(ct);

                return (transferRef, newFromBalance, newToBalance, outTx, inTx, StatusCodes.Status201Created, (string?)null);
            });
        }

        public async Task<(BankAccountTransaction? Tx, int StatusCode, string? Error)> ReconcileTransactionAsync(
            int txId,
            bool? reconciled,
            CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var tx = await _context.BankAccountTransactions.FirstOrDefaultAsync(t => t.Id == txId, ct);
            if (tx == null)
                return (null, StatusCodes.Status404NotFound, $"Transaction ID {txId} was not found.");

            tx.Reconciled = reconciled ?? !tx.Reconciled;
            tx.ReconciledDate = tx.Reconciled ? DateTime.UtcNow : null;
            tx.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync(ct);
            return (tx, StatusCodes.Status200OK, null);
        }

        public async Task<(BankReconciliationDto? Data, int StatusCode, string? Error)> SaveReconciliationAsync(
            int accountId,
            SaveBankReconciliationDto dto,
            CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var account = await _context.BankAccounts.AsNoTracking().FirstOrDefaultAsync(b => b.Id == accountId, ct);
            if (account == null)
                return (null, StatusCodes.Status404NotFound, $"Bank account with ID {accountId} was not found.");

            var txns = await _context.BankAccountTransactions.AsNoTracking()
                .Where(t => t.BankAccountId == accountId && t.TransactionType != "Opening Balance")
                .ToListAsync(ct);

            var matched = txns.Count(t => t.Reconciled);
            var unmatched = txns.Count - matched;
            var sysBal = Math.Round(account.CurrentBalance, 2, MidpointRounding.AwayFromZero);
            var stmtOpen = Math.Round(dto.StatementOpeningBalance, 2, MidpointRounding.AwayFromZero);
            var stmtClose = Math.Round(dto.StatementClosingBalance, 2, MidpointRounding.AwayFromZero);
            var diff = Math.Round(sysBal - stmtClose, 2, MidpointRounding.AwayFromZero);
            var status = Math.Abs(diff) < 0.01m ? "Balanced" : "Discrepancy";

            var rec = new BankReconciliation
            {
                BankAccountId = account.Id,
                AccountNumber = account.AccountNumber,
                StatementDate = (dto.StatementDate ?? DateTime.UtcNow).Date,
                StatementOpeningBalance = stmtOpen,
                StatementClosingBalance = stmtClose,
                SystemBalance = sysBal,
                DifferenceAmount = diff,
                MatchedCount = matched,
                UnmatchedCount = unmatched,
                Status = status,
                Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim(),
                CreatedAt = DateTime.UtcNow
            };

            _context.BankReconciliations.Add(rec);
            await _context.SaveChangesAsync(ct);

            var result = new BankReconciliationDto
            {
                Id = rec.Id,
                AccountId = rec.BankAccountId,
                BankAccountId = rec.BankAccountId,
                AccountName = account.AccountName,
                BankName = account.BankName,
                AccountNumber = account.AccountNumber,
                StatementDate = rec.StatementDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                StatementOpeningBalance = rec.StatementOpeningBalance,
                StatementClosingBalance = rec.StatementClosingBalance,
                SystemBalance = rec.SystemBalance,
                DifferenceAmount = rec.DifferenceAmount,
                MatchedCount = rec.MatchedCount,
                UnmatchedCount = rec.UnmatchedCount,
                Status = rec.Status,
                Notes = rec.Notes,
                CreatedAt = rec.CreatedAt
            };

            return (result, StatusCodes.Status201Created, null);
        }

        public async Task<List<BankReconciliationDto>> GetReconciliationsAsync(int? accountId = null, CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var query = _context.BankReconciliations.AsNoTracking()
                .Include(r => r.BankAccount)
                .AsQueryable();

            if (accountId.HasValue && accountId.Value > 0)
                query = query.Where(r => r.BankAccountId == accountId.Value);

            var rows = await query
                .OrderByDescending(r => r.StatementDate)
                .ThenByDescending(r => r.Id)
                .ToListAsync(ct);

            return rows.Select(r => new BankReconciliationDto
            {
                Id = r.Id,
                AccountId = r.BankAccountId,
                BankAccountId = r.BankAccountId,
                AccountName = r.BankAccount?.AccountName ?? string.Empty,
                BankName = r.BankAccount?.BankName ?? string.Empty,
                AccountNumber = r.AccountNumber,
                StatementDate = r.StatementDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                StatementOpeningBalance = r.StatementOpeningBalance,
                StatementClosingBalance = r.StatementClosingBalance,
                SystemBalance = r.SystemBalance,
                DifferenceAmount = r.DifferenceAmount,
                MatchedCount = r.MatchedCount,
                UnmatchedCount = r.UnmatchedCount,
                Status = r.Status,
                Notes = r.Notes,
                CreatedAt = r.CreatedAt
            }).ToList();
        }

        public async Task<BankAccountSummaryDto> GetSummaryAsync(CancellationToken ct = default)
        {
            await EnsureSchemaAsync();

            var bankAccounts = await _context.BankAccounts.AsNoTracking().OrderBy(b => b.Id).ToListAsync(ct);
            var txns = await _context.BankAccountTransactions.AsNoTracking()
                .Where(t => t.Status != "Cancelled" && t.TransactionType != "Opening Balance")
                .ToListAsync(ct);

            var summaries = bankAccounts.Select(b =>
            {
                var accTxns = txns.Where(t => t.BankAccountId == b.Id).ToList();
                return new AccountWiseSummaryDto
                {
                    AccountId = b.Id,
                    AccountKind = "Bank",
                    AccountName = b.AccountName,
                    BankName = b.BankName,
                    AccountNumber = b.AccountNumber,
                    AccountType = b.AccountType,
                    Status = b.Status,
                    OpeningBalance = b.OpeningBalance,
                    CurrentBalance = b.CurrentBalance,
                    TotalCredits = Math.Round(accTxns.Sum(t => t.Credit), 2, MidpointRounding.AwayFromZero),
                    TotalDebits = Math.Round(accTxns.Sum(t => t.Debit), 2, MidpointRounding.AwayFromZero),
                    TransactionCount = accTxns.Count,
                    UnreconciledCount = accTxns.Count(t => !t.Reconciled)
                };
            }).ToList();

            return new BankAccountSummaryDto
            {
                TotalAccounts = bankAccounts.Count,
                ActiveAccounts = bankAccounts.Count(b => string.Equals(b.Status, "Active", StringComparison.OrdinalIgnoreCase)),
                TotalBankBalance = Math.Round(bankAccounts.Where(b => string.Equals(b.Status, "Active", StringComparison.OrdinalIgnoreCase)).Sum(b => b.CurrentBalance), 2, MidpointRounding.AwayFromZero),
                TotalMoneyReceived = Math.Round(summaries.Sum(s => s.TotalCredits), 2, MidpointRounding.AwayFromZero),
                TotalMoneyPaid = Math.Round(summaries.Sum(s => s.TotalDebits), 2, MidpointRounding.AwayFromZero),
                UnreconciledTransactions = summaries.Sum(s => s.UnreconciledCount),
                AccountSummaries = summaries
            };
        }

        public async Task<string> ExportAccountsCsvAsync(CancellationToken ct = default)
        {
            await EnsureSchemaAsync();
            var accounts = await _context.BankAccounts.AsNoTracking().OrderBy(b => b.Id).ToListAsync(ct);

            static string Esc(string? val)
            {
                var s = val ?? string.Empty;
                if (s.Contains(',') || s.Contains('"') || s.Contains('\n') || s.Contains('\r'))
                    return $"\"{s.Replace("\"", "\"\"")}\"";
                return s;
            }

            var sb = new StringBuilder();
            sb.AppendLine("Id,AccountName,BankName,AccountNumber,IFSC,Branch,AccountType,OpeningBalance,CurrentBalance,MinimumBalance,Status,Remarks");
            foreach (var a in accounts)
            {
                sb.AppendLine(string.Join(",",
                    a.Id.ToString(CultureInfo.InvariantCulture),
                    Esc(a.AccountName),
                    Esc(a.BankName),
                    Esc(a.AccountNumber),
                    Esc(a.Ifsc),
                    Esc(a.Branch),
                    Esc(a.AccountType),
                    a.OpeningBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    a.CurrentBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    a.MinimumBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    Esc(a.Status),
                    Esc(a.Remarks)));
            }
            return sb.ToString();
        }
    }
}

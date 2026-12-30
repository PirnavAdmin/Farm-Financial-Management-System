using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Data;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace FarmManagementApi.Services
{
    public class BankAccountService : IBankAccountService
    {
        private readonly FarmDbContext _context;
        private readonly IHttpContextAccessor? _httpContextAccessor;
        private readonly IAuditService? _auditService;
        private readonly ExpenseDbContext? _expenseDb;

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

        public BankAccountService(
            FarmDbContext context,
            IHttpContextAccessor? httpContextAccessor = null,
            IAuditService? auditService = null,
            ExpenseDbContext? expenseDb = null)
        {
            _context = context;
            _httpContextAccessor = httpContextAccessor;
            _auditService = auditService;
            _expenseDb = expenseDb;
        }

        private async Task WriteAuditAsync(string action, string entityType, string entityId, string details)
        {
            if (_auditService == null) return;
            var user = _httpContextAccessor?.HttpContext?.User;
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(user);
            var ip = _httpContextAccessor?.HttpContext?.Connection?.RemoteIpAddress?.ToString();
            await _auditService.LogActionAsync(actorId, actorName, action, entityType, entityId, details, ip);
        }

        private async Task RecalculateChronologicalRunningBalancesAsync(string normKind, int accountId, decimal accountOpeningBalance, CancellationToken ct)
        {
            var txns = await _context.BankAccountTransactions
                .Where(t => (normKind == "Cash" ? t.CashAccountId == accountId : t.BankAccountId == accountId)
                            && t.Status != "Cancelled")
                .OrderBy(t => t.TransactionType == "Opening Balance" ? 0 : 1)
                .ThenBy(t => t.TransactionDate)
                .ThenBy(t => t.Id)
                .ToListAsync(ct);

            var hasOpeningTxn = txns.Any(t => string.Equals(t.TransactionType, "Opening Balance", StringComparison.OrdinalIgnoreCase));
            decimal running = hasOpeningTxn ? 0m : Math.Round(accountOpeningBalance, 2, MidpointRounding.AwayFromZero);
            foreach (var t in txns)
            {
                running = Math.Round(running + t.Credit - t.Debit, 2, MidpointRounding.AwayFromZero);
                if (t.RunningBalance != running)
                {
                    t.RunningBalance = running;
                    t.UpdatedAt = DateTime.UtcNow;
                }
            }
        }

        private FinanceCallerScope GetCallerScope() => FinanceScopeResolver.FromHttpContext(_httpContextAccessor);

        private IQueryable<BankAccount> ApplyBankScope(IQueryable<BankAccount> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated)
                return query;

            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tenantId = scope.TenantId;
                query = query.Where(b => b.TenantId == tenantId);
            }
            else
            {
                query = query.Where(b => b.TenantId == null);
            }

            if (scope.RequiresOwnerFilter)
            {
                var uid = scope.UserId;
                var fid = scope.FarmerId;
                if (uid.HasValue && fid.HasValue)
                {
                    var u = uid.Value;
                    var f = fid.Value;
                    query = query.Where(b => b.OwnerUserId == u || b.FarmerId == f);
                }
                else if (uid.HasValue)
                {
                    var u = uid.Value;
                    query = query.Where(b => b.OwnerUserId == u);
                }
                else if (fid.HasValue)
                {
                    var f = fid.Value;
                    query = query.Where(b => b.FarmerId == f);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }

            return query;
        }

        private IQueryable<CashAccount> ApplyCashScope(IQueryable<CashAccount> query, FinanceCallerScope scope)
        {
            if (!scope.IsAuthenticated)
                return query;

            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                var tenantId = scope.TenantId;
                query = query.Where(c => c.TenantId == tenantId);
            }
            else
            {
                query = query.Where(c => c.TenantId == null);
            }

            if (scope.RequiresOwnerFilter)
            {
                var uid = scope.UserId;
                var fid = scope.FarmerId;
                if (uid.HasValue && fid.HasValue)
                {
                    var u = uid.Value;
                    var f = fid.Value;
                    query = query.Where(c => c.OwnerUserId == u || c.FarmerId == f);
                }
                else if (uid.HasValue)
                {
                    var u = uid.Value;
                    query = query.Where(c => c.OwnerUserId == u);
                }
                else if (fid.HasValue)
                {
                    var f = fid.Value;
                    query = query.Where(c => c.FarmerId == f);
                }
                else
                {
                    query = query.Where(_ => false);
                }
            }

            return query;
        }

        private async Task<BankAccount?> LoadBankAccountForUpdateAsync(int id, CancellationToken ct)
        {
            if (_context.Database.IsRelational())
            {
                // Execute ToListAsync directly without composable LINQ operators so EF Core does NOT wrap FOR UPDATE in a subquery
                var rows = await _context.BankAccounts
                    .FromSqlInterpolated($"SELECT * FROM `bank_accounts` WHERE `Id` = {id} FOR UPDATE")
                    .ToListAsync(ct);
                return rows.FirstOrDefault();
            }

            return await _context.BankAccounts.FirstOrDefaultAsync(b => b.Id == id, ct);
        }

        private async Task<CashAccount?> LoadCashAccountForUpdateAsync(int id, CancellationToken ct)
        {
            if (_context.Database.IsRelational())
            {
                // Execute ToListAsync directly without composable LINQ operators so EF Core does NOT wrap FOR UPDATE in a subquery
                var rows = await _context.CashAccounts
                    .FromSqlInterpolated($"SELECT * FROM `cash_accounts` WHERE `Id` = {id} FOR UPDATE")
                    .ToListAsync(ct);
                return rows.FirstOrDefault();
            }

            return await _context.CashAccounts.FirstOrDefaultAsync(c => c.Id == id, ct);
        }

        private async Task<int> GetNextTransactionSequenceAsync(CancellationToken ct)
        {
            var maxId = await _context.BankAccountTransactions.MaxAsync(t => (int?)t.Id, ct) ?? 0;
            return maxId + 1;
        }

        private static bool IsCashAccount(string? bankName, string? accountType) =>
            (!string.IsNullOrWhiteSpace(bankName) && bankName.Contains("cash", StringComparison.OrdinalIgnoreCase))
            || (!string.IsNullOrWhiteSpace(accountType) && accountType.Contains("cash", StringComparison.OrdinalIgnoreCase));

        private static bool TryNormalizeKind(string? kind, out string normalized)
        {
            if (string.IsNullOrWhiteSpace(kind) || string.Equals(kind.Trim(), "Bank", StringComparison.OrdinalIgnoreCase))
            {
                normalized = "Bank";
                return true;
            }
            if (string.Equals(kind.Trim(), "Cash", StringComparison.OrdinalIgnoreCase))
            {
                normalized = "Cash";
                return true;
            }
            normalized = string.Empty;
            return false;
        }

        private static string Clamp(string? value, int maxLength)
        {
            if (string.IsNullOrEmpty(value)) return string.Empty;
            var trimmed = value.Trim();
            return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
        }

        private static string BuildDisplayName(string bankName, string accountName)
            => Clamp($"{bankName} - {accountName}", 150);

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

        private async Task<TResult> ExecuteTransactionWithRetryAsync<TResult>(
            Func<int, Task<(bool Commit, TResult Result)>> operation,
            Func<TResult> onConflictExhausted,
            CancellationToken ct,
            int maxAttempts = 5)
        {
            for (int attempt = 1; attempt <= maxAttempts; attempt++)
            {
                try
                {
                    if (!_context.Database.IsRelational() || _context.Database.CurrentTransaction != null)
                    {
                        var (_, res) = await operation(attempt);
                        return res;
                    }

                    var strategy = _context.Database.CreateExecutionStrategy();
                    return await strategy.ExecuteAsync(async () =>
                    {
                        _context.ChangeTracker.Clear();
                        await using var dbTx = await _context.Database.BeginTransactionAsync(ct);
                        try
                        {
                            var (commit, res) = await operation(attempt);
                            if (commit)
                                await dbTx.CommitAsync(ct);
                            else
                                await dbTx.RollbackAsync(ct);
                            return res;
                        }
                        catch
                        {
                            try { await dbTx.RollbackAsync(ct); } catch { /* preserve original exception */ }
                            throw;
                        }
                    });
                }
                catch (DbUpdateConcurrencyException) when (attempt < maxAttempts)
                {
                    _context.ChangeTracker.Clear();
                    await Task.Delay(attempt * 15, ct);
                }
                catch (DbUpdateException ex) when (EfTransactionHelper.IsDuplicateKeyException(ex) && attempt < maxAttempts)
                {
                    _context.ChangeTracker.Clear();
                    await Task.Delay(attempt * 15, ct);
                }
                catch (DbUpdateConcurrencyException)
                {
                    _context.ChangeTracker.Clear();
                    return onConflictExhausted();
                }
                catch (DbUpdateException ex) when (EfTransactionHelper.IsDuplicateKeyException(ex))
                {
                    _context.ChangeTracker.Clear();
                    return onConflictExhausted();
                }
            }

            return onConflictExhausted();
        }

        public async Task<List<BankAccount>> GetAllAsync(
            string? search = null,
            string? accountType = null,
            string? status = null,
            string? bankName = null,
            CancellationToken ct = default,
            int? page = null,
            int? pageSize = null)
        {
            var scope = GetCallerScope();
            var query = ApplyBankScope(_context.BankAccounts.AsNoTracking(), scope);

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

            var ordered = query.OrderBy(b => b.Id);
            if (page.HasValue || pageSize.HasValue)
            {
                var totalCount = await ordered.CountAsync(ct);
                var safePage = page.GetValueOrDefault(1) > 0 ? page.GetValueOrDefault(1) : 1;
                var safeSize = Math.Clamp(pageSize.GetValueOrDefault(50), 1, 500);
                if (_httpContextAccessor?.HttpContext?.Response != null)
                {
                    _httpContextAccessor.HttpContext.Response.Headers["X-Total-Count"] = totalCount.ToString(CultureInfo.InvariantCulture);
                    _httpContextAccessor.HttpContext.Response.Headers["X-Page"] = safePage.ToString(CultureInfo.InvariantCulture);
                    _httpContextAccessor.HttpContext.Response.Headers["X-Page-Size"] = safeSize.ToString(CultureInfo.InvariantCulture);
                }
                return await ordered.Skip((safePage - 1) * safeSize).Take(safeSize).ToListAsync(ct);
            }

            return await ordered.ToListAsync(ct);
        }

        public async Task<BankAccount?> GetByIdAsync(int id, CancellationToken ct = default)
        {
            var scope = GetCallerScope();
            return await ApplyBankScope(_context.BankAccounts.AsNoTracking(), scope)
                .FirstOrDefaultAsync(b => b.Id == id, ct);
        }

        public async Task<(BankAccount? Data, int StatusCode, string? Error)> CreateAsync(BankAccountUpsertDto dto, CancellationToken ct = default)
        {
            var err = ValidateAccountDto(dto);
            if (err != null) return (null, StatusCodes.Status400BadRequest, err);

            var scope = GetCallerScope();
            var accNo = dto.AccountNumber.Trim();

            var accType = string.IsNullOrWhiteSpace(dto.AccountType) ? "Current" : dto.AccountType.Trim();
            var isCash = IsCashAccount(dto.BankName, accType);
            var ifsc = (dto.Ifsc ?? string.Empty).Trim().ToUpperInvariant();
            if (isCash && string.IsNullOrWhiteSpace(ifsc))
                ifsc = "CASH0000001";

            var opening = Math.Round(dto.OpeningBalance ?? 0m, 2, MidpointRounding.AwayFromZero);
            // Respect explicit CurrentBalance = 0 when provided
            var initialCurrent = dto.CurrentBalance.HasValue
                ? Math.Round(dto.CurrentBalance.Value, 2, MidpointRounding.AwayFromZero)
                : opening;

            return await ExecuteTransactionWithRetryAsync<(BankAccount? Data, int StatusCode, string? Error)>(
                async _ =>
                {
                    var dupQuery = _context.BankAccounts.AsNoTracking()
                        .Where(b => b.AccountNumber.ToLower() == accNo.ToLower());
                    if (scope.IsAuthenticated)
                    {
                        dupQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                            ? dupQuery.Where(b => b.TenantId == scope.TenantId)
                            : dupQuery.Where(b => b.TenantId == null);
                    }
                    var dup = await dupQuery.AnyAsync(ct);
                    if (dup)
                        return (false, (null, StatusCodes.Status409Conflict, $"A bank account with account number '{accNo}' already exists."));

                    var resolvedFarmerId = scope.RequiresOwnerFilter ? scope.FarmerId : (dto.FarmerId ?? scope.FarmerId);
                    var account = new BankAccount
                    {
                        FarmerId = resolvedFarmerId,
                        OwnerUserId = scope.UserId,
                        TenantId = scope.TenantId,
                        AccountHolderName = Clamp(dto.AccountHolderName, 150),
                        BankName = Clamp(dto.BankName, 150),
                        AccountName = Clamp(dto.AccountName, 150),
                        AccountNumber = Clamp(accNo, 100),
                        Ifsc = Clamp(ifsc, 50),
                        Branch = string.IsNullOrWhiteSpace(dto.Branch) ? (isCash ? "Main Office" : "Main Branch") : Clamp(dto.Branch, 150),
                        BranchAddress = Clamp(dto.BranchAddress, 300),
                        AccountType = Clamp(accType, 60),
                        OpeningBalance = opening,
                        OpeningBalanceDate = dto.OpeningBalanceDate ?? DateTime.UtcNow.Date,
                        CurrentBalance = initialCurrent,
                        MinimumBalance = Math.Round(dto.MinimumBalance ?? 0m, 2, MidpointRounding.AwayFromZero),
                        Status = string.IsNullOrWhiteSpace(dto.Status) ? "Active" : Clamp(dto.Status, 30),
                        Remarks = Clamp(dto.Remarks, 500),
                        RowVersion = 1,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.BankAccounts.Add(account);
                    await _context.SaveChangesAsync(ct);

                    if (opening > 0m)
                    {
                        var dispName = BuildDisplayName(account.BankName, account.AccountName);
                        _context.BankAccountTransactions.Add(new BankAccountTransaction
                        {
                            TransactionNo = $"BNK-{DateTime.UtcNow:yyyyMMdd}-{account.Id:D3}-001-{Guid.NewGuid().ToString("N")[..4].ToUpperInvariant()}",
                            AccountKind = "Bank",
                            BankAccountId = account.Id,
                            AccountName = dispName,
                            AccountNumber = account.AccountNumber,
                            TransactionDate = account.OpeningBalanceDate ?? DateTime.UtcNow,
                            TransactionType = "Opening Balance",
                            Category = "Bank Account",
                            Mode = "Opening",
                            Description = Clamp($"Opening balance for {dispName}", 300),
                            Credit = opening,
                            Debit = 0m,
                            RunningBalance = opening,
                            Status = "Completed",
                            Reconciled = true,
                            ReconciledDate = DateTime.UtcNow,
                            CreatedAt = DateTime.UtcNow
                        });
                    }

                    var initialDelta = Math.Round(initialCurrent - opening, 2, MidpointRounding.AwayFromZero);
                    if (initialDelta != 0m)
                    {
                        var dispName = BuildDisplayName(account.BankName, account.AccountName);
                        _context.BankAccountTransactions.Add(new BankAccountTransaction
                        {
                            TransactionNo = $"BNK-{DateTime.UtcNow:yyyyMMdd}-{account.Id:D3}-ADJ-{Guid.NewGuid().ToString("N")[..4].ToUpperInvariant()}",
                            AccountKind = "Bank",
                            BankAccountId = account.Id,
                            AccountName = dispName,
                            AccountNumber = account.AccountNumber,
                            TransactionDate = account.OpeningBalanceDate ?? DateTime.UtcNow,
                            TransactionType = "Initial Balance Adjustment",
                            Category = "Bank Account",
                            Mode = "Opening",
                            Description = Clamp($"Initial balance alignment for {dispName}", 300),
                            Credit = initialDelta > 0m ? initialDelta : 0m,
                            Debit = initialDelta < 0m ? Math.Abs(initialDelta) : 0m,
                            RunningBalance = initialCurrent,
                            Status = "Completed",
                            Reconciled = true,
                            ReconciledDate = DateTime.UtcNow,
                            CreatedAt = DateTime.UtcNow
                        });
                    }

                    if (opening > 0m || initialDelta != 0m)
                    {
                        await _context.SaveChangesAsync(ct);
                    }

                    return (true, (account, StatusCodes.Status201Created, (string?)null));
                },
                () => (null, StatusCodes.Status409Conflict, $"A bank account with account number '{accNo}' already exists."),
                ct,
                maxAttempts: 2);
        }

        public async Task<(BankAccount? Data, int StatusCode, string? Error)> UpdateAsync(int id, BankAccountUpsertDto dto, CancellationToken ct = default)
        {
            if (dto.Id.HasValue && dto.Id.Value > 0 && dto.Id.Value != id)
                return (null, StatusCodes.Status400BadRequest, "Route ID does not match payload ID.");

            var err = ValidateAccountDto(dto);
            if (err != null) return (null, StatusCodes.Status400BadRequest, err);

            var scope = GetCallerScope();

            return await ExecuteTransactionWithRetryAsync<(BankAccount? Data, int StatusCode, string? Error)>(
                async _ =>
                {
                    var existing = await LoadBankAccountForUpdateAsync(id, ct);
                    if (existing == null || !scope.CanAccessRecord(existing.OwnerUserId, existing.FarmerId, existing.TenantId, forWrite: true))
                        return (false, (null, StatusCodes.Status404NotFound, $"Bank account with ID {id} was not found."));

                    var accNo = dto.AccountNumber.Trim();
                    var dupQuery = _context.BankAccounts.AsNoTracking()
                        .Where(b => b.Id != id && b.AccountNumber.ToLower() == accNo.ToLower());
                    if (scope.IsAuthenticated)
                    {
                        dupQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                            ? dupQuery.Where(b => b.TenantId == scope.TenantId)
                            : dupQuery.Where(b => b.TenantId == null);
                    }
                    var dup = await dupQuery.AnyAsync(ct);
                    if (dup)
                        return (false, (null, StatusCodes.Status409Conflict, $"Another bank account with account number '{accNo}' already exists."));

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
                        return (false, (null, StatusCodes.Status400BadRequest, "Updating opening balance to this value would result in a negative current balance."));

                    if (!scope.RequiresOwnerFilter && dto.FarmerId.HasValue)
                        existing.FarmerId = dto.FarmerId;
                    if (dto.AccountHolderName != null) existing.AccountHolderName = Clamp(dto.AccountHolderName, 150);
                    existing.BankName = Clamp(dto.BankName, 150);
                    existing.AccountName = Clamp(dto.AccountName, 150);
                    existing.AccountNumber = Clamp(accNo, 100);
                    existing.Ifsc = Clamp(ifsc, 50);
                    existing.Branch = string.IsNullOrWhiteSpace(dto.Branch) ? existing.Branch : Clamp(dto.Branch, 150);
                    if (dto.BranchAddress != null) existing.BranchAddress = Clamp(dto.BranchAddress, 300);
                    existing.AccountType = Clamp(accType, 60);
                    existing.OpeningBalance = newOpening;
                    existing.OpeningBalanceDate = dto.OpeningBalanceDate ?? existing.OpeningBalanceDate;
                    existing.CurrentBalance = adjustedBalance;
                    if (dto.MinimumBalance.HasValue)
                        existing.MinimumBalance = Math.Round(dto.MinimumBalance.Value, 2, MidpointRounding.AwayFromZero);
                    existing.Status = string.IsNullOrWhiteSpace(dto.Status) ? existing.Status : Clamp(dto.Status, 30);
                    if (dto.Remarks != null) existing.Remarks = Clamp(dto.Remarks, 500);
                    existing.RowVersion++;
                    existing.UpdatedAt = DateTime.UtcNow;

                    // Keep the "Opening Balance" ledger transaction and subsequent running balances synchronized
                    var openingTxn = await _context.BankAccountTransactions
                        .FirstOrDefaultAsync(t => t.BankAccountId == existing.Id && t.TransactionType == "Opening Balance", ct);

                    var displayName = BuildDisplayName(existing.BankName, existing.AccountName);
                    if (openingDelta != 0m)
                    {
                        if (newOpening > 0m)
                        {
                            if (openingTxn != null)
                            {
                                openingTxn.AccountKind = "Bank";
                                openingTxn.AccountName = displayName;
                                openingTxn.AccountNumber = existing.AccountNumber;
                                openingTxn.TransactionDate = existing.OpeningBalanceDate ?? openingTxn.TransactionDate;
                                openingTxn.Description = Clamp($"Opening balance for {displayName}", 300);
                                openingTxn.Credit = newOpening;
                                openingTxn.Debit = 0m;
                                openingTxn.RunningBalance = newOpening;
                                openingTxn.UpdatedAt = DateTime.UtcNow;
                            }
                            else
                            {
                                _context.BankAccountTransactions.Add(new BankAccountTransaction
                                {
                                    TransactionNo = $"BNK-{DateTime.UtcNow:yyyyMMdd}-{existing.Id:D3}-OPN-{Guid.NewGuid().ToString("N")[..4].ToUpperInvariant()}",
                                    AccountKind = "Bank",
                                    BankAccountId = existing.Id,
                                    AccountName = displayName,
                                    AccountNumber = existing.AccountNumber,
                                    TransactionDate = existing.OpeningBalanceDate ?? DateTime.UtcNow,
                                    TransactionType = "Opening Balance",
                                    Category = "Bank Account",
                                    Mode = "Opening",
                                    Description = Clamp($"Opening balance for {displayName}", 300),
                                    Credit = newOpening,
                                    Debit = 0m,
                                    RunningBalance = newOpening,
                                    Status = "Completed",
                                    Reconciled = true,
                                    ReconciledDate = DateTime.UtcNow,
                                    CreatedAt = DateTime.UtcNow
                                });
                            }
                        }
                        else if (openingTxn != null)
                        {
                            _context.BankAccountTransactions.Remove(openingTxn);
                        }

                        var subsequentTxns = await _context.BankAccountTransactions
                            .Where(t => t.BankAccountId == existing.Id && t.TransactionType != "Opening Balance" && t.Status != "Cancelled")
                            .ToListAsync(ct);
                        foreach (var stx in subsequentTxns)
                        {
                            stx.RunningBalance = Math.Round(stx.RunningBalance + openingDelta, 2, MidpointRounding.AwayFromZero);
                            stx.UpdatedAt = DateTime.UtcNow;
                        }
                    }
                    else if (openingTxn != null)
                    {
                        openingTxn.AccountKind = "Bank";
                        openingTxn.AccountName = displayName;
                        openingTxn.AccountNumber = existing.AccountNumber;
                        openingTxn.TransactionDate = existing.OpeningBalanceDate ?? openingTxn.TransactionDate;
                        openingTxn.Description = Clamp($"Opening balance for {displayName}", 300);
                        openingTxn.UpdatedAt = DateTime.UtcNow;
                    }

                    await _context.SaveChangesAsync(ct);
                    return (true, (existing, StatusCodes.Status200OK, (string?)null));
                },
                () => (null, StatusCodes.Status409Conflict, "Bank account was modified concurrently. Please retry."),
                ct);
        }

        public async Task<(bool Success, int StatusCode, string? Error)> DeleteAsync(int id, CancellationToken ct = default)
        {
            var scope = GetCallerScope();
            string? deletedNameForAudit = null;

            var deleteResult = await ExecuteTransactionWithRetryAsync<(bool Success, int StatusCode, string? Error)>(
                async _ =>
                {
                    var existing = await LoadBankAccountForUpdateAsync(id, ct);
                    if (existing == null || !scope.CanAccessRecord(existing.OwnerUserId, existing.FarmerId, existing.TenantId, forWrite: true))
                        return (false, (false, StatusCodes.Status404NotFound, $"Bank account with ID {id} was not found."));

                    var hasActivityTxns = await _context.BankAccountTransactions.AsNoTracking()
                        .AnyAsync(t => t.BankAccountId == id && t.TransactionType != "Opening Balance", ct);
                    if (hasActivityTxns)
                        return (false, (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it has linked bank transactions. Set its status to Inactive or Closed instead."));

                    var hasRecons = await _context.BankReconciliations.AsNoTracking()
                        .AnyAsync(r => r.BankAccountId == id, ct);
                    if (hasRecons)
                        return (false, (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it has saved reconciliation history."));

                    var accNameLower = existing.AccountName.Trim().ToLowerInvariant();
                    var hasPayments = await _context.FinancePayments.AsNoTracking()
                        .AnyAsync(p => !p.IsDeleted && (p.BankAccountId == id || p.BankAccount.ToLower() == accNameLower), ct);
                    if (hasPayments)
                        return (false, (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it is linked to payment records."));

                    var hasReceipts = await _context.FinanceReceipts.AsNoTracking()
                        .AnyAsync(r => !r.IsDeleted && (r.BankAccountId == id || r.BankAccount.ToLower() == accNameLower), ct);
                    if (hasReceipts)
                        return (false, (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it is linked to receipt records."));

                    var hasIncomes = await _context.IncomeTransactions.AsNoTracking()
                        .AnyAsync(i => !i.IsDeleted && i.BankAccountId == id, ct);
                    if (hasIncomes)
                        return (false, (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it is linked to income records."));

                    if (_expenseDb != null)
                    {
                        var hasExpenses = await _expenseDb.ExpenseTransactions.AsNoTracking()
                            .AnyAsync(e => !e.IsDeleted && e.BankAccountId == id, ct);
                        if (hasExpenses)
                            return (false, (false, StatusCodes.Status409Conflict, "Cannot delete bank account because it is linked to expense records."));
                    }

                    var openingTxns = await _context.BankAccountTransactions
                        .Where(t => t.BankAccountId == id && t.TransactionType == "Opening Balance")
                        .ToListAsync(ct);
                    if (openingTxns.Count > 0)
                        _context.BankAccountTransactions.RemoveRange(openingTxns);

                    var deletedName = existing.AccountName;
                    _context.BankAccounts.Remove(existing);
                    await _context.SaveChangesAsync(ct);
                    deletedNameForAudit = deletedName;
                    return (true, (true, StatusCodes.Status204NoContent, (string?)null));
                },
                () => (false, StatusCodes.Status409Conflict, "Bank account was modified concurrently. Please retry."),
                ct);

            if (deleteResult.Success && deletedNameForAudit != null)
            {
                await WriteAuditAsync("DELETE", "BankAccount", id.ToString(), $"Deleted bank account {deletedNameForAudit}");
            }

            return deleteResult;
        }

        public async Task<List<PaymentMode>> GetPaymentModesAsync(CancellationToken ct = default, bool activeOnly = true)
        {
            var query = _context.PaymentModes.AsNoTracking().AsQueryable();
            if (activeOnly)
                query = query.Where(m => m.IsActive);

            return await query.OrderBy(m => m.Id).ToListAsync(ct);
        }

        public async Task<(PaymentMode? Data, int StatusCode, string? Error)> CreatePaymentModeAsync(PaymentModeUpsertDto dto, CancellationToken ct = default)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.Name))
                return (null, StatusCodes.Status400BadRequest, "Payment mode name is required.");

            var name = Clamp(dto.Name, 80);
            var code = string.IsNullOrWhiteSpace(dto.Code)
                ? Clamp(name.ToUpperInvariant().Replace(" ", "_"), 50)
                : Clamp(dto.Code, 50).ToUpperInvariant();

            var exists = await _context.PaymentModes.AsNoTracking()
                .AnyAsync(m => m.Name.ToLower() == name.ToLower() || m.Code.ToLower() == code.ToLower(), ct);
            if (exists)
                return (null, StatusCodes.Status409Conflict, $"Payment mode '{name}' or code '{code}' already exists.");

            var mode = new PaymentMode
            {
                Code = code,
                Name = name,
                Description = string.IsNullOrWhiteSpace(dto.Description) ? null : Clamp(dto.Description, 250),
                IsBankLinked = dto.IsBankLinked,
                IsActive = dto.IsActive,
                CreatedAt = DateTime.UtcNow
            };

            _context.PaymentModes.Add(mode);
            await _context.SaveChangesAsync(ct);
            await WriteAuditAsync("CREATE", "PaymentMode", mode.Id.ToString(), $"Created payment mode {mode.Code} ({mode.Name})");
            return (mode, StatusCodes.Status201Created, null);
        }

        public async Task<(PaymentMode? Data, int StatusCode, string? Error)> UpdatePaymentModeAsync(int id, PaymentModeUpsertDto dto, CancellationToken ct = default)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.Name))
                return (null, StatusCodes.Status400BadRequest, "Payment mode name is required.");

            var existing = await _context.PaymentModes.FirstOrDefaultAsync(m => m.Id == id, ct);
            if (existing == null)
                return (null, StatusCodes.Status404NotFound, $"Payment mode with ID {id} was not found.");

            var name = Clamp(dto.Name, 80);
            var code = string.IsNullOrWhiteSpace(dto.Code) ? existing.Code : Clamp(dto.Code, 50).ToUpperInvariant();
            var dup = await _context.PaymentModes.AsNoTracking()
                .AnyAsync(m => m.Id != id && (m.Name.ToLower() == name.ToLower() || m.Code.ToLower() == code.ToLower()), ct);
            if (dup)
                return (null, StatusCodes.Status409Conflict, $"Payment mode '{name}' or code '{code}' already exists.");

            existing.Code = code;
            existing.Name = name;
            existing.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : Clamp(dto.Description, 250);
            existing.IsBankLinked = dto.IsBankLinked;
            existing.IsActive = dto.IsActive;

            await _context.SaveChangesAsync(ct);
            await WriteAuditAsync("UPDATE", "PaymentMode", existing.Id.ToString(), $"Updated payment mode {existing.Code} ({existing.Name}), Active={existing.IsActive}");
            return (existing, StatusCodes.Status200OK, null);
        }

        public async Task<(bool Success, int StatusCode, string? Error)> DeletePaymentModeAsync(int id, CancellationToken ct = default)
        {
            var existing = await _context.PaymentModes.FirstOrDefaultAsync(m => m.Id == id, ct);
            if (existing == null)
                return (false, StatusCodes.Status404NotFound, $"Payment mode with ID {id} was not found.");

            var modeLower = existing.Name.Trim().ToLowerInvariant();
            var inUse = await _context.FinancePayments.AsNoTracking().AnyAsync(p => !p.IsDeleted && p.PaymentMode.ToLower() == modeLower, ct)
                || await _context.FinanceReceipts.AsNoTracking().AnyAsync(r => !r.IsDeleted && r.PaymentMode.ToLower() == modeLower, ct);
            if (inUse)
                return (false, StatusCodes.Status409Conflict, $"Cannot delete payment mode '{existing.Name}' because it is referenced by payment/receipt records. Deactivate it instead.");

            var deletedName = existing.Name;
            _context.PaymentModes.Remove(existing);
            await _context.SaveChangesAsync(ct);
            await WriteAuditAsync("DELETE", "PaymentMode", id.ToString(), $"Deleted payment mode {deletedName}");
            return (true, StatusCodes.Status204NoContent, null);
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
            CancellationToken ct = default,
            int? page = null,
            int? pageSize = null)
        {
            var scope = GetCallerScope();
            var query = _context.BankAccountTransactions.AsNoTracking().AsQueryable();

            if (scope.IsAuthenticated)
            {
                var allowedBankIds = await ApplyBankScope(_context.BankAccounts.AsNoTracking(), scope)
                    .Select(b => b.Id)
                    .ToListAsync(ct);

                var allowedCashIds = await ApplyCashScope(_context.CashAccounts.AsNoTracking(), scope)
                    .Select(c => c.Id)
                    .ToListAsync(ct);

                query = query.Where(t =>
                    (t.BankAccountId.HasValue && allowedBankIds.Contains(t.BankAccountId.Value)) ||
                    (t.CashAccountId.HasValue && allowedCashIds.Contains(t.CashAccountId.Value)));
            }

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

            var ordered = query
                .OrderByDescending(t => t.TransactionDate)
                .ThenByDescending(t => t.Id);

            if (page.HasValue || pageSize.HasValue)
            {
                var totalCount = await ordered.CountAsync(ct);
                var safePage = page.GetValueOrDefault(1) > 0 ? page.GetValueOrDefault(1) : 1;
                var safeSize = Math.Clamp(pageSize.GetValueOrDefault(50), 1, 500);
                if (_httpContextAccessor?.HttpContext?.Response != null)
                {
                    _httpContextAccessor.HttpContext.Response.Headers["X-Total-Count"] = totalCount.ToString(CultureInfo.InvariantCulture);
                    _httpContextAccessor.HttpContext.Response.Headers["X-Page"] = safePage.ToString(CultureInfo.InvariantCulture);
                    _httpContextAccessor.HttpContext.Response.Headers["X-Page-Size"] = safeSize.ToString(CultureInfo.InvariantCulture);
                }
                return await ordered.Skip((safePage - 1) * safeSize).Take(safeSize).ToListAsync(ct);
            }

            return await ordered.ToListAsync(ct);
        }

        public async Task<string> ExportTransactionsCsvAsync(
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
            var rows = await GetTransactionsAsync(bankAccountId, cashAccountId, accountKind, accountNumber, type, direction, fromDate, toDate, reconciled, search, ct);
            var sb = new StringBuilder();
            sb.AppendLine("TransactionNo,Date,AccountKind,AccountName,AccountNumber,TransactionType,Category,Mode,Description,ReferenceNo,LinkedRef,Credit,Debit,RunningBalance,Reconciled,Status,Remarks");
            foreach (var t in rows)
            {
                sb.AppendLine(string.Join(",",
                    FinanceCsvHelper.Escape(t.TransactionNo),
                    FinanceCsvHelper.Escape(t.TransactionDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
                    FinanceCsvHelper.Escape(t.AccountKind),
                    FinanceCsvHelper.Escape(t.AccountName),
                    FinanceCsvHelper.Escape(t.AccountNumber),
                    FinanceCsvHelper.Escape(t.TransactionType),
                    FinanceCsvHelper.Escape(t.Category),
                    FinanceCsvHelper.Escape(t.Mode),
                    FinanceCsvHelper.Escape(t.Description),
                    FinanceCsvHelper.Escape(t.ReferenceNo),
                    FinanceCsvHelper.Escape(t.LinkedRef),
                    t.Credit.ToString("0.00", CultureInfo.InvariantCulture),
                    t.Debit.ToString("0.00", CultureInfo.InvariantCulture),
                    t.RunningBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    t.Reconciled ? "Yes" : "No",
                    FinanceCsvHelper.Escape(t.Status),
                    FinanceCsvHelper.Escape(t.Remarks)));
            }
            return sb.ToString();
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
            var scope = GetCallerScope();
            var exists = await ApplyBankScope(_context.BankAccounts.AsNoTracking(), scope)
                .AnyAsync(b => b.Id == accountId, ct);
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
            var amount = Math.Round(dto.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return (null, 0m, StatusCodes.Status400BadRequest, "Transaction amount must be greater than zero.");

            if (!TryNormalizeKind(kind, out var normKind))
                return (null, 0m, StatusCodes.Status400BadRequest, $"Invalid account kind '{kind}'. Allowed values: Bank, Cash.");

            var requestedTxType = (dto.TransactionType ?? dto.Type)?.Trim();
            if (!string.IsNullOrWhiteSpace(requestedTxType) &&
                requestedTxType.Equals("Opening Balance", StringComparison.OrdinalIgnoreCase))
            {
                return (null, 0m, StatusCodes.Status400BadRequest, "TransactionType 'Opening Balance' is system-managed and cannot be recorded manually.");
            }

            var scope = GetCallerScope();
            string? auditDetail = null;

            var movementResult = await ExecuteTransactionWithRetryAsync<(BankAccountTransaction? Tx, decimal Balance, int StatusCode, string? Error)>(
                async _ =>
                {
                    string accName;
                    string accNum;
                    decimal currentBalance;
                    decimal openingBalance;
                    string accStatus;
                    BankAccount? bank = null;
                    CashAccount? cash = null;

                    if (normKind == "Cash")
                    {
                        cash = await LoadCashAccountForUpdateAsync(accountId, ct);
                        if (cash == null || !scope.CanAccessRecord(cash.OwnerUserId, cash.FarmerId, cash.TenantId, forWrite: true))
                            return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status404NotFound, $"Cash account ID {accountId} was not found."));
                        accName = Clamp(cash.AccountName, 150);
                        accNum = cash.AccountCode;
                        currentBalance = cash.CurrentBalance;
                        openingBalance = cash.OpeningBalance;
                        accStatus = cash.Status;
                    }
                    else
                    {
                        bank = await LoadBankAccountForUpdateAsync(accountId, ct);
                        if (bank == null || !scope.CanAccessRecord(bank.OwnerUserId, bank.FarmerId, bank.TenantId, forWrite: true))
                            return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status404NotFound, $"Bank account ID {accountId} was not found."));
                        accName = BuildDisplayName(bank.BankName, bank.AccountName);
                        accNum = bank.AccountNumber;
                        currentBalance = bank.CurrentBalance;
                        openingBalance = bank.OpeningBalance;
                        accStatus = bank.Status;
                    }

                    if (!string.Equals(accStatus, "Active", StringComparison.OrdinalIgnoreCase))
                        return (false, ((BankAccountTransaction?)null, currentBalance, StatusCodes.Status400BadRequest, $"Cannot record transaction on {accStatus} account '{accName}'."));

                    var idemKey = string.IsNullOrWhiteSpace(dto.IdempotencyKey) ? null : Clamp(dto.IdempotencyKey, 120);
                    if (idemKey != null)
                    {
                        var dupIdem = await _context.BankAccountTransactions.AsNoTracking()
                            .FirstOrDefaultAsync(t => t.IdempotencyKey == idemKey, ct);
                        if (dupIdem != null)
                            return (false, ((BankAccountTransaction?)null, currentBalance, StatusCodes.Status409Conflict, $"Duplicate transaction detected (IdempotencyKey: {idemKey})."));
                    }

                    var refNo = string.IsNullOrWhiteSpace(dto.ReferenceNo) ? null : Clamp(dto.ReferenceNo, 100);
                    if (refNo != null)
                    {
                        var refLower = refNo.ToLowerInvariant();
                        var dupRef = await _context.BankAccountTransactions.AsNoTracking()
                            .AnyAsync(t =>
                                (normKind == "Cash" ? t.CashAccountId == accountId : t.BankAccountId == accountId) &&
                                t.ReferenceNo != null && t.ReferenceNo.ToLower() == refLower, ct);
                        if (dupRef)
                            return (false, ((BankAccountTransaction?)null, currentBalance, StatusCodes.Status409Conflict, $"Duplicate transaction reference '{refNo}' already recorded for this account."));
                    }

                    if (isWithdrawal && currentBalance < amount)
                        return (false, ((BankAccountTransaction?)null, currentBalance, StatusCodes.Status400BadRequest, $"Insufficient balance in '{accName}' (available ₹{currentBalance:N2})."));

                    var newBalance = Math.Round(currentBalance + (isWithdrawal ? -amount : amount), 2, MidpointRounding.AwayFromZero);
                    if (bank != null)
                    {
                        bank.CurrentBalance = newBalance;
                        bank.RowVersion++;
                        bank.UpdatedAt = DateTime.UtcNow;
                    }
                    else if (cash != null)
                    {
                        cash.CurrentBalance = newBalance;
                        cash.RowVersion++;
                        cash.UpdatedAt = DateTime.UtcNow;
                    }

                    var nextSeq = await GetNextTransactionSequenceAsync(ct);
                    var txDate = dto.TransactionDate ?? dto.Date ?? DateTime.UtcNow;
                    var txNo = $"{(normKind == "Cash" ? "CSH" : "BNK")}-{txDate:yyyyMMdd}-{nextSeq:D4}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";

                    var tx = new BankAccountTransaction
                    {
                        TransactionNo = txNo,
                        AccountKind = normKind,
                        BankAccountId = normKind == "Bank" ? accountId : null,
                        CashAccountId = normKind == "Cash" ? accountId : null,
                        AccountName = accName,
                        AccountNumber = accNum,
                        TransactionDate = txDate,
                        TransactionType = string.IsNullOrWhiteSpace(requestedTxType)
                            ? (isWithdrawal ? "Direct Withdrawal" : "Direct Deposit")
                            : Clamp(requestedTxType, 60),
                        Category = string.IsNullOrWhiteSpace(dto.Category) ? (isWithdrawal ? "Withdrawal" : "Deposit") : Clamp(dto.Category, 100),
                        Mode = Clamp(dto.Mode, 60),
                        Description = string.IsNullOrWhiteSpace(dto.Description)
                            ? Clamp($"{(isWithdrawal ? "Withdrawal from" : "Deposit to")} {accName}", 300)
                            : Clamp(dto.Description, 300),
                        ReferenceNo = refNo ?? txNo,
                        LinkedRef = string.IsNullOrWhiteSpace(dto.LinkedRef) ? null : Clamp(dto.LinkedRef, 100),
                        Credit = isWithdrawal ? 0m : amount,
                        Debit = isWithdrawal ? amount : 0m,
                        RunningBalance = newBalance,
                        Status = "Completed",
                        Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : Clamp(dto.Remarks, 500),
                        IdempotencyKey = idemKey,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.BankAccountTransactions.Add(tx);
                    await _context.SaveChangesAsync(ct);

                    // If this transaction is backdated prior to any existing entry, recalculate chronological running balances
                    var hasLater = await _context.BankAccountTransactions.AsNoTracking()
                        .AnyAsync(t => (normKind == "Cash" ? t.CashAccountId == accountId : t.BankAccountId == accountId)
                                       && t.Id != tx.Id
                                       && t.Status != "Cancelled"
                                       && t.TransactionDate > txDate, ct);
                    if (hasLater)
                    {
                        await RecalculateChronologicalRunningBalancesAsync(normKind, accountId, openingBalance, ct);
                        await _context.SaveChangesAsync(ct);
                    }

                    auditDetail = $"{tx.TransactionType} ₹{amount:N2} ({tx.TransactionNo}), new balance ₹{newBalance:N2}";
                    return (true, (tx, newBalance, StatusCodes.Status201Created, (string?)null));
                },
                () => (null, 0m, StatusCodes.Status409Conflict, "Concurrent balance update conflict occurred. Please retry."),
                ct);

            if (movementResult.Error == null && auditDetail != null)
            {
                await WriteAuditAsync(isWithdrawal ? "WITHDRAWAL" : "DEPOSIT", $"{normKind}Account", accountId.ToString(), auditDetail);
            }

            return movementResult;
        }

        public async Task<(BankAccountTransaction? ReversalTx, decimal Balance, int StatusCode, string? Error)> ReverseTransactionAsync(
            int txId,
            string? reason = null,
            CancellationToken ct = default)
        {
            var scope = GetCallerScope();
            string? auditEntityType = null;
            string? auditDetail = null;

            var reverseResult = await ExecuteTransactionWithRetryAsync<(BankAccountTransaction?, decimal, int, string?)>(
                async _ =>
                {
                    var tx = await _context.BankAccountTransactions.FirstOrDefaultAsync(t => t.Id == txId, ct);
                    if (tx == null)
                        return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status404NotFound, $"Transaction ID {txId} was not found."));

                    if (string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                        return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status400BadRequest, "Transaction is already cancelled/reversed."));

                    if (string.Equals(tx.TransactionType, "Opening Balance", StringComparison.OrdinalIgnoreCase))
                        return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status400BadRequest, "Opening Balance entry cannot be reversed directly. Update Opening Balance on the account instead."));

                    if (string.Equals(tx.TransactionType, "Transfer Out", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(tx.TransactionType, "Transfer In", StringComparison.OrdinalIgnoreCase))
                        return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status400BadRequest, "Internal transfer entries cannot be reversed individually to preserve double-entry balance integrity. Record a counter-transfer instead."));

                    if (tx.Reconciled)
                        return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status400BadRequest, "Cannot reverse a reconciled transaction. Unreconcile it first."));

                    if (!tx.CashAccountId.HasValue && !tx.BankAccountId.HasValue)
                        return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status400BadRequest, "Transaction is not linked to a valid bank or cash account."));

                    bool isCash = tx.CashAccountId.HasValue;
                    var normKind = isCash ? "Cash" : "Bank";
                    var accountId = isCash ? tx.CashAccountId!.Value : tx.BankAccountId!.Value;

                    BankAccount? bank = null;
                    CashAccount? cash = null;
                    decimal currentBalance;
                    decimal openingBalance;

                    if (isCash)
                    {
                        cash = await LoadCashAccountForUpdateAsync(accountId, ct);
                        if (cash == null || !scope.CanAccessRecord(cash.OwnerUserId, cash.FarmerId, cash.TenantId, forWrite: true))
                            return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status404NotFound, "Linked cash account was not found."));
                        currentBalance = cash.CurrentBalance;
                        openingBalance = cash.OpeningBalance;
                    }
                    else
                    {
                        bank = await LoadBankAccountForUpdateAsync(accountId, ct);
                        if (bank == null || !scope.CanAccessRecord(bank.OwnerUserId, bank.FarmerId, bank.TenantId, forWrite: true))
                            return (false, ((BankAccountTransaction?)null, 0m, StatusCodes.Status404NotFound, "Linked bank account was not found."));
                        currentBalance = bank.CurrentBalance;
                        openingBalance = bank.OpeningBalance;
                    }

                    // Reversing a Credit subtracts money; reversing a Debit adds money back
                    var netDelta = Math.Round(tx.Debit - tx.Credit, 2, MidpointRounding.AwayFromZero);
                    var newBalance = Math.Round(currentBalance + netDelta, 2, MidpointRounding.AwayFromZero);
                    if (newBalance < 0m)
                        return (false, ((BankAccountTransaction?)null, currentBalance, StatusCodes.Status400BadRequest,
                            $"Reversing this credit would result in a negative balance (available ₹{currentBalance:N2})."));

                    tx.Status = "Cancelled";
                    tx.Remarks = string.IsNullOrWhiteSpace(reason)
                        ? Clamp($"{tx.Remarks} [Reversed]".Trim(), 500)
                        : Clamp($"{tx.Remarks} [Reversed: {reason.Trim()}]".Trim(), 500);
                    tx.UpdatedAt = DateTime.UtcNow;

                    if (bank != null)
                    {
                        bank.CurrentBalance = newBalance;
                        bank.RowVersion++;
                        bank.UpdatedAt = DateTime.UtcNow;
                    }
                    else if (cash != null)
                    {
                        cash.CurrentBalance = newBalance;
                        cash.RowVersion++;
                        cash.UpdatedAt = DateTime.UtcNow;
                    }

                    await _context.SaveChangesAsync(ct);
                    await RecalculateChronologicalRunningBalancesAsync(normKind, accountId, openingBalance, ct);
                    await _context.SaveChangesAsync(ct);

                    auditEntityType = $"{normKind}AccountTransaction";
                    auditDetail = $"Reversed transaction {tx.TransactionNo} (Credit={tx.Credit:N2}, Debit={tx.Debit:N2}); Reason={reason ?? "Manual reversal"}";
                    return (true, (tx, newBalance, StatusCodes.Status200OK, (string?)null));
                },
                () => (null, 0m, StatusCodes.Status409Conflict, "Concurrent reversal conflict occurred. Please retry."),
                ct);

            if (reverseResult.Item4 == null && auditEntityType != null && auditDetail != null)
            {
                await WriteAuditAsync("REVERSE", auditEntityType, txId.ToString(), auditDetail);
            }

            return reverseResult;
        }

        public async Task<(string TransferRef, decimal FromBalance, decimal ToBalance, BankAccountTransaction? DebitTx, BankAccountTransaction? CreditTx, int StatusCode, string? Error)> RecordTransferAsync(
            CreateBankTransferDto dto,
            CancellationToken ct = default)
        {
            var amount = Math.Round(dto.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return (string.Empty, 0m, 0m, null, null, StatusCodes.Status400BadRequest, "Transfer amount must be greater than zero.");

            if (!TryNormalizeKind(dto.FromKind, out var fromKind))
                return (string.Empty, 0m, 0m, null, null, StatusCodes.Status400BadRequest, $"Invalid source account kind '{dto.FromKind}'. Allowed values: Bank, Cash.");

            if (!TryNormalizeKind(dto.ToKind, out var toKind))
                return (string.Empty, 0m, 0m, null, null, StatusCodes.Status400BadRequest, $"Invalid destination account kind '{dto.ToKind}'. Allowed values: Bank, Cash.");

            if (fromKind == toKind && dto.FromAccountId == dto.ToAccountId)
                return (string.Empty, 0m, 0m, null, null, StatusCodes.Status400BadRequest, "Source and destination accounts must be different.");

            var scope = GetCallerScope();

            return await ExecuteTransactionWithRetryAsync<(string TransferRef, decimal FromBalance, decimal ToBalance, BankAccountTransaction? DebitTx, BankAccountTransaction? CreditTx, int StatusCode, string? Error)>(
                async _ =>
                {
                    // Acquire row locks in deterministic (Kind, AccountId) order to avoid deadlocks on opposite concurrent transfers
                    var lockFirstSource = string.CompareOrdinal(fromKind, toKind) < 0
                        || (fromKind == toKind && dto.FromAccountId < dto.ToAccountId);

                    BankAccount? fromBank = null, toBank = null;
                    CashAccount? fromCash = null, toCash = null;

                    if (lockFirstSource)
                    {
                        if (fromKind == "Cash") fromCash = await LoadCashAccountForUpdateAsync(dto.FromAccountId, ct);
                        else fromBank = await LoadBankAccountForUpdateAsync(dto.FromAccountId, ct);

                        if (toKind == "Cash") toCash = await LoadCashAccountForUpdateAsync(dto.ToAccountId, ct);
                        else toBank = await LoadBankAccountForUpdateAsync(dto.ToAccountId, ct);
                    }
                    else
                    {
                        if (toKind == "Cash") toCash = await LoadCashAccountForUpdateAsync(dto.ToAccountId, ct);
                        else toBank = await LoadBankAccountForUpdateAsync(dto.ToAccountId, ct);

                        if (fromKind == "Cash") fromCash = await LoadCashAccountForUpdateAsync(dto.FromAccountId, ct);
                        else fromBank = await LoadBankAccountForUpdateAsync(dto.FromAccountId, ct);
                    }

                    string fromName, fromNumber, fromStatus;
                    decimal fromBalance;

                    if (fromKind == "Cash")
                    {
                        if (fromCash == null || !scope.CanAccessRecord(fromCash.OwnerUserId, fromCash.FarmerId, fromCash.TenantId, forWrite: true))
                            return (false, (string.Empty, 0m, 0m, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status404NotFound, $"Source cash account ID {dto.FromAccountId} was not found."));
                        fromName = Clamp(fromCash.AccountName, 150);
                        fromNumber = fromCash.AccountCode;
                        fromBalance = fromCash.CurrentBalance;
                        fromStatus = fromCash.Status;
                    }
                    else
                    {
                        if (fromBank == null || !scope.CanAccessRecord(fromBank.OwnerUserId, fromBank.FarmerId, fromBank.TenantId, forWrite: true))
                            return (false, (string.Empty, 0m, 0m, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status404NotFound, $"Source bank account ID {dto.FromAccountId} was not found."));
                        fromName = BuildDisplayName(fromBank.BankName, fromBank.AccountName);
                        fromNumber = fromBank.AccountNumber;
                        fromBalance = fromBank.CurrentBalance;
                        fromStatus = fromBank.Status;
                    }

                    string toName, toNumber, toStatus;
                    decimal toBalance;

                    if (toKind == "Cash")
                    {
                        if (toCash == null || !scope.CanAccessRecord(toCash.OwnerUserId, toCash.FarmerId, toCash.TenantId, forWrite: true))
                            return (false, (string.Empty, 0m, 0m, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status404NotFound, $"Destination cash account ID {dto.ToAccountId} was not found."));
                        toName = Clamp(toCash.AccountName, 150);
                        toNumber = toCash.AccountCode;
                        toBalance = toCash.CurrentBalance;
                        toStatus = toCash.Status;
                    }
                    else
                    {
                        if (toBank == null || !scope.CanAccessRecord(toBank.OwnerUserId, toBank.FarmerId, toBank.TenantId, forWrite: true))
                            return (false, (string.Empty, 0m, 0m, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status404NotFound, $"Destination bank account ID {dto.ToAccountId} was not found."));
                        toName = BuildDisplayName(toBank.BankName, toBank.AccountName);
                        toNumber = toBank.AccountNumber;
                        toBalance = toBank.CurrentBalance;
                        toStatus = toBank.Status;
                    }

                    if (!string.Equals(fromStatus, "Active", StringComparison.OrdinalIgnoreCase))
                        return (false, (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status400BadRequest, $"Source account '{fromName}' is not Active."));
                    if (!string.Equals(toStatus, "Active", StringComparison.OrdinalIgnoreCase))
                        return (false, (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status400BadRequest, $"Destination account '{toName}' is not Active."));

                    var idem = string.IsNullOrWhiteSpace(dto.IdempotencyKey) ? null : Clamp(dto.IdempotencyKey, 114);
                    if (idem != null)
                    {
                        var dupIdem = await _context.BankAccountTransactions.AsNoTracking()
                            .AnyAsync(t => t.IdempotencyKey == idem || t.IdempotencyKey == idem + "-OUT", ct);
                        if (dupIdem)
                            return (false, (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status409Conflict, $"Duplicate transfer detected (IdempotencyKey: {idem})."));
                    }

                    // Scope ReferenceNo uniqueness to the participating transfer accounts (NOT globally across unrelated accounts)
                    if (!string.IsNullOrWhiteSpace(dto.ReferenceNo))
                    {
                        var refLower = dto.ReferenceNo.Trim().ToLowerInvariant();
                        var dupRef = await _context.BankAccountTransactions.AsNoTracking()
                            .AnyAsync(t =>
                                t.ReferenceNo != null &&
                                t.ReferenceNo.ToLower() == refLower &&
                                (
                                    (fromKind == "Cash" ? t.CashAccountId == dto.FromAccountId : t.BankAccountId == dto.FromAccountId) ||
                                    (toKind == "Cash" ? t.CashAccountId == dto.ToAccountId : t.BankAccountId == dto.ToAccountId)
                                ), ct);
                        if (dupRef)
                            return (false, (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status409Conflict, $"Duplicate transfer reference '{dto.ReferenceNo.Trim()}' already exists for the selected account(s)."));
                    }

                    if (fromBalance < amount)
                        return (false, (string.Empty, fromBalance, toBalance, (BankAccountTransaction?)null, (BankAccountTransaction?)null, StatusCodes.Status400BadRequest, $"Insufficient balance in '{fromName}' (available ₹{fromBalance:N2})."));

                    var newFromBalance = Math.Round(fromBalance - amount, 2, MidpointRounding.AwayFromZero);
                    var newToBalance = Math.Round(toBalance + amount, 2, MidpointRounding.AwayFromZero);

                    if (fromBank != null) { fromBank.CurrentBalance = newFromBalance; fromBank.RowVersion++; fromBank.UpdatedAt = DateTime.UtcNow; }
                    else if (fromCash != null) { fromCash.CurrentBalance = newFromBalance; fromCash.RowVersion++; fromCash.UpdatedAt = DateTime.UtcNow; }

                    if (toBank != null) { toBank.CurrentBalance = newToBalance; toBank.RowVersion++; toBank.UpdatedAt = DateTime.UtcNow; }
                    else if (toCash != null) { toCash.CurrentBalance = newToBalance; toCash.RowVersion++; toCash.UpdatedAt = DateTime.UtcNow; }

                    var baseSeq = await GetNextTransactionSequenceAsync(ct);
                    var txDate = dto.TransferDate ?? dto.TransactionDate ?? dto.Date ?? DateTime.UtcNow;
                    var transferRef = $"TRF-{txDate:yyyyMMdd}-{baseSeq:D4}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";
                    var referenceNo = string.IsNullOrWhiteSpace(dto.ReferenceNo) ? transferRef : Clamp(dto.ReferenceNo, 100);
                    var desc = string.IsNullOrWhiteSpace(dto.Description)
                        ? Clamp($"Transfer from {fromName} to {toName}", 300)
                        : Clamp(dto.Description, 300);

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
                        Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : Clamp(dto.Remarks, 500),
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
                        Remarks = string.IsNullOrWhiteSpace(dto.Remarks) ? null : Clamp(dto.Remarks, 500),
                        IdempotencyKey = idem != null ? idem + "-IN" : null,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.BankAccountTransactions.AddRange(outTx, inTx);
                    await _context.SaveChangesAsync(ct);

                    var fromHasLater = await _context.BankAccountTransactions.AsNoTracking()
                        .AnyAsync(t => (fromKind == "Cash" ? t.CashAccountId == dto.FromAccountId : t.BankAccountId == dto.FromAccountId)
                                       && t.Id != outTx.Id
                                       && t.Status != "Cancelled"
                                       && t.TransactionDate > txDate, ct);
                    if (fromHasLater)
                    {
                        var fromOpening = fromCash?.OpeningBalance ?? fromBank?.OpeningBalance ?? 0m;
                        await RecalculateChronologicalRunningBalancesAsync(fromKind, dto.FromAccountId, fromOpening, ct);
                    }

                    var toHasLater = await _context.BankAccountTransactions.AsNoTracking()
                        .AnyAsync(t => (toKind == "Cash" ? t.CashAccountId == dto.ToAccountId : t.BankAccountId == dto.ToAccountId)
                                       && t.Id != inTx.Id
                                       && t.Status != "Cancelled"
                                       && t.TransactionDate > txDate, ct);
                    if (toHasLater)
                    {
                        var toOpening = toCash?.OpeningBalance ?? toBank?.OpeningBalance ?? 0m;
                        await RecalculateChronologicalRunningBalancesAsync(toKind, dto.ToAccountId, toOpening, ct);
                    }

                    if (fromHasLater || toHasLater)
                    {
                        await _context.SaveChangesAsync(ct);
                    }

                    return (true, (transferRef, newFromBalance, newToBalance, outTx, inTx, StatusCodes.Status201Created, (string?)null));
                },
                () => (string.Empty, 0m, 0m, null, null, StatusCodes.Status409Conflict, "Concurrent transfer balance conflict occurred. Please retry."),
                ct);
        }

        public async Task<(BankAccountTransaction? Tx, int StatusCode, string? Error)> ReconcileTransactionAsync(
            int txId,
            bool? reconciled,
            CancellationToken ct = default)
        {
            var scope = GetCallerScope();
            var tx = await _context.BankAccountTransactions.FirstOrDefaultAsync(t => t.Id == txId, ct);
            if (tx == null)
                return (null, StatusCodes.Status404NotFound, $"Transaction ID {txId} was not found.");

            if (tx.BankAccountId.HasValue)
            {
                var bank = await _context.BankAccounts.AsNoTracking().FirstOrDefaultAsync(b => b.Id == tx.BankAccountId.Value, ct);
                if (bank == null || !scope.CanAccessRecord(bank.OwnerUserId, bank.FarmerId, bank.TenantId))
                    return (null, StatusCodes.Status404NotFound, $"Transaction ID {txId} was not found.");
            }
            else if (tx.CashAccountId.HasValue)
            {
                var cash = await _context.CashAccounts.AsNoTracking().FirstOrDefaultAsync(c => c.Id == tx.CashAccountId.Value, ct);
                if (cash == null || !scope.CanAccessRecord(cash.OwnerUserId, cash.FarmerId, cash.TenantId))
                    return (null, StatusCodes.Status404NotFound, $"Transaction ID {txId} was not found.");
            }

            if (string.Equals(tx.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                return (null, StatusCodes.Status400BadRequest, "Cancelled transactions cannot be reconciled.");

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
            var scope = GetCallerScope();
            var account = await ApplyBankScope(_context.BankAccounts.AsNoTracking(), scope)
                .FirstOrDefaultAsync(b => b.Id == accountId, ct);
            if (account == null)
                return (null, StatusCodes.Status404NotFound, $"Bank account with ID {accountId} was not found.");

            var stmtDate = (dto.StatementDate ?? DateTime.UtcNow).Date;
            var stmtEndOfDay = stmtDate.AddDays(1).AddTicks(-1);

            var allNonOpeningTxns = await _context.BankAccountTransactions.AsNoTracking()
                .Where(t => t.BankAccountId == accountId
                    && t.Status != "Cancelled"
                    && t.TransactionType != "Opening Balance")
                .ToListAsync(ct);

            var txnsUpToStatement = allNonOpeningTxns.Where(t => t.TransactionDate <= stmtEndOfDay).ToList();
            var txnsAfterStatement = allNonOpeningTxns.Where(t => t.TransactionDate > stmtEndOfDay).ToList();

            var matched = txnsUpToStatement.Count(t => t.Reconciled);
            var unmatched = txnsUpToStatement.Count - matched;

            // Compute historical system balance as of StatementDate by removing net post-statement movements
            var postNetChange = txnsAfterStatement.Sum(t => t.Credit - t.Debit);
            var sysBal = Math.Round(account.CurrentBalance - postNetChange, 2, MidpointRounding.AwayFromZero);
            var stmtOpen = Math.Round(dto.StatementOpeningBalance, 2, MidpointRounding.AwayFromZero);
            var stmtClose = Math.Round(dto.StatementClosingBalance, 2, MidpointRounding.AwayFromZero);
            var diff = Math.Round(sysBal - stmtClose, 2, MidpointRounding.AwayFromZero);
            var status = Math.Abs(diff) < 0.01m ? "Balanced" : "Discrepancy";

            var rec = new BankReconciliation
            {
                BankAccountId = account.Id,
                AccountNumber = account.AccountNumber,
                StatementDate = stmtDate,
                StatementOpeningBalance = stmtOpen,
                StatementClosingBalance = stmtClose,
                SystemBalance = sysBal,
                DifferenceAmount = diff,
                MatchedCount = matched,
                UnmatchedCount = unmatched,
                Status = status,
                Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : Clamp(dto.Notes, 500),
                CreatedAt = DateTime.UtcNow
            };

            _context.BankReconciliations.Add(rec);
            await _context.SaveChangesAsync(ct);

            var result = new BankReconciliationDto
            {
                Id = rec.Id,
                AccountId = account.Id,
                BankAccountId = account.Id,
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
            var scope = GetCallerScope();
            var allowedBankIds = await ApplyBankScope(_context.BankAccounts.AsNoTracking(), scope)
                .Select(b => b.Id)
                .ToListAsync(ct);

            var query = _context.BankReconciliations.AsNoTracking()
                .Include(r => r.BankAccount)
                .Where(r => allowedBankIds.Contains(r.BankAccountId));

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

        public async Task<(BankReconciliationDto? Data, int StatusCode, string? Error)> UpdateReconciliationAsync(
            int reconId,
            SaveBankReconciliationDto dto,
            CancellationToken ct = default)
        {
            var scope = GetCallerScope();
            var recon = await _context.BankReconciliations
                .Include(r => r.BankAccount)
                .FirstOrDefaultAsync(r => r.Id == reconId, ct);

            if (recon == null || recon.BankAccount == null ||
                !scope.CanAccessRecord(recon.BankAccount.OwnerUserId, recon.BankAccount.FarmerId, recon.BankAccount.TenantId, forWrite: true))
            {
                return (null, StatusCodes.Status404NotFound, $"Bank reconciliation ID {reconId} was not found.");
            }

            var statementDate = (dto.StatementDate ?? recon.StatementDate).Date;
            var cutoffEnd = statementDate.AddDays(1).AddTicks(-1);
            var allNonOpeningTxns = await _context.BankAccountTransactions.AsNoTracking()
                .Where(t => t.BankAccountId == recon.BankAccountId
                    && t.Status != "Cancelled"
                    && t.TransactionType != "Opening Balance")
                .ToListAsync(ct);

            var txnsUpToStatement = allNonOpeningTxns.Where(t => t.TransactionDate <= cutoffEnd).ToList();
            var txnsAfterStatement = allNonOpeningTxns.Where(t => t.TransactionDate > cutoffEnd).ToList();

            var postNetChange = txnsAfterStatement.Sum(t => t.Credit - t.Debit);
            var systemBalance = Math.Round(recon.BankAccount.CurrentBalance - postNetChange, 2, MidpointRounding.AwayFromZero);

            var stmtClosing = Math.Round(dto.StatementClosingBalance, 2, MidpointRounding.AwayFromZero);
            var diff = Math.Round(systemBalance - stmtClosing, 2, MidpointRounding.AwayFromZero);

            recon.StatementDate = statementDate;
            recon.StatementOpeningBalance = Math.Round(dto.StatementOpeningBalance, 2, MidpointRounding.AwayFromZero);
            recon.StatementClosingBalance = stmtClosing;
            recon.SystemBalance = systemBalance;
            recon.DifferenceAmount = diff;
            recon.MatchedCount = txnsUpToStatement.Count(t => t.Reconciled);
            recon.UnmatchedCount = txnsUpToStatement.Count(t => !t.Reconciled);
            recon.Status = Math.Abs(diff) < 0.01m ? "Balanced" : "Discrepancy";
            recon.Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : Clamp(dto.Notes, 500);

            await _context.SaveChangesAsync(ct);
            await WriteAuditAsync("UPDATE", "BankReconciliation", recon.Id.ToString(),
                $"Updated reconciliation #{recon.Id} for {recon.BankAccount.AccountName} ({recon.Status}, diff ₹{recon.DifferenceAmount:N2})");

            return (new BankReconciliationDto
            {
                Id = recon.Id,
                AccountId = recon.BankAccountId,
                BankAccountId = recon.BankAccountId,
                AccountName = recon.BankAccount.AccountName,
                BankName = recon.BankAccount.BankName,
                AccountNumber = recon.AccountNumber,
                StatementDate = recon.StatementDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                StatementOpeningBalance = recon.StatementOpeningBalance,
                StatementClosingBalance = recon.StatementClosingBalance,
                SystemBalance = recon.SystemBalance,
                DifferenceAmount = recon.DifferenceAmount,
                MatchedCount = recon.MatchedCount,
                UnmatchedCount = recon.UnmatchedCount,
                Status = recon.Status,
                Notes = recon.Notes,
                CreatedAt = recon.CreatedAt
            }, StatusCodes.Status200OK, null);
        }

        public async Task<(bool Success, int StatusCode, string? Error)> DeleteReconciliationAsync(int reconId, CancellationToken ct = default)
        {
            var scope = GetCallerScope();
            var recon = await _context.BankReconciliations
                .Include(r => r.BankAccount)
                .FirstOrDefaultAsync(r => r.Id == reconId, ct);

            if (recon == null || recon.BankAccount == null ||
                !scope.CanAccessRecord(recon.BankAccount.OwnerUserId, recon.BankAccount.FarmerId, recon.BankAccount.TenantId, forWrite: true))
            {
                return (false, StatusCodes.Status404NotFound, $"Bank reconciliation ID {reconId} was not found.");
            }

            var accName = recon.BankAccount.AccountName;
            _context.BankReconciliations.Remove(recon);
            await _context.SaveChangesAsync(ct);
            await WriteAuditAsync("DELETE", "BankReconciliation", reconId.ToString(), $"Deleted reconciliation snapshot #{reconId} for {accName}");
            return (true, StatusCodes.Status204NoContent, null);
        }

        public async Task<BankAccountSummaryDto> GetSummaryAsync(CancellationToken ct = default)
        {
            var scope = GetCallerScope();
            var bankAccounts = await ApplyBankScope(_context.BankAccounts.AsNoTracking(), scope)
                .OrderBy(b => b.Id)
                .ToListAsync(ct);

            var cashAccounts = await ApplyCashScope(_context.CashAccounts.AsNoTracking(), scope)
                .OrderBy(c => c.Id)
                .ToListAsync(ct);

            var bankIds = bankAccounts.Select(b => b.Id).ToList();
            var cashIds = cashAccounts.Select(c => c.Id).ToList();

            var bankTxStats = await _context.BankAccountTransactions.AsNoTracking()
                .Where(t => t.BankAccountId.HasValue
                    && bankIds.Contains(t.BankAccountId.Value)
                    && t.Status != "Cancelled"
                    && t.TransactionType != "Opening Balance")
                .GroupBy(t => t.BankAccountId!.Value)
                .Select(g => new
                {
                    AccountId = g.Key,
                    TotalCredits = g.Sum(t => t.Credit),
                    TotalDebits = g.Sum(t => t.Debit),
                    ExternalCredits = g.Sum(t => t.TransactionType != "Transfer In" ? t.Credit : 0m),
                    ExternalDebits = g.Sum(t => t.TransactionType != "Transfer Out" ? t.Debit : 0m),
                    TransactionCount = g.Count(),
                    UnreconciledCount = g.Sum(t => t.Reconciled ? 0 : 1)
                })
                .ToDictionaryAsync(x => x.AccountId, ct);

            var cashTxStats = await _context.BankAccountTransactions.AsNoTracking()
                .Where(t => t.CashAccountId.HasValue
                    && cashIds.Contains(t.CashAccountId.Value)
                    && t.Status != "Cancelled"
                    && t.TransactionType != "Opening Balance")
                .GroupBy(t => t.CashAccountId!.Value)
                .Select(g => new
                {
                    AccountId = g.Key,
                    TotalCredits = g.Sum(t => t.Credit),
                    TotalDebits = g.Sum(t => t.Debit),
                    ExternalCredits = g.Sum(t => t.TransactionType != "Transfer In" ? t.Credit : 0m),
                    ExternalDebits = g.Sum(t => t.TransactionType != "Transfer Out" ? t.Debit : 0m),
                    TransactionCount = g.Count(),
                    UnreconciledCount = g.Sum(t => t.Reconciled ? 0 : 1)
                })
                .ToDictionaryAsync(x => x.AccountId, ct);

            var summaries = bankAccounts.Select(b =>
            {
                bankTxStats.TryGetValue(b.Id, out var stat);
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
                    TotalCredits = Math.Round(stat?.TotalCredits ?? 0m, 2, MidpointRounding.AwayFromZero),
                    TotalDebits = Math.Round(stat?.TotalDebits ?? 0m, 2, MidpointRounding.AwayFromZero),
                    TransactionCount = stat?.TransactionCount ?? 0,
                    UnreconciledCount = stat?.UnreconciledCount ?? 0
                };
            }).ToList();

            foreach (var c in cashAccounts)
            {
                cashTxStats.TryGetValue(c.Id, out var stat);
                summaries.Add(new AccountWiseSummaryDto
                {
                    AccountId = c.Id,
                    AccountKind = "Cash",
                    AccountName = c.AccountName,
                    BankName = "Cash Account",
                    AccountNumber = c.AccountCode,
                    AccountType = "Cash",
                    Status = c.Status,
                    OpeningBalance = c.OpeningBalance,
                    CurrentBalance = c.CurrentBalance,
                    TotalCredits = Math.Round(stat?.TotalCredits ?? 0m, 2, MidpointRounding.AwayFromZero),
                    TotalDebits = Math.Round(stat?.TotalDebits ?? 0m, 2, MidpointRounding.AwayFromZero),
                    TransactionCount = stat?.TransactionCount ?? 0,
                    UnreconciledCount = stat?.UnreconciledCount ?? 0
                });
            }

            var totalBankBalance = Math.Round(bankAccounts.Where(b => string.Equals(b.Status, "Active", StringComparison.OrdinalIgnoreCase)).Sum(b => b.CurrentBalance), 2, MidpointRounding.AwayFromZero);
            var totalCashBalance = Math.Round(cashAccounts.Where(c => string.Equals(c.Status, "Active", StringComparison.OrdinalIgnoreCase)).Sum(c => c.CurrentBalance), 2, MidpointRounding.AwayFromZero);
            var totalExternalReceived = bankTxStats.Values.Sum(s => s.ExternalCredits) + cashTxStats.Values.Sum(s => s.ExternalCredits);
            var totalExternalPaid = bankTxStats.Values.Sum(s => s.ExternalDebits) + cashTxStats.Values.Sum(s => s.ExternalDebits);

            return new BankAccountSummaryDto
            {
                TotalAccounts = bankAccounts.Count + cashAccounts.Count,
                ActiveAccounts = bankAccounts.Count(b => string.Equals(b.Status, "Active", StringComparison.OrdinalIgnoreCase)) +
                                 cashAccounts.Count(c => string.Equals(c.Status, "Active", StringComparison.OrdinalIgnoreCase)),
                TotalCashAccounts = cashAccounts.Count,
                ActiveCashAccounts = cashAccounts.Count(c => string.Equals(c.Status, "Active", StringComparison.OrdinalIgnoreCase)),
                TotalBankBalance = totalBankBalance,
                TotalCashBalance = totalCashBalance,
                TotalCombinedBalance = Math.Round(totalBankBalance + totalCashBalance, 2, MidpointRounding.AwayFromZero),
                TotalMoneyReceived = Math.Round(totalExternalReceived, 2, MidpointRounding.AwayFromZero),
                TotalMoneyPaid = Math.Round(totalExternalPaid, 2, MidpointRounding.AwayFromZero),
                UnreconciledTransactions = summaries.Sum(s => s.UnreconciledCount),
                AccountSummaries = summaries
            };
        }

        public async Task<string> ExportAccountsCsvAsync(CancellationToken ct = default)
        {
            var scope = GetCallerScope();
            var accounts = await ApplyBankScope(_context.BankAccounts.AsNoTracking(), scope)
                .OrderBy(b => b.Id)
                .ToListAsync(ct);
            var cashAccounts = await ApplyCashScope(_context.CashAccounts.AsNoTracking(), scope)
                .OrderBy(c => c.Id)
                .ToListAsync(ct);

            var sb = new StringBuilder();
            sb.AppendLine("Id,AccountKind,AccountName,BankName,AccountNumber,IFSC,Branch,AccountType,OpeningBalance,CurrentBalance,MinimumBalance,Status,Remarks");
            foreach (var a in accounts)
            {
                sb.AppendLine(string.Join(",",
                    a.Id.ToString(CultureInfo.InvariantCulture),
                    "Bank",
                    FinanceCsvHelper.Escape(a.AccountName),
                    FinanceCsvHelper.Escape(a.BankName),
                    FinanceCsvHelper.Escape(a.AccountNumber),
                    FinanceCsvHelper.Escape(a.Ifsc),
                    FinanceCsvHelper.Escape(a.Branch),
                    FinanceCsvHelper.Escape(a.AccountType),
                    a.OpeningBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    a.CurrentBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    a.MinimumBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    FinanceCsvHelper.Escape(a.Status),
                    FinanceCsvHelper.Escape(a.Remarks)));
            }
            foreach (var c in cashAccounts)
            {
                sb.AppendLine(string.Join(",",
                    c.Id.ToString(CultureInfo.InvariantCulture),
                    "Cash",
                    FinanceCsvHelper.Escape(c.AccountName),
                    "Cash Account",
                    FinanceCsvHelper.Escape(c.AccountCode),
                    string.Empty,
                    FinanceCsvHelper.Escape(c.Location),
                    "Cash",
                    c.OpeningBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    c.CurrentBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    "0.00",
                    FinanceCsvHelper.Escape(c.Status),
                    FinanceCsvHelper.Escape(c.Remarks)));
            }
            return sb.ToString();
        }
    }
}

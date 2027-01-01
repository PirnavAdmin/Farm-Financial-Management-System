using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Text;
using AgriMan.Api.Services;
using AgriMan.Expenses.Api.Data;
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

        [MaxLength(50)]
        public string? AccountCode { get; set; }

        [MaxLength(150)]
        public string AccountName { get; set; } = string.Empty;

        [MaxLength(150)]
        public string? Location { get; set; }

        [MaxLength(150)]
        public string? Custodian { get; set; }

        public decimal? OpeningBalance { get; set; }
        public decimal? CurrentBalance { get; set; }

        [MaxLength(30)]
        public string? Status { get; set; }

        [MaxLength(500)]
        public string? Remarks { get; set; }
    }

    public class CashAdjustmentRequest
    {
        [MaxLength(40)]
        public string Type { get; set; } = "Cash In"; // Cash In | Deposit | Cash Out | Withdrawal

        [Range(0.01, 999999999999.99, ErrorMessage = "Adjustment amount must be greater than zero.")]
        public decimal Amount { get; set; }

        public DateTime? TransactionDate { get; set; }

        [MaxLength(100)]
        public string Category { get; set; } = "Cash Adjustment";

        [MaxLength(300)]
        public string Description { get; set; } = string.Empty;

        [MaxLength(100)]
        public string? ReferenceNo { get; set; }

        [MaxLength(500)]
        public string? Remarks { get; set; }

        [MaxLength(120)]
        public string? IdempotencyKey { get; set; }
    }

    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    [Tags("11. Finance, Bank Accounts & Reports (Module 11)")]
    public class CashAccountsController : ControllerBase
    {
        private readonly FarmDbContext _context;
        private readonly IAuditService? _auditService;
        private readonly ExpenseDbContext? _expenseDb;

        private static readonly HashSet<string> AllowedStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Active",
            "Inactive",
            "Closed"
        };

        private static readonly HashSet<string> CashInTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "Cash In",
            "Deposit",
            "Cash Deposit"
        };

        private static readonly HashSet<string> CashOutTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "Cash Out",
            "Withdrawal",
            "Cash Withdrawal"
        };

        private static string Clamp(string? value, int maxLength)
        {
            if (string.IsNullOrEmpty(value)) return string.Empty;
            var trimmed = value.Trim();
            return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
        }

        public CashAccountsController(
            FarmDbContext context,
            IAuditService? auditService = null,
            ExpenseDbContext? expenseDb = null)
        {
            _context = context;
            _auditService = auditService;
            _expenseDb = expenseDb;
        }

        private async Task WriteAuditAsync(string action, string entityId, string details)
        {
            if (_auditService == null) return;
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            var ip = HttpContext?.Connection?.RemoteIpAddress?.ToString();
            await _auditService.LogActionAsync(actorId, actorName, action, "CashAccount", entityId, details, ip);
        }

        private async Task RecalculateCashRunningBalancesAsync(int cashAccountId, decimal openingBalance)
        {
            var txns = await _context.BankAccountTransactions
                .Where(t => t.CashAccountId == cashAccountId && t.Status != "Cancelled")
                .OrderBy(t => t.TransactionType == "Opening Balance" ? 0 : 1)
                .ThenBy(t => t.TransactionDate)
                .ThenBy(t => t.Id)
                .ToListAsync();

            var hasOpeningTxn = txns.Any(t => string.Equals(t.TransactionType, "Opening Balance", StringComparison.OrdinalIgnoreCase));
            decimal running = hasOpeningTxn ? 0m : Math.Round(openingBalance, 2, MidpointRounding.AwayFromZero);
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

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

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

        private async Task<string> GenerateNextCashCodeAsync(FinanceCallerScope scope)
        {
            var query = _context.CashAccounts
                .AsNoTracking()
                .Where(c => c.AccountCode.StartsWith("CASH-"));
            if (scope.IsAuthenticated)
            {
                query = !string.IsNullOrWhiteSpace(scope.TenantId)
                    ? query.Where(c => c.TenantId == scope.TenantId)
                    : query.Where(c => c.TenantId == null);
            }
            var existingCodes = await query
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

        [HttpGet("summary")]
        public async Task<IActionResult> GetCashSummary()
        {
            var scope = GetScope();
            var accounts = await ApplyCashScope(_context.CashAccounts.AsNoTracking(), scope)
                .OrderBy(c => c.Id)
                .ToListAsync();

            var ids = accounts.Select(c => c.Id).ToList();
            var txns = await _context.BankAccountTransactions.AsNoTracking()
                .Where(t => t.CashAccountId.HasValue && ids.Contains(t.CashAccountId.Value)
                    && t.Status != "Cancelled" && t.TransactionType != "Opening Balance")
                .ToListAsync();

            return Ok(new
            {
                totalAccounts = accounts.Count,
                activeAccounts = accounts.Count(a => string.Equals(a.Status, "Active", StringComparison.OrdinalIgnoreCase)),
                totalCashBalance = Math.Round(accounts.Where(a => string.Equals(a.Status, "Active", StringComparison.OrdinalIgnoreCase)).Sum(a => a.CurrentBalance), 2, MidpointRounding.AwayFromZero),
                totalCashIn = Math.Round(txns.Where(t => t.TransactionType != "Transfer In").Sum(t => t.Credit), 2, MidpointRounding.AwayFromZero),
                totalCashOut = Math.Round(txns.Where(t => t.TransactionType != "Transfer Out").Sum(t => t.Debit), 2, MidpointRounding.AwayFromZero),
                transactionCount = txns.Count
            });
        }

        [HttpGet("export/csv")]
        [Produces("text/csv")]
        public async Task<IActionResult> ExportCashAccountsCsv()
        {
            var scope = GetScope();
            var accounts = await ApplyCashScope(_context.CashAccounts.AsNoTracking(), scope)
                .OrderBy(c => c.Id)
                .ToListAsync();

            var sb = new StringBuilder();
            sb.AppendLine("Id,AccountCode,AccountName,Location,Custodian,OpeningBalance,CurrentBalance,Status,Remarks");
            foreach (var c in accounts)
            {
                sb.AppendLine(string.Join(",",
                    c.Id.ToString(CultureInfo.InvariantCulture),
                    FinanceCsvHelper.Escape(c.AccountCode),
                    FinanceCsvHelper.Escape(c.AccountName),
                    FinanceCsvHelper.Escape(c.Location),
                    FinanceCsvHelper.Escape(c.Custodian),
                    c.OpeningBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    c.CurrentBalance.ToString("0.00", CultureInfo.InvariantCulture),
                    FinanceCsvHelper.Escape(c.Status),
                    FinanceCsvHelper.Escape(c.Remarks)));
            }

            var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
            return File(bytes, "text/csv", $"cash_accounts_{DateTime.UtcNow:yyyyMMdd}.csv");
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

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost]
        public async Task<ActionResult<CashAccount>> CreateCashAccount([FromBody] CashAccountUpsertRequest account)
        {
            if (account == null || string.IsNullOrWhiteSpace(account.AccountName))
                return BadRequest(new { message = "Cash account name is required." });

            if ((account.OpeningBalance.HasValue && account.OpeningBalance.Value < 0m) ||
                (account.CurrentBalance.HasValue && account.CurrentBalance.Value < 0m))
                return BadRequest(new { message = "Cash account balances cannot be negative." });

            if (!string.IsNullOrWhiteSpace(account.Status) &&
                !AllowedStatuses.Contains(account.Status.Trim()))
                return BadRequest(new { message = $"Invalid status '{account.Status}'. Allowed values: Active, Inactive, Closed." });

            var scope = GetScope();
            var resolvedFarmerId = scope.RequiresOwnerFilter ? scope.FarmerId : (account.FarmerId ?? scope.FarmerId);
            var autoGenerateCode = string.IsNullOrWhiteSpace(account.AccountCode);

            return await EfTransactionHelper.ExecuteWithRetryAsync<CashAccount>(
                _context,
                async _ =>
                {
                    var code = autoGenerateCode
                        ? await GenerateNextCashCodeAsync(scope)
                        : Clamp(account.AccountCode, 50).ToUpperInvariant();

                    var dupQuery = _context.CashAccounts.Where(c => c.AccountCode.ToLower() == code.ToLower());
                    if (scope.IsAuthenticated)
                    {
                        dupQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                            ? dupQuery.Where(c => c.TenantId == scope.TenantId)
                            : dupQuery.Where(c => c.TenantId == null);
                    }
                    var dupCode = await dupQuery.AnyAsync();
                    if (dupCode)
                    {
                        if (autoGenerateCode)
                            throw new DbUpdateException("Duplicate entry for generated cash account code.");
                        return (false, Conflict(new { message = $"Cash account code '{code}' already exists." }));
                    }

                    var opening = Math.Round(account.OpeningBalance ?? 0m, 2, MidpointRounding.AwayFromZero);
                    // Respect explicit CurrentBalance = 0 when provided; default to opening when null
                    var current = account.CurrentBalance.HasValue
                        ? Math.Round(account.CurrentBalance.Value, 2, MidpointRounding.AwayFromZero)
                        : opening;

                    var entity = new CashAccount
                    {
                        FarmerId = resolvedFarmerId,
                        OwnerUserId = scope.UserId,
                        TenantId = scope.TenantId,
                        AccountCode = code,
                        AccountName = Clamp(account.AccountName, 150),
                        Location = string.IsNullOrWhiteSpace(account.Location) ? "Main Farm Office" : Clamp(account.Location, 150),
                        Custodian = string.IsNullOrWhiteSpace(account.Custodian) ? null : Clamp(account.Custodian, 150),
                        OpeningBalance = opening,
                        CurrentBalance = current,
                        Status = string.IsNullOrWhiteSpace(account.Status) ? "Active" : Clamp(account.Status, 30),
                        Remarks = string.IsNullOrWhiteSpace(account.Remarks) ? null : Clamp(account.Remarks, 500),
                        RowVersion = 1,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.CashAccounts.Add(entity);
                    await _context.SaveChangesAsync();

                    if (opening > 0m)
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
                            Description = Clamp($"Opening cash balance for {entity.AccountName}", 300),
                            Credit = opening,
                            Debit = 0m,
                            RunningBalance = opening,
                            Status = "Completed",
                            Reconciled = true,
                            CreatedAt = DateTime.UtcNow
                        });
                    }

                    var initialDelta = Math.Round(current - opening, 2, MidpointRounding.AwayFromZero);
                    if (initialDelta != 0m)
                    {
                        _context.BankAccountTransactions.Add(new BankAccountTransaction
                        {
                            TransactionNo = $"CSH-{DateTime.UtcNow:yyyyMMdd}-{entity.Id:D3}-ADJ-{Guid.NewGuid().ToString("N")[..4].ToUpperInvariant()}",
                            AccountKind = "Cash",
                            CashAccountId = entity.Id,
                            AccountName = entity.AccountName,
                            AccountNumber = entity.AccountCode,
                            TransactionDate = DateTime.UtcNow,
                            TransactionType = "Initial Balance Adjustment",
                            Category = "Cash Account",
                            Description = Clamp($"Initial balance alignment for {entity.AccountName}", 300),
                            Credit = initialDelta > 0m ? initialDelta : 0m,
                            Debit = initialDelta < 0m ? Math.Abs(initialDelta) : 0m,
                            RunningBalance = current,
                            Status = "Completed",
                            Reconciled = true,
                            CreatedAt = DateTime.UtcNow
                        });
                    }

                    if (opening > 0m || initialDelta != 0m)
                    {
                        await _context.SaveChangesAsync();
                    }

                    return (true, CreatedAtAction(nameof(GetCashAccount), new { id = entity.Id }, entity));
                },
                maxAttempts: autoGenerateCode ? 5 : 1,
                onConflictExhausted: () => Conflict(new { message = "A cash account with this code already exists." }));
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPut("{id:int}")]
        public async Task<IActionResult> UpdateCashAccount(int id, [FromBody] CashAccountUpsertRequest updated)
        {
            if (updated == null)
                return BadRequest(new { message = "Request body is required." });

            if (id != updated.Id && updated.Id != 0)
                return BadRequest(new { message = "Route ID does not match payload ID." });

            if (string.IsNullOrWhiteSpace(updated.AccountName))
                return BadRequest(new { message = "Cash account name is required." });

            if ((updated.OpeningBalance.HasValue && updated.OpeningBalance.Value < 0m) ||
                (updated.CurrentBalance.HasValue && updated.CurrentBalance.Value < 0m))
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
                    if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId, forWrite: true))
                        return (false, NotFound(new { message = $"Cash account with ID {id} was not found." }));

                    var newCode = string.IsNullOrWhiteSpace(updated.AccountCode)
                        ? entity.AccountCode
                        : Clamp(updated.AccountCode, 50).ToUpperInvariant();

                    if (!newCode.Equals(entity.AccountCode, StringComparison.OrdinalIgnoreCase))
                    {
                        var dupQuery = _context.CashAccounts.Where(c => c.Id != id && c.AccountCode.ToLower() == newCode.ToLower());
                        if (scope.IsAuthenticated)
                        {
                            dupQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                                ? dupQuery.Where(c => c.TenantId == scope.TenantId)
                                : dupQuery.Where(c => c.TenantId == null);
                        }
                        var dupCode = await dupQuery.AnyAsync();
                        if (dupCode)
                            return (false, Conflict(new { message = $"Cash account code '{newCode}' already exists." }));
                        entity.AccountCode = newCode;
                    }

                    // Preserve existing OpeningBalance when omitted in PUT payload
                    var newOpening = updated.OpeningBalance.HasValue
                        ? Math.Round(updated.OpeningBalance.Value, 2, MidpointRounding.AwayFromZero)
                        : entity.OpeningBalance;
                    var openingDelta = Math.Round(newOpening - entity.OpeningBalance, 2, MidpointRounding.AwayFromZero);
                    var adjustedBalance = Math.Round(entity.CurrentBalance + openingDelta, 2, MidpointRounding.AwayFromZero);

                    if (adjustedBalance < 0m)
                        return (false, BadRequest(new { message = "Updating opening balance to this value would result in a negative current balance." }));

                    if (!scope.RequiresOwnerFilter && updated.FarmerId.HasValue)
                        entity.FarmerId = updated.FarmerId;
                    entity.AccountName = Clamp(updated.AccountName, 150);
                    entity.Location = string.IsNullOrWhiteSpace(updated.Location) ? entity.Location : Clamp(updated.Location, 150);
                    entity.Custodian = string.IsNullOrWhiteSpace(updated.Custodian) ? null : Clamp(updated.Custodian, 150);
                    entity.OpeningBalance = newOpening;
                    // Never blindly overwrite CurrentBalance without a ledger entry; adjust by openingDelta only
                    entity.CurrentBalance = adjustedBalance;
                    entity.Status = string.IsNullOrWhiteSpace(updated.Status) ? entity.Status : Clamp(updated.Status, 30);
                    entity.Remarks = string.IsNullOrWhiteSpace(updated.Remarks) ? null : Clamp(updated.Remarks, 500);
                    entity.RowVersion++;
                    entity.UpdatedAt = DateTime.UtcNow;

                    // Keep Opening Balance ledger transaction and subsequent running balances in sync
                    var openingTxn = await _context.BankAccountTransactions
                        .FirstOrDefaultAsync(t => t.CashAccountId == entity.Id && t.TransactionType == "Opening Balance");

                    if (openingDelta != 0m)
                    {
                        if (newOpening > 0m)
                        {
                            if (openingTxn != null)
                            {
                                openingTxn.AccountName = entity.AccountName;
                                openingTxn.AccountNumber = entity.AccountCode;
                                openingTxn.Description = Clamp($"Opening cash balance for {entity.AccountName}", 300);
                                openingTxn.Credit = newOpening;
                                openingTxn.Debit = 0m;
                                openingTxn.RunningBalance = newOpening;
                                openingTxn.UpdatedAt = DateTime.UtcNow;
                            }
                            else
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
                                    Description = Clamp($"Opening cash balance for {entity.AccountName}", 300),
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

                        var subsequentTxns = await _context.BankAccountTransactions
                            .Where(t => t.CashAccountId == entity.Id && t.TransactionType != "Opening Balance" && t.Status != "Cancelled")
                            .ToListAsync();
                        foreach (var stx in subsequentTxns)
                        {
                            stx.RunningBalance = Math.Round(stx.RunningBalance + openingDelta, 2, MidpointRounding.AwayFromZero);
                            stx.UpdatedAt = DateTime.UtcNow;
                        }
                    }
                    else if (openingTxn != null)
                    {
                        openingTxn.AccountName = entity.AccountName;
                        openingTxn.AccountNumber = entity.AccountCode;
                        openingTxn.Description = Clamp($"Opening cash balance for {entity.AccountName}", 300);
                        openingTxn.UpdatedAt = DateTime.UtcNow;
                    }

                    await _context.SaveChangesAsync();
                    return (true, Ok(entity));
                },
                maxAttempts: 5);
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager,Accountant")]
        [HttpPost("{id:int}/adjust")]
        public async Task<IActionResult> AdjustCashAccount(int id, [FromBody] CashAdjustmentRequest req)
        {
            if (req == null)
                return BadRequest(new { message = "Request body is required." });

            var amount = Math.Round(req.Amount, 2, MidpointRounding.AwayFromZero);
            if (amount <= 0m)
                return BadRequest(new { message = "Adjustment amount must be greater than zero." });

            var trimmedType = req.Type?.Trim() ?? string.Empty;
            bool isCashOut;
            if (CashOutTypes.Contains(trimmedType))
                isCashOut = true;
            else if (CashInTypes.Contains(trimmedType))
                isCashOut = false;
            else
                return BadRequest(new { message = $"Invalid adjustment type '{req.Type}'. Allowed values: Cash In, Deposit, Cash Out, Withdrawal." });

            var scope = GetScope();
            string? auditDetail = null;

            var adjustResult = await EfTransactionHelper.ExecuteWithRetryAsync(
                _context,
                async _ =>
                {
                    var entity = await LoadCashAccountForUpdateAsync(id);
                    if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId, forWrite: true))
                        return (false, NotFound(new { message = $"Cash account with ID {id} was not found." }));

                    if (!string.Equals(entity.Status, "Active", StringComparison.OrdinalIgnoreCase))
                        return (false, BadRequest(new { message = "Cannot adjust balance on an inactive cash account." }));

                    var idemKey = string.IsNullOrWhiteSpace(req.IdempotencyKey) ? null : Clamp(req.IdempotencyKey, 120);
                    if (idemKey != null)
                    {
                        var dupIdem = await _context.BankAccountTransactions.AsNoTracking()
                            .AnyAsync(t => t.IdempotencyKey == idemKey);
                        if (dupIdem)
                            return (false, Conflict(new { message = $"Duplicate cash adjustment detected (IdempotencyKey: {idemKey})." }));
                    }

                    var refNo = string.IsNullOrWhiteSpace(req.ReferenceNo) ? null : Clamp(req.ReferenceNo, 100);
                    if (refNo != null)
                    {
                        var refLower = refNo.ToLowerInvariant();
                        var dupRef = await _context.BankAccountTransactions.AsNoTracking()
                            .AnyAsync(t => t.CashAccountId == id && t.ReferenceNo != null && t.ReferenceNo.ToLower() == refLower);
                        if (dupRef)
                            return (false, Conflict(new { message = $"Duplicate reference '{refNo}' already recorded for this cash account." }));
                    }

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
                        Category = string.IsNullOrWhiteSpace(req.Category) ? "Cash Adjustment" : Clamp(req.Category, 100),
                        Description = string.IsNullOrWhiteSpace(req.Description)
                            ? Clamp(isCashOut ? $"Cash out from {entity.AccountName}" : $"Cash added to {entity.AccountName}", 300)
                            : Clamp(req.Description, 300),
                        ReferenceNo = refNo ?? txNo,
                        Credit = isCashOut ? 0m : amount,
                        Debit = isCashOut ? amount : 0m,
                        RunningBalance = newBalance,
                        Status = "Completed",
                        Reconciled = false,
                        Remarks = string.IsNullOrWhiteSpace(req.Remarks) ? null : Clamp(req.Remarks, 500),
                        IdempotencyKey = idemKey,
                        CreatedAt = DateTime.UtcNow
                    };

                    _context.BankAccountTransactions.Add(tx);
                    await _context.SaveChangesAsync();

                    var hasLater = await _context.BankAccountTransactions.AsNoTracking()
                        .AnyAsync(t => t.CashAccountId == entity.Id && t.Id != tx.Id && t.Status != "Cancelled" && t.TransactionDate > txDate);
                    if (hasLater)
                    {
                        await RecalculateCashRunningBalancesAsync(entity.Id, entity.OpeningBalance);
                        await _context.SaveChangesAsync();
                    }

                    auditDetail = $"{tx.TransactionType} ₹{amount:N2} on {entity.AccountName} ({tx.TransactionNo}), new balance ₹{newBalance:N2}";
                    return (true, Ok(new { account = entity, transaction = tx }));
                },
                maxAttempts: 5);

            if (auditDetail != null)
            {
                await WriteAuditAsync(isCashOut ? "CASH_OUT" : "CASH_IN", id.ToString(), auditDetail);
            }

            return adjustResult;
        }

        [Authorize(Roles = "Super Admin,SuperAdmin,Administrator,Admin,Farm Owner,Farm Manager,Manager")]
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteCashAccount(int id)
        {
            var scope = GetScope();
            string? deletedNameForAudit = null;

            var deleteResult = await EfTransactionHelper.ExecuteAsync(_context, async () =>
            {
                var entity = await LoadCashAccountForUpdateAsync(id);
                if (entity == null || !scope.CanAccessRecord(entity.OwnerUserId, entity.FarmerId, entity.TenantId, forWrite: true))
                    return (false, NotFound(new { message = $"Cash account with ID {id} was not found." }));

                var hasActivityTxns = await _context.BankAccountTransactions.AsNoTracking()
                    .AnyAsync(t => t.CashAccountId == id && t.TransactionType != "Opening Balance");
                if (hasActivityTxns)
                    return (false, Conflict(new { message = "Cannot delete cash account because it has linked ledger transactions. Set its status to Inactive instead." }));

                var accNameLower = entity.AccountName.Trim().ToLowerInvariant();
                var accCodeLower = entity.AccountCode.Trim().ToLowerInvariant();
                var hasPayments = await _context.FinancePayments.AsNoTracking()
                    .AnyAsync(p => !p.IsDeleted && (p.CashAccountId == id || p.BankAccount.ToLower() == accNameLower || p.BankAccount.ToLower() == accCodeLower));
                if (hasPayments)
                    return (false, Conflict(new { message = "Cannot delete cash account because it is linked to payment records." }));

                var hasReceipts = await _context.FinanceReceipts.AsNoTracking()
                    .AnyAsync(r => !r.IsDeleted && (r.CashAccountId == id || r.BankAccount.ToLower() == accNameLower || r.BankAccount.ToLower() == accCodeLower));
                if (hasReceipts)
                    return (false, Conflict(new { message = "Cannot delete cash account because it is linked to receipt records." }));

                var hasIncomes = await _context.IncomeTransactions.AsNoTracking()
                    .AnyAsync(i => !i.IsDeleted && i.CashAccountId == id);
                if (hasIncomes)
                    return (false, Conflict(new { message = "Cannot delete cash account because it is linked to income records." }));

                if (_expenseDb != null)
                {
                    var hasExpenses = await _expenseDb.ExpenseTransactions.AsNoTracking()
                        .AnyAsync(e => !e.IsDeleted && e.CashAccountId == id);
                    if (hasExpenses)
                        return (false, Conflict(new { message = "Cannot delete cash account because it is linked to expense records." }));
                }

                var openingTxns = await _context.BankAccountTransactions
                    .Where(t => t.CashAccountId == id && t.TransactionType == "Opening Balance")
                    .ToListAsync();
                if (openingTxns.Count > 0)
                    _context.BankAccountTransactions.RemoveRange(openingTxns);

                var deletedName = entity.AccountName;
                _context.CashAccounts.Remove(entity);
                await _context.SaveChangesAsync();
                deletedNameForAudit = deletedName;
                return (true, NoContent());
            });

            if (deletedNameForAudit != null)
            {
                await WriteAuditAsync("DELETE", id.ToString(), $"Deleted cash account {deletedNameForAudit}");
            }

            return deleteResult;
        }
    }
}

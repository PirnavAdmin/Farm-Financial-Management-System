using System.Globalization;
using AgriMan.Api.Data;
using AgriMan.Expenses.Api.Data;
using AgriMan.Unified.Api.DTOs.Notifications;
using AgriMan.Unified.Api.Hubs;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using SalesApi.Data;

namespace AgriMan.Unified.Api.Services.Notifications;

public class NotificationsService : INotificationsService
{
    private static readonly CultureInfo IndianCulture = CultureInfo.GetCultureInfo("en-IN");

    private static readonly string[] SupportedCategories =
    {
        "Upcoming & Payments",
        "Sales & Receivables",
        "Low Stock",
        "Crops & Seasons",
        "Loans & Receipts",
        "Security"
    };

    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly ApplicationDbContext _authDb;
    private readonly IHttpContextAccessor? _httpContextAccessor;
    private readonly IHubContext<NotificationsHub>? _hubContext;

    public NotificationsService(
        FarmDbContext farmDb,
        ExpenseDbContext expenseDb,
        SalesDbContext salesDb,
        ApplicationDbContext authDb,
        IHttpContextAccessor? httpContextAccessor = null,
        IHubContext<NotificationsHub>? hubContext = null)
    {
        _farmDb = farmDb;
        _expenseDb = expenseDb;
        _salesDb = salesDb;
        _authDb = authDb;
        _httpContextAccessor = httpContextAccessor;
        _hubContext = hubContext;
    }

    private FinanceCallerScope GetScope() =>
        FinanceScopeResolver.FromHttpContext(_httpContextAccessor);

    private async Task PushUnreadUpdateAsync(int userId, NotificationUnreadCountDto counts, CancellationToken cancellationToken)
    {
        if (_hubContext == null || userId <= 0) return;
        try
        {
            await _hubContext.Clients.Group(NotificationsHub.UserGroup(userId))
                .SendAsync("UnreadCountUpdated", counts, cancellationToken);
        }
        catch
        {
            // Non-fatal: SignalR push failure must never break API response
        }
    }

    public async Task<NotificationFeedResponseDto> GetNotificationsAsync(
        int userId,
        string? category = null,
        string? status = null,
        string? search = null,
        int? limit = null,
        bool includeCleared = true,
        CancellationToken cancellationToken = default,
        DateTime? fromDate = null,
        DateTime? toDate = null,
        int? page = null,
        int? pageSize = null)
    {
        var prefs = await GetPreferencesAsync(userId, cancellationToken);
        var allItems = await BuildLiveNotificationsAsync(userId, prefs, cancellationToken);

        var visibleItems = includeCleared
            ? allItems
            : allItems.Where(i => !i.IsCleared).ToList();

        var categoryCounts = new Dictionary<string, int>
        {
            ["All"] = visibleItems.Count
        };
        foreach (var cat in SupportedCategories)
        {
            categoryCounts[cat] = visibleItems.Count(i => i.Category == cat);
        }

        var unreadCount = visibleItems.Count(i => !i.IsRead);

        IEnumerable<NotificationItemDto> filtered = visibleItems;

        if (!string.IsNullOrWhiteSpace(category) && !category.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var cat = category.Trim();
            filtered = filtered.Where(i => i.Category.Equals(cat, StringComparison.OrdinalIgnoreCase));
        }

        if (!string.IsNullOrWhiteSpace(status) && !status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            var st = status.Trim().ToLowerInvariant();
            filtered = st switch
            {
                "unread" => filtered.Where(i => !i.IsRead),
                "read" => filtered.Where(i => i.IsRead),
                "high" => filtered.Where(i => i.Priority == 1),
                _ => filtered
            };
        }

        if (fromDate.HasValue)
        {
            var fromDay = fromDate.Value.Date;
            filtered = filtered.Where(i => i.CreatedAt.Date >= fromDay || (DateTime.TryParse(i.Date, out var d) && d.Date >= fromDay));
        }

        if (toDate.HasValue)
        {
            var toDay = toDate.Value.Date;
            filtered = filtered.Where(i => i.CreatedAt.Date <= toDay || (DateTime.TryParse(i.Date, out var d) && d.Date <= toDay));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim().ToLowerInvariant();
            filtered = filtered.Where(i =>
                i.Title.ToLowerInvariant().Contains(q) ||
                i.Message.ToLowerInvariant().Contains(q) ||
                i.TypeLabel.ToLowerInvariant().Contains(q) ||
                i.SourceModule.ToLowerInvariant().Contains(q));
        }

        var filteredList = filtered.ToList();
        var filteredTotal = filteredList.Count;

        if (page.HasValue && pageSize.HasValue && page.Value > 0 && pageSize.Value > 0)
        {
            var boundedSize = Math.Min(pageSize.Value, 200);
            filteredList = filteredList.Skip((page.Value - 1) * boundedSize).Take(boundedSize).ToList();
        }
        else if (limit.HasValue && limit.Value > 0)
        {
            filteredList = filteredList.Take(limit.Value).ToList();
        }

        return new NotificationFeedResponseDto
        {
            Items = filteredList,
            TotalCount = filteredTotal,
            UnreadCount = unreadCount,
            CategoryCounts = categoryCounts,
            Preferences = prefs
        };
    }

    public async Task<NotificationUnreadCountDto> GetUnreadCountAsync(
        int userId,
        CancellationToken cancellationToken = default)
    {
        var prefs = await GetPreferencesAsync(userId, cancellationToken);
        var items = await BuildLiveNotificationsAsync(userId, prefs, cancellationToken);
        return new NotificationUnreadCountDto
        {
            TotalCount = items.Count,
            UnreadCount = items.Count(i => !i.IsRead)
        };
    }

    public async Task<NotificationUnreadCountDto> MarkReadAsync(
        int userId,
        string notificationId,
        bool isRead,
        CancellationToken cancellationToken = default)
    {
        var key = notificationId.Trim();
        if (string.IsNullOrEmpty(key))
        {
            throw new ArgumentException("Notification ID is required.", nameof(notificationId));
        }

        var now = DateTime.UtcNow;
        var existing = await _farmDb.NotificationStates
            .FirstOrDefaultAsync(s => s.UserId == userId && s.NotificationKey == key, cancellationToken);

        if (existing == null)
        {
            existing = new NotificationState
            {
                UserId = userId,
                NotificationKey = key,
                IsRead = isRead,
                IsCleared = false,
                IsDeleted = false,
                ReadAt = isRead ? now : null,
                FirstSeenAt = now,
                UpdatedAt = now
            };
            _farmDb.NotificationStates.Add(existing);
        }
        else
        {
            existing.IsRead = isRead;
            existing.ReadAt = isRead ? now : null;
            existing.UpdatedAt = now;
        }

        await _farmDb.SaveChangesAsync(cancellationToken);
        var counts = await GetUnreadCountAsync(userId, cancellationToken);
        await PushUnreadUpdateAsync(userId, counts, cancellationToken);
        return counts;
    }

    public async Task<NotificationUnreadCountDto> MarkAllReadAsync(
        int userId,
        IEnumerable<string>? ids = null,
        CancellationToken cancellationToken = default)
    {
        var targetKeys = await ResolveTargetKeysAsync(userId, ids, cancellationToken);
        if (targetKeys.Count > 0)
        {
            await UpsertStatesAsync(userId, targetKeys, markRead: true, markCleared: false, markDeleted: false, cancellationToken);
        }

        var counts = await GetUnreadCountAsync(userId, cancellationToken);
        await PushUnreadUpdateAsync(userId, counts, cancellationToken);
        return counts;
    }

    public async Task<NotificationUnreadCountDto> ClearAllAsync(
        int userId,
        IEnumerable<string>? ids = null,
        CancellationToken cancellationToken = default)
    {
        var targetKeys = await ResolveTargetKeysAsync(userId, ids, cancellationToken);
        if (targetKeys.Count > 0)
        {
            await UpsertStatesAsync(userId, targetKeys, markRead: true, markCleared: true, markDeleted: false, cancellationToken);
        }

        var counts = await GetUnreadCountAsync(userId, cancellationToken);
        await PushUnreadUpdateAsync(userId, counts, cancellationToken);
        return counts;
    }

    public async Task<NotificationUnreadCountDto> DeleteNotificationAsync(
        int userId,
        string notificationId,
        CancellationToken cancellationToken = default)
    {
        var key = notificationId.Trim();
        if (!string.IsNullOrEmpty(key))
        {
            await UpsertStatesAsync(userId, new List<string> { key }, markRead: true, markCleared: true, markDeleted: true, cancellationToken);

            // Also mark persisted NotificationRecord as deleted if targeted directly
            var persisted = await _farmDb.NotificationRecords
                .Where(n => n.NotificationKey == key && (n.UserId == userId || n.UserId == null))
                .ToListAsync(cancellationToken);
            if (persisted.Count > 0)
            {
                foreach (var rec in persisted)
                {
                    if (rec.UserId == userId) rec.IsDeleted = true;
                }
                await _farmDb.SaveChangesAsync(cancellationToken);
            }
        }

        var counts = await GetUnreadCountAsync(userId, cancellationToken);
        await PushUnreadUpdateAsync(userId, counts, cancellationToken);
        return counts;
    }

    public async Task<NotificationUnreadCountDto> DeleteBatchAsync(
        int userId,
        IEnumerable<string>? ids = null,
        CancellationToken cancellationToken = default)
    {
        var targetKeys = await ResolveTargetKeysAsync(userId, ids, cancellationToken);
        if (targetKeys.Count > 0)
        {
            await UpsertStatesAsync(userId, targetKeys, markRead: true, markCleared: true, markDeleted: true, cancellationToken);
        }

        var counts = await GetUnreadCountAsync(userId, cancellationToken);
        await PushUnreadUpdateAsync(userId, counts, cancellationToken);
        return counts;
    }

    public async Task<NotificationPreferencesDto> GetPreferencesAsync(
        int userId,
        CancellationToken cancellationToken = default)
    {
        var pref = await _farmDb.NotificationPreferences
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

        if (pref == null)
        {
            return new NotificationPreferencesDto();
        }

        return new NotificationPreferencesDto
        {
            General = pref.General,
            Payments = pref.Payments,
            Loans = pref.Loans,
            LowStock = pref.LowStock,
            Security = pref.Security
        };
    }

    public async Task<NotificationPreferencesDto> SavePreferencesAsync(
        int userId,
        NotificationPreferencesDto request,
        CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var existing = await _farmDb.NotificationPreferences
            .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

        if (existing == null)
        {
            existing = new NotificationPreference
            {
                UserId = userId,
                General = request.General,
                Payments = request.Payments,
                Loans = request.Loans,
                LowStock = request.LowStock,
                Security = request.Security,
                UpdatedAt = now
            };
            _farmDb.NotificationPreferences.Add(existing);
        }
        else
        {
            existing.General = request.General;
            existing.Payments = request.Payments;
            existing.Loans = request.Loans;
            existing.LowStock = request.LowStock;
            existing.Security = request.Security;
            existing.UpdatedAt = now;
        }

        await _farmDb.SaveChangesAsync(cancellationToken);

        return new NotificationPreferencesDto
        {
            General = existing.General,
            Payments = existing.Payments,
            Loans = existing.Loans,
            LowStock = existing.LowStock,
            Security = existing.Security
        };
    }

    private async Task<List<string>> ResolveTargetKeysAsync(
        int userId,
        IEnumerable<string>? ids,
        CancellationToken cancellationToken)
    {
        var requested = ids?
            .Where(x => !string.IsNullOrWhiteSpace(x))
            .Select(x => x.Trim())
            .Distinct(StringComparer.Ordinal)
            .ToList() ?? new List<string>();

        if (requested.Count > 0)
        {
            return requested;
        }

        var prefs = await GetPreferencesAsync(userId, cancellationToken);
        var allItems = await BuildLiveNotificationsAsync(userId, prefs, cancellationToken);
        return allItems.Select(i => i.Id).Distinct(StringComparer.Ordinal).ToList();
    }

    private async Task UpsertStatesAsync(
        int userId,
        List<string> keys,
        bool markRead,
        bool markCleared,
        bool markDeleted,
        CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        var existingMap = await _farmDb.NotificationStates
            .Where(s => s.UserId == userId && keys.Contains(s.NotificationKey))
            .ToDictionaryAsync(s => s.NotificationKey, cancellationToken);

        foreach (var key in keys)
        {
            if (!existingMap.TryGetValue(key, out var state))
            {
                state = new NotificationState
                {
                    UserId = userId,
                    NotificationKey = key,
                    IsRead = markRead,
                    IsCleared = markCleared,
                    IsDeleted = markDeleted,
                    ReadAt = markRead ? now : null,
                    ClearedAt = markCleared ? now : null,
                    DeletedAt = markDeleted ? now : null,
                    FirstSeenAt = now,
                    UpdatedAt = now
                };
                _farmDb.NotificationStates.Add(state);
            }
            else
            {
                if (markRead)
                {
                    state.IsRead = true;
                    state.ReadAt ??= now;
                }
                if (markCleared)
                {
                    state.IsCleared = true;
                    state.ClearedAt ??= now;
                }
                if (markDeleted)
                {
                    state.IsDeleted = true;
                    state.DeletedAt ??= now;
                }
                state.UpdatedAt = now;
            }
        }

        await _farmDb.SaveChangesAsync(cancellationToken);
    }

    private async Task<List<NotificationItemDto>> BuildLiveNotificationsAsync(
        int userId,
        NotificationPreferencesDto prefs,
        CancellationToken cancellationToken)
    {
        var scope = GetScope();
        var items = new List<NotificationItemDto>();
        var seen = new HashSet<string>(StringComparer.Ordinal);

        void AddItem(NotificationItemDto item)
        {
            if (string.IsNullOrWhiteSpace(item.Id) || !seen.Add(item.Id)) return;
            items.Add(item);
        }

        // 0. Persisted custom/system notifications
        await CollectPersistedRecordsAsync(userId, scope, AddItem, cancellationToken);

        if (prefs.Payments)
        {
            await CollectUpcomingAndFinancePaymentsAsync(scope, AddItem, cancellationToken);
            await CollectSalesAndReceivablesAsync(scope, AddItem, cancellationToken);
        }

        if (prefs.Loans)
        {
            await CollectLoansAsync(scope, AddItem, cancellationToken);
        }

        if (prefs.LowStock)
        {
            await CollectLowStockAsync(scope, AddItem, cancellationToken);
        }

        if (prefs.General)
        {
            await CollectReceiptsAsync(scope, AddItem, cancellationToken);
            await CollectCropsAndSeasonsAsync(scope, AddItem, cancellationToken);
            await CollectRecentTransactionsAsync(scope, AddItem, cancellationToken);
        }

        if (prefs.Security && userId > 0)
        {
            await CollectSecurityAlertsAsync(userId, AddItem, cancellationToken);
        }

        var states = await _farmDb.NotificationStates
            .AsNoTracking()
            .Where(s => s.UserId == userId)
            .ToDictionaryAsync(s => s.NotificationKey, cancellationToken);

        var filteredItems = new List<NotificationItemDto>(items.Count);
        foreach (var item in items)
        {
            if (states.TryGetValue(item.Id, out var state))
            {
                if (state.IsDeleted) continue;
                item.IsRead = state.IsRead;
                item.IsCleared = state.IsCleared;
                item.ReadAt = state.ReadAt;
            }
            filteredItems.Add(item);
        }

        filteredItems.Sort((a, b) =>
        {
            var pCmp = a.Priority.CompareTo(b.Priority);
            if (pCmp != 0) return pCmp;
            var tA = a.Timestamp > 0 ? a.Timestamp : a.EventTimestamp;
            var tB = b.Timestamp > 0 ? b.Timestamp : b.EventTimestamp;
            return tB.CompareTo(tA);
        });

        return filteredItems;
    }

    private async Task CollectPersistedRecordsAsync(
        int userId,
        FinanceCallerScope scope,
        Action<NotificationItemDto> addItem,
        CancellationToken cancellationToken)
    {
        var query = _farmDb.NotificationRecords
            .AsNoTracking()
            .Where(n => !n.IsDeleted && (n.UserId == userId || (n.UserId == null && (n.TenantId == null || n.TenantId == scope.TenantId))));

        var records = await query
            .OrderByDescending(n => n.CreatedAt)
            .Take(25)
            .ToListAsync(cancellationToken);

        foreach (var n in records)
        {
            addItem(new NotificationItemDto
            {
                Id = string.IsNullOrWhiteSpace(n.NotificationKey) ? $"rec-db-{n.Id}" : n.NotificationKey,
                Category = n.Category,
                TypeLabel = n.TypeLabel,
                SourceModule = n.SourceModule,
                TargetNav = n.TargetNav,
                Severity = n.Severity,
                Priority = n.Priority,
                Icon = n.Icon,
                Title = n.Title,
                Message = n.Message,
                Date = n.CreatedAt.ToString("yyyy-MM-dd"),
                CreatedAt = n.CreatedAt,
                Timestamp = ToEpochMs(n.CreatedAt),
                EventTimestamp = ToEpochMs(n.CreatedAt),
                IsRead = n.IsRead
            });
        }
    }

    private async Task CollectUpcomingAndFinancePaymentsAsync(
        FinanceCallerScope scope,
        Action<NotificationItemDto> addItem,
        CancellationToken cancellationToken)
    {
        var purQuery = _farmDb.Purchases
            .Include(p => p.Supplier)
            .AsNoTracking()
            .Where(p => p.BalanceAmount > 0 && p.PaymentStatus != "Paid" && p.PaymentStatus != "Completed");

        if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
        {
            purQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                ? purQuery.Where(p => p.TenantId == scope.TenantId)
                : purQuery.Where(p => p.TenantId == null);
            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue && scope.FarmerId.HasValue)
                    purQuery = purQuery.Where(p => p.OwnerUserId == scope.UserId.Value || p.FarmerId == scope.FarmerId.Value);
                else if (scope.UserId.HasValue)
                    purQuery = purQuery.Where(p => p.OwnerUserId == scope.UserId.Value);
                else if (scope.FarmerId.HasValue)
                    purQuery = purQuery.Where(p => p.FarmerId == scope.FarmerId.Value);
                else
                    purQuery = purQuery.Where(_ => false);
            }
        }

        var pendingPurchases = await purQuery
            .OrderBy(p => p.PurchaseDate)
            .ThenBy(p => p.Id)
            .Take(10)
            .ToListAsync(cancellationToken);

        var today = DateTime.UtcNow.Date;
        foreach (var p in pendingPurchases)
        {
            var dueDate = p.PurchaseDate.AddDays(30);
            var isOverdue = dueDate.Date < today;
            var supplier = p.Supplier?.Name ?? "Agro Supplier";
            var statusText = isOverdue ? "Overdue" : "Due Soon";

            addItem(new NotificationItemDto
            {
                Id = $"upcoming-{p.Id}",
                Category = "Upcoming & Payments",
                TypeLabel = isOverdue ? "Overdue Payment" : "Upcoming Payment",
                SourceModule = "Payments",
                TargetNav = "Payments",
                Severity = isOverdue ? "critical" : "warning",
                Priority = 1,
                Icon = "📅",
                Title = $"{supplier} — Purchase Payable",
                Message = $"Upcoming payment of {FormatInr(p.BalanceAmount)} (Purchase Invoice {p.PurchaseNo}) is {statusText} on {FormatDateLabel(dueDate)}.",
                Date = dueDate.ToString("yyyy-MM-dd"),
                CreatedAt = p.PurchaseDate,
                Timestamp = ToEpochMs(dueDate),
                EventTimestamp = ToEpochMs(p.PurchaseDate)
            });
        }

        var payQuery = _farmDb.FinancePayments
            .AsNoTracking()
            .Where(p => !p.IsDeleted && p.Status != "Cancelled");

        if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
        {
            payQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                ? payQuery.Where(p => p.TenantId == scope.TenantId)
                : payQuery.Where(p => p.TenantId == null);
            if (scope.RequiresOwnerFilter)
            {
                payQuery = scope.UserId.HasValue
                    ? payQuery.Where(p => p.OwnerUserId == scope.UserId.Value || (scope.FarmerId.HasValue && p.FarmerId == scope.FarmerId.Value))
                    : payQuery.Where(_ => false);
            }
        }

        var payments = await payQuery
            .OrderByDescending(p => p.Date)
            .ThenByDescending(p => p.Id)
            .Take(25)
            .ToListAsync(cancellationToken);

        for (var idx = 0; idx < payments.Count; idx++)
        {
            var p = payments[idx];
            var status = string.IsNullOrWhiteSpace(p.Status) ? "Completed" : p.Status;
            var lower = status.ToLowerInvariant();
            var isPending = lower == "pending" || lower == "processing";
            var isFailed = lower == "failed";

            if (!isPending && !isFailed && idx >= 5) continue;

            var amt = p.TotalAmount > 0 ? p.TotalAmount : p.Amount;
            var payee = !string.IsNullOrWhiteSpace(p.Party) ? p.Party : (p.Purpose ?? "Payee");
            var cropPart = !string.IsNullOrWhiteSpace(p.Crop) ? $" for {p.Crop}" : "";

            addItem(new NotificationItemDto
            {
                Id = $"fin-pay-{p.Id}",
                Category = "Upcoming & Payments",
                TypeLabel = isFailed ? "Payment Failed" : isPending ? "Pending Payment" : "Payment Completed",
                SourceModule = "Finance / Payments",
                TargetNav = "Payments",
                Severity = isFailed ? "critical" : isPending ? "warning" : "success",
                Priority = isFailed || isPending ? 1 : 3,
                Icon = isFailed ? "⚠️" : isPending ? "⏳" : "💸",
                Title = $"{(string.IsNullOrWhiteSpace(p.PaymentNo) ? "Payment" : p.PaymentNo)} — {payee}",
                Message = $"{(string.IsNullOrWhiteSpace(p.Purpose) ? "Payment" : p.Purpose)} of {FormatInr(amt)} via {(string.IsNullOrWhiteSpace(p.PaymentMode) ? "Bank" : p.PaymentMode)} ({status}){cropPart}.",
                Date = p.Date.ToString("yyyy-MM-dd"),
                CreatedAt = p.CreatedAt,
                Timestamp = ToEpochMs(p.Date),
                EventTimestamp = ToEpochMs(p.CreatedAt)
            });
        }
    }

    private async Task CollectLoansAsync(
        FinanceCallerScope scope,
        Action<NotificationItemDto> addItem,
        CancellationToken cancellationToken)
    {
        var loanQuery = _farmDb.Loans
            .AsNoTracking()
            .Where(l => l.Status != "Cancelled" && l.Status != "Closed");

        if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
        {
            loanQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                ? loanQuery.Where(l => l.TenantId == scope.TenantId)
                : loanQuery.Where(l => l.TenantId == null);
            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue && scope.FarmerId.HasValue)
                    loanQuery = loanQuery.Where(l => l.OwnerUserId == scope.UserId.Value || l.FarmerId == scope.FarmerId.Value);
                else if (scope.UserId.HasValue)
                    loanQuery = loanQuery.Where(l => l.OwnerUserId == scope.UserId.Value);
                else if (scope.FarmerId.HasValue)
                    loanQuery = loanQuery.Where(l => l.FarmerId == scope.FarmerId.Value);
                else
                    loanQuery = loanQuery.Where(_ => false);
            }
        }

        var loans = await loanQuery
            .OrderByDescending(l => l.CreatedAt)
            .ToListAsync(cancellationToken);

        foreach (var l in loans)
        {
            var isActive = string.Equals(l.Status, "Active", StringComparison.OrdinalIgnoreCase);
            if (!isActive && l.OutstandingPrincipal <= 0) continue;

            var emiText = l.EmiAmount > 0 ? $" (EMI: {FormatInr(l.EmiAmount)})" : "";
            var dueDate = l.NextEmiDueDate ?? l.StartDate;

            addItem(new NotificationItemDto
            {
                Id = $"loan-{l.Id}",
                Category = "Loans & Receipts",
                TypeLabel = "Loan Schedule",
                SourceModule = "Loans & Finance",
                TargetNav = "Loans & Finance",
                Severity = l.OutstandingPrincipal > 0 ? "warning" : "info",
                Priority = 2,
                Icon = "🏦",
                Title = $"{(string.IsNullOrWhiteSpace(l.LoanNo) ? "Farm Loan" : l.LoanNo)} — {l.BankLender}",
                Message = $"Active {l.LoanType} with outstanding balance {FormatInr(l.OutstandingPrincipal)}{emiText}.",
                Date = dueDate.ToString("yyyy-MM-dd"),
                CreatedAt = l.CreatedAt,
                Timestamp = ToEpochMs(dueDate),
                EventTimestamp = ToEpochMs(l.CreatedAt)
            });
        }
    }

    private async Task CollectSalesAndReceivablesAsync(
        FinanceCallerScope scope,
        Action<NotificationItemDto> addItem,
        CancellationToken cancellationToken)
    {
        var salesQuery = _salesDb.Sales.AsNoTracking().AsQueryable();
        var spQuery = _salesDb.SalesPayments.AsNoTracking().AsQueryable();

        if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
        {
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                salesQuery = salesQuery.Where(s => s.TenantId == scope.TenantId);
                spQuery = spQuery.Where(p => p.TenantId == scope.TenantId);
            }
            else
            {
                salesQuery = salesQuery.Where(s => s.TenantId == null);
                spQuery = spQuery.Where(p => p.TenantId == null);
            }

            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue)
                {
                    salesQuery = salesQuery.Where(s => s.OwnerUserId == scope.UserId.Value);
                    spQuery = spQuery.Where(p => p.OwnerUserId == scope.UserId.Value);
                }
                else
                {
                    salesQuery = salesQuery.Where(_ => false);
                    spQuery = spQuery.Where(_ => false);
                }
            }
        }

        var sales = await salesQuery
            .OrderByDescending(s => s.SalesDate)
            .ThenByDescending(s => s.Id)
            .ToListAsync(cancellationToken);

        var salesPayments = await spQuery
            .OrderByDescending(p => p.PaymentDate)
            .ThenByDescending(p => p.Id)
            .ToListAsync(cancellationToken);

        var payBySaleId = salesPayments
            .Where(p => p.SaleId.HasValue)
            .GroupBy(p => p.SaleId!.Value)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.PaymentAmount));

        foreach (var sale in sales)
        {
            var receivedFromPayments = payBySaleId.TryGetValue(sale.Id, out var byIdSum)
                ? byIdSum
                : salesPayments.Where(p => string.Equals(p.SalesNo, sale.SalesNo, StringComparison.OrdinalIgnoreCase)).Sum(p => p.PaymentAmount);

            var isPaid = string.Equals(sale.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase);
            var received = isPaid ? sale.NetAmount : Math.Min(sale.NetAmount, receivedFromPayments);
            var outstanding = Math.Max(0m, Math.Round(sale.NetAmount - received, 2));

            if (outstanding > 0 || !isPaid)
            {
                var buyer = string.IsNullOrWhiteSpace(sale.Buyer) ? "Buyer" : sale.Buyer;
                var crop = string.IsNullOrWhiteSpace(sale.Crop) ? "harvest" : sale.Crop;

                addItem(new NotificationItemDto
                {
                    Id = $"recv-{sale.SalesNo}",
                    Category = "Sales & Receivables",
                    TypeLabel = received > 0 ? "Partial Receivable" : "Payment Due",
                    SourceModule = "Sales / Receivables",
                    TargetNav = "Receivables",
                    Severity = "warning",
                    Priority = 1,
                    Icon = "🧾",
                    Title = $"{sale.SalesNo} — {buyer}",
                    Message = $"Receivable of {FormatInr(outstanding)} pending from {buyer} for {crop} (Invoiced: {FormatInr(sale.NetAmount)}).",
                    Date = sale.SalesDate.ToString("yyyy-MM-dd"),
                    CreatedAt = sale.CreatedAt,
                    Timestamp = ToEpochMs(sale.SalesDate),
                    EventTimestamp = ToEpochMs(sale.CreatedAt)
                });
            }
        }

        foreach (var sp in salesPayments.Take(6))
        {
            var buyer = string.IsNullOrWhiteSpace(sp.Buyer) ? "Buyer" : sp.Buyer;
            addItem(new NotificationItemDto
            {
                Id = $"spay-{sp.PaymentNo}",
                Category = "Sales & Receivables",
                TypeLabel = "Collection Received",
                SourceModule = "Sales / Receivables",
                TargetNav = "Receivables",
                Severity = "success",
                Priority = 3,
                Icon = "💰",
                Title = $"{(string.IsNullOrWhiteSpace(sp.PaymentNo) ? "Payment" : sp.PaymentNo)} — {buyer}",
                Message = $"Collected {FormatInr(sp.PaymentAmount)} from {buyer} via {sp.PaymentMode} for {sp.SalesNo}.",
                Date = sp.PaymentDate.ToString("yyyy-MM-dd"),
                CreatedAt = sp.CreatedAt,
                Timestamp = ToEpochMs(sp.PaymentDate),
                EventTimestamp = ToEpochMs(sp.CreatedAt)
            });
        }
    }

    private async Task CollectReceiptsAsync(
        FinanceCallerScope scope,
        Action<NotificationItemDto> addItem,
        CancellationToken cancellationToken)
    {
        var recQuery = _farmDb.FinanceReceipts
            .AsNoTracking()
            .Where(r => !r.IsDeleted && r.Status != "Cancelled");

        if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
        {
            recQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                ? recQuery.Where(r => r.TenantId == scope.TenantId)
                : recQuery.Where(r => r.TenantId == null);
            if (scope.RequiresOwnerFilter)
            {
                recQuery = scope.UserId.HasValue
                    ? recQuery.Where(r => r.OwnerUserId == scope.UserId.Value || (scope.FarmerId.HasValue && r.FarmerId == scope.FarmerId.Value))
                    : recQuery.Where(_ => false);
            }
        }

        var receipts = await recQuery
            .OrderByDescending(r => r.Date)
            .ThenByDescending(r => r.Id)
            .Take(5)
            .ToListAsync(cancellationToken);

        foreach (var r in receipts)
        {
            var st = string.IsNullOrWhiteSpace(r.Status) ? "Completed" : r.Status;
            var lower = st.ToLowerInvariant();
            var isPending = lower == "pending" || lower == "processing";
            var amt = r.FinalAmount > 0 ? r.FinalAmount : r.Amount;
            var payer = !string.IsNullOrWhiteSpace(r.From) ? r.From : (r.Purpose ?? "Payer");

            addItem(new NotificationItemDto
            {
                Id = $"rec-{r.Id}",
                Category = "Loans & Receipts",
                TypeLabel = isPending ? "Pending Receipt" : "Receipt Recorded",
                SourceModule = "Finance / Receipts",
                TargetNav = "Receipts",
                Severity = isPending ? "warning" : "success",
                Priority = isPending ? 2 : 3,
                Icon = "📥",
                Title = $"{(string.IsNullOrWhiteSpace(r.ReceiptNo) ? "Receipt" : r.ReceiptNo)} — {payer}",
                Message = $"{(string.IsNullOrWhiteSpace(r.Purpose) ? "Receipt" : r.Purpose)} of {FormatInr(amt)} ({st}).",
                Date = r.Date.ToString("yyyy-MM-dd"),
                CreatedAt = r.CreatedAt,
                Timestamp = ToEpochMs(r.Date),
                EventTimestamp = ToEpochMs(r.CreatedAt)
            });
        }
    }

    private async Task CollectLowStockAsync(
        FinanceCallerScope scope,
        Action<NotificationItemDto> addItem,
        CancellationToken cancellationToken)
    {
        var invQuery = _farmDb.Inventory
            .Include(i => i.Product)
                .ThenInclude(p => p!.Category)
            .Include(i => i.Product)
                .ThenInclude(p => p!.Units)
            .AsNoTracking()
            .Where(i => i.Product != null && i.Product.IsActive && i.Product.ReorderLevel > 0 && i.CurrentStock <= i.Product.ReorderLevel);

        if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
        {
            invQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                ? invQuery.Where(i => i.TenantId == null || i.TenantId == scope.TenantId)
                : invQuery.Where(i => i.TenantId == null);
            if (scope.RequiresOwnerFilter && scope.UserId.HasValue)
                invQuery = invQuery.Where(i => i.OwnerUserId == null || i.OwnerUserId == scope.UserId.Value);
        }

        var lowStocks = await invQuery
            .OrderBy(i => i.CurrentStock)
            .ThenByDescending(i => i.Product!.ReorderLevel - i.CurrentStock)
            .ToListAsync(cancellationToken);

        foreach (var i in lowStocks)
        {
            var prod = i.Product!;
            var unit = prod.Units?.ShortCode ?? "Units";
            var deficit = Math.Max(0m, prod.ReorderLevel - i.CurrentStock);
            var isOut = i.CurrentStock <= 0;
            var isCritical = !isOut && i.CurrentStock <= (prod.ReorderLevel * 0.5m);
            var typeLabel = isOut ? "Out of Stock" : isCritical ? "Critical Low" : "Low Stock";
            var severity = isOut || isCritical ? "critical" : "warning";
            var priority = isOut || isCritical ? 1 : 2;
            var ts = i.LastUpdated == default ? DateTime.UtcNow : i.LastUpdated;

            addItem(new NotificationItemDto
            {
                Id = $"stock-ctx-{prod.Id}",
                Category = "Low Stock",
                TypeLabel = typeLabel,
                SourceModule = "Inventory / Low Stock",
                TargetNav = "Low Stock",
                Severity = severity,
                Priority = priority,
                Icon = "📦",
                Title = $"{prod.Name} ({prod.Code})",
                Message = $"Stock is {typeLabel}: {FormatQuantity(i.CurrentStock)} {unit} available vs minimum {FormatQuantity(prod.ReorderLevel)} {unit} (Deficit: {FormatQuantity(deficit)} {unit}).",
                Date = ts.ToString("yyyy-MM-dd"),
                CreatedAt = ts,
                Timestamp = ToEpochMs(ts),
                EventTimestamp = ToEpochMs(ts)
            });
        }
    }

    private async Task CollectCropsAndSeasonsAsync(
        FinanceCallerScope scope,
        Action<NotificationItemDto> addItem,
        CancellationToken cancellationToken)
    {
        var seasonsQuery = _farmDb.CropSeasons
            .Include(s => s.Crop)
            .Include(s => s.Farm)
            .AsNoTracking()
            .AsQueryable();

        var activitiesQuery = _farmDb.CropActivities.AsNoTracking().AsQueryable();

        if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
        {
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                seasonsQuery = seasonsQuery.Where(s => s.Farm != null && (s.Farm.TenantId == null || s.Farm.TenantId == scope.TenantId));
                activitiesQuery = activitiesQuery.Where(a => a.TenantId == null || a.TenantId == scope.TenantId);
            }
            else
            {
                seasonsQuery = seasonsQuery.Where(s => s.Farm == null || s.Farm.TenantId == null);
                activitiesQuery = activitiesQuery.Where(a => a.TenantId == null);
            }

            if (scope.RequiresOwnerFilter && scope.UserId.HasValue)
            {
                seasonsQuery = seasonsQuery.Where(s => s.Farm != null && (s.Farm.OwnerUserId == scope.UserId.Value || (scope.FarmerId.HasValue && s.Farm.FarmerId == scope.FarmerId.Value)));
                activitiesQuery = activitiesQuery.Where(a => a.OwnerUserId == null || a.OwnerUserId == scope.UserId.Value);
            }
        }

        var seasons = await seasonsQuery
            .OrderByDescending(s => s.CreatedAt)
            .ToListAsync(cancellationToken);

        var addedCropCount = 0;

        for (var idx = 0; idx < seasons.Count; idx++)
        {
            var s = seasons[idx];
            var st = string.IsNullOrWhiteSpace(s.Status) ? "Active" : s.Status;
            var isActive = st.Equals("In Progress", StringComparison.OrdinalIgnoreCase)
                || st.Equals("Scheduled", StringComparison.OrdinalIgnoreCase)
                || st.Equals("Planned", StringComparison.OrdinalIgnoreCase);

            if (!isActive && idx >= 3) continue;

            var cropName = s.Crop?.CropName ?? "Crop";
            var farmName = s.Farm?.FarmName ?? "Farm";
            var targetDate = s.ExpectedHarvestDate ?? s.SowingDate;

            addItem(new NotificationItemDto
            {
                Id = $"season-{s.Id}",
                Category = "Crops & Seasons",
                TypeLabel = $"Season: {st}",
                SourceModule = "Agriculture / Crop Season",
                TargetNav = "Crop Season",
                Severity = isActive ? "info" : "success",
                Priority = isActive ? 2 : 3,
                Icon = "🌾",
                Title = $"{s.SeasonName} — {cropName}",
                Message = $"{farmName} ({FormatQuantity(s.AreaAcres)} Acres) is {st}. Expected harvest: {FormatDateLabel(targetDate)}.",
                Date = targetDate.ToString("yyyy-MM-dd"),
                CreatedAt = s.CreatedAt,
                Timestamp = ToEpochMs(targetDate),
                EventTimestamp = ToEpochMs(s.CreatedAt)
            });
            addedCropCount++;
        }

        var activities = await activitiesQuery
            .OrderByDescending(a => a.ActivityDate)
            .ThenByDescending(a => a.Id)
            .Take(6)
            .ToListAsync(cancellationToken);

        for (var idx = 0; idx < activities.Count; idx++)
        {
            var a = activities[idx];
            var st = string.IsNullOrWhiteSpace(a.Status) ? "Completed" : a.Status;
            var isOngoing = st.Equals("In Progress", StringComparison.OrdinalIgnoreCase)
                || st.Equals("Scheduled", StringComparison.OrdinalIgnoreCase)
                || st.Equals("Pending", StringComparison.OrdinalIgnoreCase);

            if (!isOngoing && idx >= 3) continue;

            var cropName = string.IsNullOrWhiteSpace(a.Crop) ? "Crop" : a.Crop;
            var farmName = string.IsNullOrWhiteSpace(a.Farm) ? "Farm" : a.Farm;
            var costText = a.TotalCost > 0 ? $", Cost: {FormatInr(a.TotalCost)}" : "";

            addItem(new NotificationItemDto
            {
                Id = $"act-{(string.IsNullOrWhiteSpace(a.ActivityCode) ? a.Id.ToString() : a.ActivityCode)}",
                Category = "Crops & Seasons",
                TypeLabel = $"Activity: {st}",
                SourceModule = "Agriculture / Crop Activities",
                TargetNav = "Crop Activities",
                Severity = isOngoing ? "warning" : "info",
                Priority = isOngoing ? 2 : 3,
                Icon = "🚜",
                Title = $"{(string.IsNullOrWhiteSpace(a.ActivityCode) ? "Activity" : a.ActivityCode)} — {(string.IsNullOrWhiteSpace(a.ActivityType) ? "Field Work" : a.ActivityType)} ({cropName})",
                Message = $"{farmName} field activity scheduled/logged on {FormatDateLabel(a.ActivityDate)} ({st}{costText}).",
                Date = a.ActivityDate.ToString("yyyy-MM-dd"),
                CreatedAt = a.CreatedAt,
                Timestamp = ToEpochMs(a.ActivityDate),
                EventTimestamp = ToEpochMs(a.CreatedAt)
            });
            addedCropCount++;
        }

        if (addedCropCount == 0)
        {
            var cropsQuery = _farmDb.Crops.AsNoTracking().Where(c => c.Status == "Active");
            if (scope.IsAuthenticated && !scope.IsPlatformAdmin && !string.IsNullOrWhiteSpace(scope.TenantId))
                cropsQuery = cropsQuery.Where(c => c.TenantId == null || c.TenantId == scope.TenantId);

            var activeCrops = await cropsQuery.OrderBy(c => c.Id).Take(4).ToListAsync(cancellationToken);

            foreach (var c in activeCrops)
            {
                addItem(new NotificationItemDto
                {
                    Id = $"crop-master-{c.CropCode}",
                    Category = "Crops & Seasons",
                    TypeLabel = "Active Crop",
                    SourceModule = "Masters / Crops",
                    TargetNav = "Crops",
                    Severity = "info",
                    Priority = 3,
                    Icon = "🌱",
                    Title = $"{c.CropCode} — {c.CropName}",
                    Message = $"{c.CropType} is currently Active in Crop Master ({c.DefaultUnit}).",
                    Date = c.CreatedAt.ToString("yyyy-MM-dd"),
                    CreatedAt = c.CreatedAt,
                    Timestamp = ToEpochMs(c.CreatedAt),
                    EventTimestamp = ToEpochMs(c.CreatedAt)
                });
            }
        }
    }

    private async Task CollectRecentTransactionsAsync(
        FinanceCallerScope scope,
        Action<NotificationItemDto> addItem,
        CancellationToken cancellationToken)
    {
        var salesQuery = _salesDb.Sales.AsNoTracking().AsQueryable();
        var expQuery = _expenseDb.ExpenseTransactions.AsNoTracking().Where(e => !e.IsDeleted && e.Status != "Cancelled");

        if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
        {
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
            {
                salesQuery = salesQuery.Where(s => s.TenantId == scope.TenantId);
                expQuery = expQuery.Where(e => e.TenantId == scope.TenantId);
            }
            else
            {
                salesQuery = salesQuery.Where(s => s.TenantId == null);
                expQuery = expQuery.Where(e => e.TenantId == null);
            }

            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue)
                {
                    salesQuery = salesQuery.Where(s => s.OwnerUserId == scope.UserId.Value);
                    expQuery = expQuery.Where(e => e.OwnerUserId == scope.UserId.Value);
                }
                else
                {
                    salesQuery = salesQuery.Where(_ => false);
                    expQuery = expQuery.Where(_ => false);
                }
            }
        }

        var recentSales = await salesQuery
            .OrderByDescending(s => s.SalesDate)
            .ThenByDescending(s => s.Id)
            .Take(2)
            .ToListAsync(cancellationToken);

        var recentSaleIds = recentSales.Select(s => s.Id).ToList();
        var payModeMap = recentSaleIds.Count == 0
            ? new Dictionary<int, string>()
            : (await _salesDb.SalesPayments
                .AsNoTracking()
                .Where(p => p.SaleId.HasValue && recentSaleIds.Contains(p.SaleId.Value))
                .OrderByDescending(p => p.PaymentDate)
                .ToListAsync(cancellationToken))
                .GroupBy(p => p.SaleId!.Value)
                .ToDictionary(g => g.Key, g => g.First().PaymentMode);

        foreach (var s in recentSales)
        {
            var mode = payModeMap.TryGetValue(s.Id, out var m) && !string.IsNullOrWhiteSpace(m)
                ? m
                : (string.Equals(s.PaymentStatus, "Pending", StringComparison.OrdinalIgnoreCase) ? "Credit / Pending" : "Bank Transfer");

            addItem(new NotificationItemDto
            {
                Id = $"tx-{s.SalesNo}",
                Category = "Loans & Receipts",
                TypeLabel = "Income Transaction",
                SourceModule = "Income",
                TargetNav = "Income",
                Severity = "success",
                Priority = 3,
                Icon = "📈",
                Title = $"{s.SalesNo} — Sale of {s.Crop}",
                Message = $"Income of {FormatInr(s.NetAmount)} ({s.Buyer}, {mode}) recorded on {FormatDateLabel(s.SalesDate)}.",
                Date = s.SalesDate.ToString("yyyy-MM-dd"),
                CreatedAt = s.CreatedAt,
                Timestamp = ToEpochMs(s.SalesDate),
                EventTimestamp = ToEpochMs(s.CreatedAt)
            });
        }

        var recentExpenses = await expQuery
            .OrderByDescending(e => e.ExpenseDate)
            .ThenByDescending(e => e.Id)
            .Take(2)
            .ToListAsync(cancellationToken);

        foreach (var e in recentExpenses)
        {
            addItem(new NotificationItemDto
            {
                Id = $"tx-{e.ExpenseNo}",
                Category = "Loans & Receipts",
                TypeLabel = "Expense Transaction",
                SourceModule = "Expenses",
                TargetNav = "Expenses",
                Severity = "info",
                Priority = 3,
                Icon = "📉",
                Title = $"{e.ExpenseNo} — {(string.IsNullOrWhiteSpace(e.Description) ? e.ExpenseCategory : e.Description)}",
                Message = $"Expense of {FormatInr(e.Amount)} ({e.Supplier}, {e.PaymentMode}) recorded on {FormatDateLabel(e.ExpenseDate)}.",
                Date = e.ExpenseDate.ToString("yyyy-MM-dd"),
                CreatedAt = e.CreatedAt,
                Timestamp = ToEpochMs(e.ExpenseDate),
                EventTimestamp = ToEpochMs(e.CreatedAt)
            });
        }
    }

    private async Task CollectSecurityAlertsAsync(
        int userId,
        Action<NotificationItemDto> addItem,
        CancellationToken cancellationToken)
    {
        var recentLogins = await _authDb.LoginHistories
            .AsNoTracking()
            .Where(l => l.UserId == userId)
            .OrderByDescending(l => l.LoginAt)
            .Take(5)
            .ToListAsync(cancellationToken);

        foreach (var l in recentLogins)
        {
            if (string.Equals(l.Status, "Success", StringComparison.OrdinalIgnoreCase)) continue;

            addItem(new NotificationItemDto
            {
                Id = $"sec-login-{l.Id}",
                Category = "Security",
                TypeLabel = "Security Alert",
                SourceModule = "Audit Log",
                TargetNav = "Audit Log",
                Severity = "critical",
                Priority = 1,
                Icon = "🛡️",
                Title = $"Failed Sign-In Attempt ({l.IpAddress ?? "Unknown IP"})",
                Message = $"{l.FailureReason ?? "Unsuccessful login attempt"} detected on {FormatDateLabel(l.LoginAt)}.",
                Date = l.LoginAt.ToString("yyyy-MM-dd"),
                CreatedAt = l.LoginAt,
                Timestamp = ToEpochMs(l.LoginAt),
                EventTimestamp = ToEpochMs(l.LoginAt)
            });
        }
    }

    private static string FormatInr(decimal amount)
    {
        return "₹" + amount.ToString("#,##0.##", IndianCulture);
    }

    private static string FormatQuantity(decimal qty)
    {
        return qty % 1 == 0
            ? qty.ToString("0", CultureInfo.InvariantCulture)
            : qty.ToString("0.##", CultureInfo.InvariantCulture);
    }

    private static string FormatDateLabel(DateTime dt)
    {
        return dt == default ? "Scheduled" : dt.ToString("dd MMM yyyy", CultureInfo.InvariantCulture);
    }

    private static long ToEpochMs(DateTime dt)
    {
        if (dt == default) return 0;
        var utc = dt.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(dt, DateTimeKind.Utc) : dt.ToUniversalTime();
        return new DateTimeOffset(utc).ToUnixTimeMilliseconds();
    }
}

import api from '../services/api';
import {
  getUpcomingPayments,
  getLowStockItems,
  getActiveCropsDetails,
  getRecentTransactions,
  normalizeUpcomingPayments,
  normalizeLowStockItems,
  normalizeActiveCrops,
  normalizeRecentTransactions,
  formatINR
} from '../services/dashboardService';
import { listPayments } from '../Finance/Payments/paymentService';
import { listReceipts } from '../Finance/Receipts/receiptService';
import { loanService } from '../Finance/Loans/loanService';
import salesService, { formatCurrency as formatSalesINR } from '../services/salesService';
import { cropService } from '../services/cropService';
import { cropSeasonService } from '../services/cropSeasonService';
import { cropActivityService } from '../services/cropActivityService';

export const READ_STORAGE_KEY = 'agriman_notifications_read_ids_v1';
export const DELETED_STORAGE_KEY = 'agriman_notifications_deleted_ids_v1';
export const TIMESTAMPS_STORAGE_KEY = 'agriman_notifications_timestamps_v1';
export const NOTIF_UPDATED_EVENT = 'agriman:notifications-updated';

function getStoredTimestamps() {
  try {
    const raw = localStorage.getItem(TIMESTAMPS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

function saveStoredTimestamps(map) {
  try {
    localStorage.setItem(TIMESTAMPS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage write errors
  }
}

export function extractTimeFromRaw(rawDateTime) {
  if (!rawDateTime || typeof rawDateTime !== 'string') return 0;
  const trimmed = rawDateTime.trim();
  // Only treat as explicit time if it includes an actual non-midnight time component
  const timeMatch = trimmed.match(/[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!timeMatch) return 0;
  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  const ss = Number(timeMatch[3] || 0);
  if (hh === 0 && mm === 0 && ss === 0) return 0;
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

export function formatTimeDisplay(ts) {
  const num = Number(ts);
  if (!num || Number.isNaN(num)) return '';
  const d = new Date(num);
  if (Number.isNaN(d.getTime())) return '';
  const clock = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).toUpperCase();

  const diffMs = Date.now() - num;
  if (diffMs >= 0 && diffMs < 60 * 1000) return `${clock} (Just now)`;
  if (diffMs >= 60 * 1000 && diffMs < 60 * 60 * 1000) {
    return `${clock} (${Math.floor(diffMs / 60000)}m ago)`;
  }
  if (diffMs >= 60 * 60 * 1000 && diffMs < 24 * 60 * 60 * 1000) {
    return `${clock} (${Math.floor(diffMs / 3600000)}h ago)`;
  }
  return clock;
}

export function getReadNotificationIds() {
  try {
    const raw = localStorage.getItem(READ_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {
    // Ignore storage read errors
  }
  return new Set();
}

export function emitNotificationsUpdated(detail = {}) {
  try {
    window.dispatchEvent(new CustomEvent(NOTIF_UPDATED_EVENT, { detail }));
  } catch {
    // Ignore dispatch errors
  }
}

export function saveReadNotificationIds(setObj, detail = {}) {
  try {
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify([...setObj]));
    emitNotificationsUpdated(detail);
  } catch {
    // Ignore storage write errors
  }
}

export function getDeletedNotificationIds() {
  try {
    const raw = localStorage.getItem(DELETED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {
    // Ignore storage read errors
  }
  return new Set();
}

export function saveDeletedNotificationIds(setObj) {
  try {
    localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify([...setObj]));
  } catch {
    // Ignore storage write errors
  }
}

export function extractLabel(val, preferredKeys = []) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    const str = String(val).trim();
    return str === '[object Object]' ? '' : str;
  }
  if (typeof val === 'object') {
    const keys = [
      ...preferredKeys,
      'cropName',
      'farmName',
      'varietyName',
      'seasonName',
      'productName',
      'buyerName',
      'payeeName',
      'name',
      'title',
      'label',
      'code'
    ];
    for (const k of keys) {
      if (val[k] !== undefined && val[k] !== null && typeof val[k] !== 'object') {
        const str = String(val[k]).trim();
        if (str && str !== '[object Object]') return str;
      }
    }
    return '';
  }
  return '';
}

export function toTimestamp(dateStr) {
  if (!dateStr || dateStr === '-' || dateStr === '—') return 0;
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

export function formatReadableDate(dateStr) {
  if (!dateStr || dateStr === '-' || dateStr === '—') return 'Scheduled';
  const clean = String(dateStr).slice(0, 10);
  const d = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(d.getTime())) return clean;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export async function fetchProjectNotifications(contextLowStock = [], options = {}) {
  try {
    const meta = await fetchNotificationsFeedMeta(options);
    if (Array.isArray(meta?.items)) {
      return meta.items;
    }
  } catch (err) {
    console.warn('[Notifications] Backend feed unavailable, using client fallback:', err?.message || err);
  }
  return buildClientFallbackNotifications(contextLowStock);
}

function getLocalTodayDateKey(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isUtcMidnightTimestamp(ts) {
  const num = Number(ts);
  if (!num || Number.isNaN(num)) return true;
  const d = new Date(num);
  if (Number.isNaN(d.getTime())) return true;
  return (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  );
}

function normalizeNotificationTiming(item, storedTimes, now, markDirty) {
  const todayKey = getLocalTodayDateKey(now);
  const rawDateStr = String(item?.date || '').trim();
  const dateMatch = rawDateStr.match(/^(\d{4}-\d{2}-\d{2})/);
  const isUpcomingDate = Boolean(dateMatch && dateMatch[1] > todayKey);
  const effectiveDate = !dateMatch || isUpcomingDate ? todayKey : dateMatch[1];

  const explicitCreatedTs =
    extractTimeFromRaw(item?.createdAt) ||
    extractTimeFromRaw(item?.updatedAt);
  const rawEventTs = Number(item?.eventTimestamp) || 0;
  const rawTs = Number(item?.timestamp) || 0;

  const isValidForToday = (ts) =>
    ts > 0 &&
    ts <= now &&
    !isUtcMidnightTimestamp(ts) &&
    getLocalTodayDateKey(ts) === todayKey;

  const isValidPastTs = (ts) =>
    ts > 0 &&
    ts <= now &&
    !isUtcMidnightTimestamp(ts);

  let eventTs = 0;
  if (effectiveDate === todayKey) {
    if (isValidForToday(explicitCreatedTs)) {
      eventTs = explicitCreatedTs;
    } else if (!isUpcomingDate && isValidForToday(rawEventTs)) {
      eventTs = rawEventTs;
    } else if (!isUpcomingDate && isValidForToday(rawTs)) {
      eventTs = rawTs;
    } else {
      const cached = Number(storedTimes[item?.id]) || 0;
      if (isValidForToday(cached)) {
        eventTs = cached;
      } else {
        eventTs = now;
        if (item?.id) {
          storedTimes[item.id] = eventTs;
          markDirty();
        }
      }
    }
  } else {
    if (isValidPastTs(explicitCreatedTs)) {
      eventTs = explicitCreatedTs;
    } else if (isValidPastTs(rawEventTs)) {
      eventTs = rawEventTs;
    } else if (isValidPastTs(rawTs)) {
      eventTs = rawTs;
    } else {
      const cached = Number(storedTimes[item?.id]) || 0;
      if (isValidPastTs(cached)) {
        eventTs = cached;
      } else {
        eventTs = now;
        if (item?.id) {
          storedTimes[item.id] = eventTs;
          markDirty();
        }
      }
    }
  }

  return {
    ...item,
    date: effectiveDate,
    eventTimestamp: eventTs,
    timestamp: toTimestamp(effectiveDate) || eventTs,
    timeText: formatTimeDisplay(eventTs)
  };
}

function normalizeBackendNotificationItem(item, storedTimes, now, markDirty) {
  const timed = normalizeNotificationTiming(item, storedTimes, now, markDirty);
  return {
    ...timed,
    isRead: Boolean(item?.isRead),
    isCleared: Boolean(item?.isCleared)
  };
}

export async function fetchNotificationsFeedMeta({
  category,
  status,
  search,
  limit,
  includeCleared = true
} = {}) {
  const params = {};
  if (category && category !== 'All') params.category = category;
  if (status && status !== 'All') params.status = status;
  if (search) params.search = search;
  if (limit) params.limit = limit;
  params.includeCleared = includeCleared;

  const response = await api.get('/api/Notifications', { params });
  const data = response.data || {};
  const storedTimes = getStoredTimestamps();
  let timesDirty = false;
  const now = Date.now();
  const items = Array.isArray(data.items)
    ? data.items.map((item) => normalizeBackendNotificationItem(item, storedTimes, now, () => { timesDirty = true; }))
    : [];
  if (timesDirty) {
    saveStoredTimestamps(storedTimes);
  }

  if (includeCleared) {
    const readSet = new Set(items.filter((i) => i.isRead).map((i) => i.id));
    try {
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify([...readSet]));
    } catch {
      // Ignore storage write errors
    }
  }

  return {
    items,
    totalCount: Number(data.totalCount ?? items.length) || 0,
    unreadCount: Number(data.unreadCount ?? items.filter((i) => !i.isRead).length) || 0,
    categoryCounts: data.categoryCounts || {},
    preferences: data.preferences || null
  };
}

export async function fetchUnreadNotificationCount(contextLowStock = []) {
  const deletedIds = getDeletedNotificationIds();
  try {
    const meta = await fetchNotificationsFeedMeta({ includeCleared: true });
    const visibleItems = (meta.items || []).filter((item) => !deletedIds.has(item.id));
    const unreadCount = visibleItems.filter((item) => !item.isRead).length;
    return {
      unreadCount,
      totalCount: visibleItems.length
    };
  } catch {
    const fallbackItems = await buildClientFallbackNotifications(contextLowStock);
    const readIds = getReadNotificationIds();
    const visibleItems = fallbackItems.filter((item) => !deletedIds.has(item.id));
    return {
      unreadCount: visibleItems.filter((item) => !readIds.has(item.id)).length,
      totalCount: visibleItems.length
    };
  }
}

export async function markNotificationReadApi(id, isRead = true, { emitEvent = true } = {}) {
  const action = isRead ? 'read' : 'unread';
  const response = await api.post(`/api/Notifications/${encodeURIComponent(id)}/${action}`);
  if (emitEvent) {
    emitNotificationsUpdated({ refreshUnread: true });
  }
  return response.data;
}

export async function markAllNotificationsReadApi(ids = [], { emitEvent = true } = {}) {
  const response = await api.post('/api/Notifications/mark-all-read', { ids });
  if (emitEvent) {
    emitNotificationsUpdated({ refreshUnread: true });
  }
  return response.data;
}

export async function clearAllNotificationsApi(ids = [], { emitEvent = true } = {}) {
  const response = await api.post('/api/Notifications/clear-all', { ids });
  if (emitEvent) {
    emitNotificationsUpdated({ refreshUnread: true });
  }
  return response.data;
}

export async function fetchNotificationPreferencesApi() {
  const response = await api.get('/api/Notifications/preferences');
  return response.data;
}

export async function saveNotificationPreferencesApi(preferences) {
  const response = await api.put('/api/Notifications/preferences', preferences);
  emitNotificationsUpdated({ preferencesChanged: true });
  return response.data;
}

export async function buildClientFallbackNotifications(contextLowStock = []) {
  const [
    upcomingRes,
    paymentsRes,
    loansRes,
    salesRes,
    salesPaymentsRes,
    receiptsRes,
    dashLowStockRes,
    cropsRes,
    seasonsRes,
    activitiesRes,
    dashCropsRes,
    recentTxRes
  ] = await Promise.allSettled([
    getUpcomingPayments(),
    listPayments(),
    loanService.list(),
    salesService.getSales(),
    salesService.getPayments(),
    listReceipts(),
    getLowStockItems(),
    cropService.getCrops(),
    cropSeasonService.getSeasons(),
    cropActivityService.getActivities(),
    getActiveCropsDetails(),
    getRecentTransactions()
  ]);

  const collected = [];
  const seenKeys = new Set();
  const storedTimes = getStoredTimestamps();
  let timesDirty = false;
  const now = Date.now();

  const pushNotif = (item) => {
    if (!item || seenKeys.has(item.id)) return;
    seenKeys.add(item.id);
    collected.push(normalizeNotificationTiming(item, storedTimes, now, () => { timesDirty = true; }));
  };

  // 1. Upcoming Payments
  if (upcomingRes.status === 'fulfilled' && upcomingRes.value) {
    const upcoming = normalizeUpcomingPayments(upcomingRes.value);
    upcoming.forEach((u, idx) => {
      const isOverdue = String(u.status || '').toLowerCase().includes('overdue');
      pushNotif({
        id: `upcoming-${u.id || idx}`,
        category: 'Upcoming & Payments',
        typeLabel: isOverdue ? 'Overdue Payment' : 'Upcoming Payment',
        sourceModule: 'Payments',
        targetNav: 'Payments',
        severity: isOverdue ? 'critical' : 'warning',
        priority: 1,
        icon: '📅',
        title: `${u.payee} — ${u.category}`,
        message: `Upcoming payment of ${u.amount} (${u.purpose}) is ${u.status} on ${formatReadableDate(u.dueDate)}.`,
        date: u.dueDate,
        timestamp: toTimestamp(u.dueDate) || Date.now()
      });
    });
  }

  // 2. Finance Payments (Pending / Failed / Recent)
  if (paymentsRes.status === 'fulfilled' && Array.isArray(paymentsRes.value)) {
    paymentsRes.value.forEach((p, idx) => {
      const status = String(p.status || 'Completed');
      const lower = status.toLowerCase();
      const isPending = lower === 'pending' || lower === 'processing';
      const isFailed = lower === 'failed';
      if (isPending || isFailed || idx < 5) {
        const amt = formatINR(p.totalAmount ?? p.amount ?? 0);
        const payee = extractLabel(p.payeeName, ['payeeName']) || extractLabel(p.purpose) || 'Payee';
        const cropLabel = extractLabel(p.crop, ['cropName', 'name']);
        pushNotif({
          id: `fin-pay-${p.id || p.paymentNo || idx}`,
          category: 'Upcoming & Payments',
          typeLabel: isFailed ? 'Payment Failed' : isPending ? 'Pending Payment' : 'Payment Completed',
          sourceModule: 'Finance / Payments',
          targetNav: 'Payments',
          severity: isFailed ? 'critical' : isPending ? 'warning' : 'success',
          priority: isFailed || isPending ? 1 : 3,
          icon: isFailed ? '⚠️' : isPending ? '⏳' : '💸',
          title: `${p.paymentNo || 'Payment'} — ${payee}`,
          message: `${p.purpose || 'Payment'} of ${amt} via ${p.paymentMode || 'Bank'} (${status})${cropLabel ? ` for ${cropLabel}` : ''}.`,
          date: p.paymentDate,
          createdAt: p.createdAt || p.updatedAt,
          timestamp: toTimestamp(p.paymentDate)
        });
      }
    });
  }

  // 3. Loans & Upcoming EMIs
  if (loansRes.status === 'fulfilled' && loansRes.value) {
    const rawLoans = Array.isArray(loansRes.value)
      ? loansRes.value
      : loansRes.value?.items ?? loansRes.value?.data ?? [];
    if (Array.isArray(rawLoans)) {
      rawLoans.forEach((l, idx) => {
        const outAmt = Number(l.outstandingAmount ?? l.balanceAmount ?? 0) || 0;
        const emiAmt = Number(l.emi ?? 0) || 0;
        const status = String(l.status || 'Active');
        if (status.toLowerCase() === 'active' || outAmt > 0) {
          pushNotif({
            id: `loan-${l.loanId || l.id || l.loanNo || idx}`,
            category: 'Loans & Receipts',
            typeLabel: 'Loan Schedule',
            sourceModule: 'Loans & Finance',
            targetNav: 'Loans & Finance',
            severity: outAmt > 0 ? 'warning' : 'info',
            priority: 2,
            icon: '🏦',
            title: `${l.loanNo || 'Farm Loan'} — ${l.bankLender || l.bankName || 'Lender'}`,
            message: `Active ${l.loanType || 'Loan'} with outstanding balance ${formatINR(outAmt)}${emiAmt > 0 ? ` (EMI: ${formatINR(emiAmt)})` : ''}.`,
            date: l.startDate,
            timestamp: toTimestamp(l.startDate)
          });
        }
      });
    }
  }

  // 4. Sales & Customer Receivables
  const salesList = salesRes.status === 'fulfilled' && Array.isArray(salesRes.value) ? salesRes.value : [];
  const salesPaymentsList =
    salesPaymentsRes.status === 'fulfilled' && Array.isArray(salesPaymentsRes.value)
      ? salesPaymentsRes.value
      : [];

  salesList.forEach((sale, idx) => {
    const total = Number(sale.netAmount) || 0;
    const related = salesPaymentsList.filter((p) => p.salesNo === sale.salesNo);
    const receivedFromPayments = related.reduce((sum, p) => sum + (Number(p.paymentAmount) || 0), 0);
    const received = sale.paymentStatus === 'Paid' ? total : Math.min(total, receivedFromPayments);
    const outstanding = Math.max(0, Math.round((total - received) * 100) / 100);

    if (outstanding > 0 || (sale.paymentStatus && sale.paymentStatus !== 'Paid')) {
      const buyer = extractLabel(sale.buyer, ['buyerName', 'name']) || 'Buyer';
      const crop = extractLabel(sale.crop, ['cropName', 'name']) || 'harvest';
      pushNotif({
        id: `recv-${sale.salesNo || sale.id || idx}`,
        category: 'Sales & Receivables',
        typeLabel: received > 0 ? 'Partial Receivable' : 'Payment Due',
        sourceModule: 'Sales / Receivables',
        targetNav: 'Receivables',
        severity: 'warning',
        priority: 1,
        icon: '🧾',
        title: `${sale.salesNo} — ${buyer}`,
        message: `Receivable of ${formatSalesINR(outstanding)} pending from ${buyer} for ${crop} (Invoiced: ${formatSalesINR(total)}).`,
        date: sale.salesDate,
        createdAt: sale.createdAt || sale.updatedAt,
        timestamp: toTimestamp(sale.salesDate)
      });
    }
  });

  salesPaymentsList.slice(0, 6).forEach((sp, idx) => {
    const buyer = extractLabel(sp.buyer, ['buyerName', 'name']) || 'Buyer';
    pushNotif({
      id: `spay-${sp.paymentNo || sp.id || idx}`,
      category: 'Sales & Receivables',
      typeLabel: 'Collection Received',
      sourceModule: 'Sales / Receivables',
      targetNav: 'Receivables',
      severity: 'success',
      priority: 3,
      icon: '💰',
      title: `${sp.paymentNo || 'Payment'} — ${buyer}`,
      message: `Collected ${formatSalesINR(sp.paymentAmount)} from ${buyer} via ${sp.paymentMode || 'Bank'} for ${sp.salesNo || 'sale'}.`,
      date: sp.paymentDate,
      createdAt: sp.createdAt || sp.updatedAt,
      timestamp: toTimestamp(sp.paymentDate)
    });
  });

  // 5. Receipts
  if (receiptsRes.status === 'fulfilled' && Array.isArray(receiptsRes.value)) {
    receiptsRes.value.slice(0, 5).forEach((r, idx) => {
      const st = String(r.status || 'Completed');
      const isPending = st.toLowerCase() === 'pending' || st.toLowerCase() === 'processing';
      pushNotif({
        id: `rec-${r.id || r.receiptNo || idx}`,
        category: 'Loans & Receipts',
        typeLabel: isPending ? 'Pending Receipt' : 'Receipt Recorded',
        sourceModule: 'Finance / Receipts',
        targetNav: 'Receipts',
        severity: isPending ? 'warning' : 'success',
        priority: isPending ? 2 : 3,
        icon: '📥',
        title: `${r.receiptNo || 'Receipt'} — ${r.payerName || r.purpose || 'Payer'}`,
        message: `${r.purpose || 'Receipt'} of ${formatINR(r.totalAmount ?? r.amount ?? 0)} (${st}).`,
        date: r.receiptDate,
        createdAt: r.createdAt || r.updatedAt,
        timestamp: toTimestamp(r.receiptDate)
      });
    });
  }

  // 6. Low Stock Alerts
  const stockNameSeen = new Set();
  (contextLowStock || []).forEach((item, idx) => {
    const prodName = extractLabel(item.productName, ['productName', 'name']) || 'Product';
    const key = prodName.toLowerCase();
    if (key) stockNameSeen.add(key);
    const isOut = item.severity === 'Out of Stock' || Number(item.currentStock) <= 0;
    const isCritical = item.severity === 'Critical Low';
    pushNotif({
      id: `stock-ctx-${item.id || item.productCode || idx}`,
      category: 'Low Stock',
      typeLabel: item.severity || 'Low Stock',
      sourceModule: 'Inventory / Low Stock',
      targetNav: 'Low Stock',
      severity: isOut || isCritical ? 'critical' : 'warning',
      priority: isOut || isCritical ? 1 : 2,
      icon: '📦',
      title: `${prodName} (${item.productCode || 'INV'})`,
      message: `Stock is ${item.severity || 'Low'}: ${item.currentStock} ${item.unit || ''} available vs minimum ${item.minimumStockLevel} ${item.unit || ''} (Deficit: ${item.deficit} ${item.unit || ''}).`,
      date: new Date().toISOString().slice(0, 10),
      timestamp: Date.now()
    });
  });

  if (dashLowStockRes.status === 'fulfilled' && dashLowStockRes.value) {
    const dashStocks = normalizeLowStockItems(dashLowStockRes.value);
    dashStocks.forEach((item, idx) => {
      const key = String(item.item || '').toLowerCase();
      if (stockNameSeen.has(key)) return;
      stockNameSeen.add(key);
      const isCritical = item.level === 'critical' || String(item.status).toLowerCase().includes('critical');
      pushNotif({
        id: `stock-dash-${item.id || idx}`,
        category: 'Low Stock',
        typeLabel: item.status || 'Low Stock',
        sourceModule: 'Inventory / Low Stock',
        targetNav: 'Low Stock',
        severity: isCritical ? 'critical' : 'warning',
        priority: isCritical ? 1 : 2,
        icon: '⚠️',
        title: `${item.item} (${item.category})`,
        message: `Available stock ${item.currentQty} is below minimum level ${item.minStock}. Restocking recommended.`,
        date: new Date().toISOString().slice(0, 10),
        timestamp: Date.now()
      });
    });
  }

  // 7. Crops, Crop Seasons & Crop Activities
  if (seasonsRes.status === 'fulfilled' && Array.isArray(seasonsRes.value)) {
    seasonsRes.value.forEach((s, idx) => {
      const st = String(s.status || '');
      const isActiveSeason = st === 'In Progress' || st === 'Scheduled' || st === 'Planned';
      if (isActiveSeason || idx < 3) {
        const cropLabel =
          extractLabel(s.cropName, ['cropName', 'name']) ||
          extractLabel(s.crop, ['cropName', 'name']) ||
          'Crop';
        const farmLabel =
          extractLabel(s.farmName, ['farmName', 'name']) ||
          extractLabel(s.farm, ['farmName', 'name']) ||
          'Farm';
        const varietyLabel =
          extractLabel(s.varietyName, ['varietyName', 'name']) ||
          extractLabel(s.variety, ['varietyName', 'name']) ||
          '';
        const seasonLabel = extractLabel(s.season, ['seasonName', 'name']);
        const areaLabel = extractLabel(s.area || s.cultivatedArea);

        pushNotif({
          id: `season-${s.seasonCode || s.id || idx}`,
          category: 'Crops & Seasons',
          typeLabel: `Season: ${st || 'Active'}`,
          sourceModule: 'Agriculture / Crop Season',
          targetNav: 'Crop Season',
          severity: isActiveSeason ? 'info' : 'success',
          priority: isActiveSeason ? 2 : 3,
          icon: '🌾',
          title: `${s.seasonCode || 'Season'} — ${cropLabel}${varietyLabel ? ` (${varietyLabel})` : ''}`,
          message: `${seasonLabel ? `${seasonLabel} at ` : ''}${farmLabel}${areaLabel ? ` (${areaLabel})` : ''} is ${st || 'Active'}. Expected harvest: ${formatReadableDate(s.expectedHarvestDate)}.`,
          date: s.expectedHarvestDate || s.sowingDate,
          timestamp: toTimestamp(s.expectedHarvestDate || s.sowingDate)
        });
      }
    });
  }

  if (activitiesRes.status === 'fulfilled' && Array.isArray(activitiesRes.value)) {
    activitiesRes.value.slice(0, 6).forEach((a, idx) => {
      const st = String(a.status || 'Completed');
      const isOngoing = st === 'In Progress' || st === 'Scheduled' || st === 'Pending';
      if (isOngoing || idx < 3) {
        const cropLabel = extractLabel(a.crop, ['cropName', 'name']) || 'Crop';
        const farmLabel = extractLabel(a.farm, ['farmName', 'name']) || 'Farm';
        pushNotif({
          id: `act-${a.activityCode || a.id || idx}`,
          category: 'Crops & Seasons',
          typeLabel: `Activity: ${st}`,
          sourceModule: 'Agriculture / Crop Activities',
          targetNav: 'Crop Activities',
          severity: isOngoing ? 'warning' : 'info',
          priority: isOngoing ? 2 : 3,
          icon: '🚜',
          title: `${a.activityCode || 'Activity'} — ${a.activityType || 'Field Work'} (${cropLabel})`,
          message: `${farmLabel} field activity scheduled/logged on ${formatReadableDate(a.activityDate)} (${st}${a.totalCost ? `, Cost: ${a.totalCost}` : ''}).`,
          date: a.activityDate,
          timestamp: toTimestamp(a.activityDate)
        });
      }
    });
  }

  if (dashCropsRes.status === 'fulfilled' && dashCropsRes.value) {
    const dashCrops = normalizeActiveCrops(dashCropsRes.value);
    dashCrops.forEach((c, idx) => {
      const cropLabel = extractLabel(c.crop, ['cropName', 'name']) || 'Crop';
      const varietyLabel = extractLabel(c.variety, ['varietyName', 'name']) || '';
      const farmLabel = extractLabel(c.farm, ['farmName', 'name']) || 'Main Farm';
      pushNotif({
        id: `dash-crop-${c.id || idx}`,
        category: 'Crops & Seasons',
        typeLabel: 'Active Crop',
        sourceModule: 'Masters / Crops',
        targetNav: 'Crops',
        severity: 'info',
        priority: 3,
        icon: '🌱',
        title: `${cropLabel}${varietyLabel ? ` (${varietyLabel})` : ''}`,
        message: `Active on ${farmLabel} (${c.area}). Expected harvest: ${formatReadableDate(c.harvest)}, Est. revenue: ${c.expRevenue}.`,
        date: c.harvest,
        timestamp: toTimestamp(c.harvest)
      });
    });
  }

  if (cropsRes.status === 'fulfilled' && Array.isArray(cropsRes.value)) {
    const activeMasterCrops = cropsRes.value.filter((c) => (c.status || 'Active') === 'Active');
    if (activeMasterCrops.length > 0 && collected.filter((n) => n.category === 'Crops & Seasons').length === 0) {
      activeMasterCrops.slice(0, 4).forEach((c, idx) => {
        const cropLabel = extractLabel(c.cropName, ['cropName', 'name']) || 'Crop';
        pushNotif({
          id: `crop-master-${c.cropCode || c.id || idx}`,
          category: 'Crops & Seasons',
          typeLabel: 'Active Crop',
          sourceModule: 'Masters / Crops',
          targetNav: 'Crops',
          severity: 'info',
          priority: 3,
          icon: '🌱',
          title: `${c.cropCode} — ${cropLabel}`,
          message: `${c.cropType || 'Crop'} is currently Active in Crop Master (${c.defaultUnit || 'Quintals'}).`,
          date: c.expectedHarvestDate || c.plantingDate,
          timestamp: toTimestamp(c.expectedHarvestDate || c.plantingDate)
        });
      });
    }
  }

  // 8. Recent Transactions
  if (recentTxRes.status === 'fulfilled' && recentTxRes.value) {
    const txs = normalizeRecentTransactions(recentTxRes.value);
    txs.slice(0, 3).forEach((tx, idx) => {
      pushNotif({
        id: `tx-${tx.voucher || tx.id || idx}`,
        category: 'Loans & Receipts',
        typeLabel: `${tx.type} Transaction`,
        sourceModule: tx.type === 'Income' ? 'Income' : 'Expenses',
        targetNav: tx.type === 'Income' ? 'Income' : 'Expenses',
        severity: tx.type === 'Income' ? 'success' : 'info',
        priority: 3,
        icon: tx.type === 'Income' ? '📈' : '📉',
        title: `${tx.voucher} — ${tx.title}`,
        message: `${tx.type} of ${tx.amount} (${tx.party}, ${tx.mode}) recorded on ${formatReadableDate(tx.date)}.`,
        date: tx.date,
        timestamp: toTimestamp(tx.date)
      });
    });
  }

  if (timesDirty) {
    saveStoredTimestamps(storedTimes);
  }

  // Sort by Priority (1 critical/upcoming first) then latest timestamp
  collected.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return (b.timestamp || b.eventTimestamp || 0) - (a.timestamp || a.eventTimestamp || 0);
  });

  return collected;
}

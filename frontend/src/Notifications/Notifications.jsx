import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarClock,
  CircleAlert,
  CircleCheckBig,
  ClipboardList,
  Clock,
  CreditCard,
  IndianRupee,
  Landmark,
  Package,
  Receipt,
  ShieldAlert,
  Sprout,
  TrendingDown,
  TrendingUp,
  TriangleAlert
} from 'lucide-react';
import { useInventoryContext } from '../Inventory/InventoryContext';
import {
  clearAllNotificationsApi,
  emitNotificationsUpdated,
  fetchNotificationsFeedMeta,
  fetchProjectNotifications,
  formatReadableDate,
  getDeletedNotificationIds,
  getReadNotificationIds,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  saveDeletedNotificationIds,
  saveReadNotificationIds,
  NOTIF_UPDATED_EVENT
} from './notificationFeed';
import './notifications.css';

function toLocalDateKey(dateObj) {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '';
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getNotificationDateKey(notif) {
  if (!notif) return '';
  const rawDate = String(notif.date || '').trim();
  const isoDateMatch = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoDateMatch) return isoDateMatch[1];

  const fallbackRaw = notif.createdAt || notif.eventTimestamp || notif.timestamp;
  if (!fallbackRaw) return '';
  return toLocalDateKey(new Date(fallbackRaw));
}

function NotificationTypeIcon({ item }) {
  const type = String(item?.typeLabel || '').toLowerCase();
  const category = String(item?.category || '').toLowerCase();
  const source = String(item?.sourceModule || '').toLowerCase();
  const props = { size: 18, strokeWidth: 1.9, 'aria-hidden': true };

  if (type.includes('security') || source.includes('audit')) {
    return <ShieldAlert {...props} />;
  }
  if (category.includes('low stock') || source.includes('stock') || type.includes('stock')) {
    return item?.severity === 'critical' ? <TriangleAlert {...props} /> : <Package {...props} />;
  }
  if (type.includes('overdue') || type.includes('failed')) {
    return <CircleAlert {...props} />;
  }
  if (type.includes('upcoming')) {
    return <CalendarClock {...props} />;
  }
  if (type.includes('collection') || type.includes('completed')) {
    return <CircleCheckBig {...props} />;
  }
  if (type.includes('receivable') || type.includes('due') || source.includes('receivable')) {
    return <IndianRupee {...props} />;
  }
  if (type.includes('loan') || source.includes('loan')) {
    return <Landmark {...props} />;
  }
  if (type.includes('income')) {
    return <TrendingUp {...props} />;
  }
  if (type.includes('expense')) {
    return <TrendingDown {...props} />;
  }
  if (type.includes('receipt') || source.includes('receipt')) {
    return <Receipt {...props} />;
  }
  if (category.includes('upcoming & payments') || source.includes('payment')) {
    return <CreditCard {...props} />;
  }
  if (type.includes('activity') || source.includes('activities')) {
    return <ClipboardList {...props} />;
  }
  if (category.includes('crops') || source.includes('crop') || source.includes('season')) {
    return <Sprout {...props} />;
  }
  return <Bell {...props} />;
}

export default function Notifications() {
  const inventoryCtx = useInventoryContext();
  const contextLowStock = inventoryCtx?.lowStockProducts || [];

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [readIds, setReadIds] = useState(() => getReadNotificationIds());

  // Filters
  const [categoryTab, setCategoryTab] = useState('All');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterDropdownRef = useRef(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All'); // All | Read | Unread
  const [dateFilter, setDateFilter] = useState('all'); // all | today | yesterday | custom
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const loadNotifications = useCallback(async (opts) => {
    const silent = Boolean(opts && typeof opts === 'object' && 'silent' in opts && opts.silent);
    if (!silent) setLoading(true);
    const deletedIds = getDeletedNotificationIds();
    try {
      const meta = await fetchNotificationsFeedMeta({ includeCleared: true });
      const visibleItems = meta.items.filter((item) => !deletedIds.has(item.id));
      const nextRead = new Set(visibleItems.filter((n) => n.isRead).map((n) => n.id));
      const nextUnread = visibleItems.filter((n) => !nextRead.has(n.id)).length;
      setNotifications(visibleItems);
      setReadIds(nextRead);
      emitNotificationsUpdated({ unreadCount: nextUnread, source: 'notifications-page' });
    } catch (err) {
      console.warn('[Notifications] Backend feed fallback:', err?.message || err);
      try {
        const items = await fetchProjectNotifications(contextLowStock);
        const visibleItems = items.filter((item) => !deletedIds.has(item.id));
        const localRead = getReadNotificationIds();
        const nextUnread = visibleItems.filter((n) => !localRead.has(n.id)).length;
        setNotifications(visibleItems);
        setReadIds(localRead);
        emitNotificationsUpdated({ unreadCount: nextUnread, source: 'notifications-page' });
      } catch (fallbackErr) {
        console.error('[Notifications] Failed loading project notifications:', fallbackErr);
      }
    } finally {
      setLoading(false);
    }
  }, [contextLowStock]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Keep read state and preferences synced with top Navbar bell dropdown
  useEffect(() => {
    const syncRead = (event) => {
      if (event?.detail?.source === 'notifications-page') return;
      if (event?.detail?.preferencesChanged) {
        loadNotifications({ silent: true });
        return;
      }
      setReadIds(getReadNotificationIds());
    };
    window.addEventListener(NOTIF_UPDATED_EVENT, syncRead);
    return () => window.removeEventListener(NOTIF_UPDATED_EVENT, syncRead);
  }, [loadNotifications]);

  // Close Filters dropdown on outside click or Escape
  useEffect(() => {
    if (!isFilterOpen) return undefined;
    const handleOutside = (e) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target)) {
        setIsFilterOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setIsFilterOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isFilterOpen]);

  // Computed metrics
  const totalCount = notifications.length;
  const unreadCount = useMemo(
    () => notifications.filter((n) => !readIds.has(n.id)).length,
    [notifications, readIds]
  );

  const categoryTabs = useMemo(
    () => [
      { id: 'All', label: 'All Notifications', count: totalCount },
      {
        id: 'Upcoming & Payments',
        label: 'Upcoming & Payments',
        count: notifications.filter((n) => n.category === 'Upcoming & Payments').length
      },
      {
        id: 'Sales & Receivables',
        label: 'Sales & Receivables',
        count: notifications.filter((n) => n.category === 'Sales & Receivables').length
      },
      {
        id: 'Low Stock',
        label: 'Low Stock',
        count: notifications.filter((n) => n.category === 'Low Stock').length
      },
      {
        id: 'Crops & Seasons',
        label: 'Crops & Seasons',
        count: notifications.filter((n) => n.category === 'Crops & Seasons').length
      },
      {
        id: 'Loans & Receipts',
        label: 'Loans & Receipts',
        count: notifications.filter((n) => n.category === 'Loans & Receipts').length
      }
    ],
    [notifications, totalCount]
  );

  const filteredNotifications = useMemo(() => {
    const q = query.trim().toLowerCase();
    let todayKey = '';
    let yesterdayKey = '';
    if (dateFilter === 'today') {
      todayKey = toLocalDateKey(new Date());
    } else if (dateFilter === 'yesterday') {
      const yd = new Date();
      yd.setDate(yd.getDate() - 1);
      yesterdayKey = toLocalDateKey(yd);
    }

    return notifications.filter((n) => {
      const isRead = readIds.has(n.id);
      if (categoryTab !== 'All' && n.category !== categoryTab) return false;
      if (statusFilter === 'Unread' && isRead) return false;
      if (statusFilter === 'Read' && !isRead) return false;

      if (dateFilter === 'today') {
        if (getNotificationDateKey(n) !== todayKey) return false;
      } else if (dateFilter === 'yesterday') {
        if (getNotificationDateKey(n) !== yesterdayKey) return false;
      } else if (dateFilter === 'custom' && (fromDate || toDate)) {
        const itemKey = getNotificationDateKey(n);
        if (!itemKey) return false;
        if (fromDate && itemKey < fromDate) return false;
        if (toDate && itemKey > toDate) return false;
      }

      if (q) {
        const hay = `${n.title} ${n.message} ${n.typeLabel} ${n.sourceModule}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notifications, readIds, categoryTab, statusFilter, dateFilter, fromDate, toDate, query]);

  useEffect(() => {
    setPage(1);
  }, [categoryTab, statusFilter, dateFilter, fromDate, toDate, query]);

  const totalPages = Math.max(1, Math.ceil(filteredNotifications.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filteredNotifications.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const toggleRead = async (id) => {
    const willBeRead = !readIds.has(id);
    const next = new Set(readIds);
    if (willBeRead) next.add(id);
    else next.delete(id);
    const remainingUnread = notifications.filter((n) => !next.has(n.id)).length;
    setReadIds(next);
    saveReadNotificationIds(next, { unreadCount: remainingUnread, source: 'notifications-page' });
    try {
      await markNotificationReadApi(id, willBeRead, { emitEvent: false });
    } catch (err) {
      console.warn('[Notifications] Failed persisting read state:', err?.message || err);
    }
  };

  const handleMarkAllRead = async () => {
    const allIds = notifications.map((n) => n.id);
    const next = new Set(readIds);
    allIds.forEach((id) => next.add(id));
    setReadIds(next);
    saveReadNotificationIds(next, { unreadCount: 0, source: 'notifications-page' });
    try {
      await markAllNotificationsReadApi(allIds, { emitEvent: false });
    } catch (err) {
      console.warn('[Notifications] Failed persisting mark-all-read:', err?.message || err);
    }
  };

  const handleDelete = async (id) => {
    const deleted = getDeletedNotificationIds();
    deleted.add(id);
    saveDeletedNotificationIds(deleted);

    const nextRead = new Set(readIds);
    nextRead.add(id);
    const remainingUnread = notifications.filter((n) => n.id !== id && !nextRead.has(n.id)).length;

    setNotifications((prev) => prev.filter((n) => n.id !== id));
    setReadIds(nextRead);
    saveReadNotificationIds(nextRead, { unreadCount: remainingUnread, source: 'notifications-page' });

    try {
      await clearAllNotificationsApi([id], { emitEvent: false });
    } catch (err) {
      console.warn('[Notifications] Failed persisting delete:', err?.message || err);
    }
  };

  return (
    <div className="ntf-page">
      {/* Header */}
      <div className="ntf-header">
        <div>
          <div className="ntf-title-row">
            <h1 className="ntf-title">Notifications</h1>
            <span className="ntf-unread-pill">{unreadCount} Unread</span>
          </div>
          <p className="ntf-subtitle">
            Real-time alerts for upcoming payments, customer receivables, low stock levels, crop schedules, and loan activity.
          </p>
        </div>

        <div className="ntf-head-actions">
          <button
            type="button"
            className="ntf-btn-secondary"
            onClick={loadNotifications}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : '↻ Refresh'}
          </button>
          <button
            type="button"
            className="ntf-btn-primary"
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
          >
            ✓ Mark All Read
          </button>
        </div>
      </div>

      {/* Main Notifications Panel */}
      <section className="ntf-panel">
        <div className="ntf-toolbar">
          <div className="ntf-search-box">
            <span className="ntf-search-icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input
              type="text"
              className="ntf-search-input"
              placeholder="Search notifications by payment, crop, product, buyer..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="ntf-search-clear"
                onClick={() => setQuery('')}
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          <div className="ntf-filters-right">
            <select
              className="ntf-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter notifications by status"
            >
              <option value="All">All Status</option>
              <option value="Read">Read</option>
              <option value="Unread">Unread</option>
            </select>

            {/* Unified Filters Dropdown beside All Status */}
            <div className="ntf-filters-dropdown-wrap" ref={filterDropdownRef}>
              <button
                type="button"
                className={`ntf-filters-btn ${isFilterOpen ? 'active' : ''} ${(categoryTab !== 'All' || dateFilter !== 'all') ? 'has-active' : ''}`}
                onClick={() => setIsFilterOpen((prev) => !prev)}
                aria-haspopup="true"
                aria-expanded={isFilterOpen}
              >
                <span>Filters</span>
                {(categoryTab !== 'All' || dateFilter !== 'all') && <span className="ntf-filters-active-dot" />}
                <svg
                  className={`ntf-filters-chevron ${isFilterOpen ? 'rotated' : ''}`}
                  width="10"
                  height="10"
                  viewBox="0 0 12 12"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M2.4 4.5h7.2a.5.5 0 0 1 .38.83l-3.6 4.1a.5.5 0 0 1-.76 0l-3.6-4.1a.5.5 0 0 1 .38-.83z" />
                </svg>
              </button>

              {isFilterOpen && (
                <div className="ntf-filters-menu" role="menu">
                  <div className="ntf-filters-menu-header">
                    <span>Filters</span>
                    {(categoryTab !== 'All' || dateFilter !== 'all' || fromDate || toDate) && (
                      <button
                        type="button"
                        className="ntf-filters-reset-link"
                        onClick={() => {
                          setCategoryTab('All');
                          setDateFilter('all');
                          setFromDate('');
                          setToDate('');
                          setIsFilterOpen(false);
                        }}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="ntf-filters-options">
                    {categoryTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="menuitem"
                        className={`ntf-filters-option ${categoryTab === tab.id ? 'selected' : ''}`}
                        onClick={() => {
                          setCategoryTab(tab.id);
                          setIsFilterOpen(false);
                        }}
                      >
                        <span>{tab.label}</span>
                        <span className="ntf-filters-opt-count">{tab.count}</span>
                      </button>
                    ))}
                  </div>

                  <div className="ntf-filters-divider" />
                  <div className="ntf-filters-section-label">Date</div>
                  <div className="ntf-filters-date-grid">
                    {[
                      { id: 'all', label: 'All Dates' },
                      { id: 'today', label: 'Today' },
                      { id: 'yesterday', label: 'Yesterday' },
                      { id: 'custom', label: 'Custom Date' }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitem"
                        className={`ntf-filters-date-chip ${dateFilter === opt.id ? 'selected' : ''}`}
                        onClick={() => {
                          setDateFilter(opt.id);
                          if (opt.id !== 'custom') {
                            setFromDate('');
                            setToDate('');
                            setIsFilterOpen(false);
                          }
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {dateFilter === 'custom' && (
                    <div className="ntf-filters-custom-dates">
                      <label className="ntf-filters-date-field">
                        <span>From</span>
                        <input
                          type="date"
                          className="ntf-date-input"
                          value={fromDate}
                          max={toDate || undefined}
                          onChange={(e) => setFromDate(e.target.value)}
                          aria-label="From date"
                        />
                      </label>
                      <label className="ntf-filters-date-field">
                        <span>To</span>
                        <input
                          type="date"
                          className="ntf-date-input"
                          value={toDate}
                          min={fromDate || undefined}
                          onChange={(e) => setToDate(e.target.value)}
                          aria-label="To date"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Notifications List */}
        {loading ? (
          <div className="ntf-empty">
            <strong>Loading live project notifications...</strong>
            <p>Checking upcoming payments, receivables, inventory stock, and crop schedules.</p>
          </div>
        ) : pageRows.length === 0 ? (
          <div className="ntf-empty">
            <span className="ntf-empty-icon" aria-hidden="true">
              <Bell size={22} strokeWidth={1.8} />
            </span>
            <strong>No notifications found</strong>
            <p>All alerts matching this filter are cleared or none match your search.</p>
            {(categoryTab !== 'All' || statusFilter !== 'All' || dateFilter !== 'all' || fromDate || toDate || query) && (
              <button
                type="button"
                className="ntf-btn-secondary"
                onClick={() => {
                  setCategoryTab('All');
                  setStatusFilter('All');
                  setDateFilter('all');
                  setFromDate('');
                  setToDate('');
                  setQuery('');
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="ntf-list">
            {pageRows.map((item) => {
              const isRead = readIds.has(item.id);
              return (
                <article key={item.id} className={`ntf-item ${isRead ? 'read' : 'unread'}`}>
                  <div className="ntf-item-left">
                    <span className={`ntf-item-icon ${item.severity}`} aria-hidden="true">
                      <NotificationTypeIcon item={item} />
                    </span>
                    <div className="ntf-item-body">
                      <div className="ntf-item-top">
                        <span className="ntf-item-title">{item.title}</span>
                        {!isRead && <span className="ntf-unread-dot" title="Unread" />}
                        <span className={`ntf-badge ${item.severity}`}>{item.typeLabel}</span>
                        <span className="ntf-module-tag">{item.sourceModule}</span>
                      </div>
                      <p className="ntf-item-msg">{item.message}</p>
                      <div className="ntf-item-meta">
                        <span>
                          <Calendar size={12} strokeWidth={2} aria-hidden="true" />
                          {formatReadableDate(item.date)}
                        </span>
                        {item.timeText && (
                          <span>
                            <Clock size={12} strokeWidth={2} aria-hidden="true" />
                            {item.timeText}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="ntf-item-actions">
                    <button
                      type="button"
                      className="ntf-read-toggle"
                      onClick={() => toggleRead(item.id)}
                    >
                      {isRead ? 'Mark as Unread' : 'Mark as Read'}
                    </button>
                    <button
                      type="button"
                      className="ntf-delete-btn"
                      onClick={() => handleDelete(item.id)}
                      title="Delete notification"
                      aria-label="Delete notification"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Footer & Pagination */}
        {!loading && filteredNotifications.length > 0 && (
          <div className="ntf-footer">
            <span>
              Showing <strong>{(currentPage - 1) * pageSize + 1}</strong>–
              <strong>{Math.min(currentPage * pageSize, filteredNotifications.length)}</strong> of{' '}
              <strong>{filteredNotifications.length}</strong> notifications
            </span>
            <div className="ntf-pagination">
              <button
                type="button"
                className="ntf-page-btn"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ‹ Prev
              </button>
              <span style={{ padding: '0 6px', fontWeight: 600 }}>
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                className="ntf-page-btn"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next ›
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

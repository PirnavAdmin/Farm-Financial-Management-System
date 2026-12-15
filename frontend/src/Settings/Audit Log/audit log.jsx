import { useEffect, useRef, useState } from 'react'
import './audit log.css'
import api, { BUSINESS_API_BASE_URL } from '../../services/api'
import { downloadBlobFile, escapeCsvCell } from '../../Finance/financeCsvUtils'
import { useLocalization } from '../../LocalizationContext.jsx'

const KNOWN_ACTIONS = ['Created', 'Updated', 'Deleted', 'Signed in', 'Exported']

function exportClientCsv(rows) {
  const columns = ['time', 'user', 'action', 'module', 'details', 'ip']
  const headers = ['Timestamp', 'User', 'Action', 'Module', 'Details', 'IP Address']
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => columns.map((column) => escapeCsvCell(row[column])).join(',')),
  ].join('\n')
  downloadBlobFile(csv, 'audit-log.csv')
}

export default function AuditLog() {
  const { t } = useLocalization()
  const [auditEntries, setAuditEntries] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [action, setAction] = useState('All actions')
  const [page, setPage] = useState(1)
  const reqSeqRef = useRef(0)
  const pageSize = 5

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    const reqId = ++reqSeqRef.current
    const params = {
      page,
      pageSize,
      ...(debouncedQuery.trim() ? { search: debouncedQuery.trim() } : {}),
      ...(action !== 'All actions' ? { action } : {}),
    }

    api.request({ baseURL: BUSINESS_API_BASE_URL, url: '/api/v1/audit-logs', method: 'GET', params })
      .then((res) => {
        if (!active || reqId !== reqSeqRef.current) return
        const payload = res.data?.data || res.data
        const list = payload?.items || payload?.data || (Array.isArray(payload) ? payload : [])
        const total = Number(payload?.totalCount ?? payload?.total ?? list.length) || 0
        if (Array.isArray(list)) {
          const formatted = list.map((item) => {
            const rawTs = item.createdAt || item.timestamp
            return {
              time: rawTs ? new Date(rawTs).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : (item.time || ''),
              user: item.actorName || item.userName || item.user || 'System',
              action: item.action || 'Activity',
              module: item.entityType || item.module || 'System',
              details: item.details || '',
              ip: item.ipAddress || item.ip || '127.0.0.1'
            }
          })
          setAuditEntries(formatted)
          setTotalCount(total)
          setLoadError('')
        }
      })
      .catch((err) => {
        if (!active || reqId !== reqSeqRef.current) return
        setLoadError(err?.friendlyMessage || err?.message || 'Unable to load audit logs from the server.')
        setAuditEntries([])
        setTotalCount(0)
      })
      .finally(() => {
        if (active && reqId === reqSeqRef.current) setLoading(false)
      })
    return () => { active = false }
  }, [page, debouncedQuery, action])

  const handleExportCsv = async () => {
    try {
      const res = await api.request({
        baseURL: BUSINESS_API_BASE_URL,
        url: '/api/v1/audit-logs/export/csv',
        method: 'GET',
        params: {
          ...(query.trim() ? { search: query.trim() } : {}),
          ...(action !== 'All actions' ? { action } : {}),
        },
        responseType: 'blob',
      })
      downloadBlobFile(res.data, 'audit-log.csv')
    } catch {
      exportClientCsv(auditEntries)
    }
  }

  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize))
  const currentPage = Math.min(page, pageCount)
  const actionOptions = [...new Set([...KNOWN_ACTIONS, ...auditEntries.map((entry) => entry.action).filter(Boolean)])]

  const visiblePages = Array.from({ length: pageCount }, (_, i) => i + 1)
    .filter((p) => p === 1 || p === pageCount || Math.abs(p - currentPage) <= 1)

  return <div className="users-page audit-page">
    <div className="users-title-row"><div><div className="users-eyebrow">{t('SETTINGS')} <span>/</span> {t('AUDIT LOG')}</div><h1>{t('Audit Log')}</h1><p>{t('Review user activity and changes across your organization.')}</p></div><button className="users-add audit-export" type="button" onClick={handleExportCsv}><span>↓</span> {t('Export CSV')}</button></div>
    {loadError && <div className="company-api-message" role="alert">{loadError}</div>}
    <div className="users-stats"><article><span className="stat-symbol">▤</span><div><small>{t('LOG ENTRIES')}</small><strong>{totalCount}</strong><span className="stat-hint">{t('Matching audit records')}</span></div></article><article><span className="stat-symbol active-symbol">◎</span><div><small>{t('USERS ON PAGE')}</small><strong>{new Set(auditEntries.map((entry) => entry.user)).size}</strong><span className="stat-hint">{t('Unique actors (this page)')}</span></div></article><article><span className="stat-symbol inactive-symbol">⌕</span><div><small>{t('PAGE SIZE')}</small><strong>{auditEntries.length}</strong><span className="stat-hint">{t('Page')} {currentPage} {t('of')} {pageCount}</span></div></article></div>
    <section className="users-panel"><div className="users-toolbar"><div className="user-search"><span>⌕</span><input aria-label={t('Search audit log')} placeholder={t('Search user, action, module or details...')} value={query} onChange={(event) => { setLoading(true); setQuery(event.target.value); setPage(1) }} /></div><select aria-label={t('Filter by action')} value={action} onChange={(event) => { setLoading(true); setAction(event.target.value); setPage(1) }}><option value="All actions">{t('All actions')}</option>{actionOptions.map((value) => <option key={value} value={value}>{t(value)}</option>)}</select><button className="reset-button" type="button" onClick={() => { setLoading(true); setQuery(''); setAction('All actions'); setPage(1) }}>↻ <span>{t('Reset Filters')}</span></button></div>
      <div className="users-table-wrap"><table className="users-table audit-table"><thead><tr><th>{t('TIMESTAMP')}</th><th>{t('USER')}</th><th>{t('ACTION')}</th><th>{t('MODULE')}</th><th>{t('DETAILS')}</th><th>{t('IP ADDRESS')}</th></tr></thead><tbody>{loading ? <tr><td colSpan="6"><div className="users-empty"><strong>{t('Loading audit logs…')}</strong></div></td></tr> : auditEntries.map((entry, index) => <tr key={`${entry.time}-${index}`}><td className="login-date">{entry.time || '—'}</td><td><strong className="audit-user">{entry.user}</strong></td><td><span className={`audit-action ${entry.action.toLowerCase().replace(/\s+/g, '-')}`}>{entry.action}</span></td><td>{entry.module}</td><td><span className="audit-details" title={entry.details}>{entry.details || '—'}</span></td><td><span className="audit-ip" title={entry.ip}>{entry.ip || '—'}</span></td></tr>)}{!loading && auditEntries.length === 0 && <tr><td colSpan="6"><div className="users-empty"><span>⌕</span><strong>{t('No audit entries found')}</strong><p>{t('Try a different search or action filter.')}</p><button type="button" onClick={() => { setLoading(true); setQuery(''); setAction('All actions'); setPage(1) }}>{t('Clear filters')}</button></div></td></tr>}</tbody></table></div>
      <div className="users-table-footer"><span>{t('Showing')} <strong>{totalCount ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, totalCount)}</strong> {t('of')} <strong>{totalCount}</strong> {t('entries')}</span><div className="pagination"><button type="button" aria-label={t('Previous page')} disabled={currentPage === 1 || loading} onClick={() => { setLoading(true); setPage(currentPage - 1) }}>‹</button>{visiblePages.map((pageNum, idx) => <span key={pageNum} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>{idx > 0 && pageNum - visiblePages[idx - 1] > 1 && <span aria-hidden="true">…</span>}<button type="button" className={currentPage === pageNum ? 'current' : ''} disabled={loading} onClick={() => { if (pageNum !== currentPage) { setLoading(true); setPage(pageNum) } }}>{pageNum}</button></span>)}<button type="button" aria-label={t('Next page')} disabled={currentPage === pageCount || loading} onClick={() => { setLoading(true); setPage(currentPage + 1) }}>›</button></div></div>
    </section>
    <div className="users-disclaimer">{t('Audit Log')} <span>•</span> {t('Synchronized with security audit API.')}</div>
  </div>
}

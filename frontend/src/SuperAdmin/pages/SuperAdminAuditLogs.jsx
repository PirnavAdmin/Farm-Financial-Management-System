import React, { useEffect, useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import { DEMO_AUDIT_LOGS, DEMO_LOGIN_HISTORY } from '../data/superAdminDemoData.js'

export default function SuperAdminAuditLogs() {
  const isLive = hasSuperAdminToken()
  const [tab, setTab] = useState('audit')
  const [search, setSearch] = useState('')
  const [auditLogs, setAuditLogs] = useState(isLive ? [] : DEMO_AUDIT_LOGS)
  const [loginHistory, setLoginHistory] = useState(isLive ? [] : DEMO_LOGIN_HISTORY)
  const [loading, setLoading] = useState(isLive)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isLive) return
    let active = true
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        if (tab === 'audit') {
          const res = await superAdminService.getAuditLogs({ pageSize: 100 })
          if (active) setAuditLogs(Array.isArray(res?.items) ? res.items : [])
        } else {
          const res = await superAdminService.getLoginHistory({ pageSize: 100 })
          if (active) setLoginHistory(Array.isArray(res?.items) ? res.items : [])
        }
      } catch (err) {
        if (active) setError(err?.friendlyMessage || err?.message || 'Could not load activity logs.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [isLive, tab])

  const filteredAudit = useMemo(() => {
    const q = search.trim().toLowerCase()
    return auditLogs.filter(
      (r) =>
        !q ||
        (r.actor || '').toLowerCase().includes(q) ||
        (r.tenant || '').toLowerCase().includes(q) ||
        (r.action || '').toLowerCase().includes(q) ||
        (r.target || '').toLowerCase().includes(q)
    )
  }, [auditLogs, search])

  const filteredLogins = useMemo(() => {
    const q = search.trim().toLowerCase()
    return loginHistory.filter(
      (r) =>
        !q ||
        (r.user || '').toLowerCase().includes(q) ||
        (r.tenant || '').toLowerCase().includes(q) ||
        (r.status || '').toLowerCase().includes(q)
    )
  }, [loginHistory, search])

  const handleDownloadCsv = async () => {
    if (!isLive) return
    try {
      await superAdminService.downloadAuditCsv(tab, search.trim())
    } catch (err) {
      setError(err?.friendlyMessage || err?.message || 'CSV download failed.')
    }
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Activity History
            {!isLive && <DemoDataBadge />}
          </h1>
          <p className="sa-page-desc">
            Review recent changes made by administrators and recent user sign-in attempts.
          </p>
        </div>
        <div className="sa-page-actions">
          <button
            type="button"
            className="sa-btn-secondary"
            disabled={!isLive}
            onClick={handleDownloadCsv}
            title={isLive ? 'Download filtered CSV' : 'Available once live connection is enabled'}
          >
            <Download size={14} aria-hidden="true" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {error && <div className="sa-feedback-banner" role="alert"><span>{error}</span></div>}
      {loading && <div className="sa-notice-inline">Loading activity history from server...</div>}

      <div className="sa-card">
        <div className="sa-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'audit'}
            className={`sa-tab${tab === 'audit' ? ' active' : ''}`}
            onClick={() => setTab('audit')}
          >
            Recent Changes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'logins'}
            className={`sa-tab${tab === 'logins' ? ' active' : ''}`}
            onClick={() => setTab('logins')}
          >
            Sign-In History
          </button>
        </div>

        <div className="sa-toolbar">
          <div className="sa-search-wrap">
            <Search size={15} className="sa-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="sa-search"
              placeholder="Search by person, company, or action..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="sa-table-wrap">
          {tab === 'audit' ? (
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Person</th>
                  <th>Company</th>
                  <th>Action</th>
                  <th>Item</th>
                  <th>IP Address</th>
                </tr>
              </thead>
              <tbody>
                {filteredAudit.map((row) => (
                  <tr key={row.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{row.timestamp}</td>
                    <td><strong>{row.actor}</strong></td>
                    <td>{row.tenant}</td>
                    <td>
                      <span className={`sa-status ${row.action === 'Suspended' || row.action === 'SUSPEND' ? 'sa-status-danger' : 'sa-status-info'}`}>
                        {row.action}
                      </span>
                    </td>
                    <td>{row.target}</td>
                    <td>{row.ip}</td>
                  </tr>
                ))}
                {filteredAudit.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <div className="sa-empty-state">
                        <strong>No activity records found</strong>
                        Try a different search term.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Email / Mobile</th>
                  <th>Company</th>
                  <th>Result</th>
                  <th>IP Address</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogins.map((row) => (
                  <tr key={row.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{row.timestamp}</td>
                    <td><strong>{row.user}</strong></td>
                    <td>{row.tenant}</td>
                    <td>
                      <span className={`sa-status ${row.status === 'Success' ? 'sa-status-success' : 'sa-status-danger'}`}>
                        {row.status}
                      </span>
                    </td>
                    <td>{row.ip}</td>
                    <td>{row.note}</td>
                  </tr>
                ))}
                {filteredLogins.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <div className="sa-empty-state">
                        <strong>No sign-in records found</strong>
                        Try a different search term.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

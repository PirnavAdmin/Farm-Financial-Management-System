import React, { useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import { DEMO_AUDIT_LOGS, DEMO_LOGIN_HISTORY } from '../data/superAdminDemoData.js'

export default function SuperAdminAuditLogs() {
  const [tab, setTab] = useState('audit')
  const [search, setSearch] = useState('')

  const filteredAudit = useMemo(() => {
    const q = search.trim().toLowerCase()
    return DEMO_AUDIT_LOGS.filter(
      (r) =>
        !q ||
        r.actor.toLowerCase().includes(q) ||
        r.tenant.toLowerCase().includes(q) ||
        r.action.toLowerCase().includes(q) ||
        r.target.toLowerCase().includes(q)
    )
  }, [search])

  const filteredLogins = useMemo(() => {
    const q = search.trim().toLowerCase()
    return DEMO_LOGIN_HISTORY.filter(
      (r) =>
        !q ||
        r.user.toLowerCase().includes(q) ||
        r.tenant.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
    )
  }, [search])

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Activity History
            <DemoDataBadge />
          </h1>
          <p className="sa-page-desc">
            Review recent changes made by administrators and recent user sign-in attempts.
          </p>
        </div>
        <div className="sa-page-actions">
          <button type="button" className="sa-btn-secondary" disabled title="Available once live connection is enabled">
            <Download size={14} aria-hidden="true" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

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
                      <span className={`sa-status ${row.action === 'Suspended' ? 'sa-status-danger' : 'sa-status-info'}`}>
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

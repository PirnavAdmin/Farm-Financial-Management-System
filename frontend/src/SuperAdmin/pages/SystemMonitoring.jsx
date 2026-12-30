import React, { useEffect, useState } from 'react'
import { Activity, RefreshCw } from 'lucide-react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import api, { BUSINESS_API_BASE_URL } from '../../services/api.js'

export default function SystemMonitoring() {
  const isLive = hasSuperAdminToken()
  const [monitoring, setMonitoring] = useState(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')

  const handleCheckHealth = async () => {
    setChecking(true)
    setError('')
    try {
      if (isLive) {
        const res = await superAdminService.getMonitoring()
        setMonitoring(res)
      } else {
        const res = await api.get('/api/Health', { baseURL: BUSINESS_API_BASE_URL })
        setMonitoring(res.data)
      }
    } catch (err) {
      setError(err.friendlyMessage || err.message || 'Could not reach the server right now.')
      setMonitoring(null)
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (isLive) {
      handleCheckHealth()
    }
  }, [isLive])

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            System Health
            {!isLive && <DemoDataBadge label="Sample Data" />}
          </h1>
          <p className="sa-page-desc">
            Check whether the AGRIMAN system is online and running smoothly.
          </p>
        </div>
        <div className="sa-page-actions">
          <button type="button" className="sa-btn-accent" onClick={handleCheckHealth} disabled={checking}>
            <RefreshCw size={14} aria-hidden="true" />
            <span>{checking ? 'Checking...' : 'Check Now'}</span>
          </button>
        </div>
      </div>

      <section className="sa-kpi-grid">
        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Server Status</span>
            <span className="sa-kpi-icon"><Activity size={18} aria-hidden="true" /></span>
          </div>
          <div className="sa-kpi-value">
            {monitoring ? 'Online' : error ? 'Offline' : 'Ready'}
          </div>
          <div className="sa-kpi-meta">
            {monitoring ? `${monitoring.database || 'Database'} (${monitoring.engine || 'MySQL'})` : error ? error : 'Click "Check Now" to test live connection'}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">DB Response Speed</span>
          </div>
          <div className="sa-kpi-value">
            {monitoring?.dbResponseTimeMs !== undefined ? `${monitoring.dbResponseTimeMs} ms` : (isLive ? '—' : '142 ms')}
          </div>
          <div className="sa-kpi-meta">
            {monitoring?.dbResponseTimeMs !== undefined ? 'Live database ping' : 'Sample measurement'}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Active Users Online</span>
          </div>
          <div className="sa-kpi-value">
            {monitoring?.activeUsersOnline !== undefined ? monitoring.activeUsersOnline : (isLive ? '—' : '34')}
          </div>
          <div className="sa-kpi-meta">
            {monitoring?.activeUsersOnline !== undefined ? 'Active refresh-token sessions' : 'Sample count'}
          </div>
        </div>
      </section>

      {monitoring && (
        <div className="sa-card">
          <div className="sa-card-header">
            <h2 className="sa-card-title">Latest Server Check Result</h2>
          </div>
          <div className="sa-card-body">
            <pre style={{ margin: 0, fontSize: 12.5, overflowX: 'auto', color: 'var(--sa-text-secondary)' }}>
              {JSON.stringify(monitoring, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}

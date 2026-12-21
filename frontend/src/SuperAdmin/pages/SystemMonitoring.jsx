import React, { useState } from 'react'
import { Activity, RefreshCw } from 'lucide-react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import api, { BUSINESS_API_BASE_URL } from '../../services/api.js'

export default function SystemMonitoring() {
  const [healthResult, setHealthResult] = useState(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')

  const handleCheckHealth = async () => {
    setChecking(true)
    setError('')
    try {
      const res = await api.get('/api/Health', { baseURL: BUSINESS_API_BASE_URL })
      setHealthResult(res.data)
    } catch (err) {
      setError(err.friendlyMessage || err.message || 'Could not reach the server right now.')
      setHealthResult(null)
    } finally {
      setChecking(false)
    }
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            System Health
            <DemoDataBadge label="Sample Data" />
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
            {healthResult ? 'Online' : error ? 'Offline' : 'Ready'}
          </div>
          <div className="sa-kpi-meta">
            {healthResult ? 'Server responded normally' : error ? error : 'Click "Check Now" to test live connection'}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Response Speed</span>
          </div>
          <div className="sa-kpi-value">142 ms</div>
          <div className="sa-kpi-meta">Sample measurement</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Active Users Online</span>
          </div>
          <div className="sa-kpi-value">34</div>
          <div className="sa-kpi-meta">Sample count</div>
        </div>
      </section>

      {healthResult && (
        <div className="sa-card">
          <div className="sa-card-header">
            <h2 className="sa-card-title">Latest Server Check Result</h2>
          </div>
          <div className="sa-card-body">
            <pre style={{ margin: 0, fontSize: 12.5, overflowX: 'auto', color: 'var(--sa-text-secondary)' }}>
              {JSON.stringify(healthResult, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}

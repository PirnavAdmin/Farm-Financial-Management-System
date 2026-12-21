import React, { useEffect, useState } from 'react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import { DEMO_INTEGRATIONS } from '../data/superAdminDemoData.js'

export default function Integrations() {
  const isLive = hasSuperAdminToken()
  const [items, setItems] = useState(isLive ? [] : DEMO_INTEGRATIONS)
  const [loading, setLoading] = useState(isLive)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isLive) return
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const res = await superAdminService.getIntegrations()
        if (active) setItems(Array.isArray(res) ? res : [])
      } catch (err) {
        if (active) setError(err?.friendlyMessage || err?.message || 'Could not load integrations.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [isLive])

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Connected Services
            {!isLive && <DemoDataBadge />}
          </h1>
          <p className="sa-page-desc">
            See which messaging, email, and market price services are connected to AGRIMAN.
          </p>
        </div>
      </div>

      <div className="sa-notice-inline">
        Connection keys and passwords are kept safely on the server and are never shown in the portal.
      </div>
      {error && <div className="sa-feedback-banner" role="alert"><span>{error}</span></div>}
      {loading && <div className="sa-notice-inline">Loading connected services...</div>}

      <div className="sa-grid-cards">
        {items.map((item) => {
          const status = item.status || ''
          const isReady = status === 'Connected' || status === 'Sample Active'
          const isPending = status === 'Pending' || status === 'Backend Pending'
          const badgeClass = isReady
            ? 'sa-status-success'
            : isPending
            ? 'sa-status-info'
            : 'sa-status-warning'
          const friendlyStatus = isReady
            ? (isLive ? 'Connected' : 'Connected (Sample)')
            : isPending
            ? 'Setup Pending'
            : 'Not Set Up'

          return (
            <div key={item.key} className="sa-module-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <strong style={{ fontSize: 15, color: 'var(--sa-text)' }}>{item.name}</strong>
                <span className={`sa-status ${badgeClass}`}>{friendlyStatus}</span>
              </div>
              <div className="sa-activity-meta">Service: {item.provider}</div>
              <p className="sa-page-desc">{item.description || item.desc}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

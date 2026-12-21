import React from 'react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import { DEMO_INTEGRATIONS } from '../data/superAdminDemoData.js'

export default function Integrations() {
  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Connected Services
            <DemoDataBadge />
          </h1>
          <p className="sa-page-desc">
            See which messaging, email, and market price services are connected to AGRIMAN.
          </p>
        </div>
      </div>

      <div className="sa-notice-inline">
        Connection keys and passwords are kept safely on the server and are never shown in this preview.
      </div>

      <div className="sa-grid-cards">
        {DEMO_INTEGRATIONS.map((item) => {
          const isReady = item.status === 'Sample Active'
          const badgeClass = isReady
            ? 'sa-status-success'
            : item.status === 'Backend Pending'
            ? 'sa-status-info'
            : 'sa-status-warning'
          const friendlyStatus = isReady
            ? 'Connected (Sample)'
            : item.status === 'Backend Pending'
            ? 'Setup Pending'
            : 'Not Set Up'

          return (
            <div key={item.key} className="sa-module-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <strong style={{ fontSize: 15, color: 'var(--sa-text)' }}>{item.name}</strong>
                <span className={`sa-status ${badgeClass}`}>{friendlyStatus}</span>
              </div>
              <div className="sa-activity-meta">Service: {item.provider}</div>
              <p className="sa-page-desc">{item.desc}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

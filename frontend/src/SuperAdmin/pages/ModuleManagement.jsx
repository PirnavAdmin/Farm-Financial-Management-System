import React, { useState } from 'react'
import { X } from 'lucide-react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import { DEMO_MODULES } from '../data/superAdminDemoData.js'

export default function ModuleManagement() {
  const [modules, setModules] = useState(DEMO_MODULES)
  const [message, setMessage] = useState('')

  const handleToggle = (key, name, currentEnabled) => {
    setModules((prev) =>
      prev.map((m) => (m.key === key ? { ...m, enabled: !m.enabled } : m))
    )
    setMessage(`${name} turned ${currentEnabled ? 'off' : 'on'} (preview only).`)
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Modules
            <DemoDataBadge />
          </h1>
          <p className="sa-page-desc">
            Turn features on or off to control which tools are available in AGRIMAN.
          </p>
        </div>
      </div>

      {message && (
        <div className="sa-feedback-banner" role="status">
          <span>{message}</span>
          <button type="button" className="sa-feedback-close" onClick={() => setMessage('')} aria-label="Dismiss message">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="sa-grid-cards">
        {modules.map((mod) => (
          <div key={mod.key} className="sa-module-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <strong style={{ fontSize: 15, color: 'var(--sa-text)' }}>{mod.name}</strong>
              <button
                type="button"
                className={`sa-toggle${mod.enabled ? ' on' : ''}`}
                role="switch"
                aria-checked={mod.enabled}
                aria-label={`Turn ${mod.name} ${mod.enabled ? 'off' : 'on'}`}
                onClick={() => handleToggle(mod.key, mod.name, mod.enabled)}
              >
                <span className="sa-toggle-knob" />
              </button>
            </div>
            <p className="sa-page-desc">{mod.description}</p>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 6 }}>
              <span className={`sa-status ${mod.enabled ? 'sa-status-success' : 'sa-status-warning'}`}>
                {mod.enabled ? 'On' : 'Off'}
              </span>
              <span className="sa-activity-meta">{mod.tenants} companies</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

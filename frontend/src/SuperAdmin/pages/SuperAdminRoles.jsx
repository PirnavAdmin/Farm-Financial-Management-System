import React, { useState } from 'react'
import { X } from 'lucide-react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import {
  INITIAL_ROLE_PERMISSIONS,
  PERMISSION_MODULES,
  ROLE_DESCRIPTIONS,
  USER_ROLES,
} from '../data/superAdminDemoData.js'

const ACTIONS = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
]

export default function SuperAdminRoles() {
  const [selectedRole, setSelectedRole] = useState('Farm Owner')
  const [matrix, setMatrix] = useState(INITIAL_ROLE_PERMISSIONS)
  const [message, setMessage] = useState('')

  const currentRolePerms = matrix[selectedRole] || {}

  const handleToggle = (moduleKey, moduleLabel, actionKey, actionLabel) => {
    setMatrix((prev) => ({
      ...prev,
      [selectedRole]: {
        ...prev[selectedRole],
        [moduleKey]: {
          ...prev[selectedRole]?.[moduleKey],
          [actionKey]: !prev[selectedRole]?.[moduleKey]?.[actionKey],
        },
      },
    }))
    setMessage(`Updated ${actionLabel} access for "${moduleLabel}" on ${selectedRole} (preview only — live permissions unchanged).`)
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Roles
            <DemoDataBadge />
          </h1>
          <p className="sa-page-desc">
            See which role can view, create, edit, or delete records in each part of AGRIMAN. Role definitions are separate from individual user accounts.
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

      <div className="sa-card">
        <div className="sa-role-pills" role="tablist" aria-label="Select a role">
          {USER_ROLES.map((role) => (
            <button
              key={role}
              type="button"
              role="tab"
              aria-selected={selectedRole === role}
              className={`sa-role-pill${selectedRole === role ? ' active' : ''}`}
              onClick={() => setSelectedRole(role)}
            >
              {role}
            </button>
          ))}
        </div>

        <div className="sa-card-header">
          <div>
            <h2 className="sa-card-title">
              {selectedRole} Permissions
              {selectedRole === 'Farm Owner' && <span className="sa-primary-tag">Primary Admin</span>}
            </h2>
            <p className="sa-page-desc" style={{ marginTop: 4 }}>
              {ROLE_DESCRIPTIONS[selectedRole]}
            </p>
          </div>
        </div>

        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Module</th>
                {ACTIONS.map((a) => (
                  <th key={a.key} style={{ textAlign: 'center', width: 100 }}>{a.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSION_MODULES.map((mod) => (
                <tr key={mod.key}>
                  <td><strong>{mod.label}</strong></td>
                  {ACTIONS.map((a) => (
                    <td key={a.key} style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(currentRolePerms[mod.key]?.[a.key])}
                        onChange={() => handleToggle(mod.key, mod.label, a.key, a.label)}
                        aria-label={`${selectedRole} can ${a.label} ${mod.label}`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

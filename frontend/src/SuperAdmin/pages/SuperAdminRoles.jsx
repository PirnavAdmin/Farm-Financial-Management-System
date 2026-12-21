import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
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
  const isLive = hasSuperAdminToken()
  const [modules, setModules] = useState(PERMISSION_MODULES)
  const [roleNames, setRoleNames] = useState(USER_ROLES)
  const [descriptions, setDescriptions] = useState(ROLE_DESCRIPTIONS)
  const [selectedRole, setSelectedRole] = useState('Farm Owner')
  const [matrix, setMatrix] = useState(isLive ? {} : INITIAL_ROLE_PERMISSIONS)
  const [loading, setLoading] = useState(isLive)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!isLive) return
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const res = await superAdminService.getRoles()
        if (!active) return
        const serverModules = Array.isArray(res?.modules) && res.modules.length > 0 ? res.modules : PERMISSION_MODULES
        const serverRoles = Array.isArray(res?.roles) ? res.roles : []
        const nextMatrix = {}
        const nextDesc = {}
        const names = []
        serverRoles.forEach((r) => {
          names.push(r.name)
          nextDesc[r.name] = r.description || ''
          nextMatrix[r.name] = r.permissions || {}
        })
        setModules(serverModules)
        setRoleNames(names.length > 0 ? names : USER_ROLES)
        setDescriptions(nextDesc)
        setMatrix(nextMatrix)
        if (names.length > 0 && !names.includes(selectedRole)) {
          setSelectedRole(names.includes('Farm Owner') ? 'Farm Owner' : names[0])
        }
      } catch (err) {
        if (active) setMessage(err?.friendlyMessage || err?.message || 'Could not load roles from server.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [isLive])

  const currentRolePerms = matrix[selectedRole] || {}

  const handleToggle = async (moduleKey, moduleLabel, actionKey, actionLabel) => {
    const nextValue = !currentRolePerms[moduleKey]?.[actionKey]
    setMatrix((prev) => ({
      ...prev,
      [selectedRole]: {
        ...prev[selectedRole],
        [moduleKey]: {
          ...prev[selectedRole]?.[moduleKey],
          [actionKey]: nextValue,
        },
      },
    }))

    if (!isLive) {
      setMessage(`Updated ${actionLabel} access for "${moduleLabel}" on ${selectedRole} (preview only — live permissions unchanged).`)
      return
    }

    try {
      await superAdminService.toggleRolePermission(selectedRole, moduleKey, actionKey, nextValue)
      setMessage(`Saved ${actionLabel} access for "${moduleLabel}" on ${selectedRole}.`)
    } catch (err) {
      // Revert optimistic update on failure
      setMatrix((prev) => ({
        ...prev,
        [selectedRole]: {
          ...prev[selectedRole],
          [moduleKey]: {
            ...prev[selectedRole]?.[moduleKey],
            [actionKey]: !nextValue,
          },
        },
      }))
      setMessage(err?.friendlyMessage || err?.message || 'Failed to update role permission.')
    }
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Roles
            {!isLive && <DemoDataBadge />}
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
      {loading && <div className="sa-notice-inline">Loading role permissions from server...</div>}

      <div className="sa-card">
        <div className="sa-role-pills" role="tablist" aria-label="Select a role">
          {roleNames.map((role) => (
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
              {descriptions[selectedRole] || ROLE_DESCRIPTIONS[selectedRole] || 'Role access permissions.'}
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
              {modules.map((mod) => (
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

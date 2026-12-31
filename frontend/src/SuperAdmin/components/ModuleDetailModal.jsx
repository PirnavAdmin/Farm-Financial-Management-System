import React, { useEffect } from 'react'
import { Building2, Clock, GitBranch, Globe, Layers, Lock, ShieldCheck, X } from 'lucide-react'
import { formatModuleDate, getModuleMeta, isModuleEffectiveEnabled } from '../superAdminModuleUtils.js'

/**
 * Displays complete module metadata, submodules, dependency relationships,
 * selected-company configuration controls, and read-only cross-company visibility.
 */
export default function ModuleDetailModal({
  moduleItem,
  selectedCompany = null,
  allModules = [],
  icon: Icon,
  canToggle = false,
  canEnableGlobally = false,
  togglingCompanyKey = '',
  onEnableGlobally,
  onToggleCompanyAccess,
  onClose,
}) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  if (!moduleItem) return null

  const resolveLabel = (key) => {
    const found = allModules.find((m) => m.key.toLowerCase() === String(key || '').toLowerCase())
    return found?.name || getModuleMeta(key)?.name || key
  }

  const selectedCompanyId = selectedCompany ? Number(selectedCompany.id) : null
  const selectedEffective = selectedCompany
    ? isModuleEffectiveEnabled(moduleItem, selectedCompanyId)
    : Boolean(moduleItem.enabled)
  const blockedByGlobal = !moduleItem.enabled
  const selectedRowBusy = selectedCompanyId
    ? togglingCompanyKey === `${selectedCompanyId}:${moduleItem.key}`
    : false
  const selectedRowProtected = Boolean(moduleItem.isProtected)

  return (
    <div
      className="sa-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div
        className="sa-modal sa-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-module-detail-title"
      >
        <div className="sa-modal-header">
          <div className="sa-mod-detail-head">
            {Icon && (
              <span className="sa-mod-icon-badge" aria-hidden="true">
                <Icon size={18} />
              </span>
            )}
            <div>
              <h3 id="sa-module-detail-title">{moduleItem.name}</h3>
              <span className="sa-mod-key-code">Key: {moduleItem.key}</span>
            </div>
          </div>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={onClose}
            aria-label="Close module details"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body sa-modal-body-scroll">
          <p className="sa-page-desc" style={{ marginBottom: 16 }}>
            {moduleItem.description || 'No description provided.'}
          </p>

          <div className="sa-detail-grid" style={{ marginBottom: 18 }}>
            <div className="sa-detail-item">
              <span className="sa-detail-label">
                <Globe size={12} aria-hidden="true" style={{ verticalAlign: -1, marginRight: 4 }} />
                Platform Policy
              </span>
              <span className="sa-detail-value">
                <span className={`sa-status ${moduleItem.enabled ? 'sa-status-success' : 'sa-status-warning'}`}>
                  {moduleItem.enabled ? 'Available Platform-wide' : 'Disabled Platform-wide'}
                </span>
              </span>
            </div>

            <div className="sa-detail-item">
              <span className="sa-detail-label">
                <ShieldCheck size={12} aria-hidden="true" style={{ verticalAlign: -1, marginRight: 4 }} />
                System Policy
              </span>
              <span className="sa-detail-value">
                {moduleItem.isProtected ? (
                  <span className="sa-lock-tag">
                    <Lock size={11} aria-hidden="true" />
                    Core Protected
                  </span>
                ) : (
                  'Company Configurable'
                )}
              </span>
            </div>

            <div className="sa-detail-item">
              <span className="sa-detail-label">
                <Building2 size={12} aria-hidden="true" style={{ verticalAlign: -1, marginRight: 4 }} />
                {selectedCompany ? `Access for ${selectedCompany.code}` : 'Assigned Companies'}
              </span>
              <span className="sa-detail-value">
                {selectedCompany ? (
                  blockedByGlobal ? (
                    <span className="sa-status sa-status-warning">Disabled Globally</span>
                  ) : (
                    <span className={`sa-status ${selectedEffective ? 'sa-status-success' : 'sa-status-danger'}`}>
                      {selectedEffective ? 'Enabled' : 'Disabled'}
                    </span>
                  )
                ) : typeof moduleItem.tenants === 'number' && typeof moduleItem.totalCompanies === 'number' ? (
                  `${moduleItem.tenants} of ${moduleItem.totalCompanies} active`
                ) : (
                  'Unavailable'
                )}
              </span>
            </div>

            <div className="sa-detail-item">
              <span className="sa-detail-label">
                <Clock size={12} aria-hidden="true" style={{ verticalAlign: -1, marginRight: 4 }} />
                Last Updated
              </span>
              <span className="sa-detail-value">{formatModuleDate(moduleItem.updatedAt)}</span>
            </div>
          </div>

          {selectedCompany && (
            <div className="sa-mod-selected-panel">
              <div>
                <div className="sa-detail-label" style={{ marginBottom: 4 }}>
                  Selected Company Configuration
                </div>
                <div className="sa-mod-selected-panel-company">
                  <strong>{selectedCompany.name}</strong>
                  <span className="sa-mod-code-pill">{selectedCompany.code}</span>
                  {selectedCompany.status && (
                    <span
                      className={`sa-status ${
                        selectedCompany.status === 'Active'
                          ? 'sa-status-success'
                          : selectedCompany.status === 'Suspended'
                            ? 'sa-status-danger'
                            : 'sa-status-warning'
                      }`}
                    >
                      {selectedCompany.status}
                    </span>
                  )}
                </div>
                {blockedByGlobal && (
                  <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <p className="sa-pin-hint err" style={{ margin: 0 }}>
                      This module is disabled globally platform-wide and cannot be enabled per company until it is re-enabled globally.
                    </p>
                    {canEnableGlobally && (
                      <button
                        type="button"
                        className="sa-btn-accent sa-btn-sm"
                        disabled={togglingCompanyKey === `global:${moduleItem.key}`}
                        onClick={() => onEnableGlobally?.(moduleItem)}
                      >
                        {togglingCompanyKey === `global:${moduleItem.key}`
                          ? 'Enabling Globally...'
                          : 'Enable Globally'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={selectedEffective}
                aria-label={`${selectedEffective ? 'Disable' : 'Enable'} ${moduleItem.name} for ${selectedCompany.name}`}
                className={`sa-toggle${selectedEffective ? ' on' : ''}`}
                disabled={!canToggle || blockedByGlobal || selectedRowProtected || selectedRowBusy}
                title={
                  selectedRowProtected
                    ? 'Core module cannot be disabled'
                    : blockedByGlobal
                      ? 'Disabled platform-wide by global policy'
                      : `${selectedEffective ? 'Disable' : 'Enable'} ${moduleItem.name} for ${selectedCompany.name}`
                }
                onClick={() =>
                  onToggleCompanyAccess?.(moduleItem, {
                    companyId: selectedCompany.id,
                    name: selectedCompany.name,
                    code: selectedCompany.code,
                    status: selectedCompany.status,
                    effectiveEnabled: selectedEffective,
                  })
                }
              >
                <span className="sa-toggle-knob" />
              </button>
            </div>
          )}

          <div className="sa-mod-detail-section">
            <div className="sa-section-label">
              <span>
                <Layers size={13} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 5 }} />
                Available Submodules
              </span>
            </div>
            <div className="sa-mod-tag-list">
              {(moduleItem.submodules || []).length === 0 ? (
                <span className="sa-activity-meta">No submodules listed.</span>
              ) : (
                moduleItem.submodules.map((sub) => (
                  <span key={sub} className="sa-mod-chip">
                    {sub}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="sa-mod-detail-section">
            <div className="sa-section-label">
              <span>
                <GitBranch size={13} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 5 }} />
                Module Dependencies
              </span>
            </div>
            <div className="sa-mod-deps-grid">
              <div>
                <div className="sa-detail-label" style={{ marginBottom: 6 }}>Depends On</div>
                <div className="sa-mod-tag-list">
                  {(moduleItem.dependencies || []).length === 0 ? (
                    <span className="sa-activity-meta">None (Standalone)</span>
                  ) : (
                    moduleItem.dependencies.map((k) => (
                      <span key={k} className="sa-mod-chip dep">
                        {resolveLabel(k)}
                      </span>
                    ))
                  )}
                </div>
              </div>
              <div>
                <div className="sa-detail-label" style={{ marginBottom: 6 }}>Required By (Impact Scope)</div>
                <div className="sa-mod-tag-list">
                  {(moduleItem.dependents || []).length === 0 ? (
                    <span className="sa-activity-meta">No downstream dependents</span>
                  ) : (
                    moduleItem.dependents.map((k) => (
                      <span key={k} className="sa-mod-chip warn">
                        {resolveLabel(k)}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="sa-mod-detail-section">
            <div className="sa-section-label">
              <span>Company Access Overview ({(moduleItem.assignedCompanies || []).length})</span>
              {selectedCompany && (
                <span className="sa-activity-meta">
                  Only {selectedCompany.name} can be modified here; other companies are read-only.
                </span>
              )}
            </div>
            {(moduleItem.assignedCompanies || []).length === 0 ? (
              <div className="sa-notice-inline" style={{ marginBottom: 0 }}>
                No active companies found in the database.
              </div>
            ) : (
              <div className="sa-table-wrap sa-modal-perms-wrap">
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th scope="col">Code</th>
                      <th scope="col">Company</th>
                      <th scope="col">Account Status</th>
                      <th scope="col">Module Access</th>
                      <th scope="col" style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {moduleItem.assignedCompanies.map((comp) => {
                      const isCurrentSelected =
                        selectedCompanyId !== null && Number(comp.companyId) === selectedCompanyId
                      const rowBusy = togglingCompanyKey === `${comp.companyId}:${moduleItem.key}`
                      const protectedLock = moduleItem.isProtected && comp.assigned
                      return (
                        <tr
                          key={comp.companyId}
                          className={isCurrentSelected ? 'sa-mod-row-selected' : undefined}
                        >
                          <td><strong>{comp.code}</strong></td>
                          <td>
                            <span>{comp.name}</span>
                            {isCurrentSelected && (
                              <span className="sa-mod-selected-badge">Selected</span>
                            )}
                          </td>
                          <td>
                            <span
                              className={`sa-status ${
                                comp.status === 'Active'
                                  ? 'sa-status-success'
                                  : comp.status === 'Suspended'
                                    ? 'sa-status-danger'
                                    : 'sa-status-warning'
                              }`}
                            >
                              {comp.status}
                            </span>
                          </td>
                          <td>
                            {blockedByGlobal ? (
                              <span className="sa-status sa-status-warning">Disabled Globally</span>
                            ) : (
                              <span className={`sa-status ${comp.effectiveEnabled ? 'sa-status-success' : 'sa-status-danger'}`}>
                                {comp.effectiveEnabled ? 'Enabled' : 'Disabled'}
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {isCurrentSelected ? (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={comp.effectiveEnabled}
                                aria-label={`${comp.effectiveEnabled ? 'Disable' : 'Enable'} ${moduleItem.name} for ${comp.name}`}
                                className={`sa-toggle${comp.effectiveEnabled ? ' on' : ''}`}
                                disabled={!canToggle || blockedByGlobal || protectedLock || rowBusy}
                                title={
                                  protectedLock
                                    ? 'Protected core module'
                                    : blockedByGlobal
                                      ? 'Disabled platform-wide by global policy'
                                      : `Toggle ${moduleItem.name} for ${comp.name}`
                                }
                                onClick={() => onToggleCompanyAccess?.(moduleItem, comp)}
                              >
                                <span className="sa-toggle-knob" />
                              </button>
                            ) : (
                              <span
                                className="sa-mod-readonly-tag"
                                title="Switch the selected company on the main toolbar to configure this company"
                              >
                                Read-only
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="sa-modal-footer">
          <button type="button" className="sa-btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

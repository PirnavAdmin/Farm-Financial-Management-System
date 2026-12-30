import React, { useEffect } from 'react'
import { Layers, Lock, X } from 'lucide-react'
import { getSubmoduleDescription, isModuleEffectiveEnabled } from '../superAdminModuleUtils.js'

/**
 * Read-only right-side drawer listing a parent module's registered submodules,
 * concise descriptions, and effective company-level access status.
 */
export default function SubmodulesDrawer({
  moduleItem,
  selectedCompany = null,
  icon: Icon,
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

  const submodules = Array.isArray(moduleItem.submodules) ? moduleItem.submodules : []
  const blockedByGlobal = !moduleItem.enabled
  const effectiveEnabled = selectedCompany
    ? isModuleEffectiveEnabled(moduleItem, Number(selectedCompany.id))
    : Boolean(moduleItem.enabled)

  const statusLabel = blockedByGlobal
    ? 'Disabled Globally'
    : effectiveEnabled
      ? 'Enabled'
      : 'Disabled'

  const statusClass = blockedByGlobal
    ? 'sa-status-warning'
    : effectiveEnabled
      ? 'sa-status-success'
      : 'sa-status-danger'

  return (
    <div
      className="sa-drawer-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <aside
        className="sa-submod-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-submod-drawer-title"
      >
        <div className="sa-submod-drawer-header">
          <div className="sa-mod-detail-head">
            {Icon && (
              <span className="sa-mod-icon-badge" aria-hidden="true">
                <Icon size={18} />
              </span>
            )}
            <div>
              <h3 id="sa-submod-drawer-title" className="sa-submod-drawer-title">
                {moduleItem.name}
              </h3>
              <span className="sa-mod-key-code">
                {submodules.length} {submodules.length === 1 ? 'submodule' : 'submodules'}
                {selectedCompany ? ` · ${selectedCompany.code}` : ''}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={onClose}
            aria-label="Close submodules drawer"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-submod-drawer-body">
          <div className="sa-submod-summary-box">
            <div>
              <span className="sa-detail-label">Effective Access Status</span>
              <div className="sa-submod-status-row">
                <span className={`sa-status ${statusClass}`}>{statusLabel}</span>
                {moduleItem.isProtected && (
                  <span className="sa-lock-tag">
                    <Lock size={10} aria-hidden="true" />
                    Core
                  </span>
                )}
              </div>
            </div>
            <div className="sa-submod-count-box">
              <span className="sa-detail-label">Total Submodules</span>
              <strong>{submodules.length}</strong>
            </div>
          </div>

          <p className="sa-submod-note">
            Read-only overview of registered submodules inside {moduleItem.name}.
            {selectedCompany
              ? ` Access inherits from ${selectedCompany.name} (${selectedCompany.code}) module status.`
              : ''}
          </p>

          <div className="sa-submod-list" role="list" aria-label={`${moduleItem.name} submodules`}>
            {submodules.length === 0 ? (
              <div className="sa-notice-inline">No submodules registered for this module.</div>
            ) : (
              submodules.map((subName) => {
                const desc = getSubmoduleDescription(subName)
                return (
                  <div key={subName} role="listitem" className="sa-submod-item">
                    <div className="sa-submod-item-top">
                      <span className="sa-submod-item-name">
                        <Layers size={14} aria-hidden="true" />
                        <span>{subName}</span>
                      </span>
                      <span className={`sa-status ${statusClass}`}>{statusLabel}</span>
                    </div>
                    {desc && <p className="sa-submod-item-desc">{desc}</p>}
                  </div>
                )
              })
            )}
          </div>
        </div>

        <div className="sa-submod-drawer-footer">
          <button type="button" className="sa-btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </aside>
    </div>
  )
}

import React, { useEffect } from 'react'
import { Pencil, X } from 'lucide-react'

export default function AgriDataDetailModal({ item, tabMeta, onEdit, onClose }) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  if (!item) return null
  const isActive = String(item.status || '').toLowerCase() === 'active'

  return (
    <div
      className="sa-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="sa-modal" role="dialog" aria-modal="true" aria-labelledby="sa-agri-detail-title">
        <div className="sa-modal-header">
          <h3 id="sa-agri-detail-title">{tabMeta.singular} Details</h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={onClose}
            aria-label="Close details"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body">
          <div className="sa-detail-grid">
            <div className="sa-detail-item">
              <span className="sa-detail-label">{tabMeta.colCode}</span>
              <span className="sa-detail-value"><strong>{item.code || '—'}</strong></span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">{tabMeta.colName}</span>
              <span className="sa-detail-value"><strong>{item.name || '—'}</strong></span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Category</span>
              <span className="sa-detail-value">{tabMeta.label}</span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Status</span>
              <span className="sa-detail-value">
                <span className={`sa-status ${isActive ? 'sa-status-success' : 'sa-status-danger'}`}>
                  {item.status || '—'}
                </span>
              </span>
            </div>
            <div className="sa-detail-item full">
              <span className="sa-detail-label">{tabMeta.detailLabel}</span>
              <span className="sa-detail-value">{item.details || '—'}</span>
            </div>
          </div>
        </div>

        <div className="sa-modal-footer">
          {onEdit && (
            <button
              type="button"
              className="sa-btn-secondary"
              onClick={() => {
                onClose?.()
                onEdit(item)
              }}
            >
              <Pencil size={14} aria-hidden="true" />
              <span>Edit</span>
            </button>
          )}
          <button type="button" className="sa-btn-accent" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

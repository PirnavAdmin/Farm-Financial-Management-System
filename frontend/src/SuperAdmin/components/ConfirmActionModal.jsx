import React, { useEffect } from 'react'
import { X } from 'lucide-react'

export default function ConfirmActionModal({
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger', // 'danger' | 'success'
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  return (
    <div className="sa-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel?.()}>
      <div className="sa-modal" role="alertdialog" aria-modal="true" aria-labelledby="sa-confirm-title">
        <div className="sa-modal-header">
          <h3 id="sa-confirm-title">{title}</h3>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={onCancel} aria-label="Close">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
        <div className="sa-modal-body">
          <p className="sa-page-desc" style={{ color: 'var(--sa-text-secondary)', fontSize: 14 }}>
            {message}
          </p>
        </div>
        <div className="sa-modal-footer">
          <button type="button" className="sa-btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className={tone === 'danger' ? 'sa-btn-danger-ghost' : 'sa-btn-accent'}
            style={tone === 'danger' ? { height: 36, padding: '0 14px', fontSize: 13, fontWeight: 600 } : undefined}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

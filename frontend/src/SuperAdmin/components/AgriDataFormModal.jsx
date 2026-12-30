import React, { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { buildAgriFriendlyError, validateAgriForm } from '../agriDataUtils.js'

export default function AgriDataFormModal({
  mode = 'add',
  tabMeta,
  item = null,
  existingItems = [],
  isLive = false,
  onSave,
  onClose,
}) {
  const initialCode = mode === 'edit' ? item?.code || '' : ''
  const initialName = mode === 'edit' ? item?.name || '' : ''
  const initialDetails = mode === 'edit' ? item?.details || '' : ''

  const [form, setForm] = useState({
    code: initialCode,
    name: initialName,
    details: initialDetails,
  })
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false)

  const isDirty = useMemo(
    () =>
      form.code !== initialCode ||
      form.name !== initialName ||
      form.details !== initialDetails,
    [form, initialCode, initialName, initialDetails]
  )

  const attemptClose = () => {
    if (submitting) return
    if (isDirty && !showUnsavedPrompt) {
      setShowUnsavedPrompt(true)
      return
    }
    onClose?.()
  }

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        if (showUnsavedPrompt) setShowUnsavedPrompt(false)
        else if (isDirty) setShowUnsavedPrompt(true)
        else onClose?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [submitting, showUnsavedPrompt, isDirty, onClose])

  const clearError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    setSubmitError('')

    const nextErrors = validateAgriForm(form, {
      existingItems,
      editingId: mode === 'edit' ? item?.id : null,
      singular: tabMeta.singular,
    })

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSubmitting(true)
    try {
      await onSave?.({
        code: form.code.trim(),
        name: form.name.trim(),
        details: form.details.trim(),
      })
    } catch (err) {
      setSubmitError(
        buildAgriFriendlyError(err, tabMeta.entityLower, mode === 'add' ? 'create' : 'update')
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="sa-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) attemptClose()
      }}
    >
      <form
        className="sa-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-agri-form-title"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="sa-modal-header">
          <h3 id="sa-agri-form-title">
            {mode === 'add' ? `Add ${tabMeta.singular}` : `Edit ${tabMeta.singular}`}
          </h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={attemptClose}
            disabled={submitting}
            aria-label="Close form"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body">
          {!isLive && (
            <div className="sa-notice-inline" style={{ marginBottom: 12 }}>
              Preview Mode: Changes are kept on screen only and will not update live data.
            </div>
          )}

          {showUnsavedPrompt && (
            <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 12 }}>
              <span>You have unsaved changes. Discard and close?</span>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setShowUnsavedPrompt(false)}
                >
                  Keep Editing
                </button>
                <button type="button" className="sa-btn-danger sa-btn-sm" onClick={() => onClose?.()}>
                  Discard
                </button>
              </div>
            </div>
          )}

          {submitError && (
            <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 12 }}>
              <span>{submitError}</span>
            </div>
          )}

          <div className="sa-form-grid">
            <div className="sa-field">
              <label htmlFor="cfd-code">{tabMeta.colCode} *</label>
              <input
                id="cfd-code"
                type="text"
                value={form.code}
                disabled={submitting}
                onChange={(e) => {
                  setForm((p) => ({ ...p, code: e.target.value }))
                  clearError('code')
                  setSubmitError('')
                }}
                placeholder={tabMeta.codePlaceholder}
                maxLength={50}
              />
              {errors.code && <span className="sa-field-error">{errors.code}</span>}
            </div>

            <div className="sa-field">
              <label htmlFor="cfd-name">{tabMeta.colName} *</label>
              <input
                id="cfd-name"
                type="text"
                value={form.name}
                disabled={submitting}
                onChange={(e) => {
                  setForm((p) => ({ ...p, name: e.target.value }))
                  clearError('name')
                  setSubmitError('')
                }}
                placeholder={tabMeta.namePlaceholder}
                maxLength={120}
              />
              {errors.name && <span className="sa-field-error">{errors.name}</span>}
            </div>

            <div className="sa-field sa-field-full">
              <label htmlFor="cfd-details">{tabMeta.detailLabel}</label>
              <input
                id="cfd-details"
                type="text"
                value={form.details}
                disabled={submitting}
                onChange={(e) => {
                  setForm((p) => ({ ...p, details: e.target.value }))
                  clearError('details')
                }}
                placeholder={tabMeta.detailPlaceholder}
                maxLength={300}
              />
              {errors.details && <span className="sa-field-error">{errors.details}</span>}
            </div>
          </div>
        </div>

        <div className="sa-modal-footer">
          <button type="button" className="sa-btn-secondary" onClick={attemptClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="sa-btn-accent" disabled={submitting}>
            {submitting
              ? 'Saving...'
              : mode === 'add'
                ? `Save ${tabMeta.singular}`
                : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  )
}

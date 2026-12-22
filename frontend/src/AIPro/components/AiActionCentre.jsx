import React, { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react'
import { ACTION_WORKFLOWS, validateActionWorkflow } from '../data/aiProConfig.js'
import { aiProService } from '../services/aiProService.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function AiActionCentre({ initialWorkflowKey }) {
  const [selectedKey, setSelectedKey] = useState(initialWorkflowKey || ACTION_WORKFLOWS[0].key)
  const [step, setStep] = useState(1) // 1: Input, 2: Review, 3: Saved Confirmation
  const [values, setValues] = useState({})
  const [errors, setErrors] = useState({})
  const [lookups, setLookups] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [submitResult, setSubmitResult] = useState(null)

  useEffect(() => {
    let active = true
    aiProService.getActionLookups()
      .then((res) => {
        if (active && res) setLookups(res)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const workflow = ACTION_WORKFLOWS.find((w) => w.key === selectedKey) || ACTION_WORKFLOWS[0]

  const switchWorkflow = (key) => {
    setSelectedKey(key)
    setStep(1)
    setValues({})
    setErrors({})
    setSubmitError(null)
    setSubmitResult(null)
  }

  const handleReview = (e) => {
    e.preventDefault()
    const nextErrors = validateActionWorkflow(workflow, values)
    setErrors(nextErrors)
    setSubmitError(null)
    if (Object.keys(nextErrors).length === 0) {
      setStep(2)
    }
  }

  const handleExecute = async () => {
    if (submitting) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const result = await aiProService.executeActionWorkflow(selectedKey, values, lookups)
      setSubmitResult(result)
      setStep(3)
    } catch (err) {
      setSubmitError(err?.response?.data?.message || err?.message || 'Could not complete workflow.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ai-action-grid">
        {ACTION_WORKFLOWS.map((w) => (
          <button
            key={w.key}
            type="button"
            className={`ai-action-card${w.key === selectedKey ? ' active' : ''}`}
            onClick={() => switchWorkflow(w.key)}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 14.5 }}>{w.label}</strong>
              <PreviewDataBadge label="Live API" variant="live" />
            </div>
            <span className="ai-pro-desc">{w.desc}</span>
          </button>
        ))}
      </div>

      <div className="ai-card">
        <h3 className="ai-card-title">
          {workflow.label} — Guided Live Workflow
          <PreviewDataBadge label="Saves to AGRIMAN" variant="live" />
        </h3>

        <div className="ai-stepper" aria-label="Workflow steps">
          <span className={`ai-step-pill${step === 1 ? ' active' : step > 1 ? ' done' : ''}`}>1. Input Form</span>
          <span className={`ai-step-pill${step === 2 ? ' active' : step > 2 ? ' done' : ''}`}>2. Review</span>
          <span className={`ai-step-pill${step === 3 ? ' active' : ''}`}>3. Saved Confirmation</span>
        </div>

        {step === 1 && (
          <form onSubmit={handleReview} noValidate>
            <div className="ai-form-grid">
              {workflow.fields.map((field) => (
                <div key={field.name} className="ai-field">
                  <label htmlFor={`ai-act-${field.name}`}>{field.label}</label>
                  {field.type === 'select' ? (
                    <select
                      id={`ai-act-${field.name}`}
                      value={values[field.name] || ''}
                      onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.value }))}
                    >
                      <option value="">Select...</option>
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`ai-act-${field.name}`}
                      type={field.type}
                      placeholder={field.placeholder || ''}
                      value={values[field.name] || ''}
                      onChange={(e) => setValues((p) => ({ ...p, [field.name]: e.target.value }))}
                    />
                  )}
                  {errors[field.name] && <span className="ai-field-err">{errors[field.name]}</span>}
                </div>
              ))}

              {(selectedKey === 'income' || selectedKey === 'expense' || selectedKey === 'sale') && Array.isArray(lookups.farms) && lookups.farms.length > 0 && (
                <div className="ai-field">
                  <label htmlFor="ai-act-farm">Farm (Optional)</label>
                  <select
                    id="ai-act-farm"
                    value={values.farm || ''}
                    onChange={(e) => setValues((p) => ({ ...p, farm: e.target.value }))}
                  >
                    <option value="">Default ({lookups.farms[0].name})</option>
                    {lookups.farms.map((f, idx) => (
                      <option key={`${f.id ?? 'farm'}-${f.name}-${idx}`} value={f.name}>{f.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {(selectedKey === 'income' || selectedKey === 'expense') && Array.isArray(lookups.crops) && lookups.crops.length > 0 && (
                <div className="ai-field">
                  <label htmlFor="ai-act-crop">Crop (Optional)</label>
                  <select
                    id="ai-act-crop"
                    value={values.crop || ''}
                    onChange={(e) => setValues((p) => ({ ...p, crop: e.target.value }))}
                  >
                    <option value="">Default ({lookups.crops[0].name})</option>
                    {lookups.crops.map((c, idx) => (
                      <option key={`${c.id ?? 'crop'}-${c.name}-${idx}`} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="submit" className="ai-btn-primary">
                <span>Review Summary</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <div>
            <div className="ai-live-strip" style={{ marginBottom: 14 }}>
              Ready to submit directly to your AGRIMAN backend database. Review the details below before confirming.
            </div>
            {submitError && (
              <div className="ai-error-strip" style={{ marginBottom: 14 }} role="alert">
                <span>{submitError}</span>
              </div>
            )}
            <div className="ai-table-wrap" style={{ marginBottom: 16 }}>
              <table className="ai-table">
                <tbody>
                  {workflow.fields.map((field) => (
                    <tr key={field.name}>
                      <td style={{ width: '40%' }}><strong>{field.label.replace(/\s*\*$/, '')}</strong></td>
                      <td>{values[field.name] || '—'}</td>
                    </tr>
                  ))}
                  {values.farm && (
                    <tr>
                      <td><strong>Farm</strong></td>
                      <td>{values.farm}</td>
                    </tr>
                  )}
                  {values.crop && (
                    <tr>
                      <td><strong>Crop</strong></td>
                      <td>{values.crop}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button type="button" className="ai-btn-secondary" onClick={() => setStep(1)} disabled={submitting}>
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Edit Details</span>
              </button>
              <button type="button" className="ai-btn-primary" onClick={handleExecute} disabled={submitting}>
                <span>{submitting ? 'Saving...' : 'Confirm & Save to AGRIMAN'}</span>
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ textAlign: 'center', padding: '20px 12px' }}>
            <CheckCircle2 size={38} color="#16a34a" style={{ marginBottom: 10 }} aria-hidden="true" />
            <h4 style={{ margin: '0 0 6px', fontSize: 17 }}>
              {submitResult?.title || 'Workflow Completed'}
              {submitResult?.reference ? ` (${submitResult.reference})` : ''}
            </h4>
            <p className="ai-pro-desc" style={{ maxWidth: 480, margin: '0 auto 16px' }}>
              {submitResult?.summary || 'Record successfully saved to AGRIMAN.'}
            </p>
            <button type="button" className="ai-btn-secondary" onClick={() => switchWorkflow(selectedKey)}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>Run Another Action</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

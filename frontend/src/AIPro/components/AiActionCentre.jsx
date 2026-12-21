import React, { useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react'
import { ACTION_WORKFLOWS, validateActionWorkflow } from '../data/aiProDemoData.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function AiActionCentre() {
  const [selectedKey, setSelectedKey] = useState(ACTION_WORKFLOWS[0].key)
  const [step, setStep] = useState(1) // 1: Input, 2: Review, 3: Demo Confirmation
  const [values, setValues] = useState({})
  const [errors, setErrors] = useState({})

  const workflow = ACTION_WORKFLOWS.find((w) => w.key === selectedKey) || ACTION_WORKFLOWS[0]

  const switchWorkflow = (key) => {
    setSelectedKey(key)
    setStep(1)
    setValues({})
    setErrors({})
  }

  const handleReview = (e) => {
    e.preventDefault()
    const nextErrors = validateActionWorkflow(workflow, values)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length === 0) {
      setStep(2)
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
              <PreviewDataBadge label="Demo" />
            </div>
            <span className="ai-pro-desc">{w.desc}</span>
          </button>
        ))}
      </div>

      <div className="ai-card">
        <h3 className="ai-card-title">
          {workflow.label} — Guided Demo Workflow
          <PreviewDataBadge label="Does Not Save" />
        </h3>

        <div className="ai-stepper" aria-label="Workflow steps">
          <span className={`ai-step-pill${step === 1 ? ' active' : step > 1 ? ' done' : ''}`}>1. Input Form</span>
          <span className={`ai-step-pill${step === 2 ? ' active' : step > 2 ? ' done' : ''}`}>2. Review</span>
          <span className={`ai-step-pill${step === 3 ? ' active' : ''}`}>3. Confirmation (Demo)</span>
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
            <div className="ai-demo-strip" style={{ marginBottom: 14 }}>
              Preview Only — confirming below demonstrates the confirmation screen without saving any real record to AGRIMAN.
            </div>
            <div className="ai-table-wrap" style={{ marginBottom: 16 }}>
              <table className="ai-table">
                <tbody>
                  {workflow.fields.map((field) => (
                    <tr key={field.name}>
                      <td style={{ width: '40%' }}><strong>{field.label.replace(/\s*\*$/, '')}</strong></td>
                      <td>{values[field.name] || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button type="button" className="ai-btn-secondary" onClick={() => setStep(1)}>
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Edit Details</span>
              </button>
              <button type="button" className="ai-btn-primary" onClick={() => setStep(3)}>
                <span>Confirm Demo Preview</span>
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ textAlign: 'center', padding: '20px 12px' }}>
            <CheckCircle2 size={38} color="#16a34a" style={{ marginBottom: 10 }} aria-hidden="true" />
            <h4 style={{ margin: '0 0 6px', fontSize: 17 }}>Demo Workflow Completed</h4>
            <p className="ai-pro-desc" style={{ maxWidth: 460, margin: '0 auto 16px' }}>
              <strong>Preview Only — No actual record was saved to AGRIMAN.</strong> When backend AI actions are connected, this step will submit securely after your confirmation.
            </p>
            <button type="button" className="ai-btn-secondary" onClick={() => switchWorkflow(selectedKey)}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>Run Another Demo</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

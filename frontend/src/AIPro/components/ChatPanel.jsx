import React, { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, CheckCircle2, Copy, RefreshCw, Sparkles, ThumbsDown, ThumbsUp, Volume2 } from 'lucide-react'
import { SUGGESTED_PROMPTS } from '../data/aiProConfig.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function ChatPanel({
  conversation,
  language,
  isGenerating,
  executingActionId,
  onSelectPrompt,
  onRegenerate,
  onFeedback,
  onSpeakText,
  onExecutePendingAction,
  onNavigateAction,
}) {
  const [copiedId, setCopiedId] = useState(null)
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [conversation?.messages?.length, isGenerating])

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // ignore clipboard errors
    }
    setCopiedId(id)
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600)
  }

  const messages = conversation?.messages || []
  const prompts = SUGGESTED_PROMPTS[language] || SUGGESTED_PROMPTS.en

  return (
    <div className="ai-chat-scroll">
      {messages.length === 0 ? (
        <div className="ai-empty-chat">
          <span className="ai-empty-icon">
            <Sparkles size={24} aria-hidden="true" />
          </span>
          <h3 style={{ margin: 0, fontSize: 18 }}>AGRIMAN AI Pro Workspace</h3>
          <p className="ai-pro-desc" style={{ maxWidth: 460 }}>
            Ask live questions about crop profitability, farm income &amp; expenses, low stock alerts, sales receivables, or pest management.
          </p>
          <div className="ai-fab-chips" style={{ justifyContent: 'center' }}>
            {prompts.map((prompt) => (
              <button key={prompt} type="button" className="ai-chip" onClick={() => onSelectPrompt(prompt)}>
                {prompt}
              </button>
            ))}
          </div>
        </div>
      ) : (
        messages.map((m, msgIndex) => {
          const isLastAssistant =
            m.role === 'assistant' &&
            msgIndex === messages.map((item) => item.role).lastIndexOf('assistant')

          return (
          <div key={m.id} className={`ai-msg-row ${m.role}`}>
            <div className={`ai-msg-bubble ${m.role}`}>
              {m.imageUrl && (
                <img src={m.imageUrl} alt={m.imageName || 'Attached image'} className="ai-msg-image" />
              )}
              {m.text}
            </div>

            {m.role === 'assistant' && m.pendingAction && (
              <div className="ai-pending-card">
                <div className="ai-pending-summary">{m.pendingAction.summary}</div>
                <div className="ai-pending-buttons">
                  {m.actionSaved ? (
                    <span className="ai-status-pill">
                      <CheckCircle2 size={12} aria-hidden="true" style={{ marginRight: 4 }} />
                      {m.actionSaved.reference ? `Saved (${m.actionSaved.reference})` : 'Saved to AGRIMAN'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="ai-btn-primary"
                      style={{ height: 30, fontSize: 12, padding: '0 12px' }}
                      disabled={executingActionId === m.id}
                      onClick={() => onExecutePendingAction?.(m.id, m.pendingAction)}
                    >
                      {executingActionId === m.id ? 'Saving...' : 'Confirm & Save to AGRIMAN'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {m.role === 'assistant' && Array.isArray(m.highlights) && m.highlights.length > 0 && (
              <div className="ai-highlight-row">
                {m.highlights.map((h) => (
                  <span key={h.label} className={`ai-highlight-pill ${h.tone || 'neutral'}`}>
                    <span>{h.label}:</span>
                    <strong>{h.value}</strong>
                  </span>
                ))}
              </div>
            )}

            {m.role === 'assistant' && Array.isArray(m.actions) && m.actions.length > 0 && (
              <div className="ai-action-chips">
                {m.actions.map((act) => (
                  <button
                    key={`${act.target}-${act.workflowKey || act.subTab}-${act.label}`}
                    type="button"
                    className="ai-action-chip"
                    onClick={() => onNavigateAction?.(act)}
                  >
                    <span>{act.label}</span>
                    <ArrowUpRight size={12} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}

            {m.role === 'assistant' && (
              <div className="ai-msg-actions">
                <PreviewDataBadge
                  label={m.isLiveData === false ? 'Unavailable' : 'Live Data'}
                  variant={m.isLiveData === false ? 'preview' : 'live'}
                />
                <button
                  type="button"
                  className="ai-btn-icon"
                  title="Copy message"
                  aria-label="Copy message"
                  onClick={() => handleCopy(m.id, m.text)}
                >
                  {copiedId === m.id ? <Check size={13} color="#16a34a" aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  className="ai-btn-icon"
                  title="Regenerate response"
                  aria-label="Regenerate response"
                  disabled={isGenerating}
                  onClick={() => onRegenerate(m.id)}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ai-btn-icon"
                  title="Read aloud"
                  aria-label="Read message aloud"
                  onClick={() => onSpeakText(m.text)}
                >
                  <Volume2 size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`ai-btn-icon${m.feedback === 'up' ? ' active' : ''}`}
                  title="Helpful"
                  aria-label="Thumbs up"
                  onClick={() => onFeedback(m.id, m.feedback === 'up' ? null : 'up')}
                >
                  <ThumbsUp size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`ai-btn-icon${m.feedback === 'down' ? ' active' : ''}`}
                  title="Not helpful"
                  aria-label="Thumbs down"
                  onClick={() => onFeedback(m.id, m.feedback === 'down' ? null : 'down')}
                >
                  <ThumbsDown size={13} aria-hidden="true" />
                </button>
              </div>
            )}

            {isLastAssistant && !isGenerating && Array.isArray(m.suggestedFollowUps) && m.suggestedFollowUps.length > 0 && (
              <div className="ai-followup-row">
                {m.suggestedFollowUps.map((followUp) => (
                  <button
                    key={followUp}
                    type="button"
                    className="ai-chip"
                    onClick={() => onSelectPrompt(followUp)}
                  >
                    {followUp}
                  </button>
                ))}
              </div>
            )}
          </div>
          )
        })
      )}

      {isGenerating && (
        <div className="ai-msg-row assistant">
          <div className="ai-msg-bubble assistant">
            <div className="ai-typing-dots" aria-label="Generating live response">
              <span /><span /><span />
            </div>
          </div>
        </div>
      )}
      <div ref={endRef} />
    </div>
  )
}

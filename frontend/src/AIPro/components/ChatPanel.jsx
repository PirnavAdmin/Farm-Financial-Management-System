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

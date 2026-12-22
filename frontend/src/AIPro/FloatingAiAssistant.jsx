import React, { useEffect, useRef, useState } from 'react'
import { Maximize2, Send, Sparkles, X } from 'lucide-react'
import { SUGGESTED_PROMPTS } from './data/aiProDemoData.js'
import { aiProService } from './services/aiProService.js'
import PreviewDataBadge from './components/PreviewDataBadge.jsx'
import './aiPro.css'

export default function FloatingAiAssistant({ onOpenWorkspace }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [messages, setMessages] = useState([
    {
      id: 'fab-welcome',
      role: 'assistant',
      text: 'Hello! I am AGRIMAN AI Pro connected to your live farm data. Ask about crops, profitability, income, expenses, low stock, or sales — or open the full workspace.',
      isLiveData: true,
      highlights: [],
    },
  ])
  const abortRef = useRef(null)
  const endRef = useRef(null)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && open) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typing, open])

  useEffect(() => () => {
    if (abortRef.current) abortRef.current.abort()
  }, [])

  const sendPrompt = async (text) => {
    const clean = text.trim()
    if (!clean || typing) return

    const historySnapshot = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }))
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }])
    setInput('')
    setTyping(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await aiProService.sendChatMessage({
        message: clean,
        language: /[\u0C00-\u0C7F]/.test(clean) ? 'te' : 'en',
        conversationId: 'floating-drawer',
        history: historySnapshot,
        signal: controller.signal,
      })

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          isLiveData: res.isLiveData !== false,
          highlights: Array.isArray(res.highlights) ? res.highlights : [],
        },
      ])
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: err?.message || 'Unable to reach AGRIMAN backend right now. Please try again.',
            isLiveData: false,
            highlights: [],
          },
        ])
      }
    } finally {
      abortRef.current = null
      setTyping(false)
    }
  }

  return (
    <div className="ai-fab-root">
      {open && (
        <section className="ai-fab-drawer" role="dialog" aria-label="AGRIMAN AI Pro Assistant">
          <div className="ai-fab-header">
            <div className="ai-fab-header-left">
              <Sparkles size={18} aria-hidden="true" />
              <div>
                <div className="ai-fab-title">AGRIMAN AI Pro</div>
                <div className="ai-fab-sub">Live Farm Intelligence • Connected</div>
              </div>
            </div>
            <div className="ai-fab-header-actions">
              <button
                type="button"
                className="ai-fab-header-btn"
                title="Open full AI workspace"
                aria-label="Open full AI workspace"
                onClick={() => {
                  setOpen(false)
                  onOpenWorkspace?.()
                }}
              >
                <Maximize2 size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ai-fab-header-btn"
                title="Close assistant"
                aria-label="Close assistant"
                onClick={() => setOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="ai-fab-messages">
            {messages.map((m) => (
              <div key={m.id} className={`ai-msg-row ${m.role}`} style={{ maxWidth: '92%' }}>
                <div className={`ai-msg-bubble ${m.role}`}>{m.text}</div>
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
                {m.role === 'assistant' && (
                  <PreviewDataBadge
                    label={m.isLiveData ? 'Live Data' : 'Offline Fallback'}
                    variant={m.isLiveData ? 'live' : 'preview'}
                  />
                )}
              </div>
            ))}
            {typing && (
              <div className="ai-msg-row assistant">
                <div className="ai-msg-bubble assistant">
                  <div className="ai-typing-dots"><span /><span /><span /></div>
                </div>
              </div>
            )}
            {messages.length === 1 && (
              <div className="ai-fab-chips">
                {SUGGESTED_PROMPTS.en.slice(0, 3).map((prompt) => (
                  <button key={prompt} type="button" className="ai-chip" onClick={() => sendPrompt(prompt)}>
                    {prompt}
                  </button>
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="ai-fab-footer"
            onSubmit={(e) => {
              e.preventDefault()
              sendPrompt(input)
            }}
          >
            <input
              type="text"
              className="ai-fab-input"
              placeholder="Ask about crops, profit, stock, sales..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button type="submit" className="ai-btn-primary" style={{ height: 36, padding: '0 12px' }} disabled={!input.trim() || typing} aria-label="Send message">
              <Send size={14} aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="ai-fab-btn"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Open AGRIMAN AI Pro Assistant"
        title="AGRIMAN AI Pro"
      >
        <Sparkles size={18} aria-hidden="true" />
        <span>AI Pro</span>
      </button>
    </div>
  )
}

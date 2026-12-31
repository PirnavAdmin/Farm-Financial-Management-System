import React, { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, CheckCircle2, Maximize2, Mic, MicOff, RotateCcw, Send, Sparkles, X } from 'lucide-react'
import { SUGGESTED_PROMPTS } from './data/aiProConfig.js'
import { aiProService } from './services/aiProService.js'
import PreviewDataBadge from './components/PreviewDataBadge.jsx'
import './aiPro.css'

const FAB_STORAGE_KEY = 'agriman_aipro_fab_chat_v2'
const NAV_INTENT_KEY = 'agriman_aipro_nav_intent'
const PREV_ROUTE_KEY = 'agriman_aipro_prev_route'
const REOPEN_DRAWER_KEY = 'agriman_aipro_reopen_drawer'

function getInitialWelcome(language = 'en') {
  return [
    {
      id: 'fab-welcome',
      role: 'assistant',
      text: language === 'te'
        ? 'నమస్తే! నేను AGRIMAN AI Pro Chatbot. పంటలు, లాభాలు, రైతులు, ఆదాయం/ఖర్చులు, స్టాక్ లేదా అమ్మకాల గురించి ఏదైనా అడగండి — లేదా "add expense Fertilizer 4500" అని టైప్ చేయండి!'
        : 'Hello! I am your AGRIMAN AI Pro Chatbot connected to your live farm data. Ask about crops, farmers, income, expenses, loans, low stock, or sales — or type "add expense Fertilizer 4500" directly here!',
      isLiveData: true,
      highlights: [],
      actions: [],
      suggestedFollowUps: SUGGESTED_PROMPTS[language] || SUGGESTED_PROMPTS.en,
    },
  ]
}

function loadFabMessages() {
  try {
    const raw = localStorage.getItem(FAB_STORAGE_KEY) || sessionStorage.getItem(FAB_STORAGE_KEY)
    if (!raw) return getInitialWelcome('en')
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((m) => !String(m?.text || '').includes('Demo Response'))
    }
  } catch {
    // ignore storage errors
  }
  return getInitialWelcome('en')
}

export default function FloatingAiAssistant({ onOpenWorkspace }) {
  const [open, setOpen] = useState(() => {
    try {
      if (sessionStorage.getItem(REOPEN_DRAWER_KEY) === '1') {
        sessionStorage.removeItem(REOPEN_DRAWER_KEY)
        return true
      }
    } catch {
      // ignore storage errors
    }
    return false
  })
  const [input, setInput] = useState('')
  const [language, setLanguage] = useState('en')
  const [typing, setTyping] = useState(false)
  const [listening, setListening] = useState(false)
  const [executingId, setExecutingId] = useState(null)
  const [messages, setMessages] = useState(loadFabMessages)
  const abortRef = useRef(null)
  const recRef = useRef(null)
  const endRef = useRef(null)

  useEffect(() => {
    try {
      localStorage.setItem(FAB_STORAGE_KEY, JSON.stringify(messages.slice(-30)))
    } catch {
      // ignore storage errors
    }
  }, [messages])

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
    if (recRef.current) {
      try {
        recRef.current.stop()
      } catch {
        // ignore
      }
    }
  }, [])

  const sendPrompt = async (text) => {
    const clean = text.trim()
    if (!clean || typing) return

    const activeLang = /[\u0C00-\u0C7F]/.test(clean) ? 'te' : language
    const historySnapshot = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }))
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }])
    setInput('')
    setTyping(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await aiProService.sendChatMessage({
        message: clean,
        language: activeLang,
        conversationId: 'floating-drawer',
        persistHistory: false,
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
          actions: Array.isArray(res.actions) ? res.actions : [],
          pendingAction: res.pendingAction || null,
          suggestedFollowUps: Array.isArray(res.suggestedFollowUps) ? res.suggestedFollowUps : [],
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
            actions: [],
            suggestedFollowUps: ['Give me a live farm overview'],
          },
        ])
      }
    } finally {
      abortRef.current = null
      setTyping(false)
    }
  }

  const handleExecutePendingAction = async (msgId, pendingAction) => {
    if (!pendingAction || executingId) return
    setExecutingId(msgId)
    try {
      const lookups = await aiProService.getActionLookups()
      const saved = await aiProService.executeActionWorkflow(pendingAction.workflowKey, pendingAction.values, lookups)
      setMessages((prev) => [
        ...prev.map((m) => (m.id === msgId ? { ...m, actionSaved: saved } : m)),
        {
          id: `a-saved-${Date.now()}`,
          role: 'assistant',
          text: `${saved.title} (${saved.reference}): ${saved.summary}`,
          isLiveData: true,
          highlights: [],
          actions: [],
          suggestedFollowUps: ['Give me a live farm overview', 'Summarize farm income vs expenses'],
        },
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          role: 'assistant',
          text: err?.message || 'Could not save this action directly. You can complete it in Action Centre.',
          isLiveData: false,
          highlights: [],
          actions: [{ type: 'navigate', target: 'actions', workflowKey: pendingAction.workflowKey, label: 'Open Full Form' }],
        },
      ])
    } finally {
      setExecutingId(null)
    }
  }

  const handleNavigateAction = (action) => {
    try {
      sessionStorage.setItem(NAV_INTENT_KEY, JSON.stringify(action))
      if (window.location.pathname && window.location.pathname !== '/ai-pro') {
        sessionStorage.setItem(PREV_ROUTE_KEY, window.location.pathname)
      }
    } catch {
      // ignore storage errors
    }
    setOpen(false)
    onOpenWorkspace?.()
  }

  const toggleLanguage = () => {
    setLanguage((prev) => (prev === 'en' ? 'te' : 'en'))
  }

  const toggleMic = () => {
    if (listening && recRef.current) {
      try {
        recRef.current.stop()
      } catch {
        // ignore
      }
      setListening(false)
      return
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRec) return
    try {
      const rec = new SpeechRec()
      rec.lang = language === 'te' ? 'te-IN' : 'en-IN'
      rec.interimResults = false
      rec.maxAlternatives = 1
      rec.onstart = () => setListening(true)
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || ''
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript))
        }
      }
      rec.onerror = () => setListening(false)
      rec.onend = () => {
        recRef.current = null
        setListening(false)
      }
      recRef.current = rec
      rec.start()
    } catch {
      setListening(false)
    }
  }

  const lastAssistantIndex = messages.map((m) => m.role).lastIndexOf('assistant')

  return (
    <div className="ai-fab-root">
      {open && (
        <section className="ai-fab-drawer" role="dialog" aria-label="AGRIMAN AI Pro Assistant">
          <div className="ai-fab-header">
            <div className="ai-fab-header-left">
              <Sparkles size={18} aria-hidden="true" />
              <div>
                <div className="ai-fab-title">AGRIMAN AI Pro</div>
                <div className="ai-fab-sub">Live Farm Chatbot • Connected</div>
              </div>
            </div>
            <div className="ai-fab-header-actions">
              <button
                type="button"
                className="ai-fab-lang-btn"
                title="Switch chatbot language (English / Telugu)"
                onClick={toggleLanguage}
              >
                {language === 'te' ? 'EN' : 'తె'}
              </button>
              <button
                type="button"
                className="ai-fab-header-btn"
                title="Clear chat"
                aria-label="Clear chat"
                onClick={() => setMessages(getInitialWelcome(language))}
              >
                <RotateCcw size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ai-fab-header-btn"
                title="Open full AI workspace"
                aria-label="Open full AI workspace"
                onClick={() => {
                  try {
                    if (window.location.pathname && window.location.pathname !== '/ai-pro') {
                      sessionStorage.setItem(PREV_ROUTE_KEY, window.location.pathname)
                    }
                  } catch {
                    // ignore storage errors
                  }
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
            {messages.map((m, idx) => {
              const isLastAssistant = m.role === 'assistant' && idx === lastAssistantIndex
              return (
              <div key={m.id} className={`ai-msg-row ${m.role}`} style={{ maxWidth: '94%' }}>
                <div className={`ai-msg-bubble ${m.role}`}>{m.text}</div>

                {m.role === 'assistant' && m.pendingAction && (
                  <div className="ai-pending-card">
                    <div className="ai-pending-summary">{m.pendingAction.summary}</div>
                    <div className="ai-pending-buttons">
                      {m.actionSaved ? (
                        <span className="ai-status-pill">
                          <CheckCircle2 size={12} aria-hidden="true" style={{ marginRight: 4 }} />
                          {m.actionSaved.reference ? `Saved (${m.actionSaved.reference})` : 'Saved'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="ai-btn-primary"
                          style={{ height: 28, fontSize: 11.5, padding: '0 10px' }}
                          disabled={executingId === m.id}
                          onClick={() => handleExecutePendingAction(m.id, m.pendingAction)}
                        >
                          {executingId === m.id ? 'Saving...' : 'Confirm & Save to AGRIMAN'}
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
                        onClick={() => handleNavigateAction(act)}
                      >
                        <span>{act.label}</span>
                        <ArrowUpRight size={11} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}

                {m.role === 'assistant' && (
                  <PreviewDataBadge
                    label={m.isLiveData ? 'Live Data' : 'Unavailable'}
                    variant={m.isLiveData ? 'live' : 'preview'}
                  />
                )}

                {isLastAssistant && !typing && Array.isArray(m.suggestedFollowUps) && m.suggestedFollowUps.length > 0 && (
                  <div className="ai-fab-chips">
                    {m.suggestedFollowUps.slice(0, 3).map((prompt) => (
                      <button key={prompt} type="button" className="ai-chip" onClick={() => sendPrompt(prompt)}>
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              )
            })}
            {typing && (
              <div className="ai-msg-row assistant">
                <div className="ai-msg-bubble assistant">
                  <div className="ai-typing-dots"><span /><span /><span /></div>
                </div>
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
            {(typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)) && (
              <button
                type="button"
                className={`ai-btn-icon${listening ? ' active' : ''}`}
                style={{ width: 32, height: 32 }}
                title={listening ? 'Stop voice input' : 'Speak prompt'}
                aria-label="Voice input"
                onClick={toggleMic}
              >
                {listening ? <MicOff size={14} aria-hidden="true" /> : <Mic size={14} aria-hidden="true" />}
              </button>
            )}
            <input
              type="text"
              className="ai-fab-input"
              placeholder={language === 'te' ? 'పంటలు, రైతులు, లాభం, స్టాక్ అడగండి...' : 'Ask or type "add expense Fertilizer 4500"...'}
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

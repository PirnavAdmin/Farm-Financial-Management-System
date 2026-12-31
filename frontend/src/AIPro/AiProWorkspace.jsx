import React, { useEffect, useRef, useState } from 'react'
import { BarChart3, MessageSquare, Minimize2, RotateCcw, Sparkles, Wand2, X } from 'lucide-react'
import { aiProService } from './services/aiProService.js'
import PreviewDataBadge from './components/PreviewDataBadge.jsx'
import ConversationSidebar from './components/ConversationSidebar.jsx'
import ChatPanel from './components/ChatPanel.jsx'
import ComposerBar from './components/ComposerBar.jsx'
import IntelligenceDashboard from './components/IntelligenceDashboard.jsx'
import AiActionCentre from './components/AiActionCentre.jsx'
import './aiPro.css'

const STORAGE_KEY = 'agriman_aipro_conversations_v2'
const NAV_INTENT_KEY = 'agriman_aipro_nav_intent'
const PREV_ROUTE_KEY = 'agriman_aipro_prev_route'
const REOPEN_DRAWER_KEY = 'agriman_aipro_reopen_drawer'

function readInitialNavIntent() {
  try {
    const raw = sessionStorage.getItem(NAV_INTENT_KEY)
    if (!raw) return null
    sessionStorage.removeItem(NAV_INTENT_KEY)
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function getDefaultConversations() {
  return [
    {
      id: 'conv-live-1',
      title: 'Live Farm Assistant',
      updatedAt: 'Today',
      messages: [
        {
          id: 'm-welcome',
          role: 'assistant',
          text: 'Welcome to AGRIMAN AI Pro! Ask me anything about your live crops, Cotton/Paddy profitability & ROI, farm income vs expenses, low stock alerts, or pending receivables.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isLiveData: true,
          highlights: [],
          feedback: null,
        },
      ],
    },
  ]
}

function loadSavedConversations() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return getDefaultConversations()
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      const cleaned = parsed.map((conv) => ({
        ...conv,
        messages: Array.isArray(conv.messages)
          ? conv.messages
              .filter((m) => !String(m?.text || '').includes('Demo Response'))
              .map((m) => ({
                ...m,
                imageUrl: typeof m?.imageUrl === 'string' && m.imageUrl.startsWith('data:') ? m.imageUrl : null,
              }))
          : [],
      }))
      return cleaned.some((c) => c.messages.length > 0) ? cleaned : getDefaultConversations()
    }
  } catch {
    // ignore storage read errors
  }
  return getDefaultConversations()
}

export default function AiProWorkspace() {
  const [initialIntent] = useState(readInitialNavIntent)
  const [section, setSection] = useState(() => initialIntent?.target || 'chat') // 'chat' | 'intelligence' | 'actions'
  const [intelligenceSubTab, setIntelligenceSubTab] = useState(() => initialIntent?.subTab || 'agri')
  const [actionWorkflowKey, setActionWorkflowKey] = useState(() => initialIntent?.workflowKey || 'income')
  const [executingActionId, setExecutingActionId] = useState(null)
  const [conversations, setConversations] = useState(loadSavedConversations)
  const [activeId, setActiveId] = useState(() => {
    try {
      const savedActive = localStorage.getItem('agriman_aipro_active_conv_v2')
      const list = loadSavedConversations()
      if (savedActive && list.some((c) => c.id === savedActive)) return savedActive
      return list[0]?.id || null
    } catch {
      return loadSavedConversations()[0]?.id || null
    }
  })
  const [input, setInput] = useState('')
  const [language, setLanguage] = useState('en')
  const [isGenerating, setIsGenerating] = useState(false)
  const [attachment, setAttachment] = useState(null)
  const [showVoiceBar, setShowVoiceBar] = useState(false)
  const [micState, setMicState] = useState('idle')
  const [ttsSpeaking, setTtsSpeaking] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)

  const abortRef = useRef(null)
  const recognitionRef = useRef(null)
  const variantRef = useRef(0)

  const activeConv = conversations.find((c) => c.id === activeId) || conversations[0] || null

  useEffect(() => {
    let active = true
    aiProService.getConversations(20)
      .then((serverConvs) => {
        if (!active || !Array.isArray(serverConvs) || serverConvs.length === 0) return
        setConversations((prevLocal) => {
          const localById = new Map(prevLocal.map((c) => [c.id, c]))
          const mergedServer = serverConvs.map((sc) => {
            const localMatch = localById.get(sc.id)
            if (!localMatch) return sc
            const localMsgs = localMatch.messages || []
            const serverMsgs = sc.messages || []
            // Preserve local messages if local has more or has saved data-URL images
            const mergedMsgs = serverMsgs.length >= localMsgs.length
              ? serverMsgs.map((sm, idx) => ({
                  ...sm,
                  imageUrl: sm.imageUrl || localMsgs[idx]?.imageUrl || null,
                }))
              : localMsgs
            return { ...sc, messages: mergedMsgs }
          })
          const serverIds = new Set(serverConvs.map((c) => c.id))
          const localOnly = prevLocal.filter(
            (c) => !serverIds.has(c.id) && Array.isArray(c.messages) && c.messages.length > 0
          )
          const combined = [...localOnly, ...mergedServer]
          setActiveId((curr) => (combined.some((c) => c.id === curr) ? curr : combined[0]?.id || null))
          return combined
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    try {
      if (activeId) localStorage.setItem('agriman_aipro_active_conv_v2', activeId)
      else localStorage.removeItem('agriman_aipro_active_conv_v2')
    } catch {
      // ignore storage errors
    }
  }, [activeId])

  useEffect(() => {
    const serialize = (convs, keepImages = true) =>
      convs.slice(0, 20).map((conv) => ({
        ...conv,
        messages: (conv.messages || []).slice(-40).map((msg) => {
          const { imageUrl, ...rest } = msg
          const persistableImage =
            keepImages && typeof imageUrl === 'string' && imageUrl.startsWith('data:')
              ? imageUrl
              : null
          return persistableImage ? { ...rest, imageUrl: persistableImage } : rest
        }),
      }))
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize(conversations, true)))
    } catch {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize(conversations, false)))
      } catch {
        // ignore storage quota errors
      }
    }
  }, [conversations])

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort()
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop()
        } catch {
          // ignore
        }
      }
      if (window.speechSynthesis) window.speechSynthesis.cancel()
      if (attachment?.previewUrl) URL.revokeObjectURL(attachment.previewUrl)
    }
  }, [attachment?.previewUrl])

  const ensureConversation = () => {
    if (activeConv) return activeConv.id
    const newId = `conv-${Date.now()}`
    const newConv = { id: newId, title: 'New Conversation', updatedAt: 'Just now', messages: [] }
    setConversations((prev) => [newConv, ...prev])
    setActiveId(newId)
    return newId
  }

  const handleNewChat = () => {
    if (abortRef.current) abortRef.current.abort()
    setIsGenerating(false)
    const newId = `conv-${Date.now()}`
    setConversations((prev) => [
      { id: newId, title: 'New Conversation', updatedAt: 'Just now', messages: [] },
      ...prev,
    ])
    setActiveId(newId)
    setInput('')
  }

  const handleDeleteConv = (id) => {
    aiProService.deleteConversation(id).catch(() => {})
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id)
      if (activeId === id) {
        setActiveId(next[0]?.id || null)
      }
      return next
    })
  }

  const handleClearAll = () => {
    if (abortRef.current) abortRef.current.abort()
    setIsGenerating(false)
    aiProService.clearConversations().catch(() => {})
    setConversations([])
    setActiveId(null)
  }

  const fileToCompressedDataUrl = (file) =>
    new Promise((resolve) => {
      if (!file) {
        resolve(null)
        return
      }
      const reader = new FileReader()
      reader.onload = () => {
        const rawUrl = typeof reader.result === 'string' ? reader.result : null
        if (!rawUrl) {
          resolve(null)
          return
        }
        const img = new Image()
        img.onload = () => {
          try {
            const maxDim = 720
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1))
            const w = Math.max(1, Math.round((img.width || 1) * scale))
            const h = Math.max(1, Math.round((img.height || 1) * scale))
            const canvas = document.createElement('canvas')
            canvas.width = w
            canvas.height = h
            const ctx = canvas.getContext('2d')
            if (!ctx) {
              resolve(rawUrl)
              return
            }
            ctx.drawImage(img, 0, 0, w, h)
            resolve(canvas.toDataURL('image/jpeg', 0.78))
          } catch {
            resolve(rawUrl)
          }
        }
        img.onerror = () => resolve(rawUrl)
        img.src = rawUrl
      }
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(file)
    })

  const sendMessage = async (overrideText) => {
    const rawText = typeof overrideText === 'string' ? overrideText : input
    const cleanText = rawText.trim()
    if ((!cleanText && !attachment) || isGenerating) return

    const targetId = ensureConversation()
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const currentAttachment = attachment
    let resolvedDataUrl = currentAttachment?.data || currentAttachment?.dataUrl || null
    if (!resolvedDataUrl && currentAttachment?.readPromise) {
      try {
        resolvedDataUrl = await currentAttachment.readPromise
      } catch {
        resolvedDataUrl = null
      }
    }

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: cleanText || `[Attached: ${currentAttachment?.name}]`,
      timestamp: timeStr,
      imageUrl: resolvedDataUrl || currentAttachment?.previewUrl || null,
      imageName: currentAttachment?.name || null,
    }

    const existingConv = conversations.find((c) => c.id === targetId)
    const historySnapshot = (existingConv?.messages || []).slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }))

    setConversations((prev) =>
      prev.map((c) =>
        c.id === targetId
          ? {
              ...c,
              title: (c.messages.length === 0 || c.title === 'Live Farm Assistant') && cleanText
                ? cleanText.slice(0, 34)
                : c.title,
              updatedAt: 'Just now',
              messages: [...c.messages, userMsg],
            }
          : c
      )
    )

    setInput('')
    setAttachment(null)
    setIsGenerating(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      let attachmentData = currentAttachment?.data || null
      let attachmentMimeType = currentAttachment?.mimeType || null
      if (!attachmentData && currentAttachment?.readPromise) {
        try {
          attachmentData = await currentAttachment.readPromise
        } catch {
          attachmentData = null
        }
      }

      const res = await aiProService.sendChatMessage({
        message: cleanText || `Analyze attached image ${currentAttachment?.name || ''}`,
        language,
        conversationId: targetId,
        attachmentName: currentAttachment?.name || null,
        attachmentData,
        attachmentMimeType,
        variantIndex: 0,
        history: historySnapshot,
        signal: controller.signal,
      })

      const resolvedConvId = res.conversationId || targetId
      if (resolvedConvId !== targetId) {
        setActiveId(resolvedConvId)
      }

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? {
                ...c,
                id: resolvedConvId,
                messages: [
                  ...c.messages,
                  {
                    id: `a-${Date.now()}`,
                    serverMessageId: res.messageId ?? null,
                    role: 'assistant',
                    text: res.reply,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    isLiveData: res.isLiveData !== false,
                    highlights: Array.isArray(res.highlights) ? res.highlights : [],
                    actions: Array.isArray(res.actions) ? res.actions : [],
                    pendingAction: res.pendingAction || null,
                    suggestedFollowUps: Array.isArray(res.suggestedFollowUps) ? res.suggestedFollowUps : [],
                    feedback: null,
                  },
                ],
              }
            : c
        )
      )
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  messages: [
                    ...c.messages,
                    {
                      id: `a-${Date.now()}`,
                      role: 'assistant',
                      text: err?.message || 'Unable to generate response right now.',
                      timestamp: timeStr,
                      isLiveData: false,
                      highlights: [],
                      feedback: null,
                    },
                  ],
                }
              : c
          )
        )
      }
    } finally {
      abortRef.current = null
      setIsGenerating(false)
    }
  }

  const handleStopGenerating = () => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
    setIsGenerating(false)
  }

  const handleRegenerate = async (msgId) => {
    if (!activeConv || isGenerating) return
    const msgIdx = activeConv.messages.findIndex((m) => m.id === msgId)
    const prevUser = activeConv.messages.slice(0, msgIdx).reverse().find((m) => m.role === 'user')
    const prompt = prevUser?.text || 'Give me a farm summary'
    variantRef.current += 1
    setIsGenerating(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await aiProService.sendChatMessage({
        message: prompt,
        language,
        conversationId: activeConv.id,
        variantIndex: variantRef.current,
        signal: controller.signal,
      })

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === msgId
                    ? {
                        ...m,
                        serverMessageId: res.messageId ?? m.serverMessageId ?? null,
                        text: res.reply,
                        isLiveData: res.isLiveData !== false,
                        highlights: Array.isArray(res.highlights) ? res.highlights : [],
                        actions: Array.isArray(res.actions) ? res.actions : [],
                        pendingAction: res.pendingAction || null,
                        suggestedFollowUps: Array.isArray(res.suggestedFollowUps) ? res.suggestedFollowUps : [],
                      }
                    : m
                ),
              }
            : c
        )
      )
    } catch {
      // ignore abort/error
    } finally {
      abortRef.current = null
      setIsGenerating(false)
    }
  }

  const handleFeedback = (msgId, value) => {
    if (!activeConv) return
    const targetMsg = (activeConv.messages || []).find((m) => m.id === msgId)
    if (targetMsg?.serverMessageId) {
      aiProService.submitMessageFeedback(targetMsg.serverMessageId, value).catch(() => {})
    }
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConv.id
          ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, feedback: value } : m)) }
          : c
      )
    )
  }

  const handleExecutePendingAction = async (msgId, pendingAction) => {
    if (!activeConv || !pendingAction || executingActionId) return
    setExecutingActionId(msgId)
    try {
      const lookups = await aiProService.getActionLookups()
      const saved = await aiProService.executeActionWorkflow(pendingAction.workflowKey, pendingAction.values, lookups)
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? {
                ...c,
                messages: [
                  ...c.messages.map((m) => (m.id === msgId ? { ...m, actionSaved: saved } : m)),
                  {
                    id: `a-saved-${Date.now()}`,
                    role: 'assistant',
                    text: `${saved.title} (${saved.reference}): ${saved.summary}`,
                    timestamp: timeStr,
                    isLiveData: true,
                    highlights: [],
                    actions: [],
                    suggestedFollowUps: ['Give me a live farm overview', 'Summarize farm income vs expenses'],
                    feedback: null,
                  },
                ],
              }
            : c
        )
      )
    } catch (err) {
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    id: `a-err-${Date.now()}`,
                    role: 'assistant',
                    text: err?.message || 'Could not save directly. Use the Action Centre form button below.',
                    timestamp: timeStr,
                    isLiveData: false,
                    highlights: [],
                    actions: [{ type: 'navigate', target: 'actions', workflowKey: pendingAction.workflowKey, label: 'Open Full Form' }],
                    feedback: null,
                  },
                ],
              }
            : c
        )
      )
    } finally {
      setExecutingActionId(null)
    }
  }

  const handleNavigateAction = (action) => {
    if (!action) return
    if (action.target === 'intelligence') {
      if (action.subTab) setIntelligenceSubTab(action.subTab)
      setSection('intelligence')
    } else if (action.target === 'actions') {
      if (action.workflowKey) setActionWorkflowKey(action.workflowKey)
      setSection('actions')
    }
  }

  const handleAttachImage = (file) => {
    if (!file) return
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    const rawMime = String(file.type || '').toLowerCase()
    const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime
    if (normalizedMime && !allowedTypes.includes(normalizedMime)) {
      const targetId = ensureConversation()
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    id: `a-img-err-${Date.now()}`,
                    role: 'assistant',
                    text: `Unsupported image type (${normalizedMime}). Please upload a JPEG, JPG, PNG, or WebP photo.`,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    isLiveData: false,
                    highlights: [],
                    feedback: null,
                  },
                ],
              }
            : c
        )
      )
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      const targetId = ensureConversation()
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    id: `a-img-err-${Date.now()}`,
                    role: 'assistant',
                    text: 'Image exceeds the 10 MB limit. Please upload a smaller crop or pest photo.',
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    isLiveData: false,
                    highlights: [],
                    feedback: null,
                  },
                ],
              }
            : c
        )
      )
      return
    }

    if (attachment?.previewUrl) URL.revokeObjectURL(attachment.previewUrl)
    const previewUrl = URL.createObjectURL(file)
    const readPromise = fileToCompressedDataUrl(file)

    const nextAttachment = {
      name: file.name,
      mimeType: 'image/jpeg',
      data: null,
      dataUrl: null,
      previewUrl,
      readPromise,
    }
    setAttachment(nextAttachment)
    readPromise.then((compressed) => {
      if (!compressed) return
      setAttachment((prev) =>
        prev && prev.previewUrl === previewUrl
          ? { ...prev, data: compressed, dataUrl: compressed }
          : prev
      )
    })

    readPromise
      .then((dataUrl) => {
        setAttachment((curr) =>
          curr && curr.previewUrl === previewUrl
            ? { ...curr, data: dataUrl, readPromise: null }
            : curr
        )
      })
      .catch(() => {
        setAttachment((curr) =>
          curr && curr.previewUrl === previewUrl
            ? { ...curr, readPromise: null }
            : curr
        )
      })
  }

  const handleToggleMic = async () => {
    if (micState === 'listening') {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop()
        } catch {
          // ignore
        }
        recognitionRef.current = null
      }
      setMicState('idle')
      return
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRec) {
      setMicState('unavailable')
      return
    }

    setMicState('requesting')
    try {
      const rec = new SpeechRec()
      rec.lang = language === 'te' ? 'te-IN' : 'en-IN'
      rec.interimResults = false
      rec.maxAlternatives = 1

      rec.onstart = () => setMicState('listening')
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || ''
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript))
        }
      }
      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicState('denied')
        } else {
          setMicState('idle')
        }
      }
      rec.onend = () => {
        recognitionRef.current = null
        setMicState((curr) => (curr === 'denied' ? 'denied' : 'idle'))
      }

      recognitionRef.current = rec
      rec.start()
    } catch {
      setMicState('unavailable')
    }
  }

  const handleSpeak = (text) => {
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = language === 'te' ? 'te-IN' : 'en-IN'
    utter.onstart = () => setTtsSpeaking(true)
    utter.onend = () => setTtsSpeaking(false)
    utter.onerror = () => setTtsSpeaking(false)
    window.speechSynthesis.speak(utter)
  }

  const handleToggleTts = () => {
    if (ttsSpeaking && window.speechSynthesis) {
      window.speechSynthesis.cancel()
      setTtsSpeaking(false)
      return
    }
    const lastReply = [...(activeConv?.messages || [])].reverse().find((m) => m.role === 'assistant')
    if (lastReply) handleSpeak(lastReply.text)
  }

  const lastAssistantReply = [...(activeConv?.messages || [])].reverse().find((m) => m.role === 'assistant')

  const navigateBack = (reopenDrawer = false) => {
    let targetPath = '/dashboard'
    try {
      const saved = sessionStorage.getItem(PREV_ROUTE_KEY)
      if (saved && saved.startsWith('/') && saved !== '/ai-pro') {
        targetPath = saved
      }
      if (reopenDrawer) {
        sessionStorage.setItem(REOPEN_DRAWER_KEY, '1')
      } else {
        sessionStorage.removeItem(REOPEN_DRAWER_KEY)
      }
    } catch {
      // ignore storage errors
    }
    window.history.pushState(null, '', targetPath)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  const handleRefreshWorkspace = async () => {
    if (refreshing) return
    setRefreshing(true)
    setRefreshKey((k) => k + 1)
    try {
      if (section === 'chat') {
        const serverConvs = await aiProService.getConversations(20)
        if (Array.isArray(serverConvs) && serverConvs.length > 0) {
          setConversations(serverConvs)
          if (!serverConvs.some((c) => c.id === activeId)) {
            setActiveId(serverConvs[0].id)
          }
        }
      }
    } catch {
      // keep existing local state if refresh fails
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="ai-pro-root">
      <div className="ai-pro-topbar">
        <div className="ai-pro-title-wrap">
          <h1 className="ai-pro-title">
            <Sparkles size={20} color="#166534" aria-hidden="true" />
            <span>AGRIMAN AI Pro</span>
            <PreviewDataBadge label="Live Backend Connected" variant="live" />
          </h1>
          <p className="ai-pro-desc">
            Live farm intelligence assistant, real-time financial &amp; crop analytics, and direct workflow actions synced with AGRIMAN.
          </p>
        </div>

        <div className="ai-pro-topbar-right">
          <nav className="ai-pro-nav-tabs" aria-label="AI Pro sections">
            <button type="button" className={`ai-pro-nav-tab${section === 'chat' ? ' active' : ''}`} onClick={() => setSection('chat')}>
              <MessageSquare size={15} aria-hidden="true" />
              <span>Chat</span>
            </button>
            <button type="button" className={`ai-pro-nav-tab${section === 'intelligence' ? ' active' : ''}`} onClick={() => setSection('intelligence')}>
              <BarChart3 size={15} aria-hidden="true" />
              <span>Intelligence</span>
            </button>
            <button type="button" className={`ai-pro-nav-tab${section === 'actions' ? ' active' : ''}`} onClick={() => setSection('actions')}>
              <Wand2 size={15} aria-hidden="true" />
              <span>Action Centre</span>
            </button>
          </nav>

          <div className="ai-pro-window-controls" role="group" aria-label="AI Pro window controls">
            <button
              type="button"
              className="ai-pro-win-btn ai-pro-win-lang"
              title="Switch language (English / Telugu)"
              aria-label="Switch language"
              onClick={() => setLanguage((prev) => (prev === 'en' ? 'te' : 'en'))}
            >
              {language === 'te' ? 'EN' : 'తె'}
            </button>
            <button
              type="button"
              className="ai-pro-win-btn"
              title="Refresh AI Pro"
              aria-label="Refresh AI Pro"
              onClick={handleRefreshWorkspace}
              disabled={refreshing}
            >
              <RotateCcw size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ai-pro-win-btn"
              title="Minimise to floating assistant"
              aria-label="Minimise AI Pro"
              onClick={() => navigateBack(true)}
            >
              <Minimize2 size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ai-pro-win-btn ai-pro-win-close"
              title="Close AI Pro"
              aria-label="Close AI Pro"
              onClick={() => navigateBack(false)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {section === 'chat' && (
        <div className="ai-chat-shell">
          <ConversationSidebar
            conversations={conversations}
            activeId={activeConv?.id}
            onSelect={setActiveId}
            onNewChat={handleNewChat}
            onDelete={handleDeleteConv}
            onClearAll={handleClearAll}
          />
          <div className="ai-chat-main">
            <div className="ai-chat-header">
              <strong style={{ fontSize: 13.5 }}>{activeConv?.title || 'New Conversation'}</strong>
              <PreviewDataBadge label="Live Farm Data" variant="live" />
            </div>
            <ChatPanel
              conversation={activeConv}
              language={language}
              isGenerating={isGenerating}
              executingActionId={executingActionId}
              onSelectPrompt={sendMessage}
              onRegenerate={handleRegenerate}
              onFeedback={handleFeedback}
              onSpeakText={handleSpeak}
              onExecutePendingAction={handleExecutePendingAction}
              onNavigateAction={handleNavigateAction}
            />
            <ComposerBar
              input={input}
              onInputChange={setInput}
              onSend={sendMessage}
              isGenerating={isGenerating}
              onStopGenerating={handleStopGenerating}
              attachment={attachment}
              onAttachImage={handleAttachImage}
              onRemoveAttachment={() => {
                if (attachment?.previewUrl) URL.revokeObjectURL(attachment.previewUrl)
                setAttachment(null)
              }}
              showVoiceBar={showVoiceBar}
              onToggleVoiceBar={() => setShowVoiceBar((v) => !v)}
              micState={micState}
              onToggleMic={handleToggleMic}
              language={language}
              onLanguageChange={setLanguage}
              ttsSpeaking={ttsSpeaking}
              onToggleTts={handleToggleTts}
              hasLastReply={Boolean(lastAssistantReply)}
            />
          </div>
        </div>
      )}

      {section === 'intelligence' && <IntelligenceDashboard key={`${intelligenceSubTab}-${refreshKey}`} initialSubTab={intelligenceSubTab} />}
      {section === 'actions' && <AiActionCentre key={`${actionWorkflowKey}-${refreshKey}`} initialWorkflowKey={actionWorkflowKey} />}
    </div>
  )
}

import React, { useEffect, useRef, useState } from 'react'
import { BarChart3, MessageSquare, Sparkles, Wand2 } from 'lucide-react'
import { getDemoAssistantReply, INITIAL_CONVERSATIONS } from './data/aiProDemoData.js'
import PreviewDataBadge from './components/PreviewDataBadge.jsx'
import ConversationSidebar from './components/ConversationSidebar.jsx'
import ChatPanel from './components/ChatPanel.jsx'
import ComposerBar from './components/ComposerBar.jsx'
import IntelligenceDashboard from './components/IntelligenceDashboard.jsx'
import AiActionCentre from './components/AiActionCentre.jsx'
import './aiPro.css'

export default function AiProWorkspace() {
  const [section, setSection] = useState('chat') // 'chat' | 'intelligence' | 'actions'
  const [conversations, setConversations] = useState(INITIAL_CONVERSATIONS)
  const [activeId, setActiveId] = useState(INITIAL_CONVERSATIONS[0].id)
  const [input, setInput] = useState('')
  const [language, setLanguage] = useState('en')
  const [isGenerating, setIsGenerating] = useState(false)
  const [attachment, setAttachment] = useState(null)
  const [showVoiceBar, setShowVoiceBar] = useState(false)
  const [micState, setMicState] = useState('idle')
  const [ttsSpeaking, setTtsSpeaking] = useState(false)

  const timerRef = useRef(null)
  const micStreamRef = useRef(null)
  const variantRef = useRef(0)

  const activeConv = conversations.find((c) => c.id === activeId) || conversations[0] || null

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop())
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
    if (timerRef.current) clearTimeout(timerRef.current)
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
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id)
      if (activeId === id) {
        setActiveId(next[0]?.id || null)
      }
      return next
    })
  }

  const handleClearAll = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    setIsGenerating(false)
    setConversations([])
    setActiveId(null)
  }

  const sendMessage = (overrideText) => {
    const rawText = typeof overrideText === 'string' ? overrideText : input
    const cleanText = rawText.trim()
    if ((!cleanText && !attachment) || isGenerating) return

    const targetId = ensureConversation()
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: cleanText || '[Attached image preview]',
      timestamp: timeStr,
      imageUrl: attachment?.previewUrl || null,
      imageName: attachment?.name || null,
    }

    setConversations((prev) =>
      prev.map((c) =>
        c.id === targetId
          ? {
              ...c,
              title: c.messages.length === 0 && cleanText ? cleanText.slice(0, 34) : c.title,
              updatedAt: 'Just now',
              messages: [...c.messages, userMsg],
            }
          : c
      )
    )

    setInput('')
    setAttachment(null)
    setIsGenerating(true)

    const replyText = attachment
      ? `Demo Response (Preview): I see you attached "${attachment.name}". Live AI image analysis is not connected in this frontend-only preview. ${getDemoAssistantReply(cleanText, 0, language)}`
      : getDemoAssistantReply(cleanText, 0, language)

    timerRef.current = setTimeout(() => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  { id: `a-${Date.now()}`, role: 'assistant', text: replyText, timestamp: timeStr, feedback: null },
                ],
              }
            : c
        )
      )
      setIsGenerating(false)
    }, 650)
  }

  const handleStopGenerating = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setIsGenerating(false)
  }

  const handleRegenerate = (msgId) => {
    if (!activeConv || isGenerating) return
    const msgIdx = activeConv.messages.findIndex((m) => m.id === msgId)
    const prevUser = activeConv.messages.slice(0, msgIdx).reverse().find((m) => m.role === 'user')
    const prompt = prevUser?.text || ''
    variantRef.current += 1
    setIsGenerating(true)
    timerRef.current = setTimeout(() => {
      const nextText = getDemoAssistantReply(prompt, variantRef.current, language)
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, text: nextText } : m)) }
            : c
        )
      )
      setIsGenerating(false)
    }, 550)
  }

  const handleFeedback = (msgId, value) => {
    if (!activeConv) return
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConv.id
          ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, feedback: value } : m)) }
          : c
      )
    )
  }

  const handleAttachImage = (file) => {
    if (attachment?.previewUrl) URL.revokeObjectURL(attachment.previewUrl)
    setAttachment({ name: file.name, previewUrl: URL.createObjectURL(file) })
  }

  const handleToggleMic = async () => {
    if (micState === 'listening') {
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop())
        micStreamRef.current = null
      }
      setMicState('idle')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicState('unavailable')
      return
    }
    setMicState('requesting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      micStreamRef.current = stream
      setMicState('listening')
    } catch {
      setMicState('denied')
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

  return (
    <div className="ai-pro-root">
      <div className="ai-pro-topbar">
        <div className="ai-pro-title-wrap">
          <h1 className="ai-pro-title">
            <Sparkles size={20} color="#166534" aria-hidden="true" />
            <span>AGRIMAN AI Pro</span>
            <PreviewDataBadge label="Frontend Preview Only" />
          </h1>
          <p className="ai-pro-desc">
            Demonstration AI assistant, sample intelligence dashboards, and guided preview workflows. No external AI API is connected.
          </p>
        </div>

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
              <PreviewDataBadge label="Simulated Replies" />
            </div>
            <ChatPanel
              conversation={activeConv}
              language={language}
              isGenerating={isGenerating}
              onSelectPrompt={sendMessage}
              onRegenerate={handleRegenerate}
              onFeedback={handleFeedback}
              onSpeakText={handleSpeak}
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

      {section === 'intelligence' && <IntelligenceDashboard />}
      {section === 'actions' && <AiActionCentre />}
    </div>
  )
}

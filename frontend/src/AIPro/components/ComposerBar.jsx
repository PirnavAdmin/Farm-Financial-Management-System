import React, { useRef } from 'react'
import { ImagePlus, Mic, Send, Square, X } from 'lucide-react'
import VoiceControlPanel from './VoiceControlPanel.jsx'

export default function ComposerBar({
  input,
  onInputChange,
  onSend,
  isGenerating,
  onStopGenerating,
  attachment,
  onAttachImage,
  onRemoveAttachment,
  showVoiceBar,
  onToggleVoiceBar,
  micState,
  onToggleMic,
  language,
  onLanguageChange,
  ttsSpeaking,
  onToggleTts,
  hasLastReply,
}) {
  const fileRef = useRef(null)

  const handleFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    onAttachImage(file)
    e.target.value = ''
  }

  return (
    <div className="ai-composer-wrap">
      {showVoiceBar && (
        <VoiceControlPanel
          micState={micState}
          language={language}
          onLanguageChange={onLanguageChange}
          onToggleMic={onToggleMic}
          ttsSpeaking={ttsSpeaking}
          onToggleTts={onToggleTts}
          hasLastReply={hasLastReply}
        />
      )}

      {attachment && (
        <div className="ai-attach-preview">
          <img src={attachment.previewUrl} alt="Attached preview" className="ai-attach-thumb" />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontWeight: 600 }}>{attachment.name}</span>
            <span style={{ fontSize: 11, color: 'var(--ai-text-muted)' }}>
              Preview only — no AI image analysis connected
            </span>
          </div>
          <button type="button" className="ai-btn-icon" onClick={onRemoveAttachment} aria-label="Remove image">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      <form
        className="ai-composer-row"
        onSubmit={(e) => {
          e.preventDefault()
          onSend()
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleFile}
          tabIndex={-1}
        />
        <button
          type="button"
          className="ai-btn-icon"
          title="Attach image (preview only)"
          aria-label="Attach image"
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus size={18} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`ai-btn-icon${showVoiceBar ? ' active' : ''}`}
          title="Voice controls (UI Demo)"
          aria-label="Toggle voice controls"
          onClick={onToggleVoiceBar}
        >
          <Mic size={18} aria-hidden="true" />
        </button>

        <input
          type="text"
          className="ai-composer-input"
          placeholder={
            language === 'te'
              ? 'మీ ప్రశ్నను ఇక్కడ టైప్ చేయండి (డెమో)...'
              : 'Ask a sample question about crops, finance, stock, or sales...'
          }
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
        />

        {isGenerating ? (
          <button
            type="button"
            className="ai-btn-secondary"
            style={{ height: 40, color: 'var(--ai-danger)', borderColor: 'var(--ai-danger-border)' }}
            onClick={onStopGenerating}
          >
            <Square size={14} aria-hidden="true" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="submit"
            className="ai-btn-primary"
            style={{ height: 40 }}
            disabled={!input.trim() && !attachment}
          >
            <Send size={15} aria-hidden="true" />
            <span>Send</span>
          </button>
        )}
      </form>
    </div>
  )
}

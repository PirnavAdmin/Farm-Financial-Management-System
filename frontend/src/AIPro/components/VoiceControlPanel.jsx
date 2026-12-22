import React from 'react'
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react'

export default function VoiceControlPanel({
  micState, // 'idle' | 'requesting' | 'listening' | 'denied' | 'unavailable'
  language,
  onLanguageChange,
  onToggleMic,
  ttsSpeaking,
  onToggleTts,
  hasLastReply,
}) {
  const statusText =
    micState === 'listening'
      ? `Listening (${language === 'te' ? 'Telugu' : 'English'}) — speak now...`
      : micState === 'requesting'
      ? 'Requesting microphone permission...'
      : micState === 'denied'
      ? 'Microphone permission denied — type or allow access'
      : micState === 'unavailable'
      ? 'Speech recognition not available in this browser'
      : 'Voice ready (Speech-to-Text & Read Aloud)'

  return (
    <div className="ai-voice-bar" role="status">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        {micState === 'listening' && (
          <div className="ai-voice-wave" aria-hidden="true">
            <span /><span /><span /><span />
          </div>
        )}
        <span>{statusText}</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <select
          className="ai-lang-select"
          value={language}
          onChange={(e) => onLanguageChange(e.target.value)}
          aria-label="Voice and reply language"
        >
          <option value="en">English</option>
          <option value="te">తెలుగు (Telugu)</option>
        </select>

        <button
          type="button"
          className={`ai-btn-secondary${micState === 'listening' ? ' active' : ''}`}
          style={{ height: 30, padding: '0 10px' }}
          onClick={onToggleMic}
        >
          {micState === 'listening' ? <MicOff size={13} aria-hidden="true" /> : <Mic size={13} aria-hidden="true" />}
          <span>{micState === 'listening' ? 'Stop' : 'Mic'}</span>
        </button>

        <button
          type="button"
          className="ai-btn-secondary"
          style={{ height: 30, padding: '0 10px' }}
          disabled={!hasLastReply}
          onClick={onToggleTts}
          title="Read aloud using browser speech synthesis"
        >
          {ttsSpeaking ? <VolumeX size={13} aria-hidden="true" /> : <Volume2 size={13} aria-hidden="true" />}
          <span>{ttsSpeaking ? 'Stop Audio' : 'Read Last'}</span>
        </button>
      </div>
    </div>
  )
}

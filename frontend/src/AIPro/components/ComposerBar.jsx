import React, { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, Mic, Send, Square, X } from 'lucide-react'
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
  const cameraFallbackRef = useRef(null)
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [cameraReady, setCameraReady] = useState(false)

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    setCameraReady(false)
  }

  const closeCamera = () => {
    stopCameraStream()
    setCameraOpen(false)
    setCameraError('')
  }

  const openCamera = async () => {
    setCameraError('')
    setCameraReady(false)
    setCameraOpen(true)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. You can upload a photo from your device instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setCameraReady(true)
    } catch (err) {
      setCameraError(err?.message || 'Unable to access camera. Check browser permissions or choose a photo from your device.')
    }
  }

  const capturePhoto = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => {
      if (!blob) return
      const file = new File([blob], `camera-capture-${Date.now()}.jpg`, { type: 'image/jpeg' })
      onAttachImage(file)
      closeCamera()
    }, 'image/jpeg', 0.92)
  }

  useEffect(() => {
    return () => stopCameraStream()
  }, [])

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
              Attached to prompt context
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
          accept="image/jpeg,image/png,image/webp"
          style={{ display: 'none' }}
          onChange={handleFile}
          tabIndex={-1}
        />
        <input
          ref={cameraFallbackRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: 'none' }}
          onChange={(e) => {
            handleFile(e)
            closeCamera()
          }}
          tabIndex={-1}
        />
        <button
          type="button"
          className="ai-btn-icon"
          title="Attach image"
          aria-label="Attach image"
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="ai-btn-icon"
          title="Take photo with camera"
          aria-label="Take photo with camera"
          onClick={openCamera}
        >
          <Camera size={18} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`ai-btn-icon${showVoiceBar ? ' active' : ''}`}
          title="Voice controls (Speech-to-Text & Read Aloud)"
          aria-label="Toggle voice controls"
          aria-pressed={showVoiceBar}
          onClick={onToggleVoiceBar}
        >
          <Mic size={18} aria-hidden="true" />
        </button>

        <input
          type="text"
          className="ai-composer-input"
          placeholder={
            language === 'te'
              ? 'పంటలు, లాభాలు, స్టాక్, అమ్మకాల గురించి ప్రశ్నించండి...'
              : 'Ask about crops, profitability, income, expenses, stock, or sales...'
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

      {cameraOpen && (
        <div className="ai-camera-backdrop" role="dialog" aria-modal="true" aria-label="Camera capture" onClick={closeCamera}>
          <div className="ai-camera-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ai-camera-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Camera size={18} aria-hidden="true" />
                <strong>Capture Crop / Field Photo</strong>
              </div>
              <button type="button" className="ai-btn-icon" onClick={closeCamera} aria-label="Close camera">
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="ai-camera-stage">
              {cameraError ? (
                <div className="ai-camera-error">
                  <p>{cameraError}</p>
                  <button
                    type="button"
                    className="ai-btn-secondary"
                    onClick={() => cameraFallbackRef.current?.click()}
                  >
                    Choose photo from device
                  </button>
                </div>
              ) : (
                <video ref={videoRef} autoPlay playsInline muted className="ai-camera-video" />
              )}
            </div>

            <div className="ai-camera-footer">
              <button type="button" className="ai-btn-secondary" onClick={closeCamera}>
                Cancel
              </button>
              {!cameraError && (
                <button
                  type="button"
                  className="ai-btn-primary"
                  onClick={capturePhoto}
                  disabled={!cameraReady}
                >
                  <Camera size={15} aria-hidden="true" />
                  <span>{cameraReady ? 'Capture Photo' : 'Starting camera...'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

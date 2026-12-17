import { useEffect, useRef, useState } from 'react'
import './help support.css'

const MAX_IMAGE_SIZE = 10 * 1024 * 1024

export default function HelpSupport() {
  const inputRef = useRef(null)
  const [photo, setPhoto] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [cropName, setCropName] = useState('')
  const [status, setStatus] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [error, setError] = useState('')
  const [analyzing, setAnalyzing] = useState(false)

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  function selectPhoto(file) {
    setError('')
    setStatus('')
    setSuggestions([])
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Upload a JPG, PNG, or WebP field photo.')
      return
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setError('The photo must be smaller than 10 MB.')
      return
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPhoto(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  async function analyzePhoto(event) {
    event.preventDefault()
    setError('')
    setStatus('')
    setSuggestions([])
    if (!photo) {
      setError('Select a field photo first.')
      return
    }
    const analysisUrl = import.meta.env.VITE_AI_ANALYSIS_URL
    if (!analysisUrl) {
      setError('AI analysis service is not configured. Add VITE_AI_ANALYSIS_URL to the frontend environment.')
      return
    }

    setAnalyzing(true)
    try {
      const formData = new FormData()
      formData.append('image', photo)
      formData.append('cropName', cropName.trim())
      const response = await fetch(analysisUrl, { method: 'POST', body: formData })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.message || data.error || `AI analysis failed (${response.status}).`)
      }
      setStatus(data.status || data.result?.status || 'Analysis complete')
      const nextSuggestions = data.suggestions || data.result?.suggestions
      setSuggestions(Array.isArray(nextSuggestions)
        ? nextSuggestions.map(item => typeof item === 'string' ? item : item?.text).filter(Boolean)
        : [])
    } catch (requestError) {
      setError(requestError.message || 'The AI analysis request failed.')
    } finally {
      setAnalyzing(false)
    }
  }

  return (
    <section className="help-support-page">
      <header className="help-support-head">
        <div>
          <h1>Help & Support</h1>
          <p>Upload a field photo for AI-assisted status and crop suggestions, or contact support.</p>
        </div>
      </header>

      <div className="help-support-grid">
        <section className="help-support-card help-support-ai">
          <div className="help-support-card-heading">
            <span className="help-support-icon" aria-hidden="true">AI</span>
            <div>
              <h2>AI Field Assistant</h2>
              <p>Upload a clear photo of the crop or affected area.</p>
            </div>
          </div>

          <form onSubmit={analyzePhoto}>
            <label className="help-support-field">
              <span>Crop name <small>(optional)</small></span>
              <input
                type="text"
                value={cropName}
                onChange={event => setCropName(event.target.value)}
                placeholder="Example: Paddy, Cotton, Mango"
                maxLength={100}
              />
            </label>

            <input
              ref={inputRef}
              className="help-support-file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={event => selectPhoto(event.target.files?.[0])}
            />
            <button
              type="button"
              className={`help-support-upload${previewUrl ? ' has-photo' : ''}`}
              onClick={() => inputRef.current?.click()}
            >
              {previewUrl ? (
                <img src={previewUrl} alt="Selected field preview" />
              ) : (
                <>
                  <span aria-hidden="true">＋</span>
                  <strong>Upload field photo</strong>
                  <small>JPG, PNG or WebP · Maximum 10 MB</small>
                </>
              )}
            </button>

            {photo && (
              <div className="help-support-photo-meta">
                <span>{photo.name}</span>
                <button type="button" onClick={() => {
                  if (previewUrl) URL.revokeObjectURL(previewUrl)
                  setPhoto(null)
                  setPreviewUrl('')
                  setStatus('')
                  setSuggestions([])
                  setError('')
                  if (inputRef.current) inputRef.current.value = ''
                }}>
                  Remove
                </button>
              </div>
            )}

            {error && <p className="help-support-error" role="alert">{error}</p>}
            <button type="submit" className="help-support-primary" disabled={analyzing}>
              {analyzing ? 'Analyzing…' : 'Analyze field photo'}
            </button>
          </form>

          {(status || suggestions.length > 0) && (
            <div className="help-support-result" aria-live="polite">
              <span>Status</span>
              <strong>{status}</strong>
              {suggestions.length > 0 && (
                <ul>
                  {suggestions.map((suggestion, index) => (
                    <li key={`${suggestion}-${index}`}>{suggestion}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <aside className="help-support-side">
          <section className="help-support-card">
            <h2>Support options</h2>
            <p>Choose the option that best matches your question.</p>
            <div className="help-support-options">
              <div>
                <span aria-hidden="true">✉</span>
                <div><strong>Contact your administrator</strong><small>For account or access issues</small></div>
              </div>
              <div>
                <span aria-hidden="true">☎</span>
                <div><strong>Ask a local agronomist</strong><small>For urgent crop or pesticide decisions</small></div>
              </div>
            </div>
          </section>

          <section className="help-support-card">
            <h2>Before uploading</h2>
            <ul className="help-support-tips">
              <li>Use daylight and keep the affected crop visible.</li>
              <li>Keep the photo clear and avoid excessive zoom.</li>
              <li>For severe damage, consult a local agronomist.</li>
            </ul>
          </section>
        </aside>
      </div>
    </section>
  )
}

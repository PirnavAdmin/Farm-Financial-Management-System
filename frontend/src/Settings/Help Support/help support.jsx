import { useEffect, useRef, useState } from 'react'
import './help support.css'

const MAX_IMAGE_SIZE = 10 * 1024 * 1024

const CROP_GUIDANCE = [
  {
    match: /paddy|rice/i,
    label: 'Paddy (Rice)',
    yellowTips: [
      'Check for Zinc deficiency (Khaira) or Nitrogen shortage; apply Zinc Sulphate or split Urea top-dressing as per soil test.',
      'Inspect lower leaves for Bacterial Leaf Blight or sheath discoloration and maintain 2–5 cm standing water level.'
    ],
    spotTips: [
      'Scout for spindle-shaped Rice Blast or Brown Spot lesions; consider Tricyclazole 75% WP or Propiconazole if spreading.',
      'Check stem bases for Yellow Stem Borer dead-hearts or Brown Planthopper (BPH) clusters.'
    ],
    healthyTips: [
      'Paddy canopy shows uniform green vigor; continue scheduled tillering/panicle-stage nutrient and water management.',
      'Keep field bunds weed-free and monitor pheromone traps weekly for stem borer activity.'
    ]
  },
  {
    match: /cotton/i,
    label: 'Cotton',
    yellowTips: [
      'Check undersides of leaves for aphids, jassids, or whiteflies causing curling and yellowing.',
      'Evaluate Magnesium/Nitrogen balance and consider foliar Micronutrient + Boron spray during square formation.'
    ],
    spotTips: [
      'Inspect squares and bolls for Pink Bollworm entry holes or Alternaria leaf spot lesions.',
      'Avoid excess nitrogen which promotes vegetative growth and attracts sucking pests.'
    ],
    healthyTips: [
      'Cotton foliage appears healthy; maintain inter-row weeding and monitor sticky traps for sucking pests.',
      'Ensure adequate soil moisture during flowering and boll-filling stages.'
    ]
  },
  {
    match: /chilli|pepper/i,
    label: 'Chilli',
    yellowTips: [
      'Inspect tender shoots for Thrips or Mites causing upward/downward leaf curl and yellowing.',
      'Maintain balanced 19-19-19 + Calcium/Boron drip fertigation without waterlogging.'
    ],
    spotTips: [
      'Look for anthracnose (fruit rot) or Cercospora leaf spots; remove affected pods and apply Mancozeb if needed.',
      'Ensure proper spacing and drainage around raised mulch beds.'
    ],
    healthyTips: [
      'Chilli foliage looks healthy; continue regular drip fertigation and weekly thrips/mite scouting.',
      'Harvest ripe pods promptly to encourage continuous flowering and fruit set.'
    ]
  },
  {
    match: /tomato/i,
    label: 'Tomato',
    yellowTips: [
      'Check for whitefly-transmitted Leaf Curl Virus or early Magnesium/Nitrogen deficiency.',
      'Apply balanced Potassium Nitrate & Calcium + Boron fertigation to prevent blossom-end rot.'
    ],
    spotTips: [
      'Inspect lower leaves for concentric rings of Early Blight or water-soaked Late Blight patches.',
      'Stake plants cleanly above soil splash and prune heavily infected lower leaves.'
    ],
    healthyTips: [
      'Tomato canopy looks vigorous; keep drip irrigation consistent and inspect flowers for fruit borer.',
      'Maintain trellis support to improve airflow and reduce fungal pressure.'
    ]
  },
  {
    match: /maize|corn/i,
    label: 'Maize',
    yellowTips: [
      'Check for V-shaped Nitrogen yellowing on older leaves or white-band Zinc deficiency.',
      'Ensure timely top-dressing of Urea and adequate drainage during heavy rains.'
    ],
    spotTips: [
      'Inspect whorls for Fall Armyworm feeding windows or Turcicum leaf blight streaks.',
      'Apply targeted whorl treatment early if Fall Armyworm larvae are observed.'
    ],
    healthyTips: [
      'Maize crop shows strong green standability; monitor cob initiation and maintain weed-free rows.',
      'Ensure moisture availability during tasseling and silking for full grain fill.'
    ]
  },
  {
    match: /groundnut|peanut/i,
    label: 'Groundnut',
    yellowTips: [
      'Check for Iron/Sulphur chlorosis in young leaves and ensure Gypsum application at pegging stage.',
      'Avoid waterlogging in sandy loam parcels to protect root nodulation.'
    ],
    spotTips: [
      'Look for circular Tikka leaf spot lesions; consider preventive Tebuconazole or Mancozeb spray.',
      'Check roots for white grub or collar rot symptoms.'
    ],
    healthyTips: [
      'Groundnut foliage appears healthy; support peg penetration with light intercultivation.',
      'Monitor pod maturity before scheduling lifting.'
    ]
  },
  {
    match: /sugarcane|cane/i,
    label: 'Sugarcane',
    yellowTips: [
      'Inspect for Iron chlorosis or Nitrogen deficiency in ratoon shoots; apply basal SSP/Urea splits.',
      'Check drainage channels to prevent root hypoxia.'
    ],
    spotTips: [
      'Split suspect stalks lengthwise to rule out Red Rot and inspect shoots for Early Shoot Borer.',
      'Trash-mulch inter-rows to conserve moisture and suppress weeds.'
    ],
    healthyTips: [
      'Sugarcane stand looks healthy; continue earthing-up and propping to prevent lodging.',
      'Maintain scheduled drip/furrow irrigation through grand growth phase.'
    ]
  }
]

function analyzeImagePixels(file) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        const size = 96
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, size, size)
        const { data } = ctx.getImageData(0, 0, size, size)

        let totalBrightness = 0
        let greenCount = 0
        let yellowCount = 0
        let brownSpotCount = 0
        const totalPixels = size * size

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          const brightness = (r + g + b) / 3
          totalBrightness += brightness

          if (g > r + 10 && g > b + 12 && g > 55) {
            greenCount += 1
          } else if (r > 130 && g > 115 && b < 110 && Math.abs(r - g) < 55) {
            yellowCount += 1
          } else if (r > g + 15 && g >= b && brightness > 35 && brightness < 155) {
            brownSpotCount += 1
          }
        }

        resolve({
          avgBrightness: totalBrightness / totalPixels,
          greenRatio: greenCount / totalPixels,
          yellowRatio: yellowCount / totalPixels,
          brownRatio: brownSpotCount / totalPixels
        })
      } catch {
        resolve({ avgBrightness: 128, greenRatio: 0.4, yellowRatio: 0.05, brownRatio: 0.05 })
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve({ avgBrightness: 128, greenRatio: 0.4, yellowRatio: 0.05, brownRatio: 0.05 })
    }
    img.src = objectUrl
  })
}

async function analyzeFieldImageLocally(file, rawCropName) {
  const metrics = await analyzeImagePixels(file)
  const cleanCrop = String(rawCropName || '').trim()
  const cropProfile = CROP_GUIDANCE.find((entry) => entry.match.test(cleanCrop))
  const cropLabel = cropProfile?.label || (cleanCrop || 'Crop')

  if (metrics.avgBrightness < 45) {
    return {
      status: `${cropLabel} — Low Lighting / Unclear Image`,
      suggestions: [
        'The uploaded photo is too dark to inspect leaf color or lesions accurately.',
        'Retake the photo in natural daylight with the affected leaves clearly in focus.',
        'Keep the camera 20–30 cm away from the crop canopy for best detail.'
      ]
    }
  }

  if (metrics.greenRatio < 0.08 && metrics.yellowRatio < 0.1 && metrics.brownRatio < 0.12) {
    return {
      status: `${cropLabel} — Limited Vegetation Detected`,
      suggestions: [
        'Very little crop foliage was detected in the frame.',
        'Capture a closer daylight photo focused directly on the leaves, stems, or affected patch.',
        'For urgent field diagnosis, share multiple angles with your local agronomist.'
      ]
    }
  }

  if (metrics.brownRatio >= 0.16 && metrics.brownRatio >= metrics.yellowRatio) {
    return {
      status: `${cropLabel} — Possible Leaf Spot / Tissue Stress Detected`,
      suggestions: cropProfile?.spotTips || [
        'Brown or necrotic patches were detected in the image, which may indicate fungal spotting or moisture stress.',
        'Inspect both upper and lower leaf surfaces for lesions or insect feeding.',
        'Consult a local agronomist before applying targeted fungicides or insecticides.'
      ]
    }
  }

  if (metrics.yellowRatio >= 0.14) {
    return {
      status: `${cropLabel} — Mild Yellowing / Nutrient Stress Indicators`,
      suggestions: cropProfile?.yellowTips || [
        'Yellowish tones were detected across the foliage, often linked to Nitrogen/Zinc deficiency or early sap-sucking pest pressure.',
        'Check soil moisture drainage and recent fertilizer schedule.',
        'Consult a local agronomist if yellowing spreads across multiple rows.'
      ]
    }
  }

  return {
    status: `${cropLabel} — Healthy Green Canopy Detected`,
    suggestions: cropProfile?.healthyTips || [
      'Foliage shows predominantly healthy green color with minimal discoloration.',
      'Continue routine irrigation, weeding, and scheduled nutrient management.',
      'Re-check weekly in daylight and scout leaf undersides for early pest signs.'
    ]
  }
}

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
    setAnalyzing(true)
    try {
      const analysisUrl = import.meta.env.VITE_AI_ANALYSIS_URL
      if (analysisUrl) {
        try {
          const formData = new FormData()
          formData.append('image', photo)
          formData.append('cropName', cropName.trim())
          const response = await fetch(analysisUrl, { method: 'POST', body: formData })
          const data = await response.json().catch(() => ({}))
          if (response.ok) {
            setStatus(data.status || data.result?.status || 'Analysis complete')
            const nextSuggestions = data.suggestions || data.result?.suggestions
            setSuggestions(Array.isArray(nextSuggestions)
              ? nextSuggestions.map(item => typeof item === 'string' ? item : item?.text).filter(Boolean)
              : [])
            return
          }
        } catch {
          // Fall back cleanly to built-in client-side field image analysis
        }
      }

      const localResult = await analyzeFieldImageLocally(photo, cropName)
      setStatus(localResult.status)
      setSuggestions(localResult.suggestions)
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

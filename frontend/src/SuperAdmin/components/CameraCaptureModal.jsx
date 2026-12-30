import React, { useEffect, useRef, useState } from 'react'
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import { Camera, X } from 'lucide-react'

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm'
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

// EMA smoothing factor: higher = snappier, lower = smoother
const EMA_ALPHA = 0.45

// Standard MediaPipe 478-landmark contour index sequences
const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10,
]

const JAWLINE = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454]

const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33]
const RIGHT_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466, 263]

const LEFT_EYEBROW = [70, 63, 105, 66, 107]
const RIGHT_EYEBROW = [300, 293, 334, 296, 336]

const NOSE_BRIDGE = [168, 6, 197, 195, 5, 4, 1]
const NOSE_BASE = [98, 97, 2, 326, 327]

const LIPS_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185, 61]
const LIPS_INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191, 78]

// Selective key indicator landmarks (not all 478 dots)
const KEY_LANDMARKS = [
  10, 152, 234, 454, // top forehead, chin, left/right jaw edges
  70, 107, 300, 336, // brow endpoints
  33, 133, 263, 362, // eye corners
  168, 4, 1, 98, 327, // nose bridge, tip, base, wings
  61, 291, 0, 17, // mouth corners & top/bottom center
  468, 473, // iris centers (provided by 478-landmark model)
]

function mapLandmarkToCanvas(lm, videoW, videoH, canvasW, canvasH) {
  if (!videoW || !videoH || !canvasW || !canvasH) {
    return { x: (1 - lm.x) * canvasW, y: lm.y * canvasH }
  }
  // Match CSS object-fit: cover crop/scale + horizontal mirror (scaleX(-1))
  const videoAspect = videoW / videoH
  const canvasAspect = canvasW / canvasH
  let renderW = canvasW
  let renderH = canvasH
  let offsetX = 0
  let offsetY = 0

  if (videoAspect > canvasAspect) {
    renderH = canvasH
    renderW = canvasH * videoAspect
    offsetX = (canvasW - renderW) / 2
  } else {
    renderW = canvasW
    renderH = canvasW / videoAspect
    offsetY = (canvasH - renderH) / 2
  }

  return {
    x: (1 - lm.x) * renderW + offsetX,
    y: lm.y * renderH + offsetY,
  }
}

function drawPath(ctx, landmarks, indices, videoW, videoH, canvasW, canvasH, stroke, lineWidth) {
  if (!indices.length) return
  ctx.beginPath()
  for (let i = 0; i < indices.length; i++) {
    const lm = landmarks[indices[i]]
    if (!lm) continue
    const { x, y } = mapLandmarkToCanvas(lm, videoW, videoH, canvasW, canvasH)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = stroke
  ctx.lineWidth = lineWidth
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.stroke()
}

export default function CameraCaptureModal({ onCapture, onClose }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const landmarkerRef = useRef(null)
  const rafRef = useRef(null)
  const lastVideoTimeRef = useRef(-1)
  const smoothedRef = useRef(null)
  const trackStateRef = useRef('loading')

  const [cameraError, setCameraError] = useState('')
  const [cameraReady, setCameraReady] = useState(false)
  const [trackState, setTrackState] = useState('loading') // 'loading' | 'no-face' | 'tracking' | 'unavailable'
  const [delegateLabel, setDelegateLabel] = useState('')

  const setTrackStateIfChanged = (next) => {
    if (trackStateRef.current !== next) {
      trackStateRef.current = next
      setTrackState(next)
    }
  }

  useEffect(() => {
    let active = true

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
    }

    const cleanupLandmarker = () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      if (landmarkerRef.current) {
        try {
          landmarkerRef.current.close()
        } catch {
          // ignore close errors
        }
        landmarkerRef.current = null
      }
      smoothedRef.current = null
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera is not supported in this browser. Please upload a photo from your device.')
      return undefined
    }

    const initLandmarker = async () => {
      setTrackStateIfChanged('loading')
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN)
      try {
        const gpuLandmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        })
        return { instance: gpuLandmarker, delegate: 'GPU' }
      } catch {
        const cpuLandmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        })
        return { instance: cpuLandmarker, delegate: 'CPU' }
      }
    }

    const renderLoop = () => {
      if (!active) return
      const video = videoRef.current
      const canvas = canvasRef.current
      const landmarker = landmarkerRef.current

      if (video && canvas && landmarker && video.readyState >= 2) {
        const rect = canvas.getBoundingClientRect()
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const targetW = Math.max(1, Math.round(rect.width * dpr))
        const targetH = Math.max(1, Math.round(rect.height * dpr))
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW
          canvas.height = targetH
        }

        if (video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime
          const ctx = canvas.getContext('2d')
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.clearRect(0, 0, rect.width, rect.height)

          let result = null
          try {
            result = landmarker.detectForVideo(video, performance.now())
          } catch {
            result = null
          }

          const rawLandmarks = result?.faceLandmarks?.[0]
          if (rawLandmarks && rawLandmarks.length > 0) {
            // Smooth all 478 landmarks in place using EMA (zero React re-renders)
            if (!smoothedRef.current || smoothedRef.current.length !== rawLandmarks.length) {
              smoothedRef.current = rawLandmarks.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z }))
            } else {
              for (let i = 0; i < rawLandmarks.length; i++) {
                const prev = smoothedRef.current[i]
                const curr = rawLandmarks[i]
                prev.x += (curr.x - prev.x) * EMA_ALPHA
                prev.y += (curr.y - prev.y) * EMA_ALPHA
                prev.z += (curr.z - prev.z) * EMA_ALPHA
              }
            }

            const pts = smoothedRef.current
            const vW = video.videoWidth
            const vH = video.videoHeight

            // Subtle AGRIMAN green facial contour overlay
            drawPath(ctx, pts, FACE_OVAL, vW, vH, rect.width, rect.height, 'rgba(74, 222, 128, 0.55)', 1.6)
            drawPath(ctx, pts, JAWLINE, vW, vH, rect.width, rect.height, 'rgba(34, 197, 94, 0.8)', 1.8)
            drawPath(ctx, pts, LEFT_EYEBROW, vW, vH, rect.width, rect.height, 'rgba(134, 239, 172, 0.78)', 1.5)
            drawPath(ctx, pts, RIGHT_EYEBROW, vW, vH, rect.width, rect.height, 'rgba(134, 239, 172, 0.78)', 1.5)
            drawPath(ctx, pts, LEFT_EYE, vW, vH, rect.width, rect.height, 'rgba(74, 222, 128, 0.92)', 1.5)
            drawPath(ctx, pts, RIGHT_EYE, vW, vH, rect.width, rect.height, 'rgba(74, 222, 128, 0.92)', 1.5)
            drawPath(ctx, pts, NOSE_BRIDGE, vW, vH, rect.width, rect.height, 'rgba(134, 239, 172, 0.75)', 1.4)
            drawPath(ctx, pts, NOSE_BASE, vW, vH, rect.width, rect.height, 'rgba(74, 222, 128, 0.72)', 1.4)
            drawPath(ctx, pts, LIPS_OUTER, vW, vH, rect.width, rect.height, 'rgba(74, 222, 128, 0.85)', 1.5)
            drawPath(ctx, pts, LIPS_INNER, vW, vH, rect.width, rect.height, 'rgba(134, 239, 172, 0.5)', 1)

            // Selected landmark indicator dots (never all 478 dots at once)
            for (let i = 0; i < KEY_LANDMARKS.length; i++) {
              const idx = KEY_LANDMARKS[i]
              const lm = pts[idx]
              if (!lm) continue
              const { x, y } = mapLandmarkToCanvas(lm, vW, vH, rect.width, rect.height)
              const isIris = idx === 468 || idx === 473
              ctx.beginPath()
              ctx.arc(x, y, isIris ? 3.2 : 2.3, 0, Math.PI * 2)
              ctx.fillStyle = isIris ? '#bbf7d0' : '#4ade80'
              ctx.fill()
              ctx.lineWidth = 1
              ctx.strokeStyle = 'rgba(5, 46, 22, 0.85)'
              ctx.stroke()
            }

            setTrackStateIfChanged('tracking')
          } else {
            smoothedRef.current = null
            setTrackStateIfChanged('no-face')
          }
        }
      }

      rafRef.current = requestAnimationFrame(renderLoop)
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }
        setCameraReady(true)

        initLandmarker()
          .then(({ instance, delegate }) => {
            if (!active) {
              instance.close()
              return
            }
            landmarkerRef.current = instance
            setDelegateLabel(delegate)
            setTrackStateIfChanged('no-face')
            rafRef.current = requestAnimationFrame(renderLoop)
          })
          .catch(() => {
            if (!active) return
            setTrackStateIfChanged('unavailable')
          })
      })
      .catch(() => {
        if (!active) return
        setCameraError('Unable to access camera. Please allow camera permission or upload a photo from your device.')
      })

    return () => {
      active = false
      cleanupLandmarker()
      stopStream()
    }
  }, [])

  const handleCapture = () => {
    const video = videoRef.current
    if (!video || !cameraReady) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 640
    canvas.height = video.videoHeight || 480
    const ctx = canvas.getContext('2d')
    // Capture clean mirrored video frame (no tracking overlay baked in)
    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const fileName = `camera-photo-${Date.now()}.jpg`
        const previewUrl = URL.createObjectURL(blob)
        onCapture({ name: fileName, previewUrl })
      },
      'image/jpeg',
      0.92
    )
  }

  const statusText =
    trackState === 'tracking'
      ? `Face tracked • 478 landmarks (${delegateLabel || 'Live'})`
      : trackState === 'no-face'
      ? 'Move face into view to track'
      : trackState === 'unavailable'
      ? 'Face tracking unavailable — capture still works'
      : 'Loading 478-point face tracking...'

  return (
    <div className="sa-modal-backdrop" style={{ zIndex: 110 }} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="sa-modal" role="dialog" aria-modal="true" aria-labelledby="sa-cam-title">
        <div className="sa-modal-header">
          <h3 id="sa-cam-title">Take Profile Photo</h3>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={onClose} aria-label="Close camera">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body">
          {cameraError ? (
            <div className="sa-notice-inline" style={{ color: 'var(--sa-danger)', background: 'var(--sa-danger-bg)', borderColor: 'var(--sa-danger-border)', marginBottom: 0 }}>
              {cameraError}
            </div>
          ) : (
            <div className="sa-camera-frame">
              <video ref={videoRef} autoPlay playsInline muted className="sa-camera-video sa-camera-mirror" />
              <canvas ref={canvasRef} className="sa-face-canvas" aria-hidden="true" />

              <div className={`sa-scan-badge sa-scan-badge-${trackState}`}>
                <span className={`sa-scan-dot sa-scan-dot-${trackState}`} />
                {statusText}
              </div>
            </div>
          )}
        </div>

        <div className="sa-modal-footer">
          <button type="button" className="sa-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          {!cameraError && (
            <button type="button" className="sa-btn-accent" onClick={handleCapture} disabled={!cameraReady}>
              <Camera size={15} aria-hidden="true" />
              <span>Capture Photo</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

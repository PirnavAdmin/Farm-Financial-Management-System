import React from 'react'
import { CheckCircle2, Info } from 'lucide-react'

export default function PreviewDataBadge({ label = 'Preview Data', variant = 'preview' }) {
  const isLive = variant === 'live'
  return (
    <span
      className={`ai-preview-badge${isLive ? ' live' : ''}`}
      title={isLive ? 'Connected to live AGRIMAN backend data' : 'Fallback or reference guidance'}
    >
      {isLive ? <CheckCircle2 size={11} aria-hidden="true" /> : <Info size={11} aria-hidden="true" />}
      {label}
    </span>
  )
}

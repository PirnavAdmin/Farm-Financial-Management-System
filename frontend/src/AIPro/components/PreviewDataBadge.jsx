import React from 'react'
import { Info } from 'lucide-react'

export default function PreviewDataBadge({ label = 'Preview Data' }) {
  return (
    <span className="ai-preview-badge" title="Frontend demonstration data only — no live AI or backend connected">
      <Info size={11} aria-hidden="true" />
      {label}
    </span>
  )
}

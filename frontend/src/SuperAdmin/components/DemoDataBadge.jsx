import React from 'react'
import { Info } from 'lucide-react'

export default function DemoDataBadge({ label = 'Sample Data' }) {
  return (
    <span className="sa-demo-pill" title="Demonstration data shown while Super Admin backend APIs are pending">
      <Info size={12} aria-hidden="true" />
      {label}
    </span>
  )
}

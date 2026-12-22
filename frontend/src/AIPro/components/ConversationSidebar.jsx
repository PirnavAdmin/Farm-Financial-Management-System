import React, { useState } from 'react'
import { MessageSquare, Plus, Search, Trash2 } from 'lucide-react'

export default function ConversationSidebar({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
  onClearAll,
}) {
  const [search, setSearch] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  const q = search.trim().toLowerCase()
  const filtered = conversations.filter((c) => {
    if (!q) return true
    return (
      c.title.toLowerCase().includes(q) ||
      c.messages.some((m) => m.text.toLowerCase().includes(q))
    )
  })

  return (
    <aside className="ai-conv-sidebar" aria-label="Conversation history">
      <div className="ai-conv-head">
        <button type="button" className="ai-btn-primary" style={{ width: '100%' }} onClick={onNewChat}>
          <Plus size={15} aria-hidden="true" />
          <span>New Conversation</span>
        </button>

        <div className="ai-conv-search-wrap">
          <Search size={14} className="ai-conv-search-icon" aria-hidden="true" />
          <input
            type="search"
            className="ai-conv-search"
            placeholder="Search conversations..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search conversations"
          />
        </div>
      </div>

      <div className="ai-conv-list">
        {filtered.map((conv) => (
          <div
            key={conv.id}
            role="button"
            tabIndex={0}
            className={`ai-conv-item${conv.id === activeId ? ' active' : ''}`}
            onClick={() => onSelect(conv.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect(conv.id)
              }
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
              <MessageSquare size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <div className="ai-conv-item-title">{conv.title}</div>
                <div className="ai-conv-item-meta">
                  {conv.updatedAt} • {conv.messages.length} msg
                </div>
              </div>
            </div>
            <button
              type="button"
              className="ai-btn-icon"
              aria-label={`Delete ${conv.title}`}
              title="Delete conversation"
              onClick={(e) => {
                e.stopPropagation()
                onDelete(conv.id)
              }}
            >
              <Trash2 size={13} aria-hidden="true" />
            </button>
          </div>
        ))}
        {filtered.length === 0 && (
          <div style={{ padding: 14, textAlign: 'center', fontSize: 12.5, color: 'var(--ai-text-muted)' }}>
            No matching conversations.
          </div>
        )}
      </div>

      <div className="ai-conv-foot">
        {confirmClear ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, color: 'var(--ai-danger)', fontWeight: 600 }}>
              Clear all conversations?
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="ai-btn-secondary"
                style={{ flex: 1, height: 30 }}
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ai-btn-secondary"
                style={{
                  flex: 1,
                  height: 30,
                  color: 'var(--ai-danger)',
                  borderColor: 'var(--ai-danger-border)',
                  background: 'var(--ai-danger-bg)',
                }}
                onClick={() => {
                  setConfirmClear(false)
                  onClearAll()
                }}
              >
                Clear All
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="ai-btn-secondary"
            style={{ width: '100%' }}
            disabled={conversations.length === 0}
            onClick={() => setConfirmClear(true)}
          >
            <Trash2 size={13} aria-hidden="true" />
            <span>Clear History</span>
          </button>
        )}
      </div>
    </aside>
  )
}

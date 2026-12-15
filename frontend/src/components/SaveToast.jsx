import React, { useEffect } from 'react';
import { CircleCheck, X } from 'lucide-react';
import './SaveToast.css';

/**
 * Shared top-right success toast for confirmed file saves and downloads.
 * Automatically dismisses after `duration` ms (default 3000ms).
 */
export default function SaveToast({ toast, onDismiss, duration = 3000 }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => {
      onDismiss?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [toast, duration, onDismiss]);

  if (!toast) return null;

  return (
    <div
      key={toast.id}
      className="ag-save-toast"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className="ag-save-toast-body">
        <div className="ag-save-toast-icon" aria-hidden="true">
          <CircleCheck size={22} strokeWidth={2.2} />
        </div>

        <div className="ag-save-toast-content">
          <div className="ag-save-toast-title">{toast.title}</div>
          {toast.message && (
            <div className="ag-save-toast-message">{toast.message}</div>
          )}
          {toast.filename && (
            <div className="ag-save-toast-filename" title={toast.filename}>
              {toast.filename}
            </div>
          )}
        </div>

        <button
          type="button"
          className="ag-save-toast-close"
          onClick={() => onDismiss?.()}
          aria-label="Dismiss notification"
        >
          <X size={16} strokeWidth={2} />
        </button>
      </div>

      <div className="ag-save-toast-progress-track" aria-hidden="true">
        <div
          className="ag-save-toast-progress-fill"
          style={{ animationDuration: `${duration}ms` }}
        />
      </div>
    </div>
  );
}

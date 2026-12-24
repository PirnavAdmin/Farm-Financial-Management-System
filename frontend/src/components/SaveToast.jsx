import React, { useEffect, useRef } from 'react';
import { AlertTriangle, CircleAlert, CircleCheck, X } from 'lucide-react';
import './SaveToast.css';

const TOAST_ICONS = {
  success: CircleCheck,
  error: CircleAlert,
  warning: AlertTriangle,
};

/**
 * Shared top-right notification toast supporting success, error, and warning variants.
 * Automatically dismisses after `duration` ms (default 3000ms).
 */
export default function SaveToast({ toast, onDismiss, duration = 3000 }) {
  const onDismissRef = useRef(onDismiss);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => {
      onDismissRef.current?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [toast, duration]);

  if (!toast) return null;

  const variant = toast.variant && TOAST_ICONS[toast.variant] ? toast.variant : 'success';
  const Icon = TOAST_ICONS[variant];
  const isAlert = variant === 'error';

  return (
    <div
      key={toast.id}
      className={`ag-save-toast ag-save-toast--${variant}`}
      role={isAlert ? 'alert' : 'status'}
      aria-live={isAlert ? 'assertive' : 'polite'}
      aria-atomic="true"
    >
      <div className="ag-save-toast-body">
        <div className="ag-save-toast-icon" aria-hidden="true">
          <Icon size={22} strokeWidth={2.2} />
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

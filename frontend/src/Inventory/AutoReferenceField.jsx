import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocalization } from '../LocalizationContext.jsx'

function formatNextNoError(err) {
  const status = err?.response?.status
  const backendMsg = err?.response?.data?.message || err?.response?.data?.title
  if (backendMsg) return backendMsg
  if (status === 404 || status === 405) {
    return `Auto-numbering endpoint unavailable on server (HTTP ${status}).`
  }
  return err?.friendlyMessage || err?.message || 'Unable to load next reference number from backend.'
}

export default function AutoReferenceField({
  label,
  placeholder,
  fetchNextNo,
  hint = 'Auto-generated sequentially by backend on save.',
  className = '',
}) {
  const { t } = useLocalization()
  const [nextNo, setNextNo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const runFetch = useCallback(() => {
    let active = true
    return fetchNextNo()
      .then((val) => {
        if (active && mountedRef.current) {
          setNextNo(val)
          setError('')
        }
      })
      .catch((err) => {
        if (active && mountedRef.current) {
          setNextNo('')
          setError(t(formatNextNoError(err)))
        }
      })
      .finally(() => {
        if (active && mountedRef.current) {
          setLoading(false)
        }
      })
  }, [fetchNextNo, t])

  useEffect(() => {
    let active = true
    fetchNextNo()
      .then((val) => {
        if (active && mountedRef.current) {
          setNextNo(val)
          setError('')
        }
      })
      .catch((err) => {
        if (active && mountedRef.current) {
          setNextNo('')
          setError(t(formatNextNoError(err)))
        }
      })
      .finally(() => {
        if (active && mountedRef.current) {
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [fetchNextNo, t])

  const handleRetry = () => {
    setLoading(true)
    setError('')
    runFetch()
  }

  return (
    <label className={className || undefined}>
      {t(label)}
      <input
        type="text"
        readOnly
        value={nextNo}
        placeholder={
          loading
            ? t('Loading next number...')
            : error
              ? t('Unavailable — retry below')
              : placeholder
        }
        style={{ background: '#f8fafc', fontWeight: 600, color: '#0f172a' }}
      />
      {error ? (
        <div
          className="field-error"
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginTop: '4px',
            color: '#b91c1c',
            fontSize: '12px',
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            className="inv-secondary-btn"
            onClick={handleRetry}
            disabled={loading}
            style={{ height: '24px', padding: '0 8px', fontSize: '11px', flexShrink: 0 }}
          >
            {loading ? t('Retrying...') : t('Retry')}
          </button>
        </div>
      ) : hint ? (
        <span style={{ fontSize: '11px', color: '#64748b' }}>{t(hint)}</span>
      ) : null}
    </label>
  )
}

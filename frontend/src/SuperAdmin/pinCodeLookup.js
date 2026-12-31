import { useEffect, useRef, useState } from 'react'

export const PIN_MESSAGES = {
  loading: 'Fetching address details...',
  success: 'Address details found.',
  notFound: 'PIN code not found. Please check the PIN code.',
  error: 'Unable to fetch address details. Please retry or enter the address manually.',
}

// In-memory cache to prevent duplicate lookups for the same 6-digit PIN during the session
const pinCache = new Map()

function mapPostalOffices(offices = []) {
  const cleanOffices = offices.filter((o) => o && typeof o === 'object')
  if (cleanOffices.length === 0) return null
  const first = cleanOffices[0]
  const names = [...new Set(cleanOffices.map((o) => String(o.Name || '').trim()).filter(Boolean))]
  const rawBlock = String(first.Block || '').trim()
  const rawDivision = String(first.Division || '').trim()
  const mandal =
    rawBlock && rawBlock.toUpperCase() !== 'NA'
      ? rawBlock
      : rawDivision && rawDivision.toUpperCase() !== 'NA'
        ? rawDivision
        : ''

  return {
    names,
    village: names[0] || '',
    mandal,
    district: String(first.District || '').trim(),
    state: String(first.State || '').trim(),
    country: String(first.Country || 'India').trim() || 'India',
    offices: cleanOffices.map((o) => ({
      name: String(o.Name || '').trim(),
      mandal:
        String(o.Block || '').trim() && String(o.Block || '').trim().toUpperCase() !== 'NA'
          ? String(o.Block).trim()
          : '',
      district: String(o.District || '').trim(),
      state: String(o.State || '').trim(),
    })),
  }
}

/**
 * Fetches dynamic Indian PIN code details.
 * Distinguishes strictly between:
 * - { status: 'ok', data }
 * - { status: 'not_found' }
 * - { status: 'error' } (network / CORS / timeout / HTTP 5xx)
 */
export async function fetchPinCodeDetails(pin, { signal, useDevProxy = false } = {}) {
  const clean = String(pin || '').trim()
  if (!/^[1-9][0-9]{5}$/.test(clean)) {
    return { status: 'invalid' }
  }

  if (pinCache.has(clean)) {
    return { status: 'ok', data: pinCache.get(clean) }
  }

  const urls = useDevProxy
    ? [`/pincode-api/pincode/${clean}`, `https://api.postalpincode.in/pincode/${clean}`]
    : [`https://api.postalpincode.in/pincode/${clean}`]

  let sawNetworkOrServerFailure = false

  for (const url of urls) {
    try {
      const res = await fetch(url, { signal })
      if (signal?.aborted) return { status: 'aborted' }
      if (!res.ok) {
        if (res.status === 404) continue
        sawNetworkOrServerFailure = true
        continue
      }
      const json = await res.json()
      const entry = Array.isArray(json) ? json[0] : null
      if (!entry) {
        sawNetworkOrServerFailure = true
        continue
      }
      if (entry.Status === 'Success' && Array.isArray(entry.PostOffice) && entry.PostOffice.length > 0) {
        const mapped = mapPostalOffices(entry.PostOffice)
        if (mapped) {
          pinCache.set(clean, mapped)
          return { status: 'ok', data: mapped }
        }
      }
      if (entry.Status === 'Error') {
        return { status: 'not_found' }
      }
    } catch (err) {
      if (err?.name === 'AbortError') return { status: 'aborted' }
      sawNetworkOrServerFailure = true
    }
  }

  // Secondary CORS-friendly fallback (Zippopotam)
  try {
    const zRes = await fetch(`https://api.zippopotam.us/in/${clean}`, { signal })
    if (signal?.aborted) return { status: 'aborted' }
    if (zRes.status === 404) {
      return sawNetworkOrServerFailure ? { status: 'error' } : { status: 'not_found' }
    }
    if (!zRes.ok) {
      return { status: 'error' }
    }
    const zData = await zRes.json()
    const places = Array.isArray(zData?.places) ? zData.places : []
    if (places.length === 0) {
      return { status: 'not_found' }
    }
    const first = places[0]
    const names = [...new Set(places.map((pl) => String(pl['place name'] || '').trim()).filter(Boolean))]
    const mapped = {
      names,
      village: names[0] || '',
      // Do not invent Mandal/Taluk when Zippopotam does not provide it
      mandal: '',
      district: String(first['place name'] || '').trim(),
      state: String(first.state || '').trim(),
      country: String(zData.country || 'India').trim() || 'India',
      offices: places.map((pl) => ({
        name: String(pl['place name'] || '').trim(),
        mandal: '',
        district: String(pl['place name'] || '').trim(),
        state: String(pl.state || '').trim(),
      })),
    }
    pinCache.set(clean, mapped)
    return { status: 'ok', data: mapped }
  } catch (err) {
    if (err?.name === 'AbortError') return { status: 'aborted' }
    return { status: 'error' }
  }
}

/**
 * Reusable React hook with 350ms debounce, AbortController stale-response guard,
 * cache reuse, and explicit retry trigger.
 */
export function usePinLookup(pinCode, onFill) {
  const [status, setStatus] = useState({ state: 'idle', text: '' }) // idle | loading | ok | not_found | err
  const [postOffices, setPostOffices] = useState([])
  const [retryNonce, setRetryNonce] = useState(0)
  const onFillRef = useRef(onFill)
  const prevPinRef = useRef(String(pinCode || '').trim())

  useEffect(() => {
    onFillRef.current = onFill
  }, [onFill])

  useEffect(() => {
    const clean = String(pinCode || '').trim()
    const changed = prevPinRef.current !== clean
    prevPinRef.current = clean

    if (!/^[1-9][0-9]{5}$/.test(clean)) {
      queueMicrotask(() => {
        setStatus({ state: 'idle', text: '' })
        setPostOffices([])
        if (changed && clean.length === 0) {
          onFillRef.current?.({
            village: '',
            mandal: '',
            district: '',
            state: '',
            country: 'India',
          }, { cleared: true })
        }
      })
      return undefined
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setStatus({ state: 'loading', text: PIN_MESSAGES.loading })
      const result = await fetchPinCodeDetails(clean, {
        signal: controller.signal,
        useDevProxy: Boolean(import.meta.env?.DEV),
      })
      if (controller.signal.aborted || result.status === 'aborted') return

      if (result.status === 'ok' && result.data) {
        setPostOffices(result.data.names || [])
        setStatus({ state: 'ok', text: PIN_MESSAGES.success })
        onFillRef.current?.(result.data, { resolved: true })
      } else if (result.status === 'not_found') {
        setPostOffices([])
        setStatus({ state: 'not_found', text: PIN_MESSAGES.notFound })
      } else {
        setPostOffices([])
        setStatus({ state: 'err', text: PIN_MESSAGES.error })
      }
    }, 350)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [pinCode, retryNonce])

  const retry = () => setRetryNonce((n) => n + 1)
  return { status, postOffices, retry }
}

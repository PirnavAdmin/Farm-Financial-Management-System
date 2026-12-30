import { useEffect, useRef, useState } from 'react'
import { getProductStockBreakdownApi } from '../services/inventoryService.js'

/**
 * Fetches per-location stock breakdown for the selected inventory product.
 */
export default function useLocationStock(productId, onLocationsLoaded) {
  const [stockState, setStockState] = useState({ loadedForId: null, list: [] })
  const onLoadedRef = useRef(onLocationsLoaded)

  useEffect(() => {
    onLoadedRef.current = onLocationsLoaded
  })

  useEffect(() => {
    if (!productId) return undefined
    let active = true
    getProductStockBreakdownApi(productId)
      .then((res) => {
        if (!active) return
        const list = Array.isArray(res?.locations) ? res.locations : []
        setStockState({ loadedForId: productId, list })
        if (onLoadedRef.current) onLoadedRef.current(list)
      })
      .catch(() => {
        if (active) setStockState({ loadedForId: productId, list: [] })
      })

    return () => { active = false }
  }, [productId])

  const locationStocks = productId && stockState.loadedForId === productId ? stockState.list : []
  const loadingStock = Boolean(productId) && stockState.loadedForId !== productId

  const getLocationEntry = (loc) => {
    if (!loc) return null
    const lower = String(loc).trim().toLowerCase()
    return locationStocks.find((l) => String(l.storageLocation || '').trim().toLowerCase() === lower) || null
  }

  const getAvailableAt = (loc, fallbackGlobal = 0) => {
    const entry = getLocationEntry(loc)
    if (entry) {
      return Math.max(0, (Number(entry.currentStock) || 0) - (Number(entry.reservedStock) || 0))
    }
    return locationStocks.length > 0 ? 0 : Number(fallbackGlobal) || 0
  }

  const getBookAt = (loc, fallbackGlobal = 0) => {
    const entry = getLocationEntry(loc)
    if (entry) {
      return Number(entry.currentStock) || 0
    }
    return locationStocks.length > 0 ? 0 : Number(fallbackGlobal) || 0
  }

  return { locationStocks, loadingStock, getAvailableAt, getBookAt }
}

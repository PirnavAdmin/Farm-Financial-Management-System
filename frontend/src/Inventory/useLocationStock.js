import { useEffect, useRef, useState } from 'react'
import { getProductStockBreakdownApi } from '../services/inventoryService.js'

/**
 * Fetches per-location stock breakdown for the selected inventory product.
 */
export default function useLocationStock(productId, onLocationsLoaded) {
  const [locationStocks, setLocationStocks] = useState([])
  const [loadingStock, setLoadingStock] = useState(false)
  const onLoadedRef = useRef(onLocationsLoaded)
  onLoadedRef.current = onLocationsLoaded

  useEffect(() => {
    let active = true
    if (!productId) {
      setLocationStocks([])
      setLoadingStock(false)
      return () => { active = false }
    }

    setLoadingStock(true)
    getProductStockBreakdownApi(productId)
      .then((res) => {
        if (!active) return
        const list = Array.isArray(res?.locations) ? res.locations : []
        setLocationStocks(list)
        if (onLoadedRef.current) onLoadedRef.current(list)
      })
      .catch(() => {
        if (active) setLocationStocks([])
      })
      .finally(() => {
        if (active) setLoadingStock(false)
      })

    return () => { active = false }
  }, [productId])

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

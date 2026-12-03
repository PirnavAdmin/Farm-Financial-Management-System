import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createPurchase,
  deletePurchase,
  loadInventory,
  updatePurchase
} from '../services/inventoryService'

export default function useInventory(screen) {
  const [records, setRecords] = useState([])
  const [inventory, setInventory] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [farmers, setFarmers] = useState([])
  const [farms, setFarms] = useState([])
  const [crops, setCrops] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [isLocalFallback, setIsLocalFallback] = useState(false)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  const applyData = (data) => {
    setRecords(data.records || [])
    setInventory(data.inventory || [])
    setSuppliers(data.suppliers || [])
    setFarmers(data.farmers || [])
    setFarms(data.farms || [])
    setCrops(data.crops || [])
    setIsLocalFallback(Boolean(data.isLocalFallback))
  }

  const reload = useCallback(async () => {
    try {
      setError('')
      const data = await loadInventory(screen)
      applyData(data)
      return data
    } catch (err) {
      setError(err.friendlyMessage || err.message || 'Unable to load inventory records.')
      throw err
    }
  }, [screen])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    loadInventory(screen)
      .then((data) => {
        if (active) applyData(data)
      })
      .catch((err) => {
        if (active) {
          setError(err.friendlyMessage || err.message || 'Unable to load inventory records.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [screen])

  async function save(values, rawRecord) {
    if (savingRef.current) return false
    savingRef.current = true
    setSaving(true)
    try {
      const purchaseId = rawRecord?.id ?? rawRecord?.purchaseId
      if (purchaseId) {
        await updatePurchase(purchaseId, values, inventory, farms, crops, rawRecord, suppliers, farmers)
      } else {
        await createPurchase(values, inventory, farms, crops, suppliers, farmers)
      }
      await reload()
      setError('')
      return true
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function remove(id) {
    if (screen === 'Purchases') {
      await deletePurchase(id)
      await reload()
      return true
    }
    throw new Error('Delete is not supported for this inventory screen.')
  }

  return { records, inventory, suppliers, farmers, farms, crops, loading, error, isLocalFallback, saving, save, remove, reload }
}

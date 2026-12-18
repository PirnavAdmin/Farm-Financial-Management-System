import TableActionMenu from '../../TableActionMenu'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  EllipsisVertical,
  Eye,
  FileText,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  X
} from 'lucide-react'
import useInventory from '../useInventory'
import { comparePurchaseRecordsAsc, fetchNextPurchaseNoApi } from '../../services/inventoryService'
import { useLocalization } from '../../LocalizationContext.jsx'
import '../inventory.css'
import './purchases.css'

const screenName = 'Purchases'
const fields = [
  'Purchase No',
  'Purchase Date',
  'Supplier',
  'Farm',
  'Crop',
  'Product',
  'Quantity',
  'Rate',
  'Discount',
  'Tax',
  'Total',
  'Payment Status'
]
const PURCHASE_COLUMNS = [
  { key: 'Purchase No', label: 'PURCHASE NO', width: 14, align: 'center' },
  { key: 'Purchase Date', label: 'PURCHASE DATE', width: 9, align: 'center' },
  { key: 'Supplier', label: 'SUPPLIER', width: 10, align: 'left' },
  { key: 'Farm', label: 'FARM', width: 6, align: 'left' },
  { key: 'Crop', label: 'CROP', width: 5, align: 'left' },
  { key: 'Product', label: 'PRODUCT', width: 12, align: 'left' },
  { key: 'Quantity', label: 'QUANTITY', shortLabel: 'QTY', width: 4, align: 'right' },
  { key: 'Rate', label: 'RATE', width: 7, align: 'right' },
  { key: 'Discount', label: 'DISCOUNT', shortLabel: 'DISC.', width: 5, align: 'right' },
  { key: 'Tax', label: 'TAX', width: 5, align: 'right' },
  { key: 'Total', label: 'TOTAL', width: 9, align: 'right' },
  { key: 'Payment Status', label: 'PAYMENT STATUS', width: 9, align: 'center' }
]
const ALL_PAYMENT_STATUSES = 'All payment statuses'
const purchaseNumberFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 20 })
const purchaseCurrencyFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const description = 'Record agricultural input purchases, quantities, costs, and payment status.'

function InventoryField({
  field,
  formValues,
  setFormValues,
  inventory,
  suppliers = [],
  farms = [],
  crops = [],
  cropSeasons = [],
  readOnly = false,
  nextNoLoading = false,
  nextNoError = '',
  onRetryNextNo
}) {
  const { t } = useLocalization()
  const rawValue = formValues[field]
  const value = rawValue === '\u2014' || rawValue === '-' ? '' : (rawValue ?? '')

  const availableCrops = useMemo(() => {
    if (!formValues.Farm || formValues.Farm === '\u2014' || cropSeasons.length === 0) {
      return crops
    }
    const selectedFarm = farms.find((f) => f.farmName === formValues.Farm || String(f.farmId) === String(formValues.Farm))
    const mappedCropIds = new Set(
      cropSeasons
        .filter((cs) => (selectedFarm ? Number(cs.farmId) === Number(selectedFarm.farmId) : cs.farmName === formValues.Farm))
        .map((cs) => Number(cs.cropId))
        .filter((id) => Number.isFinite(id) && id > 0)
    )
    if (mappedCropIds.size === 0) return crops
    const filtered = crops.filter((c) => mappedCropIds.has(Number(c.cropId)))
    return filtered.length > 0 ? filtered : crops
  }, [crops, cropSeasons, farms, formValues.Farm])

  const handleChange = (e) => {
    if (readOnly) return
    const val = e.target.value
    setFormValues((prev) => {
      const next = { ...prev, [field]: val }
      if (field === 'Farm' && cropSeasons.length > 0) {
        const selectedFarm = farms.find((f) => f.farmName === val || String(f.farmId) === String(val))
        const mappedCropIds = new Set(
          cropSeasons
            .filter((cs) => (selectedFarm ? Number(cs.farmId) === Number(selectedFarm.farmId) : cs.farmName === val))
            .map((cs) => Number(cs.cropId))
            .filter((id) => Number.isFinite(id) && id > 0)
        )
        if (mappedCropIds.size > 0) {
          const validCrops = crops.filter((c) => mappedCropIds.has(Number(c.cropId)))
          if (validCrops.length > 0 && !validCrops.some((c) => c.cropName === next.Crop)) {
            next.Crop = validCrops[0].cropName
          }
        }
      }
      if (field === 'Product') {
        const matched = inventory.find((item) => item.itemName === val || String(item.inventoryId) === val)
        if (matched?.standardCost !== undefined && matched?.standardCost !== null) {
          next.Rate = String(matched.standardCost)
        }
        if (matched?.supplier && !prev.Supplier) {
          next.Supplier = matched.supplier
        }
      }
      if (field === 'Product' || field === 'Quantity' || field === 'Rate' || field === 'Discount' || field === 'Tax') {
        const q = Number(field === 'Quantity' ? val : next.Quantity) || 0
        const r = Number(field === 'Rate' ? val : next.Rate) || 0
        const d = Number(field === 'Discount' ? val : next.Discount) || 0
        const tVal = Number(field === 'Tax' ? val : next.Tax) || 0
        next.Total = q > 0 ? String(Math.max(0, q * r - d + tVal).toFixed(2)) : ''
      }
      return next
    })
  }

  if (readOnly) {
    const displayVal = field.toLowerCase().includes('date') && /^\d{4}-\d{2}-\d{2}/.test(String(value))
      ? String(value).slice(0, 10)
      : (value === '' ? '—' : String(value))
    return <input name={field} value={displayVal} readOnly disabled />
  }

  if (field === 'Supplier' && suppliers.length > 0) {
    return (
      <select name={field} value={value} required onChange={handleChange}>
        <option value="">{t('Select supplier')}</option>
        {suppliers.map((s) => (
          <option key={s.supplierId} value={s.supplierName}>
            {s.supplierName}
          </option>
        ))}
      </select>
    )
  }

  if (field === 'Product') {
    return (
      <select name={field} value={value} required onChange={handleChange}>
        <option value="">{t('Select product')}</option>
        {inventory.map((item) => (
          <option key={item.inventoryId} value={item.itemName}>
            {item.itemName} (#{item.inventoryId})
          </option>
        ))}
      </select>
    )
  }

  if (field === 'Farm') {
    return (
      <select name={field} value={value} onChange={handleChange}>
        <option value="">{t('Select farm (optional)')}</option>
        {farms.map((f) => (
          <option key={f.farmId} value={f.farmName}>
            {f.farmName}
          </option>
        ))}
      </select>
    )
  }

  if (field === 'Crop') {
    return (
      <select name={field} value={value} onChange={handleChange}>
        <option value="">{t('Select crop (optional)')}</option>
        {availableCrops.map((c) => (
          <option key={c.cropId} value={c.cropName}>
            {c.cropName} {c.cropType ? `(${c.cropType})` : ''}
          </option>
        ))}
      </select>
    )
  }

  if (field === 'Payment Status') {
    return (
      <select name={field} value={value || 'Pending'} onChange={handleChange}>
        <option value="Pending">{t('Pending')}</option>
        <option value="Paid">{t('Paid')}</option>
        <option value="Part Paid">{t('Part Paid')}</option>
        <option value="Overdue">{t('Overdue')}</option>
      </select>
    )
  }

  if (field === 'Purchase No') {
    return (
      <>
        <input
          name={field}
          value={value}
          readOnly
          placeholder={
            nextNoLoading
              ? t('Loading next number...')
              : nextNoError
                ? t('Unavailable — retry below')
                : t('PUR-YYYYMMDD-NNNN')
          }
        />
        {nextNoError && (
          <div className="field-error" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '4px' }}>
            <span>{nextNoError}</span>
            {onRetryNextNo && (
              <button
                type="button"
                className="inv-secondary-btn"
                onClick={onRetryNextNo}
                disabled={nextNoLoading}
                style={{ height: '24px', padding: '0 8px', fontSize: '11px', flexShrink: 0 }}
              >
                {nextNoLoading ? t('Retrying...') : t('Retry')}
              </button>
            )}
          </div>
        )}
      </>
    )
  }

  if (field === 'Total') {
    return <input name={field} value={value} readOnly placeholder={t('Auto calculated (Qty × Rate)')} />
  }

  if (field === 'Quantity' || field === 'Rate' || field === 'Discount' || field === 'Tax') {
    const isRequired = field === 'Quantity' || field === 'Rate'
    return (
      <input
        name={field}
        type="number"
        step="any"
        min={field === 'Quantity' ? '0.001' : '0'}
        value={value}
        required={isRequired}
        placeholder={`${t('Enter')} ${t(field).toLowerCase()}`}
        onChange={handleChange}
      />
    )
  }

  const dateValue = /^\d{4}-\d{2}-\d{2}/.test(value)
    ? value.slice(0, 10)
    : value

  return (
    <input
      name={field}
      type={field.toLowerCase().includes('date') ? 'date' : 'text'}
      value={field.toLowerCase().includes('date') ? dateValue : value}
      placeholder={`${t('Enter')} ${t(field).toLowerCase()}`}
      onChange={handleChange}
    />
  )
}

function InventoryModal({ values, editing, viewing, onClose, onSave, inventory, suppliers, farms, crops, cropSeasons, saving }) {
  const { t } = useLocalization()
  const shouldFetchPreview = !editing && !viewing && !values['Purchase No']
  const [formValues, setFormValues] = useState(() => ({ ...values }))
  const [modalError, setModalError] = useState('')
  const [nextNoLoading, setNextNoLoading] = useState(shouldFetchPreview)
  const [nextNoError, setNextNoError] = useState('')
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const formatNextNoError = useCallback((err) => {
    const status = err?.statusCode || err?.response?.status
    if (status === 404) {
      return t('Preview API /api/Purchases/next-number returned 404 on the connected backend.')
    }
    if (status === 401) {
      return t('Session expired (401). Sign in again to fetch next Purchase No.')
    }
    return err?.friendlyMessage || err?.message || t('Failed to fetch next Purchase No.')
  }, [t])

  const loadNextPurchaseNo = useCallback(async () => {
    setNextNoLoading(true)
    setNextNoError('')
    try {
      const nextNo = await fetchNextPurchaseNoApi()
      if (mountedRef.current && nextNo) {
        setFormValues((prev) => ({ ...prev, 'Purchase No': nextNo }))
      }
    } catch (err) {
      if (mountedRef.current) {
        setNextNoError(formatNextNoError(err))
      }
    } finally {
      if (mountedRef.current) {
        setNextNoLoading(false)
      }
    }
  }, [formatNextNoError])

  useEffect(() => {
    if (!shouldFetchPreview) return undefined
    let active = true
    fetchNextPurchaseNoApi()
      .then((nextNo) => {
        if (active && nextNo) {
          setFormValues((prev) => ({ ...prev, 'Purchase No': nextNo }))
        }
      })
      .catch((err) => {
        if (active) {
          setNextNoError(formatNextNoError(err))
        }
      })
      .finally(() => {
        if (active) {
          setNextNoLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [shouldFetchPreview, formatNextNoError])

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form
        className="user-modal"
        onSubmit={async (event) => {
          event.preventDefault()
          if (viewing) {
            onClose()
            return
          }
          setModalError('')
          try {
            await onSave(formValues)
          } catch (err) {
            setModalError(err?.friendlyMessage || err?.message || 'Unable to save purchase record.')
          }
        }}
      >
        <header className="modal-header">
          <div>
            <span>INVENTORY / {screenName.toUpperCase()}</span>
            <h2>
              {viewing
                ? `Purchase #${values['Purchase No'] || ''}`
                : editing
                  ? `Edit Purchase #${values['Purchase No'] || ''}`
                  : t('Add Purchase Record')}
            </h2>
            <p>
              {viewing
                ? 'Purchase voucher details, quantities, tax, and payment status.'
                : 'Enter purchase details, farm, crop, costs, and payment status.'}
            </p>
          </div>
          <button type="button" className="modal-close" aria-label={t('Close dialog')} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="modal-body">
          {modalError && (
            <div className="inv-form-error" role="alert" style={{ marginTop: '14px' }}>
              <span>{modalError}</span>
            </div>
          )}
          <div className="form-section">
            <div className="form-grid">
              {fields.map((field) => (
                <label
                  className={['Description', 'Remarks', 'Reason'].includes(field) ? 'field-wide' : ''}
                  key={field}
                >
                  {t(field)}
                  <InventoryField
                    field={field}
                    formValues={formValues}
                    setFormValues={(updater) => {
                      setModalError('')
                      setFormValues(updater)
                    }}
                    inventory={inventory}
                    suppliers={suppliers}
                    farms={farms}
                    crops={crops}
                    cropSeasons={cropSeasons}
                    readOnly={Boolean(viewing)}
                    nextNoLoading={nextNoLoading}
                    nextNoError={nextNoError}
                    onRetryNextNo={loadNextPurchaseNo}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
        <footer className="modal-footer">
          <span>{viewing ? t('Read-only purchase record summary.') : t('Fields follow the backend purchase schema.')}</span>
          <div>
            <button type="button" onClick={onClose}>
              {viewing ? t('Close') : t('Cancel')}
            </button>
            {!viewing && (
              <button className="save-button" type="submit" disabled={saving}>
                {saving ? t('Saving...') : (editing ? t('Update Purchase') : t('Save Record'))}
              </button>
            )}
          </div>
        </footer>
      </form>
    </div>
  )
}

export default function Purchases() {
  const { t } = useLocalization()
  const { records, inventory, suppliers, farms, crops, cropSeasons, loading, error, saving, save, remove, reload } = useInventory(screenName)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [paymentStatus, setPaymentStatus] = useState(ALL_PAYMENT_STATUSES)
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  const filtered = useMemo(() => {
    return records
      .filter((record) => {
        const matchesText = fields
          .map((field) => record[field] ?? '')
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase())
        return matchesText && (paymentStatus === ALL_PAYMENT_STATUSES || record['Payment Status'] === paymentStatus)
      })
      .sort(comparePurchaseRecordsAsc)
  }, [records, query, paymentStatus])

  function resetFilters() {
    setQuery('')
    setPaymentStatus(ALL_PAYMENT_STATUSES)
    setPage(1)
  }

  const pageSize = 5
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  async function saveRecord(values) {
    const isEdit = Boolean(modal?.isEdit)
    const saved = await save(values, modal?.rawRecord)
    if (saved) {
      const savedNo = saved?.purchaseNo || modal?.rawRecord?.purchaseNo || values['Purchase No'] || ''
      setModal(null)
      setToast({
        message: isEdit
          ? `${t('Purchase')} ${savedNo} ${t('updated successfully.')}`.replace(/\s+/g, ' ').trim()
          : `${t('Purchase record')} ${savedNo ? `(${savedNo}) ` : ''}${t('saved successfully.')}`,
        isError: false
      })
    }
  }

  async function deleteRecord(record) {
    const purchaseId = record._raw?.id ?? record._raw?.purchaseId ?? record['Purchase No']
    const displayNo = record['Purchase No'] || purchaseId
    if (!purchaseId) return
    const confirmMsg = `${t('Are you sure you want to delete Purchase')} #${displayNo} (${record.Product})?`
    if (!window.confirm(confirmMsg)) return
    try {
      await remove(purchaseId)
      setToast({ message: `${t('Purchase')} #${displayNo} ${t('deleted successfully.')}`, isError: false })
    } catch (err) {
      setToast({ message: err.friendlyMessage || err.message || t('Failed to delete purchase record.'), isError: true })
    }
  }

  return (
    <div className="inv-page purchases-page">
      <div className="inv-header">
        <div className="inv-breadcrumb">
          <span>{t('INVENTORY')}</span>
          <span>/</span>
          <strong>{t(screenName.toUpperCase())}</strong>
        </div>
        <div className="inv-header-center">
          <h1><ShoppingBag size={24} aria-hidden="true" /> <span>{t(screenName)}</span></h1>
          <p>{t(description)}</p>
        </div>
        <div className="inv-header-actions">
          <button
            className="inv-primary-btn purchases-add"
            type="button"
            onClick={() => {
              setModal({
                isEdit: false,
                rawRecord: null,
                values: {
                  'Purchase No': '',
                  'Purchase Date': new Date().toISOString().slice(0, 10),
                  Supplier: suppliers[0]?.supplierName || '',
                  Farm: farms[0]?.farmName || '',
                  Crop: crops[0]?.cropName || '',
                  Product: inventory[0]?.itemName || '',
                  Quantity: '',
                  Rate: inventory[0]?.standardCost != null ? String(inventory[0].standardCost) : '',
                  Discount: '',
                  Tax: '',
                  Total: '',
                  'Payment Status': 'Pending'
                }
              })
            }}
          >
            <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
            <span>{t('Add Purchase')}</span>
          </button>
        </div>
      </div>

      <div className="inv-stats-grid inv-stats-grid-3">
        <article className="inv-stat-card">
          <span className="inv-stat-icon purchases-stat-icon" aria-hidden="true">
            <Package size={20} strokeWidth={2} />
          </span>
          <div className="inv-stat-info">
            <small>{t('TOTAL RECORDS')}</small>
            <strong>{records.length}</strong>
            <span className="stat-hint">{t('In this workspace')}</span>
          </div>
        </article>
        <article className="inv-stat-card">
          <span className="inv-stat-icon purchases-stat-icon" aria-hidden="true">
            <FileText size={20} strokeWidth={2} />
          </span>
          <div className="inv-stat-info">
            <small>{t('ROWS ON PAGE')}</small>
            <strong>{pageRows.length}</strong>
            <span className="stat-hint">{t('Currently displayed')}</span>
          </div>
        </article>
        <article className="inv-stat-card">
          <span className="inv-stat-icon purchases-stat-icon" aria-hidden="true">
            <Search size={20} strokeWidth={2} />
          </span>
          <div className="inv-stat-info">
            <small>{t('MATCHING FILTERS')}</small>
            <strong>{filtered.length}</strong>
            <span className="stat-hint">{t('Search results')}</span>
          </div>
        </article>
      </div>

      <section className="inv-panel">
        <div className="inv-toolbar purchases-toolbar">
          <div className="inv-search">
            <Search size={18} aria-hidden="true" />
            <input
              aria-label={t(`Search ${screenName}`)}
              placeholder={t(`Search ${screenName.toLowerCase()}...`)}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
            />
          </div>
          <button
            className="inv-reset-btn purchases-filters-toggle"
            type="button"
            popoverTarget="purchase-payment-filters"
          >
            {t('Filters')}
            <ChevronDown size={14} className="purchases-filters-chevron" aria-hidden="true" />
          </button>
          <div className="purchases-filters" id="purchase-payment-filters" popover="auto">
            <fieldset>
              <legend>{t('Payment status')}</legend>
              <div className="purchases-filter-options">
                {[...new Set([ALL_PAYMENT_STATUSES, 'Paid', 'Part Paid', 'Pending', 'Overdue', ...records.map((record) => record['Payment Status']).filter(Boolean)])].map((status) => (
                  <label key={status}>
                    <input
                      type="radio"
                      name="purchase-payment-status"
                      checked={paymentStatus === status}
                      onChange={() => {
                        setPaymentStatus(status)
                        setPage(1)
                      }}
                    />
                    <span>{status === ALL_PAYMENT_STATUSES ? t('All') : t(status)}</span>
                    <span className="purchases-filter-count">
                      {status === ALL_PAYMENT_STATUSES ? records.length : records.filter((record) => record['Payment Status'] === status).length}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <button className="purchases-filter-action" type="button" onClick={resetFilters}>
              <RotateCcw size={16} aria-hidden="true" />
              {t('Reset Filters')}
            </button>
            <button className="purchases-filter-action" type="button" disabled={loading} onClick={() => reload().catch(() => {})}>
              <RefreshCw size={16} aria-hidden="true" />
              {t('Refresh')}
            </button>
          </div>
        </div>

        <div className="purchases-table-wrap" role="region" aria-label={t('Purchase records')} tabIndex={0}>
          <table className="inv-table purchases-table" aria-label={t('Purchases')} role="table">
            <colgroup>
              {PURCHASE_COLUMNS.map((col) => (
                <col key={col.key} style={{ width: `${col.width}%` }} />
              ))}
              <col style={{ width: '5%' }} />
            </colgroup>
            <thead role="rowgroup">
              <tr role="row">
                {PURCHASE_COLUMNS.map((col) => (
                  <th role="columnheader" scope="col" key={col.key} className={`col-align-${col.align}`} aria-label={col.shortLabel ? t(col.label) : undefined} title={col.shortLabel ? t(col.label) : undefined}>
                    {t(col.shortLabel || col.label)}
                  </th>
                ))}
                <th role="columnheader" scope="col" className="col-align-center purchases-actions-col">{t('ACTIONS')}</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {pageRows.map((record) => {
                const index = records.indexOf(record)
                return (
                  <tr role="row" key={`${screenName}-${index}`}>
                    {PURCHASE_COLUMNS.map((col) => {
                      const field = col.key
                      const rawCellVal = record[field]
                      const numberFormat = field === 'Rate' || field === 'Total' ? purchaseCurrencyFormat : purchaseNumberFormat
                      const displayVal =
                        rawCellVal !== undefined && rawCellVal !== null && rawCellVal !== ''
                          ? col.align === 'right' && Number.isFinite(Number(rawCellVal))
                            ? numberFormat.format(Number(rawCellVal))
                            : rawCellVal
                          : '\u2014'
                      const extraClass =
                        field === 'Purchase No'
                          ? 'user-id purchase-code'
                          : field === 'Product'
                          ? 'inv-product-name'
                          : field === 'Total'
                          ? 'purchase-total'
                          : ''

                      return (
                        <td
                          role="cell"
                          key={field}
                          className={`col-align-${col.align} ${extraClass}`.trim()}
                          title={field !== 'Payment Status' ? String(displayVal) : undefined}
                        >
                          <span className="purchases-cell-label" aria-hidden="true">{t(col.label)}</span>
                          {field === 'Payment Status' ? (
                            <span
                              className={`status-badge ${
                                record[field] === 'Paid'
                                  ? 'active'
                                  : record[field] === 'Part Paid'
                                  ? 'part-paid'
                                  : record[field] === 'Overdue'
                                  ? 'overdue'
                                  : 'inactive'
                              }`}
                            >
                              <i />
                              {t(record[field] || 'Pending')}
                            </span>
                          ) : (
                            <span className={col.align === 'left' ? undefined : 'purchases-compact-value'}>{displayVal}</span>
                          )}
                        </td>
                      )
                    })}
                    <td role="cell" className="col-align-center purchases-actions-col">
                      <span className="purchases-cell-label" aria-hidden="true">{t('Actions')}</span>
                      <div className="user-actions">
                        <TableActionMenu
                          ariaLabel={`${t('Actions for Purchase')} #${record['Purchase No'] || ''}`}
                          buttonClassName="purchases-action-btn"
                          items={[
                            {
                              label: t('View Details'),
                              type: 'view',
                              icon: <Eye size={18} aria-hidden="true" />,
                              onClick: () => {
                                setModal({
                                  isEdit: false,
                                  isView: true,
                                  rawRecord: record._raw,
                                  values: { ...record }
                                })
                              }
                            },
                            {
                              label: t('Edit Purchase'),
                              type: 'edit',
                              icon: <Pencil size={18} aria-hidden="true" />,
                              onClick: () => {
                                setModal({
                                  isEdit: true,
                                  isView: false,
                                  rawRecord: record._raw,
                                  values: { ...record }
                                })
                              }
                            },
                            {
                              label: t('Delete Purchase'),
                              type: 'delete',
                              icon: <Trash2 size={18} aria-hidden="true" />,
                              danger: true,
                              onClick: () => deleteRecord(record)
                            }
                          ]}
                        >
                          <EllipsisVertical size={18} aria-hidden="true" />
                        </TableActionMenu>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {pageRows.length === 0 && (
                <tr role="row">
                  <td role="cell" colSpan={PURCHASE_COLUMNS.length + 1}>
                    <div className="inv-empty">
                      <span className="inv-empty-icon" aria-hidden="true">
                        <Search size={22} strokeWidth={2} />
                      </span>
                      <strong>
                        {loading
                          ? t('Loading inventory...')
                          : error
                          ? t('Unable to load inventory')
                          : t(`No ${screenName.toLowerCase()} records found`)}
                      </strong>
                      <p>{error || t('Add a record or change your search.')}</p>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {error && (
                          <button
                            className="inv-secondary-btn"
                            type="button"
                            onClick={() => reload().catch(() => {})}
                          >
                            {t('Retry')}
                          </button>
                        )}
                        <button
                          className="inv-secondary-btn"
                          type="button"
                          onClick={resetFilters}
                        >
                          {t('Clear filters')}
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="inv-table-footer">
          <span>
            {t('Showing')}{' '}
            <strong>
              {filtered.length ? (currentPage - 1) * pageSize + 1 : 0}&ndash;
              {Math.min(currentPage * pageSize, filtered.length)}
            </strong>{' '}
            {t('of')} <strong>{filtered.length}</strong> {t('records')}
          </span>
          <div className="inv-pagination">
            <button
              type="button"
              aria-label={t('Previous page')}
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            {Array.from({ length: pageCount }, (_, idx) => (
              <button
                type="button"
                className={currentPage === idx + 1 ? 'active' : ''}
                key={idx}
                onClick={() => setPage(idx + 1)}
              >
                {idx + 1}
              </button>
            ))}
            <button
              type="button"
              aria-label={t('Next page')}
              disabled={currentPage === pageCount}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      <div className="users-disclaimer">
        {loading
          ? t('Connecting to the inventory backend…')
          : error
            ? t('Live backend unavailable.')
            : t('Live backend synced • Purchase records update backend inventory.')}
      </div>

      {modal && (
        <InventoryModal
          values={modal.values}
          editing={modal.isEdit}
          viewing={modal.isView}
          onClose={() => setModal(null)}
          onSave={saveRecord}
          inventory={inventory}
          suppliers={suppliers}
          farms={farms}
          crops={crops}
          cropSeasons={cropSeasons}
          saving={saving}
        />
      )}

      {toast && (
        <div
          className="user-toast"
          role={toast.isError ? 'alert' : 'status'}
          style={toast.isError ? { borderColor: '#fecaca', color: '#b91c1c' } : undefined}
        >
          <span style={toast.isError ? { background: '#dc2626' } : undefined}>
            {toast.isError ? '!' : '✓'}
          </span>
          {toast.message}
          <button type="button" aria-label={t('Dismiss notification')} onClick={() => setToast(null)}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}

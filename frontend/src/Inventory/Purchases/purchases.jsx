import TableActionMenu from '../../TableActionMenu'
import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  EllipsisVertical,
  FileText,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  X
} from 'lucide-react'
import useInventory from '../useInventory'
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
  { key: 'Purchase No', label: 'PURCHASE NO', width: 150, align: 'center', nowrap: true },
  { key: 'Purchase Date', label: 'PURCHASE DATE', width: 140, align: 'center', nowrap: true },
  { key: 'Supplier', label: 'SUPPLIER', width: 180, align: 'left', nowrap: false },
  { key: 'Farm', label: 'FARM', width: 195, align: 'left', nowrap: false },
  { key: 'Crop', label: 'CROP', width: 140, align: 'left', nowrap: false },
  { key: 'Product', label: 'PRODUCT', width: 215, align: 'left', nowrap: false },
  { key: 'Quantity', label: 'QUANTITY', width: 105, align: 'right', nowrap: true },
  { key: 'Rate', label: 'RATE', width: 125, align: 'right', nowrap: true },
  { key: 'Discount', label: 'DISCOUNT', width: 105, align: 'right', nowrap: true },
  { key: 'Tax', label: 'TAX', width: 85, align: 'right', nowrap: true },
  { key: 'Total', label: 'TOTAL', width: 140, align: 'right', nowrap: true },
  { key: 'Payment Status', label: 'PAYMENT STATUS', width: 150, align: 'center', nowrap: true }
]
const ACTIONS_COLUMN_WIDTH = 96
const description = 'Record agricultural input purchases, quantities, costs, and payment status.'

function InventoryField({ field, formValues, setFormValues, inventory, suppliers = [], farms = [], crops = [] }) {
  const rawValue = formValues[field]
  const value = rawValue === '\u2014' || rawValue === '-' ? '' : (rawValue ?? '')

  const handleChange = (e) => {
    const val = e.target.value
    setFormValues((prev) => {
      const next = { ...prev, [field]: val }
      if (field === 'Quantity' || field === 'Rate' || field === 'Discount' || field === 'Tax') {
        const q = Number(field === 'Quantity' ? val : next.Quantity) || 0
        const r = Number(field === 'Rate' ? val : next.Rate) || 0
        const d = Number(field === 'Discount' ? val : next.Discount) || 0
        const t = Number(field === 'Tax' ? val : next.Tax) || 0
        next.Total = q > 0 ? String(Math.max(0, q * r - d + t).toFixed(2)) : ''
      }
      if (field === 'Product') {
        const matched = inventory.find((item) => item.itemName === val || String(item.inventoryId) === val)
        if (matched?.standardCost && !next.Rate) {
          next.Rate = String(matched.standardCost)
        }
        if (matched?.supplier && !next.Supplier) {
          next.Supplier = matched.supplier
        }
      }
      return next
    })
  }

  if (field === 'Supplier' && suppliers.length > 0) {
    return (
      <select name={field} value={value} required onChange={handleChange}>
        <option value="">Select supplier</option>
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
        <option value="">Select product</option>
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
        <option value="">Select farm (optional)</option>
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
        <option value="">Select crop (optional)</option>
        {crops.map((c) => (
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
        <option value="Pending">Pending</option>
        <option value="Paid">Paid</option>
        <option value="Part Paid">Part Paid</option>
        <option value="Overdue">Overdue</option>
      </select>
    )
  }

  if (field === 'Purchase No') {
    return <input name={field} value={value} readOnly placeholder="Generated on save" />
  }

  if (field === 'Total') {
    return <input name={field} value={value} readOnly placeholder="Auto calculated (Qty × Rate)" />
  }

  if (field === 'Quantity' || field === 'Rate') {
    return (
      <input
        name={field}
        type="number"
        step="any"
        min="0"
        value={value}
        required
        placeholder={`Enter ${field.toLowerCase()}`}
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
      placeholder={`Enter ${field.toLowerCase()}`}
      onChange={handleChange}
    />
  )
}

function InventoryModal({ values, editing, onClose, onSave, inventory, suppliers, farms, crops, saving }) {
  const [formValues, setFormValues] = useState(() => ({ ...values }))

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form
        className="user-modal"
        onSubmit={(event) => {
          event.preventDefault()
          onSave(formValues)
        }}
      >
        <header className="modal-header">
          <div>
            <span>INVENTORY / {screenName.toUpperCase()}</span>
            <h2>{editing ? `Edit Purchase #${values['Purchase No'] || ''}` : 'Add Purchase Record'}</h2>
            <p>Enter purchase details, farm, crop, costs, and payment status.</p>
          </div>
          <button type="button" className="modal-close" aria-label="Close dialog" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="modal-body">
          <div className="form-section">
            <div className="form-grid">
              {fields.map((field) => (
                <label
                  className={['Description', 'Remarks', 'Reason'].includes(field) ? 'field-wide' : ''}
                  key={field}
                >
                  {field}
                  <InventoryField
                    field={field}
                    formValues={formValues}
                    setFormValues={setFormValues}
                    inventory={inventory}
                    suppliers={suppliers}
                    farms={farms}
                    crops={crops}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
        <footer className="modal-footer">
          <span>Fields follow the backend purchase schema.</span>
          <div>
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="save-button" type="submit" disabled={saving}>
              {saving ? 'Saving...' : (editing ? 'Update Purchase' : 'Save Record')}
            </button>
          </div>
        </footer>
      </form>
    </div>
  )
}

export default function Purchases() {
  const { records, inventory, suppliers, farms, crops, loading, error, isLocalFallback, saving, save, remove, reload } = useInventory(screenName)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [paymentStatus, setPaymentStatus] = useState('All payment statuses')
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(''), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  const filtered = useMemo(() => {
    return records.filter((record) => {
      const matchesText = fields
        .map((field) => record[field] ?? '')
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase())
      return matchesText && (paymentStatus === 'All payment statuses' || record['Payment Status'] === paymentStatus)
    })
  }, [records, query, paymentStatus])

  const pageSize = 5
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  async function saveRecord(values) {
    try {
      const isEdit = Boolean(modal?.isEdit)
      const success = await save(values, modal?.rawRecord)
      if (success) {
        setModal(null)
        setToast(isEdit ? `Purchase ${modal?.rawRecord?.purchaseNo || ''} updated successfully.` : 'Purchase record saved successfully.')
      }
    } catch (err) {
      setToast(err.friendlyMessage || err.message)
    }
  }

  async function deleteRecord(record) {
    const purchaseId = record._raw?.id ?? record._raw?.purchaseId ?? record['Purchase No']
    const displayNo = record['Purchase No'] || purchaseId
    if (!purchaseId) return
    const confirmMsg = `Are you sure you want to delete Purchase #${displayNo} (${record.Product})?`
    if (!window.confirm(confirmMsg)) return
    try {
      await remove(purchaseId)
      setToast(`Purchase #${displayNo} deleted successfully.`)
    } catch (err) {
      setToast(err.friendlyMessage || err.message)
    }
  }

  return (
    <div className="inv-page purchases-page">
      <div className="inv-header">
        <div className="inv-breadcrumb">
          <span>INVENTORY</span>
          <span>/</span>
          <strong>{screenName.toUpperCase()}</strong>
        </div>
        <div className="inv-header-center">
          <h1><ShoppingBag size={24} aria-hidden="true" /> <span>{screenName}</span></h1>
          <p>{description}</p>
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
                  Rate: inventory[0]?.standardCost ? String(inventory[0].standardCost) : '',
                  Discount: '',
                  Tax: '',
                  Total: '',
                  'Payment Status': 'Pending'
                }
              })
            }}
          >
            <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
            <span>Add Purchase</span>
          </button>
        </div>
      </div>

      <div className="inv-stats-grid inv-stats-grid-3">
        <article className="inv-stat-card">
          <span className="inv-stat-icon purchases-stat-icon" aria-hidden="true">
            <Package size={20} strokeWidth={2} />
          </span>
          <div className="inv-stat-info">
            <small>TOTAL RECORDS</small>
            <strong>{records.length}</strong>
            <span className="stat-hint">In this workspace</span>
          </div>
        </article>
        <article className="inv-stat-card">
          <span className="inv-stat-icon purchases-stat-icon" aria-hidden="true">
            <FileText size={20} strokeWidth={2} />
          </span>
          <div className="inv-stat-info">
            <small>ROWS ON PAGE</small>
            <strong>{pageRows.length}</strong>
            <span className="stat-hint">Currently displayed</span>
          </div>
        </article>
        <article className="inv-stat-card">
          <span className="inv-stat-icon purchases-stat-icon" aria-hidden="true">
            <Search size={20} strokeWidth={2} />
          </span>
          <div className="inv-stat-info">
            <small>MATCHING FILTERS</small>
            <strong>{filtered.length}</strong>
            <span className="stat-hint">Search results</span>
          </div>
        </article>
      </div>

      <section className="inv-panel">
        <div className="inv-toolbar">
          <div className="inv-search">
            <Search size={18} aria-hidden="true" />
            <input
              aria-label={`Search ${screenName}`}
              placeholder={`Search ${screenName.toLowerCase()}...`}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
            />
          </div>
          <div className="inv-toolbar-controls">
            {fields.includes('Payment Status') && (
              <select
                aria-label="Filter by payment status"
                value={paymentStatus}
                onChange={(event) => {
                  setPaymentStatus(event.target.value)
                  setPage(1)
                }}
              >
                <option>All payment statuses</option>
                {[...new Set(['Paid', 'Part Paid', 'Pending', 'Overdue', ...records.map((record) => record['Payment Status']).filter(Boolean)])].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            )}
            <button
              className="inv-reset-btn"
              type="button"
              onClick={() => {
                setQuery('')
                setPaymentStatus('All payment statuses')
                setPage(1)
              }}
            >
              <RotateCcw size={18} strokeWidth={2} aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          </div>
        </div>

        <div className="inv-table-wrap" tabIndex={0} role="region" aria-label="Purchases table">
          <table className="inv-table purchases-table" style={{ minWidth: PURCHASE_COLUMNS.reduce((width, column) => width + column.width, ACTIONS_COLUMN_WIDTH) }}>
            <colgroup>
              {PURCHASE_COLUMNS.map((col) => (
                <col key={col.key} style={{ width: `${col.width}px` }} />
              ))}
              <col style={{ width: `${ACTIONS_COLUMN_WIDTH}px` }} />
            </colgroup>
            <thead>
              <tr>
                {PURCHASE_COLUMNS.map((col) => (
                  <th scope="col" key={col.key} className={`col-align-${col.align}`}>
                    {col.label}
                  </th>
                ))}
                <th scope="col" className="col-align-center purchases-actions-col">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((record) => {
                const index = records.indexOf(record)
                return (
                  <tr key={`${screenName}-${index}`}>
                    {PURCHASE_COLUMNS.map((col) => {
                      const field = col.key
                      const rawCellVal = record[field]
                      const displayVal =
                        rawCellVal !== undefined && rawCellVal !== null && rawCellVal !== ''
                          ? rawCellVal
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
                          key={field}
                          className={`col-align-${col.align} ${col.nowrap ? 'cell-nowrap' : ''} ${extraClass}`.trim()}
                          title={field !== 'Payment Status' ? String(displayVal) : undefined}
                        >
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
                              {record[field] || 'Pending'}
                            </span>
                          ) : (
                            displayVal
                          )}
                        </td>
                      )
                    })}
                    <td className="col-align-center purchases-actions-col">
                      <div className="user-actions">
                        <TableActionMenu
                          ariaLabel={`Actions for Purchase #${record['Purchase No'] || ''}`}
                          buttonClassName="purchases-action-btn"
                          items={[
                            {
                              label: 'Edit Purchase',
                              type: 'edit',
                              icon: <Pencil size={18} aria-hidden="true" />,
                              onClick: () => {
                                setModal({
                                  isEdit: true,
                                  rawRecord: record._raw,
                                  values: { ...record }
                                })
                              }
                            },
                            {
                              label: 'Delete Purchase',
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
                <tr>
                  <td colSpan={PURCHASE_COLUMNS.length + 1}>
                    <div className="inv-empty">
                      <span className="inv-empty-icon" aria-hidden="true">
                        <Search size={22} strokeWidth={2} />
                      </span>
                      <strong>
                        {loading
                          ? 'Loading inventory...'
                          : error
                          ? 'Unable to load inventory'
                          : `No ${screenName.toLowerCase()} records found`}
                      </strong>
                      <p>{error || 'Add a record or change your search.'}</p>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {error && (
                          <button
                            className="inv-secondary-btn"
                            type="button"
                            onClick={() => reload().catch(() => {})}
                          >
                            Retry
                          </button>
                        )}
                        <button
                          className="inv-secondary-btn"
                          type="button"
                          onClick={() => {
                            setQuery('')
                            setPaymentStatus('All payment statuses')
                            setPage(1)
                          }}
                        >
                          Clear filters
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
            Showing{' '}
            <strong>
              {filtered.length ? (currentPage - 1) * pageSize + 1 : 0}&ndash;
              {Math.min(currentPage * pageSize, filtered.length)}
            </strong>{' '}
            of <strong>{filtered.length}</strong> records
          </span>
          <div className="inv-pagination">
            <button
              type="button"
              aria-label="Previous page"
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
              aria-label="Next page"
              disabled={currentPage === pageCount}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      <div className="users-disclaimer">
        {isLocalFallback ? (
          <>Offline preview mode <span>&bull;</span> Changes saved in this browser.</>
        ) : (
          <>Live backend synced <span>&bull;</span> Purchase records update backend inventory.</>
        )}
      </div>

      {modal && (
        <InventoryModal
          values={modal.values}
          editing={modal.isEdit}
          onClose={() => setModal(null)}
          onSave={saveRecord}
          inventory={inventory}
          suppliers={suppliers}
          farms={farms}
          crops={crops}
          saving={saving}
        />
      )}

      {toast && (
        <div className="user-toast" role="status">
          <span>&#10003;</span>
          {toast}
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast('')}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}

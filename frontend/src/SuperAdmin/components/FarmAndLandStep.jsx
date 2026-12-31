import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, MapPin, Plus, RefreshCw, Trash2 } from 'lucide-react'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import { usePinLookup } from '../pinCodeLookup.js'
import {
  AREA_UNITS,
  OWNERSHIP_TYPES,
  PAYMENT_FREQUENCIES,
  calculateLandSummary,
  createEmptyFarm,
  createEmptyParcel,
  formatAcres,
} from '../farmLandUtils.js'
import { sanitizePinCodeInput } from '../superAdminCompanyUtils.js'

function FarmPinLookupField({ farm, error, onUpdateFarm }) {
  const { status, postOffices, retry } = usePinLookup(farm.pinCode, (filled, meta) => {
    if (meta?.cleared) return
    onUpdateFarm(farm.id, {
      village: filled.village || farm.village,
      mandal: filled.mandal || farm.mandal,
      district: filled.district || farm.district,
      state: filled.state || farm.state,
      country: filled.country || 'India',
    })
  })

  return (
    <>
      <div className="sa-field-compact">
        <div className="sa-mod-inline-label-row">
          <label htmlFor={`farm-pin-${farm.id}`}>Farm PIN Code *</label>
          {status.state === 'err' && (
            <button type="button" className="sa-mod-link-btn" onClick={retry}>
              <RefreshCw size={11} aria-hidden="true" /> Retry
            </button>
          )}
        </div>
        <input
          id={`farm-pin-${farm.id}`}
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={farm.pinCode}
          className={error ? 'sa-input-invalid' : ''}
          aria-invalid={Boolean(error)}
          onChange={(e) => {
            const nextPin = sanitizePinCodeInput(e.target.value)
            onUpdateFarm(farm.id, {
              pinCode: nextPin,
              ...(nextPin !== farm.pinCode && nextPin.length < 6
                ? { village: '', mandal: '', district: '', state: '' }
                : {}),
            })
          }}
          placeholder="6-digit PIN"
        />
        {status.text && (
          <span className={`sa-pin-hint ${status.state === 'ok' ? 'ok' : status.state === 'err' || status.state === 'not_found' ? 'err' : ''}`}>
            {status.text}
          </span>
        )}
        {error && <span className="sa-field-error" role="alert">{error}</span>}
      </div>

      <div className="sa-field-compact">
        <label htmlFor={`farm-village-${farm.id}`}>Village / Area *</label>
        {postOffices.length > 1 ? (
          <select
            id={`farm-village-${farm.id}`}
            value={postOffices.includes(farm.village) ? farm.village : postOffices[0]}
            onChange={(e) => onUpdateFarm(farm.id, { village: e.target.value })}
          >
            {postOffices.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        ) : (
          <input
            id={`farm-village-${farm.id}`}
            type="text"
            value={farm.village}
            onChange={(e) => onUpdateFarm(farm.id, { village: e.target.value })}
            placeholder="Village / Area"
          />
        )}
      </div>
    </>
  )
}

function extractAgriNames(res) {
  const list = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : []
  return list
    .filter((item) => item && item.isActive !== false)
    .map((item) => String(item.name || item.title || item.label || '').trim())
    .filter(Boolean)
}

export default function FarmAndLandStep({
  farms = [],
  onChangeFarms,
  farmErrors = {},
  parcelErrors = {},
  ownerAddress = null,
}) {
  const isLive = hasSuperAdminToken()
  const seqRef = useRef(0)

  const [expandedFarmIds, setExpandedFarmIds] = useState(() =>
    new Set(farms.map((f) => f.id))
  )
  const [confirmRemove, setConfirmRemove] = useState(null) // { type: 'farm' | 'parcel', farmId, parcelId, label }
  const [masters, setMasters] = useState({
    crops: [],
    units: [],
    soilTypes: [],
    irrigationSources: [],
  })
  const [mastersNotice, setMastersNotice] = useState('')

  useEffect(() => {
    if (!isLive) return undefined
    let active = true
    ;(async () => {
      const [cropsRes, unitsRes, soilRes, irrRes] = await Promise.allSettled([
        superAdminService.getAgriData('crops'),
        superAdminService.getAgriData('units'),
        superAdminService.getAgriData('soil-types'),
        superAdminService.getAgriData('irrigation-sources'),
      ])
      if (!active) return
      const next = {
        crops: cropsRes.status === 'fulfilled' ? extractAgriNames(cropsRes.value) : [],
        units: unitsRes.status === 'fulfilled' ? extractAgriNames(unitsRes.value) : [],
        soilTypes: soilRes.status === 'fulfilled' ? extractAgriNames(soilRes.value) : [],
        irrigationSources: irrRes.status === 'fulfilled' ? extractAgriNames(irrRes.value) : [],
      }
      setMasters(next)
      if (
        cropsRes.status === 'rejected' &&
        unitsRes.status === 'rejected' &&
        soilRes.status === 'rejected' &&
        irrRes.status === 'rejected'
      ) {
        setMastersNotice('Master dropdowns unavailable while backend is offline. You may enter text or retry later.')
      }
    })()
    return () => {
      active = false
    }
  }, [isLive])

  const summary = useMemo(() => calculateLandSummary(farms), [farms])

  const toggleFarmExpand = (farmId) => {
    setExpandedFarmIds((prev) => {
      const next = new Set(prev)
      if (next.has(farmId)) next.delete(farmId)
      else next.add(farmId)
      return next
    })
  }

  const handleAddFarm = () => {
    seqRef.current += 1
    const newFarm = createEmptyFarm(`farm-${seqRef.current}`)
    const next = [...farms, newFarm]
    onChangeFarms(next)
    setExpandedFarmIds((prev) => new Set([...prev, newFarm.id]))
  }

  const handleUpdateFarm = (farmId, patch) => {
    onChangeFarms(
      farms.map((f) => (f.id === farmId ? { ...f, ...patch } : f))
    )
  }

  const handleAddParcel = (farmId) => {
    seqRef.current += 1
    const newParcel = createEmptyParcel(`parcel-${seqRef.current}`)
    onChangeFarms(
      farms.map((f) =>
        f.id === farmId
          ? { ...f, parcels: [...(f.parcels || []), newParcel] }
          : f
      )
    )
    setExpandedFarmIds((prev) => new Set([...prev, farmId]))
  }

  const handleUpdateParcel = (farmId, parcelId, patch) => {
    onChangeFarms(
      farms.map((f) =>
        f.id === farmId
          ? {
              ...f,
              parcels: (f.parcels || []).map((p) =>
                p.id === parcelId ? { ...p, ...patch } : p
              ),
            }
          : f
      )
    )
  }

  const confirmDelete = () => {
    if (!confirmRemove) return
    if (confirmRemove.type === 'farm') {
      onChangeFarms(farms.filter((f) => f.id !== confirmRemove.farmId))
    } else {
      onChangeFarms(
        farms.map((f) =>
          f.id === confirmRemove.farmId
            ? {
                ...f,
                parcels: (f.parcels || []).filter((p) => p.id !== confirmRemove.parcelId),
              }
            : f
        )
      )
    }
    setConfirmRemove(null)
  }

  return (
    <div className="sa-fl-wrap">
      {/* Live Normalized Land Summary */}
      <div className="sa-fl-summary-grid" aria-label="Live land area summary">
        <div className="sa-fl-summary-tile">
          <span className="sa-fl-summary-label">Total Farms</span>
          <strong className="sa-fl-summary-val">{summary.totalFarms}</strong>
        </div>
        <div className="sa-fl-summary-tile">
          <span className="sa-fl-summary-label">Land Parcels</span>
          <strong className="sa-fl-summary-val">{summary.totalParcels}</strong>
        </div>
        <div className="sa-fl-summary-tile">
          <span className="sa-fl-summary-label">Owned (Acres)</span>
          <strong className="sa-fl-summary-val">{formatAcres(summary.ownedAcres)}</strong>
        </div>
        <div className="sa-fl-summary-tile">
          <span className="sa-fl-summary-label">Leased-in (Acres)</span>
          <strong className="sa-fl-summary-val">{formatAcres(summary.leasedInAcres)}</strong>
        </div>
        <div className="sa-fl-summary-tile">
          <span className="sa-fl-summary-label">Leased-out (Acres)</span>
          <strong className="sa-fl-summary-val">{formatAcres(summary.leasedOutAcres)}</strong>
        </div>
        <div className="sa-fl-summary-tile sa-fl-summary-highlight">
          <span className="sa-fl-summary-label">Operational (Acres)</span>
          <strong className="sa-fl-summary-val">{formatAcres(summary.operationalAcres)}</strong>
        </div>
      </div>

      {mastersNotice && (
        <div className="sa-notice-inline" role="status">
          {mastersNotice}
        </div>
      )}

      <div className="sa-fl-header-row">
        <div>
          <strong className="sa-fl-title">Farms &amp; Land Parcels</strong>
          <span className="sa-activity-meta" style={{ display: 'block' }}>
            Operational Area = Owned + Active Leased-in − Active Leased-out (normalized to Acres).
          </span>
        </div>
        <button type="button" className="sa-btn-accent sa-btn-sm" onClick={handleAddFarm}>
          <Plus size={14} aria-hidden="true" />
          <span>Add Farm</span>
        </button>
      </div>

      {confirmRemove && (
        <div className="sa-cmp-discard-bar" role="alert">
          <span>Remove {confirmRemove.type} &ldquo;{confirmRemove.label}&rdquo; from this registration draft?</span>
          <div className="sa-cmp-discard-actions">
            <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={() => setConfirmRemove(null)}>
              Cancel
            </button>
            <button type="button" className="sa-btn-danger sa-btn-sm" onClick={confirmDelete}>
              Remove
            </button>
          </div>
        </div>
      )}

      {farms.length === 0 ? (
        <div className="sa-empty-state" style={{ padding: '24px 16px' }}>
          <strong>No farms added yet</strong>
          <span>Click &ldquo;+ Add Farm&rdquo; to enter initial farm and land parcel details (optional during onboarding).</span>
        </div>
      ) : (
        <div className="sa-fl-farms-list">
          {farms.map((farm, farmIdx) => {
            const isExpanded = expandedFarmIds.has(farm.id)
            const fErr = farmErrors[farm.id] || {}
            const ownedParcels = (farm.parcels || []).filter((p) => p.ownershipType === 'Owned')

            return (
              <div key={farm.id} className="sa-fl-farm-card">
                <div className="sa-fl-farm-head">
                  <button
                    type="button"
                    className="sa-fl-expand-btn"
                    onClick={() => toggleFarmExpand(farm.id)}
                    aria-expanded={isExpanded}
                  >
                    {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    <MapPin size={14} />
                    <strong>{farm.name?.trim() || `Farm ${farmIdx + 1}`}</strong>
                    <span className="sa-mod-code-pill">
                      {(farm.parcels || []).length} {(farm.parcels || []).length === 1 ? 'parcel' : 'parcels'}
                    </span>
                  </button>
                  <div className="sa-fl-farm-head-actions">
                    <button
                      type="button"
                      className="sa-btn-secondary sa-btn-sm"
                      onClick={() => handleAddParcel(farm.id)}
                    >
                      <Plus size={13} aria-hidden="true" />
                      <span>Add Land Parcel</span>
                    </button>
                    <button
                      type="button"
                      className="sa-btn-secondary sa-btn-sm"
                      aria-label={`Remove ${farm.name || `Farm ${farmIdx + 1}`}`}
                      onClick={() =>
                        setConfirmRemove({
                          type: 'farm',
                          farmId: farm.id,
                          label: farm.name?.trim() || `Farm ${farmIdx + 1}`,
                        })
                      }
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="sa-fl-farm-body">
                    {ownerAddress && (ownerAddress.pinCode || ownerAddress.district) && (
                      <label className="sa-mru-check-label" style={{ marginBottom: 4 }}>
                        <input
                          type="checkbox"
                          className="sa-rpd-checkbox"
                          onChange={(e) => {
                            if (e.target.checked) {
                              handleUpdateFarm(farm.id, {
                                pinCode: ownerAddress.pinCode || '',
                                village: ownerAddress.village || '',
                                mandal: ownerAddress.mandal || '',
                                district: ownerAddress.district || '',
                                state: ownerAddress.state || '',
                                country: ownerAddress.country || 'India',
                                location: ownerAddress.street || '',
                              })
                            }
                          }}
                        />
                        <span>Same as Owner Address</span>
                      </label>
                    )}

                    <div className="sa-form-grid-3">
                      <div className="sa-field-compact">
                        <label htmlFor={`farm-name-${farm.id}`}>Farm Name *</label>
                        <input
                          id={`farm-name-${farm.id}`}
                          type="text"
                          value={farm.name}
                          className={fErr.name ? 'sa-input-invalid' : ''}
                          onChange={(e) => handleUpdateFarm(farm.id, { name: e.target.value })}
                          placeholder="e.g., North Block Farm"
                        />
                        {fErr.name && <span className="sa-field-error" role="alert">{fErr.name}</span>}
                      </div>

                      <div className="sa-field-compact">
                        <label htmlFor={`farm-code-${farm.id}`}>Farm Code (Optional)</label>
                        <input
                          id={`farm-code-${farm.id}`}
                          type="text"
                          value={farm.code}
                          onChange={(e) => handleUpdateFarm(farm.id, { code: e.target.value })}
                          placeholder="e.g., FRM-001"
                        />
                      </div>

                      <FarmPinLookupField
                        farm={farm}
                        error={fErr.pinCode}
                        onUpdateFarm={handleUpdateFarm}
                      />

                      <div className="sa-field-compact">
                        <label htmlFor={`farm-mandal-${farm.id}`}>Mandal / Taluk *</label>
                        <input
                          id={`farm-mandal-${farm.id}`}
                          type="text"
                          value={farm.mandal}
                          className={fErr.mandal ? 'sa-input-invalid' : ''}
                          onChange={(e) => handleUpdateFarm(farm.id, { mandal: e.target.value })}
                          placeholder="Mandal / Taluk"
                        />
                        {fErr.mandal && <span className="sa-field-error" role="alert">{fErr.mandal}</span>}
                      </div>

                      <div className="sa-field-compact">
                        <label htmlFor={`farm-district-${farm.id}`}>District *</label>
                        <input
                          id={`farm-district-${farm.id}`}
                          type="text"
                          value={farm.district}
                          className={fErr.district ? 'sa-input-invalid' : ''}
                          onChange={(e) => handleUpdateFarm(farm.id, { district: e.target.value })}
                          placeholder="District"
                        />
                        {fErr.district && <span className="sa-field-error" role="alert">{fErr.district}</span>}
                      </div>

                      <div className="sa-field-compact">
                        <label htmlFor={`farm-state-${farm.id}`}>State *</label>
                        <input
                          id={`farm-state-${farm.id}`}
                          type="text"
                          value={farm.state}
                          className={fErr.state ? 'sa-input-invalid' : ''}
                          onChange={(e) => handleUpdateFarm(farm.id, { state: e.target.value })}
                          placeholder="State"
                        />
                        {fErr.state && <span className="sa-field-error" role="alert">{fErr.state}</span>}
                      </div>

                      <div className="sa-field-compact sa-field-span-2">
                        <label htmlFor={`farm-desc-${farm.id}`}>Description / Landmark (Optional)</label>
                        <input
                          id={`farm-desc-${farm.id}`}
                          type="text"
                          value={farm.description}
                          onChange={(e) => handleUpdateFarm(farm.id, { description: e.target.value })}
                          placeholder="Optional farm notes or nearby landmark"
                        />
                      </div>
                    </div>

                    {fErr.parcels && (
                      <div className="sa-feedback-banner error" role="alert" style={{ marginTop: 6, marginBottom: 0 }}>
                        <span>{fErr.parcels}</span>
                      </div>
                    )}

                    {/* Parcels */}
                    {(farm.parcels || []).length > 0 && (
                      <div className="sa-fl-parcels-list">
                        {(farm.parcels || []).map((parcel, pIdx) => {
                          const pErr = parcelErrors[parcel.id] || {}
                          const isLeased =
                            parcel.ownershipType === 'Leased-in' ||
                            parcel.ownershipType === 'Leased-out'
                          return (
                            <div key={parcel.id} className="sa-fl-parcel-card">
                              <div className="sa-fl-parcel-head">
                                <strong>{parcel.name?.trim() || `Parcel ${pIdx + 1}`}</strong>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <span className="sa-mod-code-pill">{parcel.ownershipType}</span>
                                  <button
                                    type="button"
                                    className="sa-btn-secondary sa-btn-sm"
                                    aria-label={`Remove ${parcel.name || `Parcel ${pIdx + 1}`}`}
                                    onClick={() =>
                                      setConfirmRemove({
                                        type: 'parcel',
                                        farmId: farm.id,
                                        parcelId: parcel.id,
                                        label: parcel.name?.trim() || `Parcel ${pIdx + 1}`,
                                      })
                                    }
                                  >
                                    <Trash2 size={12} aria-hidden="true" />
                                  </button>
                                </div>
                              </div>

                              <div className="sa-form-grid-3">
                                <div className="sa-field-compact">
                                  <label htmlFor={`p-name-${parcel.id}`}>Land / Plot Name *</label>
                                  <input
                                    id={`p-name-${parcel.id}`}
                                    type="text"
                                    value={parcel.name}
                                    className={pErr.name ? 'sa-input-invalid' : ''}
                                    onChange={(e) =>
                                      handleUpdateParcel(farm.id, parcel.id, { name: e.target.value })
                                    }
                                    placeholder="e.g., East Survey Plot"
                                  />
                                  {pErr.name && <span className="sa-field-error" role="alert">{pErr.name}</span>}
                                </div>

                                <div className="sa-field-compact">
                                  <label htmlFor={`p-survey-${parcel.id}`}>Survey Number *</label>
                                  <input
                                    id={`p-survey-${parcel.id}`}
                                    type="text"
                                    value={parcel.surveyNumber}
                                    className={pErr.surveyNumber ? 'sa-input-invalid' : ''}
                                    onChange={(e) =>
                                      handleUpdateParcel(farm.id, parcel.id, { surveyNumber: e.target.value })
                                    }
                                    placeholder="e.g., 142/A"
                                  />
                                  {pErr.surveyNumber && (
                                    <span className="sa-field-error" role="alert">{pErr.surveyNumber}</span>
                                  )}
                                </div>

                                <div className="sa-field-compact">
                                  <label htmlFor={`p-own-${parcel.id}`}>Ownership Type *</label>
                                  <select
                                    id={`p-own-${parcel.id}`}
                                    value={parcel.ownershipType}
                                    onChange={(e) =>
                                      handleUpdateParcel(farm.id, parcel.id, {
                                        ownershipType: e.target.value,
                                        sourceOwnedParcelId: '',
                                      })
                                    }
                                  >
                                    {OWNERSHIP_TYPES.map((t) => (
                                      <option key={t.value} value={t.value}>{t.label}</option>
                                    ))}
                                  </select>
                                </div>

                                <div className="sa-field-compact">
                                  <label htmlFor={`p-area-${parcel.id}`}>Total Land Extent *</label>
                                  <input
                                    id={`p-area-${parcel.id}`}
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={parcel.totalArea}
                                    className={pErr.totalArea ? 'sa-input-invalid' : ''}
                                    onChange={(e) =>
                                      handleUpdateParcel(farm.id, parcel.id, { totalArea: e.target.value })
                                    }
                                    placeholder="e.g., 10"
                                  />
                                  {pErr.totalArea && (
                                    <span className="sa-field-error" role="alert">{pErr.totalArea}</span>
                                  )}
                                </div>

                                <div className="sa-field-compact">
                                  <label htmlFor={`p-unit-${parcel.id}`}>Area Unit *</label>
                                  <select
                                    id={`p-unit-${parcel.id}`}
                                    value={parcel.areaUnit}
                                    onChange={(e) =>
                                      handleUpdateParcel(farm.id, parcel.id, { areaUnit: e.target.value })
                                    }
                                  >
                                    {AREA_UNITS.map((u) => (
                                      <option key={u.value} value={u.value}>{u.label}</option>
                                    ))}
                                  </select>
                                </div>

                                <div className="sa-field-compact">
                                  <label htmlFor={`p-soil-${parcel.id}`}>Soil Type</label>
                                  {masters.soilTypes.length > 0 ? (
                                    <select
                                      id={`p-soil-${parcel.id}`}
                                      value={parcel.soilType}
                                      onChange={(e) =>
                                        handleUpdateParcel(farm.id, parcel.id, { soilType: e.target.value })
                                      }
                                    >
                                      <option value="">Select soil type</option>
                                      {masters.soilTypes.map((s) => (
                                        <option key={s} value={s}>{s}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <input
                                      id={`p-soil-${parcel.id}`}
                                      type="text"
                                      value={parcel.soilType}
                                      onChange={(e) =>
                                        handleUpdateParcel(farm.id, parcel.id, { soilType: e.target.value })
                                      }
                                      placeholder="Optional soil type"
                                    />
                                  )}
                                </div>

                                <div className="sa-field-compact">
                                  <label htmlFor={`p-irr-${parcel.id}`}>Irrigation Source</label>
                                  {masters.irrigationSources.length > 0 ? (
                                    <select
                                      id={`p-irr-${parcel.id}`}
                                      value={parcel.irrigationSource}
                                      onChange={(e) =>
                                        handleUpdateParcel(farm.id, parcel.id, {
                                          irrigationSource: e.target.value,
                                        })
                                      }
                                    >
                                      <option value="">Select irrigation source</option>
                                      {masters.irrigationSources.map((s) => (
                                        <option key={s} value={s}>{s}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <input
                                      id={`p-irr-${parcel.id}`}
                                      type="text"
                                      value={parcel.irrigationSource}
                                      onChange={(e) =>
                                        handleUpdateParcel(farm.id, parcel.id, {
                                          irrigationSource: e.target.value,
                                        })
                                      }
                                      placeholder="Optional irrigation source"
                                    />
                                  )}
                                </div>

                                <div className="sa-field-compact">
                                  <label htmlFor={`p-crop-${parcel.id}`}>Current Crop</label>
                                  {masters.crops.length > 0 ? (
                                    <select
                                      id={`p-crop-${parcel.id}`}
                                      value={parcel.currentCrop}
                                      onChange={(e) =>
                                        handleUpdateParcel(farm.id, parcel.id, {
                                          currentCrop: e.target.value,
                                        })
                                      }
                                    >
                                      <option value="">Select crop</option>
                                      {masters.crops.map((c) => (
                                        <option key={c} value={c}>{c}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <input
                                      id={`p-crop-${parcel.id}`}
                                      type="text"
                                      value={parcel.currentCrop}
                                      onChange={(e) =>
                                        handleUpdateParcel(farm.id, parcel.id, {
                                          currentCrop: e.target.value,
                                        })
                                      }
                                      placeholder="Optional crop"
                                    />
                                  )}
                                </div>

                                {parcel.ownershipType === 'Owned' && (
                                  <div className="sa-field-compact">
                                    <label htmlFor={`p-regowner-${parcel.id}`}>Registered Owner Name</label>
                                    <input
                                      id={`p-regowner-${parcel.id}`}
                                      type="text"
                                      value={parcel.registeredOwnerName}
                                      onChange={(e) =>
                                        handleUpdateParcel(farm.id, parcel.id, {
                                          registeredOwnerName: e.target.value,
                                        })
                                      }
                                      placeholder="Owner on document"
                                    />
                                  </div>
                                )}

                                {parcel.ownershipType === 'Leased-out' && (
                                  <div className="sa-field-compact">
                                    <label htmlFor={`p-src-${parcel.id}`}>Source Owned Parcel *</label>
                                    <select
                                      id={`p-src-${parcel.id}`}
                                      value={parcel.sourceOwnedParcelId}
                                      className={pErr.sourceOwnedParcelId ? 'sa-input-invalid' : ''}
                                      onChange={(e) =>
                                        handleUpdateParcel(farm.id, parcel.id, {
                                          sourceOwnedParcelId: e.target.value,
                                        })
                                      }
                                    >
                                      <option value="">Select owned parcel</option>
                                      {ownedParcels.map((op) => (
                                        <option key={op.id} value={op.id}>
                                          {op.name || op.surveyNumber} ({op.totalArea} {op.areaUnit})
                                        </option>
                                      ))}
                                    </select>
                                    {pErr.sourceOwnedParcelId && (
                                      <span className="sa-field-error" role="alert">
                                        {pErr.sourceOwnedParcelId}
                                      </span>
                                    )}
                                  </div>
                                )}

                                {isLeased && (
                                  <>
                                    <div className="sa-field-compact">
                                      <label htmlFor={`p-party-${parcel.id}`}>
                                        {parcel.ownershipType === 'Leased-in'
                                          ? 'Landowner Name *'
                                          : 'Tenant / Lessee Name *'}
                                      </label>
                                      <input
                                        id={`p-party-${parcel.id}`}
                                        type="text"
                                        value={parcel.partyName}
                                        className={pErr.partyName ? 'sa-input-invalid' : ''}
                                        onChange={(e) =>
                                          handleUpdateParcel(farm.id, parcel.id, {
                                            partyName: e.target.value,
                                          })
                                        }
                                        placeholder="Full name"
                                      />
                                      {pErr.partyName && (
                                        <span className="sa-field-error" role="alert">{pErr.partyName}</span>
                                      )}
                                    </div>

                                    <div className="sa-field-compact">
                                      <label htmlFor={`p-contact-${parcel.id}`}>Contact Number</label>
                                      <input
                                        id={`p-contact-${parcel.id}`}
                                        type="tel"
                                        value={parcel.partyContact}
                                        className={pErr.partyContact ? 'sa-input-invalid' : ''}
                                        onChange={(e) =>
                                          handleUpdateParcel(farm.id, parcel.id, {
                                            partyContact: e.target.value,
                                          })
                                        }
                                        placeholder="+91 98765 43210"
                                      />
                                      {pErr.partyContact && (
                                        <span className="sa-field-error" role="alert">{pErr.partyContact}</span>
                                      )}
                                    </div>

                                    <div className="sa-field-compact">
                                      <label htmlFor={`p-start-${parcel.id}`}>Lease Start Date *</label>
                                      <input
                                        id={`p-start-${parcel.id}`}
                                        type="date"
                                        value={parcel.leaseStartDate}
                                        className={pErr.leaseStartDate ? 'sa-input-invalid' : ''}
                                        onChange={(e) =>
                                          handleUpdateParcel(farm.id, parcel.id, {
                                            leaseStartDate: e.target.value,
                                          })
                                        }
                                      />
                                      {pErr.leaseStartDate && (
                                        <span className="sa-field-error" role="alert">{pErr.leaseStartDate}</span>
                                      )}
                                    </div>

                                    <div className="sa-field-compact">
                                      <label htmlFor={`p-end-${parcel.id}`}>Lease End Date *</label>
                                      <input
                                        id={`p-end-${parcel.id}`}
                                        type="date"
                                        value={parcel.leaseEndDate}
                                        className={pErr.leaseEndDate ? 'sa-input-invalid' : ''}
                                        onChange={(e) =>
                                          handleUpdateParcel(farm.id, parcel.id, {
                                            leaseEndDate: e.target.value,
                                          })
                                        }
                                      />
                                      {pErr.leaseEndDate && (
                                        <span className="sa-field-error" role="alert">{pErr.leaseEndDate}</span>
                                      )}
                                    </div>

                                    <div className="sa-field-compact">
                                      <label htmlFor={`p-amt-${parcel.id}`}>
                                        {parcel.ownershipType === 'Leased-in' ? 'Lease Amount' : 'Rental Amount'}
                                      </label>
                                      <input
                                        id={`p-amt-${parcel.id}`}
                                        type="number"
                                        min="0"
                                        value={parcel.leaseAmount}
                                        onChange={(e) =>
                                          handleUpdateParcel(farm.id, parcel.id, {
                                            leaseAmount: e.target.value,
                                          })
                                        }
                                        placeholder="Optional amount"
                                      />
                                    </div>

                                    <div className="sa-field-compact">
                                      <label htmlFor={`p-freq-${parcel.id}`}>Payment Frequency</label>
                                      <select
                                        id={`p-freq-${parcel.id}`}
                                        value={parcel.paymentFrequency}
                                        onChange={(e) =>
                                          handleUpdateParcel(farm.id, parcel.id, {
                                            paymentFrequency: e.target.value,
                                          })
                                        }
                                      >
                                        {PAYMENT_FREQUENCIES.map((freq) => (
                                          <option key={freq} value={freq}>{freq}</option>
                                        ))}
                                      </select>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

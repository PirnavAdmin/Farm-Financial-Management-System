import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Building2, Camera, Check, Upload, User, X } from 'lucide-react'
import CameraCaptureModal from './CameraCaptureModal.jsx'
import { hasSuperAdminToken } from '../../services/superAdminService.js'

const INDIVIDUAL_STEPS = [
  { num: 1, label: 'Farm Owner Profile' },
  { num: 2, label: 'Review & Confirm' },
]

const COMPANY_STEPS = [
  { num: 1, label: 'Company Details' },
  { num: 2, label: 'Primary Farm Owner' },
  { num: 3, label: 'Review & Confirm' },
]

function emptyAddress() {
  return {
    pinCode: '',
    street: '',
    village: '',
    mandal: '',
    district: '',
    state: '',
  }
}

function formatFullAddress(addr) {
  return [
    addr.street?.trim(),
    addr.village?.trim(),
    addr.mandal?.trim(),
    addr.district?.trim(),
    addr.state?.trim(),
    addr.pinCode?.trim() ? `PIN: ${addr.pinCode.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ')
}

function usePinLookup(pinCode, onFill) {
  const [status, setStatus] = useState({ state: 'idle', text: '' }) // idle | loading | ok | err
  const [postOffices, setPostOffices] = useState([])

  useEffect(() => {
    const clean = String(pinCode || '').replace(/\D/g, '')
    if (clean.length < 6) {
      setStatus({ state: 'idle', text: clean.length > 0 ? 'Enter 6-digit PIN code' : '' })
      setPostOffices([])
      return undefined
    }
    if (clean.length !== 6) return undefined

    let cancelled = false
    setStatus({ state: 'loading', text: 'Looking up PIN code...' })

    const lookupPin = async () => {
      // 1. Same-origin Vite proxy avoids browser CORS block on api.postalpincode.in
      const url = import.meta.env?.DEV
        ? `/pincode-api/pincode/${clean}`
        : `https://api.postalpincode.in/pincode/${clean}`
      try {
        const res = await fetch(url)
        if (!res.ok) throw new Error('postalpincode failed')
        const data = await res.json()
        const entry = Array.isArray(data) ? data[0] : null
        const offices = entry?.Status === 'Success' && Array.isArray(entry?.PostOffice) ? entry.PostOffice : []
        if (offices.length > 0) {
          const first = offices[0]
          const names = [...new Set(offices.map((o) => o.Name).filter(Boolean))]
          return {
            names,
            village: first.Name || '',
            mandal: first.Block && first.Block !== 'NA' ? first.Block : (first.Division || ''),
            district: first.District || '',
            state: first.State || '',
          }
        }
      } catch {
        // Fall through to CORS-enabled Zippopotam fallback
      }

      // 2. Fallback: CORS-enabled Zippopotam API for Indian PIN codes
      const zRes = await fetch(`https://api.zippopotam.us/in/${clean}`)
      if (!zRes.ok) throw new Error('PIN not found')
      const zData = await zRes.json()
      const places = Array.isArray(zData?.places) ? zData.places : []
      if (places.length === 0) throw new Error('PIN not found')
      const first = places[0]
      const names = [...new Set(places.map((pl) => pl['place name']).filter(Boolean))]
      return {
        names,
        village: first['place name'] || '',
        mandal: '',
        district: first['place name'] || '',
        state: first.state || '',
      }
    }

    lookupPin()
      .then((result) => {
        if (cancelled) return
        setPostOffices(result.names)
        onFill({
          village: result.village,
          mandal: result.mandal,
          district: result.district,
          state: result.state,
        })
        setStatus({ state: 'ok', text: `Auto-filled (${result.district}, ${result.state})` })
      })
      .catch(() => {
        if (cancelled) return
        setStatus({ state: 'err', text: 'PIN code not found — enter manually.' })
        setPostOffices([])
      })

    return () => {
      cancelled = true
    }
  }, [pinCode])

  return { status, postOffices }
}

function DetailedAddressFields({ prefix, addr, onChange, errors, status, postOffices }) {
  const listId = `${prefix}-village-options`
  return (
    <>
      <div className="sa-section-label">
        <span>Address Details</span>
        {status.text && (
          <span className={`sa-pin-hint ${status.state === 'ok' ? 'ok' : status.state === 'err' ? 'err' : ''}`}>
            {status.text}
          </span>
        )}
      </div>

      <div className="sa-form-grid-3">
        <div className="sa-field-compact">
          <label htmlFor={`${prefix}-pin`}>PIN Code *</label>
          <input
            id={`${prefix}-pin`}
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={addr.pinCode}
            onChange={(e) => onChange({ pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            placeholder="6-digit PIN"
          />
          {errors[`${prefix}Pin`] && <span className="sa-field-error">{errors[`${prefix}Pin`]}</span>}
        </div>

        <div className="sa-field-compact sa-field-span-2">
          <label htmlFor={`${prefix}-street`}>House / Street / Landmark</label>
          <input
            id={`${prefix}-street`}
            type="text"
            value={addr.street}
            onChange={(e) => onChange({ street: e.target.value })}
            placeholder="Door no, street name, near landmark"
          />
        </div>

        <div className="sa-field-compact">
          <label htmlFor={`${prefix}-village`}>Village / Area *</label>
          <input
            id={`${prefix}-village`}
            type="text"
            list={postOffices.length > 0 ? listId : undefined}
            value={addr.village}
            onChange={(e) => onChange({ village: e.target.value })}
            placeholder="Auto-filled from PIN"
          />
          {postOffices.length > 0 && (
            <datalist id={listId}>
              {postOffices.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          )}
          {errors[`${prefix}Village`] && <span className="sa-field-error">{errors[`${prefix}Village`]}</span>}
        </div>

        <div className="sa-field-compact">
          <label htmlFor={`${prefix}-mandal`}>Mandal / Taluk</label>
          <input
            id={`${prefix}-mandal`}
            type="text"
            value={addr.mandal}
            onChange={(e) => onChange({ mandal: e.target.value })}
            placeholder="Auto-filled from PIN"
          />
        </div>

        <div className="sa-field-compact">
          <label htmlFor={`${prefix}-district`}>District *</label>
          <input
            id={`${prefix}-district`}
            type="text"
            value={addr.district}
            onChange={(e) => onChange({ district: e.target.value })}
            placeholder="Auto-filled from PIN"
          />
          {errors[`${prefix}District`] && <span className="sa-field-error">{errors[`${prefix}District`]}</span>}
        </div>

        <div className="sa-field-compact">
          <label htmlFor={`${prefix}-state`}>State *</label>
          <input
            id={`${prefix}-state`}
            type="text"
            value={addr.state}
            onChange={(e) => onChange({ state: e.target.value })}
            placeholder="Auto-filled from PIN"
          />
          {errors[`${prefix}State`] && <span className="sa-field-error">{errors[`${prefix}State`]}</span>}
        </div>
      </div>
    </>
  )
}

export default function AddCompanyWizard({ onClose, onConfirm }) {
  const isLive = hasSuperAdminToken()
  const [registrationType, setRegistrationType] = useState('individual')
  const [step, setStep] = useState(1)

  const [individual, setIndividual] = useState({
    name: '',
    email: '',
    mobile: '',
    altContact: '',
    photoName: '',
    photoPreviewUrl: '',
    ...emptyAddress(),
  })

  const [company, setCompany] = useState({
    name: '',
    registrationNumber: '',
    email: '',
    phone: '',
    ...emptyAddress(),
  })

  const [owner, setOwner] = useState({
    name: '',
    email: '',
    mobile: '',
  })

  const [errors, setErrors] = useState({})
  const [showPhotoMenu, setShowPhotoMenu] = useState(false)
  const [showCameraModal, setShowCameraModal] = useState(false)
  const fileInputRef = useRef(null)
  const photoMenuRef = useRef(null)

  useEffect(() => {
    if (!showPhotoMenu) return undefined
    const handleOutside = (e) => {
      if (photoMenuRef.current && !photoMenuRef.current.contains(e.target)) {
        setShowPhotoMenu(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') setShowPhotoMenu(false)
    }
    window.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      window.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [showPhotoMenu])

  const indLookup = usePinLookup(individual.pinCode, (filled) => {
    setIndividual((p) => ({
      ...p,
      village: filled.village || p.village,
      mandal: filled.mandal || p.mandal,
      district: filled.district || p.district,
      state: filled.state || p.state,
    }))
  })

  const cmpLookup = usePinLookup(company.pinCode, (filled) => {
    setCompany((p) => ({
      ...p,
      village: filled.village || p.village,
      mandal: filled.mandal || p.mandal,
      district: filled.district || p.district,
      state: filled.state || p.state,
    }))
  })

  useEffect(() => {
    return () => {
      if (individual.photoPreviewUrl) {
        URL.revokeObjectURL(individual.photoPreviewUrl)
      }
    }
  }, [individual.photoPreviewUrl])

  const steps = registrationType === 'individual' ? INDIVIDUAL_STEPS : COMPANY_STEPS
  const finalStep = steps.length

  const handleTypeChange = (nextType) => {
    if (nextType === registrationType) return
    setRegistrationType(nextType)
    setStep(1)
    setErrors({})
  }

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (individual.photoPreviewUrl) {
      URL.revokeObjectURL(individual.photoPreviewUrl)
    }
    const previewUrl = URL.createObjectURL(file)
    setIndividual((p) => ({ ...p, photoName: file.name, photoPreviewUrl: previewUrl }))
    e.target.value = ''
  }

  const handleCameraCapture = ({ name, previewUrl }) => {
    if (individual.photoPreviewUrl) {
      URL.revokeObjectURL(individual.photoPreviewUrl)
    }
    setIndividual((p) => ({ ...p, photoName: name, photoPreviewUrl: previewUrl }))
    setShowCameraModal(false)
  }

  const handleRemovePhoto = () => {
    if (individual.photoPreviewUrl) {
      URL.revokeObjectURL(individual.photoPreviewUrl)
    }
    setIndividual((p) => ({ ...p, photoName: '', photoPreviewUrl: '' }))
  }

  const validateIndividualStep1 = () => {
    const next = {}
    if (!individual.name.trim()) next.indName = 'Required.'
    if (!individual.email.trim()) next.indEmail = 'Required.'
    if (!individual.mobile.trim()) next.indMobile = 'Required.'
    if (!individual.pinCode.trim() || individual.pinCode.length !== 6) next.indPin = 'Enter 6-digit PIN.'
    if (!individual.village.trim()) next.indVillage = 'Required.'
    if (!individual.district.trim()) next.indDistrict = 'Required.'
    if (!individual.state.trim()) next.indState = 'Required.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const validateCompanyStep1 = () => {
    const next = {}
    if (!company.name.trim()) next.companyName = 'Required.'
    if (!company.email.trim()) next.companyEmail = 'Required.'
    if (!company.phone.trim()) next.companyPhone = 'Required.'
    if (!company.pinCode.trim() || company.pinCode.length !== 6) next.cmpPin = 'Enter 6-digit PIN.'
    if (!company.village.trim()) next.cmpVillage = 'Required.'
    if (!company.district.trim()) next.cmpDistrict = 'Required.'
    if (!company.state.trim()) next.cmpState = 'Required.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const validateCompanyStep2 = () => {
    const next = {}
    if (!owner.name.trim()) next.ownerName = 'Required.'
    if (!owner.email.trim()) next.ownerEmail = 'Required.'
    if (!owner.mobile.trim()) next.ownerMobile = 'Required.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleNext = () => {
    if (registrationType === 'individual') {
      if (step === 1 && validateIndividualStep1()) setStep(2)
    } else {
      if (step === 1 && validateCompanyStep1()) setStep(2)
      else if (step === 2 && validateCompanyStep2()) setStep(3)
    }
  }

  const handleConfirm = () => {
    if (registrationType === 'individual') {
      onConfirm({
        registrationType: 'individual',
        individual: {
          name: individual.name.trim(),
          email: individual.email.trim(),
          mobile: individual.mobile.trim(),
          address: formatFullAddress(individual),
          altContact: individual.altContact.trim(),
          photoName: individual.photoName,
        },
      })
    } else {
      onConfirm({
        registrationType: 'company',
        company: {
          name: company.name.trim(),
          registrationNumber: company.registrationNumber.trim(),
          email: company.email.trim(),
          phone: company.phone.trim(),
          address: formatFullAddress(company),
        },
        owner: {
          name: owner.name.trim(),
          email: owner.email.trim(),
          mobile: owner.mobile.trim(),
        },
      })
    }
  }

  return (
    <div className="sa-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sa-modal sa-modal-wide" role="dialog" aria-modal="true" aria-labelledby="sa-wizard-title">
        <div className="sa-modal-header sa-wizard-header">
          <h3 id="sa-wizard-title">
            {registrationType === 'individual' ? 'Add Individual Farm Owner' : 'Add Company'}
          </h3>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-stepper sa-wizard-stepper" aria-label="Registration steps">
          {steps.map((s, idx) => (
            <React.Fragment key={s.num}>
              <div className={`sa-step${step === s.num ? ' active' : step > s.num ? ' done' : ''}`}>
                <span className="sa-step-num">
                  {step > s.num ? <Check size={13} aria-hidden="true" /> : s.num}
                </span>
                <span>{s.label}</span>
              </div>
              {idx < steps.length - 1 && <span className="sa-step-line" aria-hidden="true" />}
            </React.Fragment>
          ))}
        </div>

        <div className="sa-modal-body sa-modal-body-scroll">
          {step === 1 && (
            <div className="sa-type-section" style={{ marginBottom: 12 }}>
              <p className="sa-type-heading" style={{ marginBottom: 6 }}>Select Registration Type</p>
              <div className="sa-type-cards" role="radiogroup" aria-label="Select Registration Type">
                <label className={`sa-type-card${registrationType === 'individual' ? ' selected' : ''}`} style={{ padding: '9px 12px' }}>
                  <input
                    type="radio"
                    name="registrationType"
                    value="individual"
                    checked={registrationType === 'individual'}
                    onChange={() => handleTypeChange('individual')}
                  />
                  <div>
                    <div className="sa-type-card-title">
                      <User size={14} aria-hidden="true" />
                      <span>Individual</span>
                    </div>
                    <div className="sa-type-card-desc">
                      Farm Owner managing their AGRIMAN account personally.
                    </div>
                  </div>
                </label>

                <label className={`sa-type-card${registrationType === 'company' ? ' selected' : ''}`} style={{ padding: '9px 12px' }}>
                  <input
                    type="radio"
                    name="registrationType"
                    value="company"
                    checked={registrationType === 'company'}
                    onChange={() => handleTypeChange('company')}
                  />
                  <div>
                    <div className="sa-type-card-title">
                      <Building2 size={14} aria-hidden="true" />
                      <span>Company</span>
                    </div>
                    <div className="sa-type-card-desc">
                      Organization with company details and a primary Farm Owner.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* ---------- INDIVIDUAL: Step 1 ---------- */}
          {registrationType === 'individual' && step === 1 && (
            <>
              <div className="sa-form-grid-3">
                <div className="sa-field-compact">
                  <label htmlFor="ind-name">Farm Owner Name *</label>
                  <input
                    id="ind-name"
                    type="text"
                    value={individual.name}
                    onChange={(e) => setIndividual((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Full name"
                  />
                  {errors.indName && <span className="sa-field-error">{errors.indName}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ind-email">Email Address *</label>
                  <input
                    id="ind-email"
                    type="email"
                    value={individual.email}
                    onChange={(e) => setIndividual((p) => ({ ...p, email: e.target.value }))}
                    placeholder="owner@example.com"
                  />
                  {errors.indEmail && <span className="sa-field-error">{errors.indEmail}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ind-mobile">Mobile Number *</label>
                  <input
                    id="ind-mobile"
                    type="tel"
                    value={individual.mobile}
                    onChange={(e) => setIndividual((p) => ({ ...p, mobile: e.target.value }))}
                    placeholder="+91 90000 00000"
                  />
                  {errors.indMobile && <span className="sa-field-error">{errors.indMobile}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ind-alt">Alternative Contact (Optional)</label>
                  <input
                    id="ind-alt"
                    type="tel"
                    value={individual.altContact}
                    onChange={(e) => setIndividual((p) => ({ ...p, altContact: e.target.value }))}
                    placeholder="Backup number"
                  />
                </div>
                <div className="sa-field-compact sa-field-span-2">
                  <label htmlFor="ind-photo-btn">Profile Photo (Optional — preview only)</label>
                  <div className="sa-photo-row">
                    {individual.photoPreviewUrl && (
                      <img src={individual.photoPreviewUrl} alt="Selected preview" className="sa-photo-preview" />
                    )}
                    <div className="sa-photo-picker" ref={photoMenuRef}>
                      <button
                        id="ind-photo-btn"
                        type="button"
                        className="sa-btn-secondary"
                        style={{ height: 36 }}
                        onClick={() => setShowPhotoMenu((open) => !open)}
                      >
                        <Upload size={14} aria-hidden="true" />
                        <span>{individual.photoName ? 'Change Photo' : 'Choose File / Camera'}</span>
                      </button>

                      {showPhotoMenu && (
                        <div className="sa-photo-menu" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowPhotoMenu(false)
                              fileInputRef.current?.click()
                            }}
                          >
                            <Upload size={14} aria-hidden="true" />
                            <span>Upload from Device</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowPhotoMenu(false)
                              setShowCameraModal(true)
                            }}
                          >
                            <Camera size={14} aria-hidden="true" />
                            <span>Take Photo (Camera)</span>
                          </button>
                        </div>
                      )}

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        style={{ display: 'none' }}
                        tabIndex={-1}
                      />

                      {individual.photoName && (
                        <>
                          <span className="sa-activity-meta" style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {individual.photoName}
                          </span>
                          <button
                            type="button"
                            className="sa-btn-secondary sa-btn-sm"
                            onClick={handleRemovePhoto}
                            aria-label="Remove photo"
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <DetailedAddressFields
                prefix="ind"
                addr={individual}
                onChange={(patch) => setIndividual((p) => ({ ...p, ...patch }))}
                errors={errors}
                status={indLookup.status}
                postOffices={indLookup.postOffices}
              />
            </>
          )}

          {/* ---------- INDIVIDUAL: Step 2 (Review) ---------- */}
          {registrationType === 'individual' && step === 2 && (
            <>
              {!isLive && (
                <div className="sa-notice-inline">
                  Preview Mode: Confirming adds this Individual Farm Owner to the sample list only. No live account is created.
                </div>
              )}
              <div className="sa-detail-grid">
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Type</span>
                  <span className="sa-detail-value">Individual</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Account Role</span>
                  <span className="sa-detail-value">Farm Owner (Primary Admin)</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Farm Owner Name</span>
                  <span className="sa-detail-value">{individual.name}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Email Address</span>
                  <span className="sa-detail-value">{individual.email}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Mobile Number</span>
                  <span className="sa-detail-value">{individual.mobile}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Alternative Contact</span>
                  <span className="sa-detail-value">{individual.altContact || '—'}</span>
                </div>
                <div className="sa-detail-item full">
                  <span className="sa-detail-label">Full Address</span>
                  <span className="sa-detail-value">{formatFullAddress(individual)}</span>
                </div>
                {individual.photoName && (
                  <div className="sa-detail-item full">
                    <span className="sa-detail-label">Profile Photo (Preview)</span>
                    <span className="sa-detail-value">{individual.photoName}</span>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ---------- COMPANY: Step 1 ---------- */}
          {registrationType === 'company' && step === 1 && (
            <>
              <div className="sa-form-grid-compact">
                <div className="sa-field-compact">
                  <label htmlFor="cw-name">Company Name *</label>
                  <input
                    id="cw-name"
                    type="text"
                    value={company.name}
                    onChange={(e) => setCompany((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g., Sunrise Agro Farms Pvt Ltd"
                  />
                  {errors.companyName && <span className="sa-field-error">{errors.companyName}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="cw-regno">Company Registration No (Optional)</label>
                  <input
                    id="cw-regno"
                    type="text"
                    value={company.registrationNumber}
                    onChange={(e) => setCompany((p) => ({ ...p, registrationNumber: e.target.value }))}
                    placeholder="Optional CIN / Reg No"
                  />
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="cw-email">Company Email *</label>
                  <input
                    id="cw-email"
                    type="email"
                    value={company.email}
                    onChange={(e) => setCompany((p) => ({ ...p, email: e.target.value }))}
                    placeholder="contact@company.example"
                  />
                  {errors.companyEmail && <span className="sa-field-error">{errors.companyEmail}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="cw-phone">Company Contact Number *</label>
                  <input
                    id="cw-phone"
                    type="tel"
                    value={company.phone}
                    onChange={(e) => setCompany((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+91 90000 00000"
                  />
                  {errors.companyPhone && <span className="sa-field-error">{errors.companyPhone}</span>}
                </div>
              </div>

              <DetailedAddressFields
                prefix="cmp"
                addr={company}
                onChange={(patch) => setCompany((p) => ({ ...p, ...patch }))}
                errors={errors}
                status={cmpLookup.status}
                postOffices={cmpLookup.postOffices}
              />
            </>
          )}

          {/* ---------- COMPANY: Step 2 (Primary Farm Owner) ---------- */}
          {registrationType === 'company' && step === 2 && (
            <>
              <div className="sa-notice-inline">
                The primary <strong>Farm Owner</strong> manages this company&apos;s AGRIMAN account. Password setup will be enabled once live backend registration is connected.
              </div>
              <div className="sa-form-grid-compact">
                <div className="sa-field-compact sa-field-span-3">
                  <label htmlFor="ow-name">Farm Owner Name *</label>
                  <input
                    id="ow-name"
                    type="text"
                    value={owner.name}
                    onChange={(e) => setOwner((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Full name of primary Farm Owner"
                  />
                  {errors.ownerName && <span className="sa-field-error">{errors.ownerName}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ow-email">Farm Owner Email *</label>
                  <input
                    id="ow-email"
                    type="email"
                    value={owner.email}
                    onChange={(e) => setOwner((p) => ({ ...p, email: e.target.value }))}
                    placeholder="owner@company.example"
                  />
                  {errors.ownerEmail && <span className="sa-field-error">{errors.ownerEmail}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ow-mobile">Farm Owner Mobile Number *</label>
                  <input
                    id="ow-mobile"
                    type="tel"
                    value={owner.mobile}
                    onChange={(e) => setOwner((p) => ({ ...p, mobile: e.target.value }))}
                    placeholder="+91 90000 00000"
                  />
                  {errors.ownerMobile && <span className="sa-field-error">{errors.ownerMobile}</span>}
                </div>
              </div>
            </>
          )}

          {/* ---------- COMPANY: Step 3 (Review) ---------- */}
          {registrationType === 'company' && step === 3 && (
            <>
              {!isLive && (
                <div className="sa-notice-inline">
                  Preview Mode: Confirming adds this Company and its primary Farm Owner to the sample list only. No live account is created.
                </div>
              )}
              <h4 style={{ margin: '0 0 10px', fontSize: 13.5, color: 'var(--sa-accent)' }}>Company Details</h4>
              <div className="sa-detail-grid" style={{ marginBottom: 16 }}>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Type</span>
                  <span className="sa-detail-value">Company (Organization)</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Company Name</span>
                  <span className="sa-detail-value">{company.name}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Number</span>
                  <span className="sa-detail-value">{company.registrationNumber || '—'}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Company Email</span>
                  <span className="sa-detail-value">{company.email}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Contact Number</span>
                  <span className="sa-detail-value">{company.phone}</span>
                </div>
                <div className="sa-detail-item full">
                  <span className="sa-detail-label">Company Address</span>
                  <span className="sa-detail-value">{formatFullAddress(company)}</span>
                </div>
              </div>

              <h4 style={{ margin: '0 0 10px', fontSize: 13.5, color: 'var(--sa-accent)' }}>Primary Farm Owner</h4>
              <div className="sa-detail-grid">
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Farm Owner Name</span>
                  <span className="sa-detail-value">{owner.name}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Email</span>
                  <span className="sa-detail-value">{owner.email}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Mobile Number</span>
                  <span className="sa-detail-value">{owner.mobile}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Account Role</span>
                  <span className="sa-detail-value">Farm Owner (Primary Admin)</span>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="sa-modal-footer sa-wizard-footer">
          {step === 1 ? (
            <button type="button" className="sa-btn-secondary" onClick={onClose}>
              Cancel
            </button>
          ) : (
            <button type="button" className="sa-btn-secondary" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back</span>
            </button>
          )}

          {step < finalStep ? (
            <button type="button" className="sa-btn-accent" onClick={handleNext}>
              <span>Next</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="sa-btn-accent" onClick={handleConfirm}>
              <Check size={14} aria-hidden="true" />
              <span>{isLive ? 'Confirm' : 'Confirm (Preview)'}</span>
            </button>
          )}
        </div>
      </div>

      {showCameraModal && (
        <CameraCaptureModal
          onCapture={handleCameraCapture}
          onClose={() => setShowCameraModal(false)}
        />
      )}
    </div>
  )
}

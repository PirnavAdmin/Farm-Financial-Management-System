import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  Check,
  Pencil,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react'
import CameraCaptureModal from './CameraCaptureModal.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import {
  clearCompanyRegistrationDraft,
  isValidEmail,
  isValidMobile,
  isValidPinCode,
  loadCompanyRegistrationDraft,
  saveCompanyRegistrationDraft,
  validatePhotoFile,
} from '../superAdminCompanyUtils.js'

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
  const latestPinRef = useRef('')
  const onFillRef = useRef(onFill)

  useEffect(() => {
    onFillRef.current = onFill
  }, [onFill])

  useEffect(() => {
    const clean = String(pinCode || '').replace(/\D/g, '')
    latestPinRef.current = clean

    let cancelled = false
    if (clean.length < 6) {
      queueMicrotask(() => {
        if (cancelled || latestPinRef.current !== clean) return
        setStatus({ state: 'idle', text: clean.length > 0 ? 'Enter 6-digit PIN code' : '' })
        setPostOffices([])
      })
      return () => {
        cancelled = true
      }
    }

    queueMicrotask(() => {
      if (cancelled || latestPinRef.current !== clean) return
      setStatus({ state: 'loading', text: 'Looking up PIN code...' })
    })

    const lookupPin = async () => {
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
        if (cancelled || latestPinRef.current !== clean) return
        setPostOffices(result.names)
        onFillRef.current?.({
          village: result.village,
          mandal: result.mandal,
          district: result.district,
          state: result.state,
        })
        setStatus({ state: 'ok', text: `Auto-filled (${result.district}, ${result.state})` })
      })
      .catch(() => {
        if (cancelled || latestPinRef.current !== clean) return
        setStatus({ state: 'err', text: 'PIN code not found — enter fields manually.' })
        setPostOffices([])
      })

    return () => {
      cancelled = true
    }
  }, [pinCode])

  return { status, postOffices }
}

function DetailedAddressFields({ prefix, addr, onChange, errors, status, postOffices }) {
  const [manualVillageMode, setManualVillageMode] = useState(false)
  const showDropdown = postOffices.length > 1 && !manualVillageMode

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
            onChange={(e) => {
              setManualVillageMode(false)
              onChange({ pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) })
            }}
            placeholder="6-digit PIN"
          />
          {errors[`${prefix}Pin`] && <span className="sa-field-error">{errors[`${prefix}Pin`]}</span>}
        </div>

        <div className="sa-field-compact sa-field-span-2">
          <label htmlFor={`${prefix}-street`}>House / Street / Landmark (Optional)</label>
          <input
            id={`${prefix}-street`}
            type="text"
            value={addr.street}
            onChange={(e) => onChange({ street: e.target.value })}
            placeholder="Door no, street name, near landmark"
          />
        </div>

        <div className="sa-field-compact">
          <div className="sa-mod-inline-label-row">
            <label htmlFor={`${prefix}-village`}>Village / Area *</label>
            {postOffices.length > 1 && (
              <button
                type="button"
                className="sa-mod-link-btn"
                onClick={() => setManualVillageMode((v) => !v)}
              >
                {manualVillageMode ? 'Choose from postal list' : 'Enter manually'}
              </button>
            )}
          </div>
          {showDropdown ? (
            <select
              id={`${prefix}-village`}
              value={postOffices.includes(addr.village) ? addr.village : postOffices[0]}
              onChange={(e) => onChange({ village: e.target.value })}
            >
              {postOffices.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={`${prefix}-village`}
              type="text"
              value={addr.village}
              onChange={(e) => onChange({ village: e.target.value })}
              placeholder="Auto-filled from PIN or enter manually"
            />
          )}
          {errors[`${prefix}Village`] && <span className="sa-field-error">{errors[`${prefix}Village`]}</span>}
        </div>

        <div className="sa-field-compact">
          <label htmlFor={`${prefix}-mandal`}>Mandal / Taluk (Optional)</label>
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

function PhotoSelector({
  buttonId,
  photoName,
  photoPreviewUrl,
  photoError,
  onSelectFile,
  onOpenCamera,
  onRemove,
}) {
  const [showPhotoMenu, setShowPhotoMenu] = useState(false)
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

  return (
    <div className="sa-field-compact sa-field-span-2">
      <label htmlFor={buttonId}>Profile Photo (Optional — local preview only; file name saved)</label>
      <div className="sa-photo-row">
        {photoPreviewUrl && (
          <img src={photoPreviewUrl} alt="Selected preview" className="sa-photo-preview" />
        )}
        <div className="sa-photo-picker" ref={photoMenuRef}>
          <button
            id={buttonId}
            type="button"
            className="sa-btn-secondary"
            style={{ height: 36 }}
            onClick={() => setShowPhotoMenu((open) => !open)}
          >
            <Upload size={14} aria-hidden="true" />
            <span>{photoName ? 'Replace Photo' : 'Choose File / Camera'}</span>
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
                  onOpenCamera()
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
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) onSelectFile(file)
            }}
            style={{ display: 'none' }}
            tabIndex={-1}
          />

          {photoName && (
            <>
              <span
                className="sa-activity-meta"
                style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={photoName}
              >
                {photoName}
              </span>
              <button
                type="button"
                className="sa-btn-secondary sa-btn-sm"
                onClick={onRemove}
                aria-label="Remove photo"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
      {photoError && <span className="sa-field-error">{photoError}</span>}
    </div>
  )
}

export default function AddCompanyWizard({
  onClose,
  onConfirm,
  submitting = false,
  submitError = '',
  onClearSubmitError,
}) {
  const isLive = hasSuperAdminToken()
  const [initialDraft] = useState(() => loadCompanyRegistrationDraft())
  const [registrationType, setRegistrationType] = useState(
    () => initialDraft?.registrationType || 'individual'
  )
  const [step, setStep] = useState(() => initialDraft?.step || 1)

  const [individual, setIndividual] = useState(() => ({
    name: '',
    email: '',
    mobile: '',
    altContact: '',
    photoName: '',
    ...emptyAddress(),
    ...(initialDraft?.individual || {}),
    photoPreviewUrl: '',
  }))

  const [company, setCompany] = useState(() => ({
    name: '',
    registrationNumber: '',
    email: '',
    phone: '',
    ...emptyAddress(),
    ...(initialDraft?.company || {}),
  }))

  const [owner, setOwner] = useState(() => ({
    name: '',
    email: '',
    mobile: '',
    altContact: '',
    photoName: '',
    ...(initialDraft?.owner || {}),
    photoPreviewUrl: '',
  }))

  const [errors, setErrors] = useState({})
  const [photoError, setPhotoError] = useState('')
  const [cameraTarget, setCameraTarget] = useState('') // '' | 'individual' | 'owner'
  const [platformMeta, setPlatformMeta] = useState({
    requireApproval: true,
    enabledModules: null,
  })
  const submittingRef = useRef(false)

  useEffect(() => {
    saveCompanyRegistrationDraft({
      registrationType,
      step,
      individual,
      company,
      owner,
    })
  }, [registrationType, step, individual, company, owner])

  const handleExplicitClose = () => {
    if (submitting) return
    clearCompanyRegistrationDraft()
    onClose?.()
  }

  useEffect(() => {
    if (!isLive) return undefined
    let active = true
    ;(async () => {
      try {
        const [settingsRes, modulesRes] = await Promise.all([
          superAdminService.getSettings(),
          superAdminService.getModules(),
        ])
        if (!active) return
        const modList = Array.isArray(modulesRes) ? modulesRes : []
        const enabledNames = modList
          .filter((m) => m.enabled ?? m.isEnabled)
          .map((m) => m.name || m.key)
        setPlatformMeta({
          requireApproval: settingsRes?.requireCompanyApproval !== false,
          enabledModules: enabledNames,
        })
      } catch {
        // Non-blocking review metadata
      }
    })()
    return () => {
      active = false
    }
  }, [isLive])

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
      if (individual.photoPreviewUrl) URL.revokeObjectURL(individual.photoPreviewUrl)
    }
  }, [individual.photoPreviewUrl])

  useEffect(() => {
    return () => {
      if (owner.photoPreviewUrl) URL.revokeObjectURL(owner.photoPreviewUrl)
    }
  }, [owner.photoPreviewUrl])

  const steps = registrationType === 'individual' ? INDIVIDUAL_STEPS : COMPANY_STEPS
  const finalStep = steps.length

  const handleTypeChange = (nextType) => {
    if (nextType === registrationType || submitting) return
    onClearSubmitError?.()
    setRegistrationType(nextType)
    setStep(1)
    setErrors({})
    setPhotoError('')
  }

  const applyPhotoFile = (target, file) => {
    const check = validatePhotoFile(file)
    if (!check.valid) {
      setPhotoError(check.message)
      return
    }
    setPhotoError('')
    const previewUrl = URL.createObjectURL(file)
    if (target === 'individual') {
      if (individual.photoPreviewUrl) URL.revokeObjectURL(individual.photoPreviewUrl)
      setIndividual((p) => ({ ...p, photoName: file.name, photoPreviewUrl: previewUrl }))
    } else {
      if (owner.photoPreviewUrl) URL.revokeObjectURL(owner.photoPreviewUrl)
      setOwner((p) => ({ ...p, photoName: file.name, photoPreviewUrl: previewUrl }))
    }
  }

  const handleCameraCapture = ({ name, previewUrl }) => {
    setPhotoError('')
    if (cameraTarget === 'owner') {
      if (owner.photoPreviewUrl) URL.revokeObjectURL(owner.photoPreviewUrl)
      setOwner((p) => ({ ...p, photoName: name, photoPreviewUrl: previewUrl }))
    } else {
      if (individual.photoPreviewUrl) URL.revokeObjectURL(individual.photoPreviewUrl)
      setIndividual((p) => ({ ...p, photoName: name, photoPreviewUrl: previewUrl }))
    }
    setCameraTarget('')
  }

  const handleRemovePhoto = (target) => {
    setPhotoError('')
    if (target === 'owner') {
      if (owner.photoPreviewUrl) URL.revokeObjectURL(owner.photoPreviewUrl)
      setOwner((p) => ({ ...p, photoName: '', photoPreviewUrl: '' }))
    } else {
      if (individual.photoPreviewUrl) URL.revokeObjectURL(individual.photoPreviewUrl)
      setIndividual((p) => ({ ...p, photoName: '', photoPreviewUrl: '' }))
    }
  }

  const validateIndividualStep1 = () => {
    const next = {}
    if (!individual.name.trim()) next.indName = 'Farm Owner Name is required.'
    if (!individual.email.trim()) next.indEmail = 'Email Address is required.'
    else if (!isValidEmail(individual.email)) next.indEmail = 'Enter a valid email address.'

    if (!individual.mobile.trim()) next.indMobile = 'Mobile Number is required.'
    else if (!isValidMobile(individual.mobile)) next.indMobile = 'Enter a valid 10–15 digit mobile number.'

    if (individual.altContact.trim() && !isValidMobile(individual.altContact)) {
      next.indAlt = 'Enter a valid 10–15 digit contact number.'
    }

    if (!isValidPinCode(individual.pinCode)) next.indPin = 'Enter a valid 6-digit PIN code.'
    if (!individual.village.trim()) next.indVillage = 'Village / Area is required.'
    if (!individual.district.trim()) next.indDistrict = 'District is required.'
    if (!individual.state.trim()) next.indState = 'State is required.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const validateCompanyStep1 = () => {
    const next = {}
    if (!company.name.trim()) next.companyName = 'Company Name is required.'
    if (!company.email.trim()) next.companyEmail = 'Company Email is required.'
    else if (!isValidEmail(company.email)) next.companyEmail = 'Enter a valid email address.'

    if (!company.phone.trim()) next.companyPhone = 'Contact Number is required.'
    else if (!isValidMobile(company.phone)) next.companyPhone = 'Enter a valid 10–15 digit phone number.'

    if (!isValidPinCode(company.pinCode)) next.cmpPin = 'Enter a valid 6-digit PIN code.'
    if (!company.village.trim()) next.cmpVillage = 'Village / Area is required.'
    if (!company.district.trim()) next.cmpDistrict = 'District is required.'
    if (!company.state.trim()) next.cmpState = 'State is required.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const validateCompanyStep2 = () => {
    const next = {}
    if (!owner.name.trim()) next.ownerName = 'Farm Owner Full Name is required.'
    if (!owner.email.trim()) next.ownerEmail = 'Email Address is required.'
    else if (!isValidEmail(owner.email)) next.ownerEmail = 'Enter a valid email address.'

    if (!owner.mobile.trim()) next.ownerMobile = 'Mobile Number is required.'
    else if (!isValidMobile(owner.mobile)) next.ownerMobile = 'Enter a valid 10–15 digit mobile number.'

    if (owner.altContact.trim() && !isValidMobile(owner.altContact)) {
      next.ownerAlt = 'Enter a valid 10–15 digit contact number.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleNext = () => {
    onClearSubmitError?.()
    if (registrationType === 'individual') {
      if (step === 1 && validateIndividualStep1()) setStep(2)
    } else {
      if (step === 1 && validateCompanyStep1()) setStep(2)
      else if (step === 2 && validateCompanyStep2()) setStep(3)
    }
  }

  const handleConfirm = async () => {
    if (submitting || submittingRef.current) return
    const valid =
      registrationType === 'individual'
        ? validateIndividualStep1()
        : validateCompanyStep1() && validateCompanyStep2()
    if (!valid) return

    submittingRef.current = true
    try {
      if (registrationType === 'individual') {
        await onConfirm({
          registrationType: 'individual',
          individual: {
            name: individual.name.trim(),
            email: individual.email.trim(),
            mobile: individual.mobile.trim(),
            address: formatFullAddress(individual),
            altContact: individual.altContact.trim() || null,
            photoName: individual.photoName || null,
          },
        })
      } else {
        await onConfirm({
          registrationType: 'company',
          company: {
            name: company.name.trim(),
            registrationNumber: company.registrationNumber.trim() || null,
            email: company.email.trim(),
            phone: company.phone.trim(),
            address: formatFullAddress(company),
          },
          owner: {
            name: owner.name.trim(),
            email: owner.email.trim(),
            mobile: owner.mobile.trim(),
            altContact: owner.altContact.trim() || null,
            photoName: owner.photoName || null,
          },
        })
      }
    } finally {
      submittingRef.current = false
    }
  }

  const initialActivationLabel = platformMeta.requireApproval
    ? 'Pending Approval (Default platform policy)'
    : 'Active immediately'

  return (
    <div
      className="sa-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) handleExplicitClose()
      }}
    >
      <div className="sa-modal sa-modal-wide" role="dialog" aria-modal="true" aria-labelledby="sa-wizard-title">
        <div className="sa-modal-header sa-wizard-header">
          <h3 id="sa-wizard-title">
            {registrationType === 'individual' ? 'Add Individual Farm Owner' : 'Add Company'}
          </h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={handleExplicitClose}
            disabled={submitting}
            aria-label="Close"
          >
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
            <div className="sa-type-section" style={{ marginBottom: 14 }}>
              <p className="sa-type-heading" style={{ marginBottom: 8 }}>Select Registration Type</p>
              <div className="sa-type-cards" role="radiogroup" aria-label="Select Registration Type">
                <label className={`sa-type-card${registrationType === 'individual' ? ' selected' : ''}`}>
                  <input
                    type="radio"
                    name="registrationType"
                    value="individual"
                    checked={registrationType === 'individual'}
                    onChange={() => handleTypeChange('individual')}
                    disabled={submitting}
                  />
                  <div>
                    <div className="sa-type-card-title">
                      <User size={15} aria-hidden="true" />
                      <span>Individual</span>
                    </div>
                    <div className="sa-type-card-desc">
                      A Farm Owner managing their AGRIMAN account personally.
                    </div>
                  </div>
                </label>

                <label className={`sa-type-card${registrationType === 'company' ? ' selected' : ''}`}>
                  <input
                    type="radio"
                    name="registrationType"
                    value="company"
                    checked={registrationType === 'company'}
                    onChange={() => handleTypeChange('company')}
                    disabled={submitting}
                  />
                  <div>
                    <div className="sa-type-card-title">
                      <Building2 size={15} aria-hidden="true" />
                      <span>Company</span>
                    </div>
                    <div className="sa-type-card-desc">
                      An organization with company details and a primary Farm Owner.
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
                  {errors.indAlt && <span className="sa-field-error">{errors.indAlt}</span>}
                </div>

                <PhotoSelector
                  buttonId="ind-photo-btn"
                  photoName={individual.photoName}
                  photoPreviewUrl={individual.photoPreviewUrl}
                  photoError={photoError}
                  onSelectFile={(file) => applyPhotoFile('individual', file)}
                  onOpenCamera={() => setCameraTarget('individual')}
                  onRemove={() => handleRemovePhoto('individual')}
                />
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
              <div className="sa-detail-grid" style={{ marginBottom: 14 }}>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Type</span>
                  <span className="sa-detail-value">Individual</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Assigned Role</span>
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
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Initial Account Status</span>
                  <span className="sa-detail-value">{initialActivationLabel}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Default Module Configuration</span>
                  <span className="sa-detail-value">
                    {Array.isArray(platformMeta.enabledModules)
                      ? `${platformMeta.enabledModules.length} globally enabled modules`
                      : 'All active platform modules'}
                  </span>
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
              <button
                type="button"
                className="sa-btn-secondary sa-btn-sm"
                onClick={() => setStep(1)}
                disabled={submitting}
              >
                <Pencil size={13} aria-hidden="true" />
                <span>Edit Details</span>
              </button>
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
                  <label htmlFor="cw-regno">Company Registration No / CIN (Optional)</label>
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
                <ShieldCheck size={14} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />
                The primary <strong>Farm Owner</strong> manages this company&apos;s AGRIMAN account. Platform-level Super Admin roles cannot be assigned during onboarding.
              </div>
              <div className="sa-form-grid-3">
                <div className="sa-field-compact">
                  <label htmlFor="ow-name">Farm Owner Full Name *</label>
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
                  <label htmlFor="ow-email">Email Address *</label>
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
                  <label htmlFor="ow-mobile">Mobile Number *</label>
                  <input
                    id="ow-mobile"
                    type="tel"
                    value={owner.mobile}
                    onChange={(e) => setOwner((p) => ({ ...p, mobile: e.target.value }))}
                    placeholder="+91 90000 00000"
                  />
                  {errors.ownerMobile && <span className="sa-field-error">{errors.ownerMobile}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ow-alt">Alternative Contact (Optional)</label>
                  <input
                    id="ow-alt"
                    type="tel"
                    value={owner.altContact}
                    onChange={(e) => setOwner((p) => ({ ...p, altContact: e.target.value }))}
                    placeholder="Backup contact number"
                  />
                  {errors.ownerAlt && <span className="sa-field-error">{errors.ownerAlt}</span>}
                </div>

                <PhotoSelector
                  buttonId="ow-photo-btn"
                  photoName={owner.photoName}
                  photoPreviewUrl={owner.photoPreviewUrl}
                  photoError={photoError}
                  onSelectFile={(file) => applyPhotoFile('owner', file)}
                  onOpenCamera={() => setCameraTarget('owner')}
                  onRemove={() => handleRemovePhoto('owner')}
                />
              </div>
            </>
          )}

          {/* ---------- COMPANY: Step 3 (Review) ---------- */}
          {registrationType === 'company' && step === 3 && (
            <>
              <div className="sa-mod-review-head">
                <h4 style={{ margin: 0, fontSize: 13.5, color: 'var(--sa-accent)' }}>Company Information &amp; Address</h4>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setStep(1)}
                  disabled={submitting}
                >
                  <Pencil size={12} aria-hidden="true" />
                  <span>Edit Details</span>
                </button>
              </div>
              <div className="sa-detail-grid" style={{ marginBottom: 16 }}>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Type</span>
                  <span className="sa-detail-value">Company</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Company Name</span>
                  <span className="sa-detail-value">{company.name}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Number / CIN</span>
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
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Account Activation Status</span>
                  <span className="sa-detail-value">{initialActivationLabel}</span>
                </div>
                <div className="sa-detail-item full">
                  <span className="sa-detail-label">Company Address</span>
                  <span className="sa-detail-value">{formatFullAddress(company)}</span>
                </div>
              </div>

              <div className="sa-mod-review-head">
                <h4 style={{ margin: 0, fontSize: 13.5, color: 'var(--sa-accent)' }}>Primary Farm Owner &amp; Initial Modules</h4>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setStep(2)}
                  disabled={submitting}
                >
                  <Pencil size={12} aria-hidden="true" />
                  <span>Edit Owner</span>
                </button>
              </div>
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
                  <span className="sa-detail-label">Alternative Contact</span>
                  <span className="sa-detail-value">{owner.altContact || '—'}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Assigned Role</span>
                  <span className="sa-detail-value">Farm Owner (Primary Admin)</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Initial Module Summary</span>
                  <span className="sa-detail-value">
                    {Array.isArray(platformMeta.enabledModules)
                      ? `${platformMeta.enabledModules.length} enabled modules (${platformMeta.enabledModules.slice(0, 4).join(', ')}${platformMeta.enabledModules.length > 4 ? '…' : ''})`
                      : 'All globally enabled platform modules'}
                  </span>
                </div>
              </div>
            </>
          )}

          {submitError && (
            <div className="sa-feedback-banner error" role="alert" style={{ marginTop: 14, marginBottom: 0 }}>
              <span>{submitError}</span>
              {onClearSubmitError && (
                <button
                  type="button"
                  className="sa-feedback-close"
                  onClick={onClearSubmitError}
                  aria-label="Dismiss error"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="sa-modal-footer sa-wizard-footer">
          {step === 1 ? (
            <button type="button" className="sa-btn-secondary" onClick={handleExplicitClose} disabled={submitting}>
              Cancel
            </button>
          ) : (
            <button
              type="button"
              className="sa-btn-secondary"
              onClick={() => setStep((s) => s - 1)}
              disabled={submitting}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back</span>
            </button>
          )}

          {step < finalStep ? (
            <button type="button" className="sa-btn-accent" onClick={handleNext} disabled={submitting}>
              <span>Next</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="sa-btn-accent"
              onClick={handleConfirm}
              disabled={submitting || !isLive}
            >
              <Check size={14} aria-hidden="true" />
              <span>{submitting ? 'Saving...' : 'Confirm Registration'}</span>
            </button>
          )}
        </div>
      </div>

      {cameraTarget && (
        <CameraCaptureModal
          onCapture={handleCameraCapture}
          onClose={() => setCameraTarget('')}
        />
      )}
    </div>
  )
}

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
  COMPANY_VALIDATION_MESSAGES,
  clearCompanyRegistrationDraft,
  isValidCompanyName,
  isValidEmail,
  isValidMobile,
  isValidPinCode,
  loadCompanyRegistrationDraft,
  sanitizeCompanyNameInput,
  sanitizeEmailInput,
  sanitizeMobileInput,
  sanitizePinCodeInput,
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
    const raw = String(pinCode || '').trim()
    const clean = raw.replace(/\D/g, '')
    latestPinRef.current = raw

    let cancelled = false
    if (!/^[1-9]\d{5}$/.test(raw)) {
      queueMicrotask(() => {
        if (cancelled || latestPinRef.current !== raw) return
        setStatus({ state: 'idle', text: '' })
        setPostOffices([])
      })
      return () => {
        cancelled = true
      }
    }

    queueMicrotask(() => {
      if (cancelled || latestPinRef.current !== raw) return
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
        if (cancelled || latestPinRef.current !== raw) return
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
        if (cancelled || latestPinRef.current !== raw) return
        setStatus({ state: 'err', text: 'PIN code not found — enter fields manually.' })
        setPostOffices([])
      })

    return () => {
      cancelled = true
    }
  }, [pinCode])

  return { status, postOffices }
}

function DetailedAddressFields({ prefix, addr, onChange, onBlurField, errors, status, postOffices }) {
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
            className={errors[`${prefix}Pin`] ? 'sa-input-invalid' : ''}
            aria-invalid={Boolean(errors[`${prefix}Pin`])}
            onChange={(e) => {
              setManualVillageMode(false)
              onChange({ pinCode: sanitizePinCodeInput(e.target.value) })
            }}
            onBlur={() => onBlurField?.(`${prefix}Pin`)}
            placeholder="6-digit PIN"
          />
          {errors[`${prefix}Pin`] && (
            <span className="sa-field-error" role="alert">{errors[`${prefix}Pin`]}</span>
          )}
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
              className={errors[`${prefix}Village`] ? 'sa-input-invalid' : ''}
              aria-invalid={Boolean(errors[`${prefix}Village`])}
              onChange={(e) => onChange({ village: e.target.value })}
              onBlur={() => onBlurField?.(`${prefix}Village`)}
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
              className={errors[`${prefix}Village`] ? 'sa-input-invalid' : ''}
              aria-invalid={Boolean(errors[`${prefix}Village`])}
              onChange={(e) => onChange({ village: e.target.value })}
              onBlur={() => onBlurField?.(`${prefix}Village`)}
              placeholder="Auto-filled from PIN or enter manually"
            />
          )}
          {errors[`${prefix}Village`] && (
            <span className="sa-field-error" role="alert">{errors[`${prefix}Village`]}</span>
          )}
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
            className={errors[`${prefix}District`] ? 'sa-input-invalid' : ''}
            aria-invalid={Boolean(errors[`${prefix}District`])}
            onChange={(e) => onChange({ district: e.target.value })}
            onBlur={() => onBlurField?.(`${prefix}District`)}
            placeholder="Auto-filled from PIN"
          />
          {errors[`${prefix}District`] && (
            <span className="sa-field-error" role="alert">{errors[`${prefix}District`]}</span>
          )}
        </div>

        <div className="sa-field-compact">
          <label htmlFor={`${prefix}-state`}>State *</label>
          <input
            id={`${prefix}-state`}
            type="text"
            value={addr.state}
            className={errors[`${prefix}State`] ? 'sa-input-invalid' : ''}
            aria-invalid={Boolean(errors[`${prefix}State`])}
            onChange={(e) => onChange({ state: e.target.value })}
            onBlur={() => onBlurField?.(`${prefix}State`)}
            placeholder="Auto-filled from PIN"
          />
          {errors[`${prefix}State`] && (
            <span className="sa-field-error" role="alert">{errors[`${prefix}State`]}</span>
          )}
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
  const validationTimersRef = useRef({})

  useEffect(() => {
    const timers = validationTimersRef.current
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t))
    }
  }, [])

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

  const WIZARD_FIELD_IDS = {
    indName: 'ind-name',
    indEmail: 'ind-email',
    indMobile: 'ind-mobile',
    indAlt: 'ind-alt',
    indPin: 'ind-pin',
    indVillage: 'ind-village',
    indDistrict: 'ind-district',
    indState: 'ind-state',
    companyName: 'cw-name',
    companyEmail: 'cw-email',
    companyPhone: 'cw-phone',
    cmpPin: 'cmp-pin',
    cmpVillage: 'cmp-village',
    cmpDistrict: 'cmp-district',
    cmpState: 'cmp-state',
    ownerName: 'ow-name',
    ownerEmail: 'ow-email',
    ownerMobile: 'ow-mobile',
    ownerAlt: 'ow-alt',
  }

  const getFieldError = (key, overrides = {}) => {
    const ind = overrides.individual || individual
    const cmp = overrides.company || company
    const ow = overrides.owner || owner

    switch (key) {
      case 'indName':
        return isValidCompanyName(ind.name) ? '' : 'Please enter a valid farm owner name.'
      case 'indEmail':
        return isValidEmail(ind.email) ? '' : COMPANY_VALIDATION_MESSAGES.email
      case 'indMobile':
        return isValidMobile(ind.mobile) ? '' : COMPANY_VALIDATION_MESSAGES.mobile
      case 'indAlt':
        return ind.altContact.trim() && !isValidMobile(ind.altContact)
          ? COMPANY_VALIDATION_MESSAGES.mobile
          : ''
      case 'indPin':
        return isValidPinCode(ind.pinCode) ? '' : COMPANY_VALIDATION_MESSAGES.pinCode
      case 'indVillage':
        return ind.village.trim() ? '' : 'Village / Area is required.'
      case 'indDistrict':
        return ind.district.trim() ? '' : 'District is required.'
      case 'indState':
        return ind.state.trim() ? '' : 'State is required.'

      case 'companyName':
        return isValidCompanyName(cmp.name) ? '' : COMPANY_VALIDATION_MESSAGES.companyName
      case 'companyEmail':
        return isValidEmail(cmp.email) ? '' : COMPANY_VALIDATION_MESSAGES.email
      case 'companyPhone':
        return isValidMobile(cmp.phone) ? '' : COMPANY_VALIDATION_MESSAGES.mobile
      case 'cmpPin':
        return isValidPinCode(cmp.pinCode) ? '' : COMPANY_VALIDATION_MESSAGES.pinCode
      case 'cmpVillage':
        return cmp.village.trim() ? '' : 'Village / Area is required.'
      case 'cmpDistrict':
        return cmp.district.trim() ? '' : 'District is required.'
      case 'cmpState':
        return cmp.state.trim() ? '' : 'State is required.'

      case 'ownerName':
        return isValidCompanyName(ow.name) ? '' : 'Please enter a valid farm owner name.'
      case 'ownerEmail':
        return isValidEmail(ow.email) ? '' : COMPANY_VALIDATION_MESSAGES.email
      case 'ownerMobile':
        return isValidMobile(ow.mobile) ? '' : COMPANY_VALIDATION_MESSAGES.mobile
      case 'ownerAlt':
        return ow.altContact.trim() && !isValidMobile(ow.altContact)
          ? COMPANY_VALIDATION_MESSAGES.mobile
          : ''
      default:
        return ''
    }
  }

  const updateErrorKey = (key, msg) => {
    setErrors((prev) => {
      if (!msg) {
        if (!prev[key]) return prev
        const next = { ...prev }
        delete next[key]
        return next
      }
      return { ...prev, [key]: msg }
    })
  }

  const clearFieldTimer = (key) => {
    if (validationTimersRef.current[key]) {
      window.clearTimeout(validationTimersRef.current[key])
      delete validationTimersRef.current[key]
    }
  }

  const scheduleFieldValidation = (key, overrides, valueToCheck, delayMs = 500) => {
    clearFieldTimer(key)
    if (!String(valueToCheck ?? '').trim()) return
    validationTimersRef.current[key] = window.setTimeout(() => {
      updateErrorKey(key, getFieldError(key, overrides))
    }, delayMs)
  }

  const handleBlurField = (key) => {
    clearFieldTimer(key)
    updateErrorKey(key, getFieldError(key))
  }

  const handleLiveValidation = (key, overrides, valueToCheck, { debounce = false } = {}) => {
    clearFieldTimer(key)
    const msg = getFieldError(key, overrides)
    if (!msg) {
      // Clear error immediately once valid
      if (errors[key]) updateErrorKey(key, '')
      return
    }
    if (errors[key]) {
      updateErrorKey(key, msg)
    } else if (debounce) {
      scheduleFieldValidation(key, overrides, valueToCheck, 500)
    }
  }

  const validateKeys = (keys) => {
    const next = {}
    for (const key of keys) {
      const msg = getFieldError(key)
      if (msg) next[key] = msg
    }
    setErrors(next)
    const firstInvalid = keys.find((k) => Boolean(next[k]))
    if (firstInvalid && WIZARD_FIELD_IDS[firstInvalid]) {
      const el = document.getElementById(WIZARD_FIELD_IDS[firstInvalid])
      if (el && typeof el.focus === 'function') el.focus()
    }
    return Object.keys(next).length === 0
  }

  const validateIndividualStep1 = () =>
    validateKeys([
      'indName',
      'indEmail',
      'indMobile',
      'indAlt',
      'indPin',
      'indVillage',
      'indDistrict',
      'indState',
    ])

  const validateCompanyStep1 = () =>
    validateKeys([
      'companyName',
      'companyEmail',
      'companyPhone',
      'cmpPin',
      'cmpVillage',
      'cmpDistrict',
      'cmpState',
    ])

  const validateCompanyStep2 = () =>
    validateKeys(['ownerName', 'ownerEmail', 'ownerMobile', 'ownerAlt'])

  const handleNext = () => {
    onClearSubmitError?.()
    if (registrationType === 'individual') {
      if (step === 1 && validateIndividualStep1()) setStep(2)
    } else {
      if (step === 1 && validateCompanyStep1()) setStep(2)
      else if (step === 2 && validateCompanyStep2()) setStep(3)
    }
  }

  const handleFormSubmit = (e) => {
    e.preventDefault()
    if (step < finalStep) {
      handleNext()
    } else {
      handleConfirm()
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
      <form
        className="sa-modal sa-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-wizard-title"
        noValidate
        onSubmit={handleFormSubmit}
      >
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
                    className={errors.indName ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.indName)}
                    onChange={(e) => {
                      const nextVal = sanitizeCompanyNameInput(e.target.value)
                      const next = { ...individual, name: nextVal }
                      setIndividual(next)
                      handleLiveValidation('indName', { individual: next }, nextVal)
                    }}
                    onBlur={() => handleBlurField('indName')}
                    placeholder="Full name"
                  />
                  {errors.indName && <span className="sa-field-error" role="alert">{errors.indName}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ind-email">Email Address *</label>
                  <input
                    id="ind-email"
                    type="email"
                    value={individual.email}
                    className={errors.indEmail ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.indEmail)}
                    onChange={(e) => {
                      const nextVal = sanitizeEmailInput(e.target.value)
                      const next = { ...individual, email: nextVal }
                      setIndividual(next)
                      handleLiveValidation('indEmail', { individual: next }, nextVal, { debounce: true })
                    }}
                    onBlur={() => handleBlurField('indEmail')}
                    placeholder="owner@example.com"
                  />
                  {errors.indEmail && <span className="sa-field-error" role="alert">{errors.indEmail}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ind-mobile">Mobile Number *</label>
                  <input
                    id="ind-mobile"
                    type="tel"
                    value={individual.mobile}
                    className={errors.indMobile ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.indMobile)}
                    onChange={(e) => {
                      const res = sanitizeMobileInput(e.target.value, individual.mobile)
                      if (res.blocked) return
                      const next = { ...individual, mobile: res.value }
                      setIndividual(next)
                      if (res.invalidPaste) {
                        clearFieldTimer('indMobile')
                        updateErrorKey('indMobile', COMPANY_VALIDATION_MESSAGES.mobile)
                      } else {
                        handleLiveValidation('indMobile', { individual: next }, res.value, { debounce: true })
                      }
                    }}
                    onBlur={() => handleBlurField('indMobile')}
                    placeholder="+91 90000 00000"
                  />
                  {errors.indMobile && <span className="sa-field-error" role="alert">{errors.indMobile}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ind-alt">Alternative Contact (Optional)</label>
                  <input
                    id="ind-alt"
                    type="tel"
                    value={individual.altContact}
                    className={errors.indAlt ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.indAlt)}
                    onChange={(e) => {
                      const res = sanitizeMobileInput(e.target.value, individual.altContact)
                      if (res.blocked) return
                      const next = { ...individual, altContact: res.value }
                      setIndividual(next)
                      if (res.invalidPaste) {
                        clearFieldTimer('indAlt')
                        updateErrorKey('indAlt', COMPANY_VALIDATION_MESSAGES.mobile)
                      } else {
                        handleLiveValidation('indAlt', { individual: next }, res.value, { debounce: true })
                      }
                    }}
                    onBlur={() => handleBlurField('indAlt')}
                    placeholder="Backup number"
                  />
                  {errors.indAlt && <span className="sa-field-error" role="alert">{errors.indAlt}</span>}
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
                onChange={(patch) => {
                  const next = { ...individual, ...patch }
                  setIndividual(next)
                  if ('pinCode' in patch) handleLiveValidation('indPin', { individual: next }, next.pinCode, { debounce: true })
                  if ('village' in patch) handleLiveValidation('indVillage', { individual: next }, next.village)
                  if ('district' in patch) handleLiveValidation('indDistrict', { individual: next }, next.district)
                  if ('state' in patch) handleLiveValidation('indState', { individual: next }, next.state)
                }}
                onBlurField={handleBlurField}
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
                    className={errors.companyName ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.companyName)}
                    onChange={(e) => {
                      const nextVal = sanitizeCompanyNameInput(e.target.value)
                      const next = { ...company, name: nextVal }
                      setCompany(next)
                      handleLiveValidation('companyName', { company: next }, nextVal)
                    }}
                    onBlur={() => handleBlurField('companyName')}
                    placeholder="e.g., Sunrise Agro Farms Pvt Ltd"
                  />
                  {errors.companyName && <span className="sa-field-error" role="alert">{errors.companyName}</span>}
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
                    className={errors.companyEmail ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.companyEmail)}
                    onChange={(e) => {
                      const nextVal = sanitizeEmailInput(e.target.value)
                      const next = { ...company, email: nextVal }
                      setCompany(next)
                      handleLiveValidation('companyEmail', { company: next }, nextVal, { debounce: true })
                    }}
                    onBlur={() => handleBlurField('companyEmail')}
                    placeholder="company@example.com"
                  />
                  {errors.companyEmail && <span className="sa-field-error" role="alert">{errors.companyEmail}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="cw-phone">Company Contact Number *</label>
                  <input
                    id="cw-phone"
                    type="tel"
                    value={company.phone}
                    className={errors.companyPhone ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.companyPhone)}
                    onChange={(e) => {
                      const res = sanitizeMobileInput(e.target.value, company.phone)
                      if (res.blocked) return
                      const next = { ...company, phone: res.value }
                      setCompany(next)
                      if (res.invalidPaste) {
                        clearFieldTimer('companyPhone')
                        updateErrorKey('companyPhone', COMPANY_VALIDATION_MESSAGES.mobile)
                      } else {
                        handleLiveValidation('companyPhone', { company: next }, res.value, { debounce: true })
                      }
                    }}
                    onBlur={() => handleBlurField('companyPhone')}
                    placeholder="+91 90000 00000"
                  />
                  {errors.companyPhone && <span className="sa-field-error" role="alert">{errors.companyPhone}</span>}
                </div>
              </div>

              <DetailedAddressFields
                prefix="cmp"
                addr={company}
                onChange={(patch) => {
                  const next = { ...company, ...patch }
                  setCompany(next)
                  if ('pinCode' in patch) handleLiveValidation('cmpPin', { company: next }, next.pinCode, { debounce: true })
                  if ('village' in patch) handleLiveValidation('cmpVillage', { company: next }, next.village)
                  if ('district' in patch) handleLiveValidation('cmpDistrict', { company: next }, next.district)
                  if ('state' in patch) handleLiveValidation('cmpState', { company: next }, next.state)
                }}
                onBlurField={handleBlurField}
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
                    className={errors.ownerName ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.ownerName)}
                    onChange={(e) => {
                      const nextVal = sanitizeCompanyNameInput(e.target.value)
                      const next = { ...owner, name: nextVal }
                      setOwner(next)
                      handleLiveValidation('ownerName', { owner: next }, nextVal)
                    }}
                    onBlur={() => handleBlurField('ownerName')}
                    placeholder="Full name of primary Farm Owner"
                  />
                  {errors.ownerName && <span className="sa-field-error" role="alert">{errors.ownerName}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ow-email">Email Address *</label>
                  <input
                    id="ow-email"
                    type="email"
                    value={owner.email}
                    className={errors.ownerEmail ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.ownerEmail)}
                    onChange={(e) => {
                      const nextVal = sanitizeEmailInput(e.target.value)
                      const next = { ...owner, email: nextVal }
                      setOwner(next)
                      handleLiveValidation('ownerEmail', { owner: next }, nextVal, { debounce: true })
                    }}
                    onBlur={() => handleBlurField('ownerEmail')}
                    placeholder="owner@company.example"
                  />
                  {errors.ownerEmail && <span className="sa-field-error" role="alert">{errors.ownerEmail}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ow-mobile">Mobile Number *</label>
                  <input
                    id="ow-mobile"
                    type="tel"
                    value={owner.mobile}
                    className={errors.ownerMobile ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.ownerMobile)}
                    onChange={(e) => {
                      const res = sanitizeMobileInput(e.target.value, owner.mobile)
                      if (res.blocked) return
                      const next = { ...owner, mobile: res.value }
                      setOwner(next)
                      if (res.invalidPaste) {
                        clearFieldTimer('ownerMobile')
                        updateErrorKey('ownerMobile', COMPANY_VALIDATION_MESSAGES.mobile)
                      } else {
                        handleLiveValidation('ownerMobile', { owner: next }, res.value, { debounce: true })
                      }
                    }}
                    onBlur={() => handleBlurField('ownerMobile')}
                    placeholder="+91 90000 00000"
                  />
                  {errors.ownerMobile && <span className="sa-field-error" role="alert">{errors.ownerMobile}</span>}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="ow-alt">Alternative Contact (Optional)</label>
                  <input
                    id="ow-alt"
                    type="tel"
                    value={owner.altContact}
                    className={errors.ownerAlt ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.ownerAlt)}
                    onChange={(e) => {
                      const res = sanitizeMobileInput(e.target.value, owner.altContact)
                      if (res.blocked) return
                      const next = { ...owner, altContact: res.value }
                      setOwner(next)
                      if (res.invalidPaste) {
                        clearFieldTimer('ownerAlt')
                        updateErrorKey('ownerAlt', COMPANY_VALIDATION_MESSAGES.mobile)
                      } else {
                        handleLiveValidation('ownerAlt', { owner: next }, res.value, { debounce: true })
                      }
                    }}
                    onBlur={() => handleBlurField('ownerAlt')}
                    placeholder="Backup contact number"
                  />
                  {errors.ownerAlt && <span className="sa-field-error" role="alert">{errors.ownerAlt}</span>}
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
            <button type="submit" className="sa-btn-accent" disabled={submitting}>
              <span>Next</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              className="sa-btn-accent"
              disabled={submitting || !isLive}
            >
              <Check size={14} aria-hidden="true" />
              <span>{submitting ? 'Saving...' : 'Confirm Registration'}</span>
            </button>
          )}
        </div>
      </form>

      {cameraTarget && (
        <CameraCaptureModal
          onCapture={handleCameraCapture}
          onClose={() => setCameraTarget('')}
        />
      )}
    </div>
  )
}

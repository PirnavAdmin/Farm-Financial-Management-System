import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Pencil,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import { usePinLookup } from '../pinCodeLookup.js'
import FarmAndLandStep from './FarmAndLandStep.jsx'
import {
  calculateLandSummary,
  formatAcres,
  validateAllFarmsAndParcels,
} from '../farmLandUtils.js'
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
} from '../superAdminCompanyUtils.js'

const INDIVIDUAL_STEPS = [
  { num: 1, label: 'Farm Owner Profile' },
  { num: 2, label: 'Farm & Land Details' },
  { num: 3, label: 'Login Access' },
  { num: 4, label: 'Review & Confirm' },
]

const COMPANY_STEPS = [
  { num: 1, label: 'Company Details' },
  { num: 2, label: 'Primary Farm Owner Profile' },
  { num: 3, label: 'Farm & Land Details' },
  { num: 4, label: 'Login Access' },
  { num: 5, label: 'Review & Confirm' },
]

function emptyAddress() {
  return {
    pinCode: '',
    street: '',
    village: '',
    mandal: '',
    district: '',
    state: '',
    country: 'India',
  }
}

function formatFullAddress(addr) {
  return [
    addr?.street?.trim(),
    addr?.village?.trim(),
    addr?.mandal?.trim(),
    addr?.district?.trim(),
    addr?.state?.trim(),
    addr?.country?.trim() || 'India',
    addr?.pinCode?.trim() ? `PIN: ${addr.pinCode.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ')
}

function DetailedAddressFields({
  prefix,
  addr,
  onChange,
  onBlurField,
  errors,
  status,
  postOffices,
  onRetryLookup,
  disabled = false,
}) {
  const [manualVillageMode, setManualVillageMode] = useState(false)
  const [localitySearch, setLocalitySearch] = useState('')
  const showDropdown = postOffices.length > 1 && !manualVillageMode

  const filteredPostOffices = useMemo(() => {
    const q = localitySearch.trim().toLowerCase()
    if (!q) return postOffices
    return postOffices.filter((n) => n.toLowerCase().includes(q))
  }, [postOffices, localitySearch])

  return (
    <>
      <div className="sa-section-label">
        <span>Address Details</span>
        {status.text && (
          <span
            className={`sa-pin-hint ${
              status.state === 'ok'
                ? 'ok'
                : status.state === 'err' || status.state === 'not_found'
                  ? 'err'
                  : ''
            }`}
          >
            {status.text}
            {status.state === 'err' && onRetryLookup && (
              <button
                type="button"
                className="sa-mod-link-btn"
                style={{ marginLeft: 8 }}
                onClick={onRetryLookup}
              >
                <RefreshCw size={11} aria-hidden="true" /> Retry
              </button>
            )}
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
            disabled={disabled}
            className={errors[`${prefix}Pin`] ? 'sa-input-invalid' : ''}
            aria-invalid={Boolean(errors[`${prefix}Pin`])}
            onChange={(e) => {
              setManualVillageMode(false)
              setLocalitySearch('')
              const nextPin = sanitizePinCodeInput(e.target.value)
              onChange({
                pinCode: nextPin,
                ...(nextPin !== addr.pinCode && nextPin.length < 6
                  ? { village: '', mandal: '', district: '', state: '' }
                  : {}),
              })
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
            disabled={disabled}
            onChange={(e) => onChange({ street: e.target.value })}
            placeholder="Door no, street name, near landmark"
          />
        </div>

        <div className="sa-field-compact">
          <div className="sa-mod-inline-label-row">
            <label htmlFor={`${prefix}-village`}>Village / Area *</label>
            {postOffices.length > 1 && !disabled && (
              <button
                type="button"
                className="sa-mod-link-btn"
                onClick={() => setManualVillageMode((v) => !v)}
              >
                {manualVillageMode ? 'Choose from list' : 'Enter manually'}
              </button>
            )}
          </div>
          {showDropdown ? (
            <>
              {postOffices.length > 5 && (
                <input
                  type="search"
                  placeholder="Filter locality..."
                  value={localitySearch}
                  disabled={disabled}
                  onChange={(e) => setLocalitySearch(e.target.value)}
                  style={{ marginBottom: 4, height: 30, fontSize: 12 }}
                />
              )}
              <select
                id={`${prefix}-village`}
                value={
                  filteredPostOffices.includes(addr.village)
                    ? addr.village
                    : filteredPostOffices[0] || ''
                }
                disabled={disabled}
                className={errors[`${prefix}Village`] ? 'sa-input-invalid' : ''}
                aria-invalid={Boolean(errors[`${prefix}Village`])}
                onChange={(e) => onChange({ village: e.target.value })}
                onBlur={() => onBlurField?.(`${prefix}Village`)}
              >
                {filteredPostOffices.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </>
          ) : (
            <input
              id={`${prefix}-village`}
              type="text"
              value={addr.village}
              disabled={disabled}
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
            disabled={disabled}
            onChange={(e) => onChange({ mandal: e.target.value })}
            placeholder="Auto-filled or enter manually"
          />
        </div>

        <div className="sa-field-compact">
          <label htmlFor={`${prefix}-district`}>District *</label>
          <input
            id={`${prefix}-district`}
            type="text"
            value={addr.district}
            disabled={disabled}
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
            disabled={disabled}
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

        <div className="sa-field-compact">
          <label htmlFor={`${prefix}-country`}>Country</label>
          <input
            id={`${prefix}-country`}
            type="text"
            value={addr.country || 'India'}
            disabled={disabled}
            onChange={(e) => onChange({ country: e.target.value })}
            placeholder="India"
          />
        </div>
      </div>
    </>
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
  const [initialDraft] = useState(() => (isLive ? loadCompanyRegistrationDraft() : null))

  const [registrationType, setRegistrationType] = useState(() =>
    initialDraft?.registrationType === 'company' ? 'company' : 'individual'
  )
  const [step, setStep] = useState(() => {
    const raw = Number(initialDraft?.step) || 1
    const max = initialDraft?.registrationType === 'company' ? 5 : 4
    return Math.min(Math.max(1, raw), max)
  })

  const [individual, setIndividual] = useState(() => ({
    name: '',
    email: '',
    mobile: '',
    altContact: '',
    ...emptyAddress(),
    ...(initialDraft?.individual || {}),
  }))

  const [company, setCompany] = useState(() => ({
    name: '',
    code: '',
    registrationNumber: '',
    gstNumber: '',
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
    ...emptyAddress(),
    ...(initialDraft?.owner || {}),
  }))
  const [sameAsCompanyAddr, setSameAsCompanyAddr] = useState(false)

  const [farms, setFarms] = useState(() =>
    Array.isArray(initialDraft?.farms) ? initialDraft.farms : []
  )
  const [farmErrors, setFarmErrors] = useState({})
  const [parcelErrors, setParcelErrors] = useState({})

  // NEVER persist passwords in sessionStorage or localStorage
  const [loginPassword, setLoginPassword] = useState('')
  const [loginConfirmPassword, setLoginConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const [errors, setErrors] = useState({})
  const [confirmClose, setConfirmClose] = useState(false)
  const [confirmTypeSwitch, setConfirmTypeSwitch] = useState('')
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

  // Persist non-sensitive draft data only (never passwords)
  useEffect(() => {
    saveCompanyRegistrationDraft({
      registrationType,
      step,
      individual,
      company,
      owner,
      farms,
    })
  }, [registrationType, step, individual, company, owner, farms])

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

  const clearFieldTimer = (key) => {
    if (validationTimersRef.current[key]) {
      window.clearTimeout(validationTimersRef.current[key])
      delete validationTimersRef.current[key]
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

  const indLookup = usePinLookup(individual.pinCode, (filled, meta) => {
    if (meta?.cleared) return
    setIndividual((p) => ({
      ...p,
      village: filled.village || p.village,
      mandal: filled.mandal || p.mandal,
      district: filled.district || p.district,
      state: filled.state || p.state,
      country: filled.country || 'India',
    }))
    if (meta?.resolved) {
      updateErrorKey('indVillage', '')
      updateErrorKey('indDistrict', '')
      updateErrorKey('indState', '')
    }
  })

  const cmpLookup = usePinLookup(company.pinCode, (filled, meta) => {
    if (meta?.cleared) return
    setCompany((p) => ({
      ...p,
      village: filled.village || p.village,
      mandal: filled.mandal || p.mandal,
      district: filled.district || p.district,
      state: filled.state || p.state,
      country: filled.country || 'India',
    }))
    if (meta?.resolved) {
      updateErrorKey('cmpVillage', '')
      updateErrorKey('cmpDistrict', '')
      updateErrorKey('cmpState', '')
    }
  })

  const ownerLookup = usePinLookup(
    sameAsCompanyAddr ? '' : owner.pinCode,
    (filled, meta) => {
      if (meta?.cleared || sameAsCompanyAddr) return
      setOwner((p) => ({
        ...p,
        village: filled.village || p.village,
        mandal: filled.mandal || p.mandal,
        district: filled.district || p.district,
        state: filled.state || p.state,
        country: filled.country || 'India',
      }))
    }
  )

  const steps = registrationType === 'individual' ? INDIVIDUAL_STEPS : COMPANY_STEPS
  const finalStep = steps.length
  const landSummary = useMemo(() => calculateLandSummary(farms), [farms])

  const hasEnteredData = Boolean(
    individual.name ||
      individual.email ||
      company.name ||
      company.email ||
      owner.name ||
      owner.email ||
      farms.length > 0
  )

  const handleRequestClose = () => {
    if (submitting) return
    if (hasEnteredData) {
      setConfirmClose(true)
      return
    }
    clearCompanyRegistrationDraft()
    onClose?.()
  }

  const handleConfirmClose = () => {
    clearCompanyRegistrationDraft()
    onClose?.()
  }

  const applyTypeSwitch = (nextType) => {
    onClearSubmitError?.()
    setRegistrationType(nextType)
    setStep(1)
    setErrors({})
    setFarmErrors({})
    setParcelErrors({})
    setSameAsCompanyAddr(false)
    setConfirmTypeSwitch('')
  }

  const handleTypeChange = (nextType) => {
    if (nextType === registrationType || submitting) return
    if (hasEnteredData) {
      setConfirmTypeSwitch(nextType)
      return
    }
    applyTypeSwitch(nextType)
  }

  const handleToggleSameAsCompany = (checked) => {
    setSameAsCompanyAddr(checked)
    if (checked) {
      setOwner((p) => ({
        ...p,
        pinCode: company.pinCode,
        street: company.street,
        village: company.village,
        mandal: company.mandal,
        district: company.district,
        state: company.state,
        country: company.country || 'India',
      }))
    }
  }

  const FIELD_IDS = {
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
    loginPassword: 'la-password',
    loginConfirmPassword: 'la-confirm-password',
  }

  const getFieldError = (key, overrides = {}) => {
    const ind = overrides.individual || individual
    const cmp = overrides.company || company
    const ow = overrides.owner || owner
    const pw = overrides.loginPassword ?? loginPassword
    const cpw = overrides.loginConfirmPassword ?? loginConfirmPassword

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

      case 'loginPassword':
        if (!pw && !cpw) return ''
        if (pw.length < 8) return 'Password must be at least 8 characters long.'
        return ''
      case 'loginConfirmPassword':
        if (!pw && !cpw) return ''
        if (cpw !== pw) return 'Passwords do not match.'
        return ''
      default:
        return ''
    }
  }

  const scheduleValidation = (key, overrides, valueToCheck, delayMs = 500) => {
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
      if (errors[key]) updateErrorKey(key, '')
      return
    }
    if (errors[key]) {
      updateErrorKey(key, msg)
    } else if (debounce) {
      scheduleValidation(key, overrides, valueToCheck, 500)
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
    if (firstInvalid && FIELD_IDS[firstInvalid]) {
      const el = document.getElementById(FIELD_IDS[firstInvalid])
      if (el && typeof el.focus === 'function') el.focus()
    }
    return Object.keys(next).length === 0
  }

  const validateStep = (targetStep = step) => {
    if (registrationType === 'individual') {
      if (targetStep === 1) {
        return validateKeys([
          'indName',
          'indEmail',
          'indMobile',
          'indAlt',
          'indPin',
          'indVillage',
          'indDistrict',
          'indState',
        ])
      }
      if (targetStep === 2) {
        const res = validateAllFarmsAndParcels(farms)
        setFarmErrors(res.farmErrors)
        setParcelErrors(res.parcelErrors)
        return res.isValid
      }
      if (targetStep === 3) {
        return validateKeys(['loginPassword', 'loginConfirmPassword'])
      }
      return true
    }

    // Company (5 steps)
    if (targetStep === 1) {
      return validateKeys([
        'companyName',
        'companyEmail',
        'companyPhone',
        'cmpPin',
        'cmpVillage',
        'cmpDistrict',
        'cmpState',
      ])
    }
    if (targetStep === 2) {
      return validateKeys(['ownerName', 'ownerEmail', 'ownerMobile', 'ownerAlt'])
    }
    if (targetStep === 3) {
      const res = validateAllFarmsAndParcels(farms)
      setFarmErrors(res.farmErrors)
      setParcelErrors(res.parcelErrors)
      return res.isValid
    }
    if (targetStep === 4) {
      return validateKeys(['loginPassword', 'loginConfirmPassword'])
    }
    return true
  }

  const handleNext = () => {
    onClearSubmitError?.()
    if (validateStep(step)) {
      setStep((s) => Math.min(finalStep, s + 1))
    }
  }

  const handleConfirm = async () => {
    if (submitting || submittingRef.current) return
    for (let s = 1; s < finalStep; s += 1) {
      if (!validateStep(s)) {
        setStep(s)
        return
      }
    }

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
            ...(loginPassword ? { password: loginPassword } : {}),
          },
          _draftFarmsCount: farms.length,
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
          },
          ...(farms.length > 0 ? { farms } : {}),
        })
      }
    } finally {
      submittingRef.current = false
    }
  }

  const handleFormSubmit = (e) => {
    e.preventDefault()
    if (step < finalStep) handleNext()
    else handleConfirm()
  }

  const isFarmLandStep =
    (registrationType === 'individual' && step === 2) ||
    (registrationType === 'company' && step === 3)
  const isLoginStep =
    (registrationType === 'individual' && step === 3) ||
    (registrationType === 'company' && step === 4)
  const isReviewStep = step === finalStep

  const activeOwnerProfile = registrationType === 'individual' ? individual : owner
  const activeOwnerAddress = registrationType === 'individual' ? individual : owner
  const initialActivationLabel = platformMeta.requireApproval
    ? 'Pending Approval (Default platform policy)'
    : 'Active immediately'

  return (
    <div
      className="sa-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) handleRequestClose()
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
            {registrationType === 'individual' ? 'Add Individual Account' : 'Add Company Account'}
          </h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={handleRequestClose}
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
          {confirmTypeSwitch && (
            <div className="sa-cmp-discard-bar" role="alert" style={{ marginBottom: 12 }}>
              <span>Switching registration type will clear incompatible entered data. Continue?</span>
              <div className="sa-cmp-discard-actions">
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setConfirmTypeSwitch('')}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="sa-btn-danger sa-btn-sm"
                  onClick={() => applyTypeSwitch(confirmTypeSwitch)}
                >
                  Switch Type
                </button>
              </div>
            </div>
          )}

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
                      Register a farm owner managing their own farming activities personally.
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
                      Register an organization with a primary Farm Owner.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* INDIVIDUAL STEP 1: Farm Owner Profile */}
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
                    placeholder="+91 98765 43210"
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
                onRetryLookup={indLookup.retry}
              />
            </>
          )}

          {/* COMPANY STEP 1: Company Details */}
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
                  <label htmlFor="cw-regno">Registration No / CIN (Optional)</label>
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
                    placeholder="+91 98765 43210"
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
                onRetryLookup={cmpLookup.retry}
              />
            </>
          )}

          {/* COMPANY STEP 2: Primary Farm Owner Profile */}
          {registrationType === 'company' && step === 2 && (
            <>
              <div className="sa-notice-inline">
                <ShieldCheck size={14} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />
                Role <strong>Farm Owner</strong> is assigned automatically. Super Admin does not assign employee roles during onboarding.
              </div>
              <div className="sa-form-grid-3">
                <div className="sa-field-compact">
                  <label htmlFor="ow-name">Full Name *</label>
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
                    placeholder="+91 98765 43210"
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
              </div>

              <label className="sa-mru-check-label" style={{ marginTop: 12 }}>
                <input
                  type="checkbox"
                  className="sa-rpd-checkbox"
                  checked={sameAsCompanyAddr}
                  onChange={(e) => handleToggleSameAsCompany(e.target.checked)}
                />
                <span>Same as Company Address</span>
              </label>

              <DetailedAddressFields
                prefix="ow"
                addr={sameAsCompanyAddr ? company : owner}
                disabled={sameAsCompanyAddr}
                onChange={(patch) => setOwner((p) => ({ ...p, ...patch }))}
                onBlurField={handleBlurField}
                errors={errors}
                status={sameAsCompanyAddr ? { state: 'idle', text: '' } : ownerLookup.status}
                postOffices={sameAsCompanyAddr ? [] : ownerLookup.postOffices}
                onRetryLookup={ownerLookup.retry}
              />
            </>
          )}

          {/* FARM & LAND DETAILS (Individual Step 2 / Company Step 3) */}
          {isFarmLandStep && (
            <FarmAndLandStep
              farms={farms}
              onChangeFarms={setFarms}
              farmErrors={farmErrors}
              parcelErrors={parcelErrors}
              ownerAddress={activeOwnerAddress}
            />
          )}

          {/* LOGIN ACCESS (Individual Step 3 / Company Step 4) */}
          {isLoginStep && (
            <div className="sa-fl-wrap">
              <div className="sa-notice-inline">
                <ShieldCheck size={14} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />
                Primary Farm Owner login access. Passwords are <strong>never</strong> stored in browser drafts or shown on the Review screen.
              </div>
              <div className="sa-form-grid-compact">
                <div className="sa-field-compact">
                  <label>Farm Owner Name</label>
                  <input type="text" value={activeOwnerProfile.name} readOnly disabled />
                </div>
                <div className="sa-field-compact">
                  <label>Assigned Role</label>
                  <input type="text" value="Farm Owner (Primary Admin)" readOnly disabled />
                </div>
                <div className="sa-field-compact">
                  <label>Login Email</label>
                  <input type="email" value={activeOwnerProfile.email} readOnly disabled />
                </div>
                <div className="sa-field-compact">
                  <label>Login Mobile Number</label>
                  <input type="tel" value={activeOwnerProfile.mobile} readOnly disabled />
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="la-password">Password (Optional if using server setup email)</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="la-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={loginPassword}
                      className={errors.loginPassword ? 'sa-input-invalid' : ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setLoginPassword(val)
                        handleLiveValidation('loginPassword', { loginPassword: val }, val)
                      }}
                      onBlur={() => handleBlurField('loginPassword')}
                      placeholder="Minimum 8 characters"
                    />
                    <button
                      type="button"
                      className="sa-login-eye-btn"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {errors.loginPassword && (
                    <span className="sa-field-error" role="alert">{errors.loginPassword}</span>
                  )}
                </div>
                <div className="sa-field-compact">
                  <label htmlFor="la-confirm-password">Confirm Password</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="la-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={loginConfirmPassword}
                      className={errors.loginConfirmPassword ? 'sa-input-invalid' : ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setLoginConfirmPassword(val)
                        handleLiveValidation(
                          'loginConfirmPassword',
                          { loginConfirmPassword: val },
                          val
                        )
                      }}
                      onBlur={() => handleBlurField('loginConfirmPassword')}
                      placeholder="Re-enter password"
                    />
                    <button
                      type="button"
                      className="sa-login-eye-btn"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {errors.loginConfirmPassword && (
                    <span className="sa-field-error" role="alert">{errors.loginConfirmPassword}</span>
                  )}
                </div>
              </div>
              <span className="sa-activity-meta">
                Initial Account Status: <strong>{initialActivationLabel}</strong>
              </span>
            </div>
          )}

          {/* REVIEW & CONFIRM (Final Step) */}
          {isReviewStep && (
            <div className="sa-fl-wrap">
              <div className="sa-mod-review-head">
                <h4 style={{ margin: 0, fontSize: 13.5, color: 'var(--sa-accent)' }}>
                  1. Registration Type
                </h4>
              </div>
              <div className="sa-detail-grid">
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Account Type</span>
                  <span className="sa-detail-value">
                    {registrationType === 'individual' ? 'Individual' : 'Company'}
                  </span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Initial Status</span>
                  <span className="sa-detail-value">{initialActivationLabel}</span>
                </div>
              </div>

              {registrationType === 'company' && (
                <>
                  <div className="sa-mod-review-head">
                    <h4 style={{ margin: 0, fontSize: 13.5, color: 'var(--sa-accent)' }}>
                      2. Company Details
                    </h4>
                    <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={() => setStep(1)}>
                      <Pencil size={12} aria-hidden="true" /> Edit
                    </button>
                  </div>
                  <div className="sa-detail-grid">
                    <div className="sa-detail-item">
                      <span className="sa-detail-label">Company Name</span>
                      <span className="sa-detail-value">{company.name}</span>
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
                      <span className="sa-detail-label">Reg No / CIN</span>
                      <span className="sa-detail-value">{company.registrationNumber || '—'}</span>
                    </div>
                    <div className="sa-detail-item full">
                      <span className="sa-detail-label">Company Address</span>
                      <span className="sa-detail-value">{formatFullAddress(company)}</span>
                    </div>
                  </div>
                </>
              )}

              <div className="sa-mod-review-head">
                <h4 style={{ margin: 0, fontSize: 13.5, color: 'var(--sa-accent)' }}>
                  {registrationType === 'company' ? '3. Farm Owner Profile' : '2. Farm Owner Profile'}
                </h4>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setStep(registrationType === 'company' ? 2 : 1)}
                >
                  <Pencil size={12} aria-hidden="true" /> Edit
                </button>
              </div>
              <div className="sa-detail-grid">
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Full Name</span>
                  <span className="sa-detail-value">{activeOwnerProfile.name}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Email</span>
                  <span className="sa-detail-value">{activeOwnerProfile.email}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Mobile</span>
                  <span className="sa-detail-value">{activeOwnerProfile.mobile}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Address</span>
                  <span className="sa-detail-value">
                    {formatFullAddress(sameAsCompanyAddr ? company : activeOwnerAddress) || '—'}
                  </span>
                </div>
              </div>

              <div className="sa-mod-review-head">
                <h4 style={{ margin: 0, fontSize: 13.5, color: 'var(--sa-accent)' }}>
                  {registrationType === 'company' ? '4. Farm & Land Summary' : '3. Farm & Land Summary'}
                </h4>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setStep(registrationType === 'company' ? 3 : 2)}
                >
                  <Pencil size={12} aria-hidden="true" /> Edit
                </button>
              </div>
              <div className="sa-fl-summary-grid">
                <div className="sa-fl-summary-tile">
                  <span className="sa-fl-summary-label">Farms</span>
                  <strong className="sa-fl-summary-val">{landSummary.totalFarms}</strong>
                </div>
                <div className="sa-fl-summary-tile">
                  <span className="sa-fl-summary-label">Parcels</span>
                  <strong className="sa-fl-summary-val">{landSummary.totalParcels}</strong>
                </div>
                <div className="sa-fl-summary-tile">
                  <span className="sa-fl-summary-label">Owned</span>
                  <strong className="sa-fl-summary-val">{formatAcres(landSummary.ownedAcres)} ac</strong>
                </div>
                <div className="sa-fl-summary-tile">
                  <span className="sa-fl-summary-label">Leased-in</span>
                  <strong className="sa-fl-summary-val">{formatAcres(landSummary.leasedInAcres)} ac</strong>
                </div>
                <div className="sa-fl-summary-tile">
                  <span className="sa-fl-summary-label">Leased-out</span>
                  <strong className="sa-fl-summary-val">{formatAcres(landSummary.leasedOutAcres)} ac</strong>
                </div>
                <div className="sa-fl-summary-tile sa-fl-summary-highlight">
                  <span className="sa-fl-summary-label">Operational</span>
                  <strong className="sa-fl-summary-val">{formatAcres(landSummary.operationalAcres)} ac</strong>
                </div>
              </div>

              <div className="sa-mod-review-head">
                <h4 style={{ margin: 0, fontSize: 13.5, color: 'var(--sa-accent)' }}>
                  {registrationType === 'company' ? '5. Login Access' : '4. Login Access'}
                </h4>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setStep(registrationType === 'company' ? 4 : 3)}
                >
                  <Pencil size={12} aria-hidden="true" /> Edit
                </button>
              </div>
              <div className="sa-detail-grid">
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Login Email</span>
                  <span className="sa-detail-value">{activeOwnerProfile.email}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Login Mobile</span>
                  <span className="sa-detail-value">{activeOwnerProfile.mobile}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Assigned Role</span>
                  <span className="sa-detail-value">Farm Owner (Primary Admin)</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Password Status</span>
                  <span className="sa-detail-value">
                    {loginPassword ? 'Configured (hidden)' : 'Backend setup / invitation'}
                  </span>
                </div>
              </div>
            </div>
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
          {confirmClose ? (
            <div className="sa-cmp-discard-bar" role="alert">
              <span>You have unsaved registration details. Discard them?</span>
              <div className="sa-cmp-discard-actions">
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setConfirmClose(false)}
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  className="sa-btn-danger sa-btn-sm"
                  onClick={handleConfirmClose}
                >
                  Discard
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="sa-btn-secondary"
                onClick={handleRequestClose}
                disabled={submitting}
              >
                Cancel
              </button>
              <div style={{ display: 'flex', gap: 10 }}>
                {step > 1 && (
                  <button
                    type="button"
                    className="sa-btn-secondary"
                    onClick={() => setStep((s) => Math.max(1, s - 1))}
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
                    <span>
                      {submitting
                        ? 'Creating...'
                        : registrationType === 'individual'
                          ? 'Create Individual Account'
                          : 'Create Company Account'}
                    </span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </form>
    </div>
  )
}

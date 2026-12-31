/**
 * Pure frontend utilities for Farm & Land area normalization, summary calculation,
 * ownership/lease validation, and duplicate survey checks.
 *
 * Strictly uses standard Indian agricultural unit conversions:
 * - 1 Acre = 1.0 Acre
 * - 1 Acre = 40 Guntas
 * - 1 Hectare = 2.47105381 Acres
 * - 1 Acre = 43,560 Square Feet
 */

export const AREA_UNITS = [
  { value: 'Acres', label: 'Acres', toAcresFactor: 1 },
  { value: 'Guntas', label: 'Guntas', toAcresFactor: 1 / 40 },
  { value: 'Hectares', label: 'Hectares', toAcresFactor: 2.47105381 },
  { value: 'Square Feet', label: 'Square Feet', toAcresFactor: 1 / 43560 },
]

export const OWNERSHIP_TYPES = [
  { value: 'Owned', label: 'Owned Land' },
  { value: 'Leased-in', label: 'Leased-in Land' },
  { value: 'Leased-out', label: 'Leased-out Land' },
]

export const PAYMENT_FREQUENCIES = [
  'Monthly',
  'Quarterly',
  'Half-Yearly',
  'Yearly',
  'Per Season',
  'One-Time',
]

export function toAcres(extent, unit = 'Acres') {
  const num = Number(extent)
  if (!Number.isFinite(num) || num <= 0) return 0
  const normalizedUnit = String(unit || 'Acres').trim().toLowerCase()
  if (normalizedUnit === 'gunta' || normalizedUnit === 'guntas') {
    return num / 40
  }
  if (normalizedUnit === 'hectare' || normalizedUnit === 'hectares' || normalizedUnit === 'ha') {
    return num * 2.47105381
  }
  if (
    normalizedUnit === 'square feet' ||
    normalizedUnit === 'sq ft' ||
    normalizedUnit === 'sqft' ||
    normalizedUnit === 'sq.ft'
  ) {
    return num / 43560
  }
  return num
}

export function formatAcres(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return '0.00'
  return num.toFixed(2)
}

export function isLeaseActive(parcel, asOfDate = null) {
  if (!parcel?.leaseStartDate && !parcel?.leaseEndDate) return true
  const ref = asOfDate ? new Date(asOfDate) : null
  if (ref && !Number.isNaN(ref.getTime())) {
    if (parcel.leaseStartDate && new Date(parcel.leaseStartDate) > ref) return false
    if (parcel.leaseEndDate && new Date(parcel.leaseEndDate) < ref) return false
  }
  return true
}

export function doDateRangesOverlap(startA, endA, startB, endB) {
  if (!startA || !endA || !startB || !endB) return false
  const sA = new Date(startA).getTime()
  const eA = new Date(endA).getTime()
  const sB = new Date(startB).getTime()
  const eB = new Date(endB).getTime()
  if ([sA, eA, sB, eB].some((t) => Number.isNaN(t))) return false
  return sA <= eB && sB <= eA
}

/**
 * Calculates normalized land summary across all farms and parcels.
 * Operational Area = Owned Area + Active Leased-in Area - Active Leased-out Area
 */
export function calculateLandSummary(farms = [], { asOfDate = null } = {}) {
  const safeFarms = Array.isArray(farms) ? farms : []
  let totalParcels = 0
  let ownedAcres = 0
  let leasedInAcres = 0
  let leasedOutAcres = 0
  let cultivatedAcres = 0
  let hasCultivatedData = false

  for (const farm of safeFarms) {
    const parcels = Array.isArray(farm?.parcels) ? farm.parcels : []
    for (const parcel of parcels) {
      totalParcels += 1
      const areaInAcres = toAcres(parcel?.totalArea, parcel?.areaUnit)
      const ownership = String(parcel?.ownershipType || 'Owned').trim().toLowerCase()

      if (ownership === 'owned') {
        ownedAcres += areaInAcres
      } else if (ownership === 'leased-in') {
        if (isLeaseActive(parcel, asOfDate)) leasedInAcres += areaInAcres
      } else if (ownership === 'leased-out') {
        if (isLeaseActive(parcel, asOfDate)) leasedOutAcres += areaInAcres
      }

      if (parcel?.cultivationStatus === 'Cultivated' || parcel?.currentCrop) {
        hasCultivatedData = true
        if (ownership !== 'leased-out') {
          cultivatedAcres += areaInAcres
        }
      }
    }
  }

  const operationalAcres = ownedAcres + leasedInAcres - leasedOutAcres

  return {
    totalFarms: safeFarms.length,
    totalParcels,
    ownedAcres: Number(ownedAcres.toFixed(4)),
    leasedInAcres: Number(leasedInAcres.toFixed(4)),
    leasedOutAcres: Number(leasedOutAcres.toFixed(4)),
    operationalAcres: Number(operationalAcres.toFixed(4)),
    cultivatedAcres: hasCultivatedData ? Number(cultivatedAcres.toFixed(4)) : null,
  }
}

export function createEmptyFarm(id = `farm-${Date.now()}`) {
  return {
    id,
    name: '',
    code: '',
    description: '',
    location: '',
    state: '',
    district: '',
    mandal: '',
    village: '',
    pinCode: '',
    landmark: '',
    latitude: '',
    longitude: '',
    parcels: [],
  }
}

export function createEmptyParcel(id = `parcel-${Date.now()}`) {
  return {
    id,
    name: '',
    surveyNumber: '',
    subdivisionNumber: '',
    ownershipType: 'Owned',
    totalArea: '',
    areaUnit: 'Acres',
    soilType: '',
    irrigationSource: '',
    waterAvailability: '',
    currentLandUsage: '',
    cultivationStatus: '',
    currentCrop: '',
    notes: '',
    // Owned
    registeredOwnerName: '',
    purchaseDate: '',
    // Leased-in / Leased-out
    partyName: '',
    partyContact: '',
    sourceOwnedParcelId: '',
    leaseStartDate: '',
    leaseEndDate: '',
    leaseAmount: '',
    paymentFrequency: 'Yearly',
    documentName: '',
  }
}

export function validateFarm(farm) {
  const errors = {}
  if (!String(farm?.name || '').trim()) errors.name = 'Farm Name is required.'
  if (!String(farm?.state || '').trim()) errors.state = 'State is required.'
  if (!String(farm?.district || '').trim()) errors.district = 'District is required.'
  if (!String(farm?.mandal || '').trim()) errors.mandal = 'Mandal / Taluk is required.'
  if (!String(farm?.village || '').trim()) errors.village = 'Village is required.'
  const pin = String(farm?.pinCode || '').trim()
  if (!/^[1-9][0-9]{5}$/.test(pin)) {
    errors.pinCode = 'Please enter a valid 6-digit PIN code.'
  }
  return errors
}

export function validateParcel(parcel, farmParcels = []) {
  const errors = {}
  if (!String(parcel?.name || '').trim()) errors.name = 'Land / Plot Name is required.'
  const survey = String(parcel?.surveyNumber || '').trim()
  if (!survey) errors.surveyNumber = 'Survey Number is required.'

  const area = Number(parcel?.totalArea)
  if (!Number.isFinite(area) || area <= 0) {
    errors.totalArea = 'Please enter a positive land area.'
  }

  const ownership = String(parcel?.ownershipType || 'Owned')
  const normalizedSurvey = survey.toLowerCase()
  const normalizedSub = String(parcel?.subdivisionNumber || '').trim().toLowerCase()

  // Prevent duplicate survey/subdivision records for the same ownership type inside the same farm
  if (normalizedSurvey && ownership !== 'Leased-out') {
    const duplicate = farmParcels.find(
      (p) =>
        p.id !== parcel.id &&
        String(p.ownershipType || 'Owned') !== 'Leased-out' &&
        String(p.surveyNumber || '').trim().toLowerCase() === normalizedSurvey &&
        String(p.subdivisionNumber || '').trim().toLowerCase() === normalizedSub
    )
    if (duplicate) {
      errors.surveyNumber = 'Duplicate survey number exists in this farm.'
    }
  }

  if (ownership === 'Leased-in' || ownership === 'Leased-out') {
    if (!String(parcel?.partyName || '').trim()) {
      errors.partyName =
        ownership === 'Leased-in'
          ? 'Actual Landowner Name is required.'
          : 'Tenant / Lessee Name is required.'
    }
    const contact = String(parcel?.partyContact || '').trim()
    if (contact) {
      const normalized = contact.replace(/[\s-]/g, '').replace(/^\+?91/, '')
      if (!/^[6-9][0-9]{9}$/.test(normalized)) {
        errors.partyContact = 'Please enter a valid 10-digit Indian mobile number.'
      }
    }
    if (!parcel?.leaseStartDate) errors.leaseStartDate = 'Lease Start Date is required.'
    if (!parcel?.leaseEndDate) errors.leaseEndDate = 'Lease End Date is required.'
    if (parcel?.leaseStartDate && parcel?.leaseEndDate) {
      if (new Date(parcel.leaseEndDate) <= new Date(parcel.leaseStartDate)) {
        errors.leaseEndDate = 'Lease End Date must be after Start Date.'
      }
    }
  }

  if (ownership === 'Leased-out') {
    if (!parcel?.sourceOwnedParcelId) {
      errors.sourceOwnedParcelId = 'Select an existing owned land parcel.'
    } else {
      const owned = farmParcels.find(
        (p) => p.id === parcel.sourceOwnedParcelId && p.ownershipType === 'Owned'
      )
      if (!owned) {
        errors.sourceOwnedParcelId = 'Selected owned parcel was not found.'
      } else {
        const ownedAcres = toAcres(owned.totalArea, owned.areaUnit)
        const thisAcres = toAcres(parcel.totalArea, parcel.areaUnit)
        const otherLeasedOut = farmParcels.filter(
          (p) =>
            p.id !== parcel.id &&
            p.ownershipType === 'Leased-out' &&
            p.sourceOwnedParcelId === owned.id
        )
        const overlappingAllocated = otherLeasedOut
          .filter((p) =>
            doDateRangesOverlap(
              parcel.leaseStartDate,
              parcel.leaseEndDate,
              p.leaseStartDate,
              p.leaseEndDate
            )
          )
          .reduce((sum, p) => sum + toAcres(p.totalArea, p.areaUnit), 0)

        if (thisAcres + overlappingAllocated > ownedAcres + 1e-6) {
          errors.totalArea =
            'Leased-out area cannot exceed the available owned area for the selected lease period.'
        }
      }
    }
  }

  return errors
}

export function validateAllFarmsAndParcels(farms = []) {
  const farmErrors = {}
  const parcelErrors = {}
  let isValid = true

  for (const farm of Array.isArray(farms) ? farms : []) {
    const fErr = validateFarm(farm)
    if (Object.keys(fErr).length > 0) {
      farmErrors[farm.id] = fErr
      isValid = false
    }
    const parcels = Array.isArray(farm?.parcels) ? farm.parcels : []
    if (parcels.length === 0) {
      farmErrors[farm.id] = {
        ...(farmErrors[farm.id] || {}),
        parcels: 'Add at least one land parcel for this farm (or remove the farm).',
      }
      isValid = false
    }
    for (const parcel of parcels) {
      const pErr = validateParcel(parcel, parcels)
      if (Object.keys(pErr).length > 0) {
        parcelErrors[parcel.id] = pErr
        isValid = false
      }
    }
  }

  return { isValid, farmErrors, parcelErrors }
}

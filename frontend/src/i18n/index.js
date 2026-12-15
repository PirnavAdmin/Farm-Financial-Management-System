import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import common from './locales/common.js'
import navigation from './locales/navigation.js'
import landing from './locales/landing.js'
import authentication from './locales/authentication.js'
import dashboard from './locales/dashboard.js'
import masters from './locales/masters.js'
import finance from './locales/finance.js'
import machinery from './locales/machinery.js'
import inventory from './locales/inventory.js'
import reports from './locales/reports.js'
import profile from './locales/profile.js'

export const APP_LANGUAGES = [
  { code: 'en', label: 'English', native: 'English', shortLabel: 'English', locale: 'en-IN' },
  { code: 'te', label: 'తెలుగు (Telugu)', native: 'తెలుగు (Telugu)', shortLabel: 'తెలుగు', locale: 'te-IN' },
  { code: 'hi', label: 'हिन्दी (Hindi)', native: 'हिन्दी (Hindi)', shortLabel: 'हिन्दी', locale: 'hi-IN' },
  { code: 'ta', label: 'தமிழ் (Tamil)', native: 'தமிழ் (Tamil)', shortLabel: 'தமிழ்', locale: 'ta-IN' },
  { code: 'ml', label: 'മലയാളം (Malayalam)', native: 'മലയാളം (Malayalam)', shortLabel: 'മലയാളം', locale: 'ml-IN' },
]

export const LANGUAGE_STORAGE_KEY = 'agriman_pref_lang'
const LEGACY_LANDING_STORAGE_KEY = 'agriman_landing_lang'
const SUPPORTED_CODES = new Set(APP_LANGUAGES.map((l) => l.code))

const NAMESPACE_MODULES = {
  common,
  navigation,
  landing,
  authentication,
  dashboard,
  masters,
  finance,
  machinery,
  inventory,
  reports,
  profile,
}

export const I18N_NAMESPACES = Object.keys(NAMESPACE_MODULES)

function buildResources() {
  const resources = {}
  for (const { code } of APP_LANGUAGES) {
    resources[code] = {}
    for (const [ns, mod] of Object.entries(NAMESPACE_MODULES)) {
      resources[code][ns] = mod[code] || mod.en || {}
    }
  }
  return resources
}

// Build automatic English-string -> localized-string lookup across all namespaces
function buildFlatLookup() {
  const map = { en: {}, te: {}, hi: {}, ta: {}, ml: {} }
  const walk = (enNode, langNode, lng) => {
    if (!enNode || typeof enNode !== 'object') return
    for (const [k, enVal] of Object.entries(enNode)) {
      const targetVal = langNode && typeof langNode === 'object' ? langNode[k] : undefined
      if (typeof enVal === 'string') {
        if (typeof targetVal === 'string' && targetVal.trim()) {
          map[lng][enVal] = targetVal
          map[lng][enVal.trim()] = targetVal
        }
      } else if (enVal && typeof enVal === 'object') {
        walk(enVal, targetVal, lng)
      }
    }
  }

  for (const mod of Object.values(NAMESPACE_MODULES)) {
    for (const { code } of APP_LANGUAGES) {
      walk(mod.en, mod[code], code)
    }
  }
  return map
}

export const FLAT_TRANSLATIONS = buildFlatLookup()

export function getSavedLanguage() {
  if (typeof window === 'undefined') return 'en'
  try {
    const saved =
      window.localStorage.getItem(LANGUAGE_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_LANDING_STORAGE_KEY)
    return saved && SUPPORTED_CODES.has(saved) ? saved : 'en'
  } catch {
    return 'en'
  }
}

export function persistLanguage(code) {
  const next = SUPPORTED_CODES.has(code) ? code : 'en'
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next)
      window.localStorage.setItem(LEGACY_LANDING_STORAGE_KEY, next)
    } catch {
      // ignore storage errors
    }
  }
  return next
}

const initialLanguage = getSavedLanguage()
if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLanguage
}

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources: buildResources(),
    lng: initialLanguage,
    fallbackLng: 'en',
    defaultNS: 'common',
    ns: I18N_NAMESPACES,
    interpolation: {
      escapeValue: false,
    },
    returnNull: false,
    returnEmptyString: false,
  })
}

export function translateString(keyOrText, lng = i18n.language || 'en') {
  if (keyOrText == null) return ''
  const raw = String(keyOrText)
  if (!raw) return ''
  if (raw.includes(':')) {
    const translated = i18n.t(raw, { lng })
    if (translated && translated !== raw) return translated
  }
  const activeLng = SUPPORTED_CODES.has(lng) ? lng : 'en'
  if (activeLng !== 'en') {
    const direct = FLAT_TRANSLATIONS[activeLng]?.[raw] ?? FLAT_TRANSLATIONS[activeLng]?.[raw.trim()]
    if (direct) return direct
  }
  return raw
}

export function getLocaleForLanguage(lng = i18n.language || 'en') {
  return APP_LANGUAGES.find((l) => l.code === lng)?.locale || 'en-IN'
}

export function formatLocaleNumber(value, lng = i18n.language || 'en', options) {
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value ?? '')
  return new Intl.NumberFormat(getLocaleForLanguage(lng), options).format(num)
}

export function formatLocaleDate(dateInput, lng = i18n.language || 'en', options) {
  if (!dateInput) return ''
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(d.getTime())) return String(dateInput)
  return new Intl.DateTimeFormat(getLocaleForLanguage(lng), options).format(d)
}

export default i18n

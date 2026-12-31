import { createContext, useCallback, useContext, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import i18n, {
  APP_LANGUAGES,
  FLAT_TRANSLATIONS,
  formatLocaleDate,
  formatLocaleNumber,
  getLocaleForLanguage,
  persistLanguage,
} from './i18n/index.js'

export { APP_LANGUAGES }

const LocalizationContext = createContext({
  language: 'en',
  locale: 'en-IN',
  setLanguage: () => {},
  t: (key) => key,
  formatNumber: (v) => String(v ?? ''),
  formatDate: (v) => String(v ?? ''),
  languages: APP_LANGUAGES,
})

const supportedCodes = new Set(APP_LANGUAGES.map((l) => l.code))

export function LocalizationProvider({ children }) {
  const { t: i18nT, i18n: i18nInstance } = useTranslation()
  const language = supportedCodes.has(i18nInstance.language) ? i18nInstance.language : 'en'

  useEffect(() => {
    persistLanguage(language)
  }, [language])

  const setLanguage = useCallback((nextLang) => {
    const resolved = supportedCodes.has(nextLang) ? nextLang : 'en'
    persistLanguage(resolved)
    if (i18nInstance.language !== resolved) {
      i18nInstance.changeLanguage(resolved)
    }
  }, [i18nInstance])

  const t = useCallback((key, optionsOrFallback) => {
    if (key == null) return ''
    const rawKey = String(key)

    // 1. Direct namespaced i18next key (e.g. "landing:hero.titleLine1" or "common:actions.save")
    if (rawKey.includes(':')) {
      const opts = typeof optionsOrFallback === 'object' && optionsOrFallback !== null ? optionsOrFallback : undefined
      const res = i18nT(rawKey, opts)
      if (res && res !== rawKey) return res
      if (typeof optionsOrFallback === 'string') return optionsOrFallback
      return res
    }

    // 2. Flat English string lookup across all namespaces
    if (language !== 'en') {
      const flat = FLAT_TRANSLATIONS[language]?.[rawKey] ?? FLAT_TRANSLATIONS[language]?.[rawKey.trim()]
      if (flat) return flat
    }

    // 3. Standard i18next lookup in default/loaded namespaces
    const opts = typeof optionsOrFallback === 'object' && optionsOrFallback !== null ? optionsOrFallback : undefined
    const res = i18nT(rawKey, opts)
    if (res && res !== rawKey) return res

    return typeof optionsOrFallback === 'string' ? optionsOrFallback : rawKey
  }, [i18nT, language])

  const formatNumber = useCallback(
    (value, options) => formatLocaleNumber(value, language, options),
    [language],
  )

  const formatDate = useCallback(
    (value, options) => formatLocaleDate(value, language, options),
    [language],
  )

  const value = useMemo(() => ({
    language,
    locale: getLocaleForLanguage(language),
    setLanguage,
    t,
    formatNumber,
    formatDate,
    languages: APP_LANGUAGES,
    i18n,
  }), [language, setLanguage, t, formatNumber, formatDate])

  return (
    <LocalizationContext.Provider value={value}>
      {children}
    </LocalizationContext.Provider>
  )
}

export function useLocalization() {
  return useContext(LocalizationContext)
}

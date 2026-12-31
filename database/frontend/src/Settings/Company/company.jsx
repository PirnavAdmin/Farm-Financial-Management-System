import { useEffect, useState } from 'react'
import './company.css'
import api, { BUSINESS_API_BASE_URL } from '../../services/api.js'
import { useLocalization } from '../../LocalizationContext.jsx'

const companyApiBase = BUSINESS_API_BASE_URL
const defaults = {
  companyName: '', businessType: 'Agriculture', email: '', phone: '', gstin: '', address: '',
  village: '', district: '', state: '', pinCode: '', financialYear: '2026-2027', currency: 'INR (₹)',
}
function currencyForForm(value) {
  const normalized = String(value || '').toLowerCase()
  if (normalized === 'rupee' || normalized === 'inr' || normalized.includes('₹')) return 'INR (₹)'
  if (normalized === 'dollar' || normalized === 'usd' || normalized.includes('$')) return 'USD ($)'
  return value || defaults.currency
}
function currencyForApi(value, currentValue) {
  if (value === 'INR (₹)') return 'INR'
  if (value === 'USD ($)') return 'USD'
  return currentValue || value
}
function companyFormValues(data, current) {
  return {
    ...current,
    companyName: data.companyName ?? current.companyName,
    businessType: data.businessType ?? current.businessType,
    email: data.email ?? current.email,
    phone: data.phone ?? current.phone,
    address: data.address ?? current.address,
    village: data.village ?? current.village,
    district: data.city ?? current.district,
    state: data.state ?? current.state,
    pinCode: data.postalCode ?? current.pinCode,
    gstin: data.taxNumber ?? current.gstin,
    financialYear: data.financialYear ?? current.financialYear,
    currency: currencyForForm(data.currency ?? current.currency),
  }
}

export default function Company() {
  const { t } = useLocalization()
  const [company, setCompany] = useState(defaults)
  const [apiCompany, setApiCompany] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [toast, setToast] = useState('')

  useEffect(() => {
    let mounted = true
    async function loadCompany() {
      setLoading(true)
      setErrorMessage('')
      try {
        const response = await api.get('/api/v1/company', { baseURL: companyApiBase })
        const data = response.data || {}
        if (!mounted) return
        setApiCompany(data)
        setCompany((current) => companyFormValues(data, current))
      } catch (requestError) {
        if (!mounted) return
        setErrorMessage(requestError.friendlyMessage || requestError.message || 'Unable to load company settings.')
      } finally {
        if (mounted) setLoading(false)
      }
    }
    loadCompany()
    return () => { mounted = false }
  }, [])
  useEffect(() => { if (!toast) return undefined; const timer = setTimeout(() => setToast(''), 3500); return () => clearTimeout(timer) }, [toast])

  function update(event) { setCompany((current) => ({ ...current, [event.target.name]: event.target.value })) }
  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setErrorMessage('')
    try {
      const payload = {
        companyName: company.companyName,
        businessType: company.businessType,
        email: company.email,
        phone: company.phone,
        address: company.address,
        village: company.village,
        city: company.district,
        state: company.state,
        country: apiCompany.country ?? 'India',
        postalCode: company.pinCode,
        taxNumber: company.gstin,
        financialYear: company.financialYear,
        currency: currencyForApi(company.currency, apiCompany.currency),
        timezone: apiCompany.timezone ?? 'Asia/Kolkata',
        website: apiCompany.website ?? '',
      }
      const response = await api.put('/api/v1/company', payload, { baseURL: companyApiBase })
      const data = response.data && typeof response.data === 'object' ? response.data : { ...apiCompany, ...payload }
      setApiCompany(data)
      setCompany((current) => companyFormValues(data, current))
      setToast(t('Company settings saved.'))
    } catch (requestError) {
      setErrorMessage(requestError.friendlyMessage || requestError.message || t('Unable to save company settings.'))
      setToast(t('Company settings could not be saved.'))
    } finally {
      setSaving(false)
    }
  }

  return <div className="users-page company-page">
    <div className="users-title-row"><div><div className="users-eyebrow">{t('SETTINGS')} <span>/</span> {t('COMPANY')}</div><h1>{t('Company')}</h1><p>{t('Manage your organization details and financial settings.')}</p></div></div>
    <div className="users-stats"><article><span className="stat-symbol">▣</span><div><small>{t('ORGANIZATION')}</small><strong>{company.companyName || (loading ? t('Loading…') : t('Company'))}</strong><span className="stat-hint">{t('Company profile')}</span></div></article><article><span className="stat-symbol active-symbol">₹</span><div><small>{t('FINANCIAL YEAR')}</small><strong>{company.financialYear}</strong><span className="stat-hint">{t('Current reporting year')}</span></div></article><article><span className="stat-symbol inactive-symbol">◎</span><div><small>{t('CURRENCY')}</small><strong>{company.currency.split(' ')[0]}</strong><span className="stat-hint">{t('Default currency')}</span></div></article></div>
    {errorMessage && <div className="company-api-message" role="alert">{errorMessage}</div>}
    <section className="users-panel company-panel"><form id="company-settings-form" onSubmit={submit}>
      <div className="company-section"><div className="company-section-heading"><h2>{t('Organization Details')}</h2><p>{t('Information used on reports and business records.')}</p></div><div className="form-grid">
        <label>{t('Company Name')}<input name="companyName" value={company.companyName} onChange={update} required /></label>
        <label>{t('Business Type')}<input name="businessType" value={company.businessType} onChange={update} /></label>
        <label>{t('Email')}<input name="email" type="email" value={company.email} onChange={update} /></label>
        <label>{t('Phone')}<input name="phone" value={company.phone} onChange={update} /></label>
        <label>{t('GSTIN')}<input name="gstin" value={company.gstin} onChange={update} /></label>
        <label>{t('PIN Code')}<input name="pinCode" value={company.pinCode} onChange={update} /></label>
        <label className="field-wide">{t('Address')}<input name="address" value={company.address} onChange={update} /></label>
        <label>{t('Village / Town')}<input name="village" value={company.village} onChange={update} /></label>
        <label>{t('District')}<input name="district" value={company.district} onChange={update} /></label>
        <label className="field-wide">{t('State')}<input name="state" value={company.state} onChange={update} /></label>
      </div></div>
      <div className="company-section"><div className="company-section-heading"><h2>{t('Financial Settings')}</h2><p>{t('Used for financial reports and transaction defaults.')}</p></div><div className="form-grid">
        <label>{t('Financial Year')}<select name="financialYear" value={company.financialYear} onChange={update}><option>2025-2026</option><option>2026-2027</option><option>2027-2028</option></select></label>
        <label>{t('Currency')}<select name="currency" value={company.currency} onChange={update}><option>INR (₹)</option><option>USD ($)</option></select></label>
      </div></div>
      <footer className="company-footer"><span>{loading ? t('Loading company settings…') : t('Company settings are loaded from the organization API.')}</span><button className="save-button" type="submit" disabled={saving || loading}>{saving ? t('Saving…') : t('Save Changes')}</button></footer>
    </form></section>
    {toast && <div className="user-toast" role="status"><span>{errorMessage ? '!' : '✓'}</span>{toast}<button type="button" aria-label={t('Dismiss notification')} onClick={() => setToast('')}>×</button></div>}
  </div>
}

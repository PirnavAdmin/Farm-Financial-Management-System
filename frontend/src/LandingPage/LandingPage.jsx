import React, { useState, useEffect, useRef } from 'react'
import './LandingPage.css'
import heroFarmBg from '../assets/hero-sunrise-tractor.jpg'
import HowItWorks from './HowItWorks'
import EssentialTools from './EssentialTools'
import AboutSection from './AboutSection'
import Footer from './Footer'
import { useLocalization } from '../LocalizationContext.jsx'

export default function LandingPage({ onNavigateToLogin }) {
  const { language, setLanguage, t, languages } = useLocalization()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeNav, setActiveNav] = useState('home')
  const [langMenuOpen, setLangMenuOpen] = useState(false)
  const langRef = useRef(null)
  const currentLangObj = languages.find((l) => l.code === language) || languages[0]

  // Dynamic scroll unlock on mount & cleanup on unmount
  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const root = document.getElementById('root')

    const prevHtmlOverflow = html.style.overflow
    const prevBodyOverflow = body.style.overflow
    const prevRootOverflow = root ? root.style.overflow : ''

    html.style.overflow = 'auto'
    body.style.overflow = 'auto'
    if (root) {
      root.style.overflow = 'auto'
    }

    return () => {
      html.style.overflow = prevHtmlOverflow
      body.style.overflow = prevBodyOverflow
      if (root) {
        root.style.overflow = prevRootOverflow
      }
    }
  }, [])

  // Close language dropdown on outside click or Escape
  useEffect(() => {
    if (!langMenuOpen) return undefined
    const handleOutside = (e) => {
      if (langRef.current && !langRef.current.contains(e.target)) {
        setLangMenuOpen(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') setLangMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [langMenuOpen])

  const handleSelectLanguage = (code) => {
    setLanguage(code)
    setLangMenuOpen(false)
  }

  const handleNavClick = (sectionId) => {
    setMobileMenuOpen(false)
    setActiveNav(sectionId)
    const element = document.getElementById(sectionId)
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <div className="agriman-landing">
      {/* ====================================================================
          1. HEADER / NAVIGATION BAR
          ==================================================================== */}
      <header className="landing-navbar hero-ref-navbar">
        <div className="navbar-container hero-ref-nav-container">
          <div className="navbar-brand">
            <a href="#home" className="navbar-brand-link" onClick={(e) => { e.preventDefault(); handleNavClick('home') }}>
              <img src="/agriman-logo.png" alt="AGRIMAN Farm Management" className="hero-ref-logo-img" />
            </a>
            <span className="hero-ref-nav-divider" aria-hidden="true" />
          </div>

          <nav className="desktop-nav hero-ref-desktop-nav" aria-label="Main Navigation">
            <button
              type="button"
              className={`nav-link ${activeNav === 'home' ? 'active' : ''}`}
              onClick={() => handleNavClick('home')}
            >
              {t('landing:navbar.home')}
            </button>
            <button
              type="button"
              className={`nav-link ${activeNav === 'features' ? 'active' : ''}`}
              onClick={() => handleNavClick('features')}
            >
              {t('landing:navbar.features')}
            </button>
            <button
              type="button"
              className={`nav-link ${activeNav === 'how-it-works' ? 'active' : ''}`}
              onClick={() => handleNavClick('how-it-works')}
            >
              {t('landing:navbar.solutions')}
            </button>
            <button
              type="button"
              className={`nav-link ${activeNav === 'about' ? 'active' : ''}`}
              onClick={() => handleNavClick('about')}
            >
              {t('landing:navbar.about')}
            </button>
          </nav>

          <div className="nav-actions hero-ref-nav-actions">
            <div className="hero-ref-lang-wrap" ref={langRef}>
              <button
                type="button"
                className="hero-ref-lang-btn"
                aria-haspopup="listbox"
                aria-expanded={langMenuOpen}
                aria-label={t('landing:navbar.selectLanguage')}
                onClick={() => setLangMenuOpen((open) => !open)}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <span>{currentLangObj.shortLabel}</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {langMenuOpen && (
                <div className="hero-ref-lang-menu" role="listbox" aria-label="Supported languages">
                  {languages.map((item) => {
                    const selected = item.code === language
                    return (
                      <button
                        key={item.code}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`hero-ref-lang-option ${selected ? 'selected' : ''}`}
                        onClick={() => handleSelectLanguage(item.code)}
                      >
                        <span>{item.native}</span>
                        {selected && <span className="hero-ref-lang-check" aria-hidden="true">✓</span>}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              className="hero-ref-login-btn"
              onClick={onNavigateToLogin}
            >
              {t('landing:navbar.login')}
            </button>
            <button
              type="button"
              className="hero-ref-get-started-btn"
              onClick={onNavigateToLogin}
            >
              {t('landing:navbar.getStarted')}
            </button>
          </div>

          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="mobile-nav-drawer" role="dialog" aria-modal="true">
            <button type="button" className="mobile-nav-link" onClick={() => handleNavClick('home')}>
              {t('landing:navbar.home')}
            </button>
            <button type="button" className="mobile-nav-link" onClick={() => handleNavClick('features')}>
              {t('landing:navbar.features')}
            </button>
            <button type="button" className="mobile-nav-link" onClick={() => handleNavClick('how-it-works')}>
              {t('landing:navbar.solutions')}
            </button>
            <button type="button" className="mobile-nav-link" onClick={() => handleNavClick('about')}>
              {t('landing:navbar.about')}
            </button>
            <div className="mobile-lang-row">
              {languages.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  className={`mobile-lang-pill ${item.code === language ? 'selected' : ''}`}
                  onClick={() => handleSelectLanguage(item.code)}
                >
                  {item.shortLabel}
                </button>
              ))}
            </div>
            <div className="mobile-drawer-actions">
              <button
                type="button"
                className="mobile-login-btn"
                onClick={() => { setMobileMenuOpen(false); onNavigateToLogin(); }}
              >
                {t('landing:navbar.login')}
              </button>
              <button
                type="button"
                className="hero-ref-get-started-btn"
                onClick={() => { setMobileMenuOpen(false); onNavigateToLogin(); }}
              >
                {t('landing:navbar.getStarted')}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ====================================================================
          2. CINEMATIC AGRICULTURAL HERO SECTION
          ==================================================================== */}
      <section
        id="home"
        className="hero-ref-section"
        style={{ backgroundImage: `url(${heroFarmBg})` }}
      >
        <div className="hero-ref-overlay" aria-hidden="true" />

        <div className="hero-ref-inner">
          <div className="hero-ref-content">
            <h1 className="hero-ref-title">
              {t('landing:hero.titleLine1')}
              <br />
              {t('landing:hero.titleLine2')}
            </h1>

            <p className="hero-ref-description">
              {t('landing:hero.descLine1')}{' '}
              <br className="hero-ref-desc-break" />
              {t('landing:hero.descLine2')}
            </p>

            <div className="hero-ref-ctas">
              <button
                type="button"
                className="hero-ref-cta-primary"
                onClick={onNavigateToLogin}
              >
                {t('landing:navbar.getStarted')} <span aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                className="hero-ref-cta-secondary"
                onClick={() => handleNavClick('features')}
              >
                {t('landing:hero.exploreFeatures')}
              </button>
            </div>

            <div className="hero-ref-highlights">
              <div className="hero-ref-highlight-item">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 22v-9" />
                  <path d="M12 13c0-4.5 3.5-7 8-7 0 4.5-3.5 7-8 7Z" fill="#ffffff" fillOpacity="0.2" />
                  <path d="M12 15c0-4-3-6.5-7-6.5 0 4 3 6.5 7 6.5Z" fill="#ffffff" fillOpacity="0.2" />
                </svg>
                <span>
                  {t('landing:hero.hl1Line1')}
                  <br />
                  {t('landing:hero.hl1Line2')}
                </span>
              </div>

              <span className="hero-ref-highlight-divider" aria-hidden="true" />

              <div className="hero-ref-highlight-item">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <ellipse cx="9" cy="6" rx="5" ry="2.5" />
                  <path d="M4 6v4c0 1.38 2.24 2.5 5 2.5s5-1.12 5-2.5V6" />
                  <path d="M4 10v4c0 1.38 2.24 2.5 5 2.5s5-1.12 5-2.5v-4" />
                  <circle cx="17" cy="15" r="4" />
                </svg>
                <span>
                  {t('landing:hero.hl2Line1')}
                  <br />
                  {t('landing:hero.hl2Line2')}
                </span>
              </div>

              <span className="hero-ref-highlight-divider" aria-hidden="true" />

              <div className="hero-ref-highlight-item">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                  <path d="m3.3 7 8.7 5 8.7-5" />
                  <path d="M12 22V12" />
                </svg>
                <span>
                  {t('landing:hero.hl3Line1')}
                  <br />
                  {t('landing:hero.hl3Line2')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          3. HOW AGRIMAN WORKS SECTION
             - Modular replacement component reproducing the visual reference
          ==================================================================== */}
      <HowItWorks onNavigateToLogin={onNavigateToLogin} />

      {/* ====================================================================
          4. ESSENTIAL TOOLS / FEATURES SECTION
             - Premium horizontal scrolling card carousel
          ==================================================================== */}
      <EssentialTools onNavigateToLogin={onNavigateToLogin} />

      {/* ====================================================================
          5. ABOUT AGRIMAN SECTION
             - Left: Agricultural Photograph with floating decorative icons
             - Right: Heading, Description & 3 Feature Information Cards
          ==================================================================== */}
      <AboutSection />

      {/* ====================================================================
          6. PREMIUM CTA BANNER & THREE-COLUMN FOOTER
          ==================================================================== */}
      <Footer onNavigateToLogin={onNavigateToLogin} onNavClick={handleNavClick} />
    </div>
  )
}

import React, { useState, useEffect } from 'react'
import './LandingPage.css'
import heroFarmBg from '../assets/hero-sunrise-tractor.jpg'
import HowItWorks from './HowItWorks'
import EssentialTools from './EssentialTools'
import AboutSection from './AboutSection'
import Footer from './Footer'

export default function LandingPage({ onNavigateToLogin }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeNav, setActiveNav] = useState('home')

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
              <svg className="hero-ref-leaf-icon" width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M17 8C8 10 5.9 16.17 3.82 21.34L5.71 22l1-2.3A4.49 4.49 0 0 0 8 20C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75" fill="#22C55E" />
              </svg>
              <span className="hero-ref-brand-wordmark">
                <span className="brand-white">AGRI</span>
                <span className="brand-green">MAN</span>
              </span>
            </a>
            <span className="hero-ref-nav-divider" aria-hidden="true" />
          </div>

          <nav className="desktop-nav hero-ref-desktop-nav" aria-label="Main Navigation">
            <button
              type="button"
              className={`nav-link ${activeNav === 'home' ? 'active' : ''}`}
              onClick={() => handleNavClick('home')}
            >
              Home
            </button>
            <button
              type="button"
              className={`nav-link ${activeNav === 'features' ? 'active' : ''}`}
              onClick={() => handleNavClick('features')}
            >
              Features <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>
            </button>
            <button
              type="button"
              className={`nav-link ${activeNav === 'how-it-works' ? 'active' : ''}`}
              onClick={() => handleNavClick('how-it-works')}
            >
              Solutions <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>
            </button>
            <button
              type="button"
              className={`nav-link ${activeNav === 'about' ? 'active' : ''}`}
              onClick={() => handleNavClick('about')}
            >
              About
            </button>
            <button
              type="button"
              className={`nav-link ${activeNav === 'contact' ? 'active' : ''}`}
              onClick={() => handleNavClick('contact')}
            >
              Contact
            </button>
          </nav>

          <div className="nav-actions hero-ref-nav-actions">
            <button
              type="button"
              className="hero-ref-login-btn"
              onClick={onNavigateToLogin}
            >
              Login
            </button>
            <button
              type="button"
              className="hero-ref-get-started-btn"
              onClick={onNavigateToLogin}
            >
              Get Started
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
              Home
            </button>
            <button type="button" className="mobile-nav-link" onClick={() => handleNavClick('features')}>
              Features
            </button>
            <button type="button" className="mobile-nav-link" onClick={() => handleNavClick('how-it-works')}>
              Solutions
            </button>
            <button type="button" className="mobile-nav-link" onClick={() => handleNavClick('about')}>
              About
            </button>
            <button type="button" className="mobile-nav-link" onClick={() => handleNavClick('contact')}>
              Contact
            </button>
            <div className="mobile-drawer-actions">
              <button
                type="button"
                className="mobile-login-btn"
                onClick={() => { setMobileMenuOpen(false); onNavigateToLogin(); }}
              >
                Login
              </button>
              <button
                type="button"
                className="hero-ref-get-started-btn"
                onClick={() => { setMobileMenuOpen(false); onNavigateToLogin(); }}
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ====================================================================
          2. CINEMATIC AGRICULTURAL HERO SECTION
             - Traditional & Modern Farming Backgrounds
             - Traditional-to-Modern Transition Animation
             - Independent Foreground Moving Tractor with Wheels & Dust
             - Navigation Controls & Slide Indicators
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
              Manage Your Farm.
              <br />
              Grow Your Future.
            </h1>

            <p className="hero-ref-description">
              Manage your crops, land, finances, inventory and{' '}
              <br className="hero-ref-desc-break" />
              farm operations, all in one place.
            </p>

            <div className="hero-ref-ctas">
              <button
                type="button"
                className="hero-ref-cta-primary"
                onClick={onNavigateToLogin}
              >
                Get Started <span aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                className="hero-ref-cta-secondary"
                onClick={() => handleNavClick('features')}
              >
                Explore Features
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
                  Complete
                  <br />
                  Farm Management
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
                  Financial
                  <br />
                  Management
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
                  Crop &amp; Inventory
                  <br />
                  Management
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

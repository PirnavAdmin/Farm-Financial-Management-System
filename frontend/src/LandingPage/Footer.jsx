import React from 'react';
import './Footer.css';
import { useLocalization } from '../LocalizationContext.jsx';

/**
 * Restrained leaf divider accent above the CTA heading: — 🌿 —
 */
function CtaEyebrowAccent() {
  return (
    <div className="cta-eyebrow-accent" aria-hidden="true">
      <span className="cta-eyebrow-line" />
      <svg className="cta-eyebrow-leaf" width="28" height="18" viewBox="0 0 28 18" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 14C10.5 7 4.5 4.5 1.5 7.5C1.5 13 7.5 15.5 14 14Z" fill="#84CC16" />
        <path d="M14 14C17.5 5.5 23.5 3 26.5 6C26.5 12 20.5 15.5 14 14Z" fill="#ECFCCB" />
      </svg>
      <span className="cta-eyebrow-line" />
    </div>
  );
}

/**
 * Subtle single-curve bottom edge transitioning CTA into the white footer
 */
function CtaBottomCurve() {
  return (
    <div className="cta-bottom-curve" aria-hidden="true">
      <svg viewBox="0 0 1440 42" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M0 10C360 36 1080 36 1440 8V42H0V10Z"
          fill="#84CC16"
          fillOpacity="0.88"
        />
        <path
          d="M0 19C360 44 1080 44 1440 16V42H0V19Z"
          fill="#FFFFFF"
        />
      </svg>
    </div>
  );
}

export default function Footer({ onNavigateToLogin, onNavClick, onNavigateToSuperAdmin }) {
  const { t } = useLocalization();
  return (
    <footer className="footer-wrapper">
      {/* ====================================================================
          1. FINAL CTA BANNER: Ready to Manage Your Farm Better?
          ==================================================================== */}
      <section className="cta-banner-section" aria-label="Call to Action">
        <div className="cta-banner-bg" aria-hidden="true" />
        <div className="cta-banner-overlay" aria-hidden="true" />

        <div className="cta-banner-container">
          <div className="cta-banner-content">
            <CtaEyebrowAccent />

            <h2 className="cta-banner-heading">
              {t('landing:footer.cta.headingLine1')}
              <br />
              {t('landing:footer.cta.headingLine2')}{' '}
              <span className="cta-highlight-better">
                {t('landing:footer.cta.headingHighlight')}
                <svg
                  className="cta-better-underline"
                  viewBox="0 0 160 12"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 8.5C45 2.5 112 2.5 157 7.5"
                    stroke="#84CC16"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h2>

            <p className="cta-banner-subtext">
              {t('landing:footer.cta.subtitle')}
            </p>

            <div className="cta-banner-actions">
              <button
                type="button"
                className="cta-btn-primary"
                onClick={onNavigateToLogin}
                aria-label={t('landing:footer.cta.getStarted')}
              >
                <span>{t('landing:footer.cta.getStarted')}</span>
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>

              <button
                type="button"
                className="cta-btn-secondary"
                onClick={() => onNavClick && onNavClick('how-it-works')}
                aria-label={t('landing:footer.cta.watchDemo')}
              >
                <span className="cta-play-circle" aria-hidden="true">
                  <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M4.5 2.8v10.4L13 8 4.5 2.8z" />
                  </svg>
                </span>
                <span>{t('landing:footer.cta.watchDemo')}</span>
              </button>
            </div>
          </div>
        </div>

        <CtaBottomCurve />
      </section>

      {/* ====================================================================
          2. MAIN FOOTER: Three-Column Enterprise Layout
          ==================================================================== */}
      <section className="main-footer-section">
        <div className="main-footer-container">
          {/* COLUMN 1: AGRIMAN Branding, Description & Social Icons */}
          <div className="footer-col footer-col-brand">
            <div className="footer-brand-lockup">
              <img
                src="/agriman-logo.png"
                alt="AGRIMAN Logo"
                className="footer-brand-logo"
              />
              <div className="footer-brand-titles">
                <span className="footer-brand-name">{t('landing:footer.brand.name')}</span>
                <span className="footer-brand-subtitle">{t('landing:footer.brand.subtitle')}</span>
              </div>
            </div>

            <p className="footer-brand-description">
              {t('landing:footer.brand.description')}
            </p>

            <div className="footer-social-links" aria-label="Social Links">
              <a
                href="#facebook"
                className="footer-social-btn"
                aria-label="Facebook"
                onClick={(e) => e.preventDefault()}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                </svg>
              </a>

              <a
                href="#instagram"
                className="footer-social-btn"
                aria-label="Instagram"
                onClick={(e) => e.preventDefault()}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
              </a>

              <a
                href="#youtube"
                className="footer-social-btn"
                aria-label="YouTube"
                onClick={(e) => e.preventDefault()}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
              </a>

              <a
                href="#linkedin"
                className="footer-social-btn"
                aria-label="LinkedIn"
                onClick={(e) => e.preventDefault()}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                </svg>
              </a>
            </div>
          </div>

          <div className="footer-col-divider" aria-hidden="true" />

          {/* COLUMN 2: Quick Links */}
          <div className="footer-col footer-col-links">
            <h4 className="footer-col-title">{t('landing:footer.quickLinks.title')}</h4>
            <div className="footer-title-bar" aria-hidden="true" />

            <ul className="footer-quick-links-list">
              <li>
                <button
                  type="button"
                  className="footer-nav-link-btn"
                  onClick={() => onNavClick && onNavClick('about')}
                >
                  <span className="footer-link-chevron" aria-hidden="true">›</span>
                  <span>{t('landing:footer.quickLinks.about')}</span>
                </button>
              </li>

              <li>
                <button
                  type="button"
                  className="footer-nav-link-btn"
                  onClick={() => onNavClick && onNavClick('features')}
                >
                  <span className="footer-link-chevron" aria-hidden="true">›</span>
                  <span>{t('landing:footer.quickLinks.features')}</span>
                </button>
              </li>

              <li>
                <button
                  type="button"
                  className="footer-nav-link-btn"
                  onClick={() => onNavClick && onNavClick('how-it-works')}
                >
                  <span className="footer-link-chevron" aria-hidden="true">›</span>
                  <span>{t('landing:footer.quickLinks.howItWorks')}</span>
                </button>
              </li>
            </ul>
          </div>

          <div className="footer-col-divider" aria-hidden="true" />

          {/* COLUMN 3: Agricultural Operations */}
          <div className="footer-col footer-col-operations">
            <h4 className="footer-col-title">{t('landing:footer.operations.title')}</h4>
            <div className="footer-title-bar" aria-hidden="true" />

            <div className="footer-operations-photo-wrap">
              <img
                src="/hiw-step-2.jpg"
                alt="Green agricultural crop fields at sunrise"
                className="footer-operations-photo"
                loading="lazy"
              />
            </div>

            <p className="footer-operations-caption">
              {t('landing:footer.operations.caption')}
            </p>
          </div>
        </div>
      </section>

      {/* ====================================================================
          3. BOTTOM COPYRIGHT BAR
          ==================================================================== */}
      <section className="footer-bottom-bar">
        <div className="footer-bottom-container">
          <p className="footer-copyright-text">
            {t('landing:footer.copyright')}
          </p>

          <div className="footer-tagline-wrap">
            <a
              href="/super-admin/login"
              className="footer-sa-link"
              onClick={(e) => {
                e.preventDefault();
                if (onNavigateToSuperAdmin) {
                  onNavigateToSuperAdmin();
                } else {
                  window.history.pushState(null, '', '/super-admin/login');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
            >
              Super Admin Access
            </a>
            <span className="footer-bottom-sep" aria-hidden="true" />
            <svg className="footer-tagline-leaf" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M4 18C8 8 18 4 22 4C22 14 14 20 4 18Z" fill="#08752D" />
              <path d="M4 18Q12 12 22 4" stroke="#84CC16" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span className="footer-tagline-text">
              {t('landing:footer.tagline')}
            </span>
          </div>
        </div>
      </section>
    </footer>
  );
}

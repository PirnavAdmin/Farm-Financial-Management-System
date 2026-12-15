import React from 'react'
import './HowItWorks.css'
import bgLandscape from '../assets/hiw-landscape-bg.jpg'
import step1Img from '../assets/hiw-step1-register.jpg'
import step2Img from '../assets/hiw-step2-farm-details.jpg'
import step3Img from '../assets/hiw-step3-reports.jpg'
import { useLocalization } from '../LocalizationContext.jsx'

function LeafBadgeIcon() {
  return (
    <svg className="hiw-top-leaf" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19.5 4.5C12.5 4.5 6.5 8.5 5.2 15.8C5 16.9 5.9 17.8 7 17.6C14.3 16.3 19.5 11.2 19.5 4.5Z"
        fill="#4EA822"
      />
      <path
        d="M5 19.5C7.2 16 11 12.2 16.5 8.2"
        stroke="#226B14"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function RegisterIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#15803D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <line x1="19" y1="8" x2="19" y2="14" />
      <line x1="16" y1="11" x2="22" y2="11" />
    </svg>
  )
}

function FarmDetailsIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#15803D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22v-9" />
      <path d="M12 13c0-4.5 3.5-7 8-7 0 4.5-3.5 7-8 7Z" fill="#16A34A" fillOpacity="0.18" />
      <path d="M12 15c0-4-3-6.5-7-6.5 0 4 3 6.5 7 6.5Z" fill="#16A34A" fillOpacity="0.18" />
    </svg>
  )
}

function ReportsChartIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#15803D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3v18h18" />
      <path d="m7 14 4-4 4 4 5-6" />
      <path d="M16 8h4v4" />
    </svg>
  )
}

function PathwayConnector() {
  return (
    <div className="hiw-connector" aria-hidden="true">
      <div className="hiw-connector-arc">
        <span className="hiw-connector-chevrons">»</span>
      </div>
    </div>
  )
}

export default function HowItWorks() {
  const { t } = useLocalization()
  const headingText = t('landing:howItWorks.heading')
  const headingParts = headingText.includes('AGRIMAN')
    ? headingText.split('AGRIMAN')
    : null

  const steps = [
    {
      number: '1',
      title: t('landing:howItWorks.steps.register.title'),
      description: t('landing:howItWorks.steps.register.description'),
      icon: <RegisterIcon />,
      image: step1Img,
      alt: 'Isometric 3D farm platform showing AGRIMAN registration building and farmer approaching',
    },
    {
      number: '2',
      title: t('landing:howItWorks.steps.addFarmDetails.title'),
      description: t('landing:howItWorks.steps.addFarmDetails.description'),
      icon: <FarmDetailsIcon />,
      image: step2Img,
      alt: 'Isometric 3D farm platform showing irrigated crop plots, water tank, and storage shed',
    },
    {
      number: '3',
      title: t('landing:howItWorks.steps.manageViewReports.title'),
      description: t('landing:howItWorks.steps.manageViewReports.description'),
      icon: <ReportsChartIcon />,
      image: step3Img,
      alt: 'Isometric 3D farm platform showing green tractor, crop fields, and floating analytics dashboard',
    },
  ]

  return (
    <section
      id="how-it-works"
      className="hiw-3d-section"
      style={{ backgroundImage: `url(${bgLandscape})` }}
    >
      <div className="hiw-3d-bg-overlay" aria-hidden="true" />
      <div className="hiw-3d-container">
        {/* Section Header */}
        <header className="hiw-3d-header">
          <LeafBadgeIcon />
          <div className="hiw-3d-eyebrow-row">
            <span className="hiw-3d-line" aria-hidden="true" />
            <span className="hiw-3d-eyebrow">{t('landing:howItWorks.kicker')}</span>
            <span className="hiw-3d-line" aria-hidden="true" />
          </div>
          <h2 className="hiw-3d-title">
            {headingParts ? (
              <>
                {headingParts[0]}
                <span className="hiw-3d-title-green">AGRIMAN</span>
                {headingParts.slice(1).join('AGRIMAN')}
              </>
            ) : (
              headingText
            )}
          </h2>
          <p className="hiw-3d-subtitle">
            {t('landing:howItWorks.subtitle')}
          </p>
        </header>

        {/* Three Connected 3D Farm Platforms */}
        <div className="hiw-3d-journey">
          {steps.map((step, index) => (
            <React.Fragment key={step.number}>
              <article className={`hiw-3d-stage hiw-3d-stage-${step.number}`}>
                <div className="hiw-3d-card">
                  <span className="hiw-3d-badge">{step.number}</span>
                  <div className="hiw-3d-card-head">
                    <span className="hiw-3d-icon-wrap">{step.icon}</span>
                    <h3 className="hiw-3d-card-title">{step.title}</h3>
                  </div>
                  <p className="hiw-3d-card-desc">{step.description}</p>
                </div>

                <div className="hiw-3d-platform-wrap">
                  <img
                    src={step.image}
                    alt={step.alt}
                    className="hiw-3d-platform-img"
                    loading="lazy"
                  />
                  <div className="hiw-3d-platform-shadow" aria-hidden="true" />
                </div>
              </article>

              {index < steps.length - 1 && <PathwayConnector />}
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  )
}

import React from 'react';
import './HowItWorks.css';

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
  );
}

function RegisterIcon() {
  return (
    <svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="20" cy="15" r="6.5" stroke="#227A14" strokeWidth="2.8" />
      <path
        d="M9 35.5C9 29.5 13.8 25.5 20 25.5C22.2 25.5 24.2 26 25.9 26.9"
        stroke="#227A14"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="33" cy="33" r="8" fill="#227A14" />
      <path d="M33 29.2V36.8M29.2 33H36.8" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function FarmDetailsIcon() {
  return (
    <svg width="46" height="46" viewBox="0 0 56 56" fill="none" aria-hidden="true">
      {/* Rolling green fields */}
      <path d="M6 39C14 33 26 33 36 39C42 42.5 48 41 50 39C48 46.5 39 50 28 50C17 50 8 45.5 6 39Z" fill="#6EC238" />
      <path d="M12 43.5C19 39.5 29 39.5 39 45" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M17 47.2C23 44.5 30 44.5 36 47.8" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
      {/* Farmhouse */}
      <rect x="24" y="24" width="14" height="12" rx="1.2" fill="#FFF7D6" stroke="#854D0E" strokeWidth="1.3" />
      <path d="M21.5 25L31 17L40.5 25H21.5Z" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="29" y="29" width="4" height="7" rx="0.6" fill="#78350F" />
      {/* Trees */}
      <rect x="14.5" y="30" width="2" height="6" fill="#78350F" />
      <circle cx="15.5" cy="26" r="5" fill="#227A14" />
      <rect x="42.5" y="30" width="2" height="6" fill="#78350F" />
      <circle cx="43.5" cy="27" r="4.2" fill="#3C9D1C" />
    </svg>
  );
}

function ReportsChartIcon() {
  return (
    <svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="9" y="31" width="5.5" height="9" rx="1.2" fill="#227A14" />
      <rect x="17.5" y="26" width="5.5" height="14" rx="1.2" fill="#2E8E19" />
      <rect x="26" y="21" width="5.5" height="19" rx="1.2" fill="#227A14" />
      <rect x="34.5" y="15" width="5.5" height="25" rx="1.2" fill="#186810" />
      <path
        d="M8.5 24.5C18 22 28 16.5 37.5 8.5"
        stroke="#227A14"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M31.5 8H38.2V14.7"
        stroke="#227A14"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StepConnectorArrow() {
  return (
    <div className="hiw-step-connector" aria-hidden="true">
      <div className="hiw-connector-circle">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#3D8B16" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      </div>
    </div>
  );
}

const PROCESS_STEPS = [
  {
    stepNumber: '1',
    title: 'Register',
    description: 'Create your AGRIMAN account and set up your farm profile.',
    icon: <RegisterIcon />,
    imageSrc: '/hiw-step-1.jpg',
    imageAlt: 'Green agricultural landscape with hills and a tree',
  },
  {
    stepNumber: '2',
    title: 'Add Farm Details',
    description: 'Add your farm information, land details, crops and operational records.',
    icon: <FarmDetailsIcon />,
    imageSrc: '/hiw-step-2.jpg',
    imageAlt: 'Agricultural crop rows with a sunrise',
  },
  {
    stepNumber: '3',
    title: 'Manage & View Reports',
    description: 'Track farm activities, financial transactions and performance reports.',
    icon: <ReportsChartIcon />,
    imageSrc: '/hiw-step-3.jpg',
    imageAlt: 'Green tractor working in a farm at sunrise',
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="how-it-works-section" aria-label="How AGRIMAN Works">
      <div className="hiw-container">
        {/* Centered Header */}
        <header className="hiw-header">
          <LeafBadgeIcon />
          <div className="hiw-kicker-wrap">
            <span className="hiw-kicker-line" aria-hidden="true" />
            <span className="hiw-kicker-text">THE AGRIMAN PROCESS</span>
            <span className="hiw-kicker-line" aria-hidden="true" />
          </div>

          <h2 className="hiw-main-heading">
            How <span className="hiw-brand-highlight">AGRIMAN</span> Works
          </h2>

          <p className="hiw-description">
            Get started in three simple steps and bring your farm operations online.
          </p>
        </header>

        {/* Three Equal Horizontal Cards */}
        <div className="hiw-cards-row">
          {PROCESS_STEPS.map((step, index) => (
            <React.Fragment key={step.stepNumber}>
              <article className="hiw-workflow-card">
                <div className="hiw-card-badge" aria-hidden="true">
                  {step.stepNumber}
                </div>

                <div className="hiw-card-top">
                  <div className="hiw-icon-container">{step.icon}</div>
                  <h3 className="hiw-card-title">{step.title}</h3>
                  <p className="hiw-card-desc">{step.description}</p>
                </div>

                <div className="hiw-card-photo-wrap">
                  <img
                    src={step.imageSrc}
                    alt={step.imageAlt}
                    className="hiw-card-photo"
                    loading="lazy"
                  />
                </div>
              </article>

              {index < PROCESS_STEPS.length - 1 && <StepConnectorArrow />}
            </React.Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}

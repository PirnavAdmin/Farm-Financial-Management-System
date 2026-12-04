import React from 'react';
import {
  ClipboardCheck,
  Coins,
  Settings,
} from 'lucide-react';
import './AboutSection.css';

const ABOUT_FEATURES = [
  {
    id: 'records',
    title: 'Organized Farm Records',
    description: 'Maintain structured registries for farmers, land survey numbers, and ownership.',
    icon: ClipboardCheck,
  },
  {
    id: 'operations',
    title: 'Simplified Operational Management',
    description: 'Coordinate daily labor attendance, machinery maintenance, and seasonal activities.',
    icon: Settings,
  },
  {
    id: 'financial',
    title: 'Better Financial Visibility',
    description: 'Track crop input costs, harvest income, supplier vouchers, and profitability.',
    icon: Coins,
  },
];

export default function AboutSection() {
  return (
    <section id="about" className="about-platform-section" aria-label="About AGRIMAN">
      <div className="about-container">
        <div className="about-split-layout">
          {/* Left Section (~45%): Badge, Heading, Copy & Three Feature Cards */}
          <div className="about-content-column">
            <div className="about-pill-badge">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M19.5 4.5C12.5 4.5 6.5 8.5 5.2 15.8C5 16.9 5.9 17.8 7 17.6C14.3 16.3 19.5 11.2 19.5 4.5Z" fill="#4EA822" />
                <path d="M5 19.5C7.2 16 11 12.2 16.5 8.2" stroke="#08752D" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <span>About AGRIMAN</span>
            </div>

            <h2 className="about-main-heading">
              <span>About</span>{' '}
              <span className="about-brand-highlight">
                AGRIMAN
                <svg className="about-brand-underline" viewBox="0 0 180 12" fill="none" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M2 8.5C58 2.5 122 2.5 178 8" stroke="#53A824" strokeWidth="3.2" strokeLinecap="round" />
                </svg>
              </span>
            </h2>

            <p className="about-lead-copy">
              AGRIMAN is a farm management platform designed to organize everyday agricultural operations.
            </p>

            <p className="about-sub-copy">
              It brings essential farming activities, financial records and resource management together in one centralized platform.
            </p>

            <div className="about-feature-cards">
              {ABOUT_FEATURES.map((item) => {
                const Icon = item.icon;
                return (
                  <article key={item.id} className="about-feature-card">
                    <div className="about-card-icon-wrap" aria-hidden="true">
                      <Icon size={24} strokeWidth={1.9} />
                    </div>
                    <span className="about-card-divider" aria-hidden="true" />
                    <div className="about-card-content">
                      <h3 className="about-card-title">{item.title}</h3>
                      <p className="about-card-desc">{item.description}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Right Section (~55%): Three-Panel Angled Agricultural Image Composition */}
          <div className="about-collage-column">
            <div className="about-collage-stage">
              <div className="about-panel about-panel-main">
                <img
                  src="/hiw-step-2.jpg"
                  alt="Agricultural landscape at sunrise with green crop rows and distant hills"
                  className="about-panel-img"
                  loading="lazy"
                />
              </div>

              <div className="about-panel about-panel-top-right">
                <img
                  src="/about-leaves-dew.jpg"
                  alt="Fresh green crop leaves with morning water droplets in sunlight"
                  className="about-panel-img"
                  loading="lazy"
                />
              </div>

              <div className="about-panel about-panel-bottom-right">
                <img
                  src="/about-drone-spray.jpg"
                  alt="Agricultural drone spraying green crop fields with distant hills"
                  className="about-panel-img"
                  loading="lazy"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Bottom-Right Curved Green Accent */}
      <div className="about-bottom-accent" aria-hidden="true">
        <svg viewBox="0 0 1440 70" preserveAspectRatio="none" fill="none">
          <path d="M540 70 C880 56, 1180 28, 1440 0 L1440 70 Z" fill="#65A30D" opacity="0.72" />
          <path d="M760 70 C1040 52, 1260 32, 1440 14 L1440 70 Z" fill="#15803D" opacity="0.88" />
        </svg>
      </div>
    </section>
  );
}

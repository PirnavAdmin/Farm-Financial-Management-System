import React from 'react';
import {
  BarChart3,
  Home,
  ShoppingCart,
  Sprout,
  Tractor,
  Wallet,
} from 'lucide-react';
import './EssentialTools.css';

const FEATURE_CARDS = [
  {
    id: 'inventory-machinery',
    title: 'Inventory & Machinery',
    description: 'Track seeds, fertilizers, fuel stock levels, maintenance schedules, and agricultural machinery usage in real time.',
    icon: Tractor,
    imageSrc: '/hiw-step-3.jpg',
    imageAlt: 'Green agricultural tractor in farm field',
  },
  {
    id: 'farm-analytics',
    title: 'Farm Analytics',
    description: 'Review crop profitability, seasonal cash flow, and operational performance through organized summaries, charts, and reports.',
    icon: BarChart3,
    imageSrc: '/et-card-2.jpg',
    imageAlt: 'Laptop displaying farm analytics charts',
  },
  {
    id: 'crop-management',
    title: 'Crop Management',
    description: 'Plan seasonal sowing cycles, monitor growth stages, log field activities, and record harvest yields across every plot.',
    icon: Sprout,
    imageSrc: '/et-card-3.jpg',
    imageAlt: 'Fresh green crop seedling in soil',
  },
  {
    id: 'farm-land',
    title: 'Farm & Land Management',
    description: 'Maintain farm profiles, parcel boundaries, soil types, irrigation sources, and land ownership records in one place.',
    icon: Home,
    imageSrc: '/et-card-4.jpg',
    imageAlt: 'Aerial view of green agricultural farmland',
  },
  {
    id: 'income-expenditure',
    title: 'Income & Expenditure',
    description: 'Record harvest revenue, subsidies, and daily farm expenses while monitoring payables, receivables, and bank balances.',
    icon: Wallet,
    imageSrc: '/et-card-5.jpg',
    imageAlt: 'Coins stacked in soil with sprouting plant',
  },
  {
    id: 'purchase-sales',
    title: 'Purchase & Sales',
    description: 'Manage supplier purchase orders, wholesale buyer invoices, payment settlements, and complete transaction histories.',
    icon: ShoppingCart,
    imageSrc: '/hero-modern-farming.jpg',
    imageAlt: 'Agricultural produce and modern farming',
  },
];

function TopLeftFoliage() {
  return (
    <div className="et-corner-leaves-left" aria-hidden="true">
      <svg width="150" height="96" viewBox="0 0 180 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M-10 -5 Q35 28 78 52" stroke="#2E6F20" strokeWidth="2.5" strokeLinecap="round" opacity="0.65" />
        <path d="M10 10 C32 14 48 34 42 54 C24 48 12 30 10 10 Z" fill="#65A30D" opacity="0.9" />
        <path d="M46 28 C70 26 90 44 86 64 C66 62 50 46 46 28 Z" fill="#4D7C0F" opacity="0.88" />
        <path d="M74 10 C98 16 112 34 106 50 C88 46 76 28 74 10 Z" fill="#84CC16" opacity="0.85" />
        <path d="M22 46 C42 52 54 70 46 88 C28 80 18 64 22 46 Z" fill="#84CC16" opacity="0.82" />
      </svg>
    </div>
  );
}

function FeatureCard({ card }) {
  const Icon = card.icon;
  return (
    <div className="et-card-item">
      <article className="et-card">
        <div className="et-card-left">
          <div className="et-card-head">
            <span className="et-card-icon-box" aria-hidden="true">
              <Icon size={18} strokeWidth={2.2} />
            </span>
            <h3 className="et-card-title">{card.title}</h3>
          </div>
          <p className="et-card-desc">{card.description}</p>
        </div>

        <div className="et-card-right">
          <img
            src={card.imageSrc}
            alt={card.imageAlt}
            className="et-card-photo"
            loading="lazy"
          />
        </div>
      </article>
    </div>
  );
}

export default function EssentialTools() {
  return (
    <section id="features" className="essential-tools-section" aria-label="Essential Tools">
      <TopLeftFoliage />

      <div className="et-content-container">
        {/* Centered Header */}
        <header className="et-section-header">
          <svg className="et-top-leaf" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M19.5 4.5C12.5 4.5 6.5 8.5 5.2 15.8C5 16.9 5.9 17.8 7 17.6C14.3 16.3 19.5 11.2 19.5 4.5Z" fill="#4EA822" />
            <path d="M5 19.5C7.2 16 11 12.2 16.5 8.2" stroke="#226B14" strokeWidth="1.7" strokeLinecap="round" />
          </svg>

          <div className="et-kicker-wrap">
            <span className="et-kicker-line" aria-hidden="true" />
            <span className="et-kicker-text">ESSENTIAL TOOLS</span>
            <span className="et-kicker-line" aria-hidden="true" />
          </div>

          <h2 className="et-main-heading">
            <span>Everything Your</span>{' '}
            <span className="et-heading-highlight">
              Farm Needs
              <svg className="et-heading-swoosh" viewBox="0 0 180 12" fill="none" preserveAspectRatio="none" aria-hidden="true">
                <path d="M2 9C55 2 125 2 178 8" stroke="#3D8B16" strokeWidth="2.8" strokeLinecap="round" />
              </svg>
            </span>
            <svg className="et-heading-leaf-accent" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 18 C8 8, 18 4, 22 4 C22 14, 14 20, 4 18 Z" fill="#4EA822" />
              <path d="M4 18 Q12 12 22 4" stroke="#16651A" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </h2>

          <p className="et-subtitle">
            Essential tools to manage your agricultural operations in one place.
          </p>
        </header>

        {/* Continuous Infinite Horizontal Marquee */}
        <div className="et-marquee-viewport" role="region" aria-label="Continuous Essential Tools Showcase">
          <div className="et-marquee-track">
            <div className="et-marquee-group">
              {FEATURE_CARDS.map((card) => (
                <FeatureCard key={`g1-${card.id}`} card={card} />
              ))}
            </div>
            <div className="et-marquee-group" aria-hidden="true">
              {FEATURE_CARDS.map((card) => (
                <FeatureCard key={`g2-${card.id}`} card={card} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

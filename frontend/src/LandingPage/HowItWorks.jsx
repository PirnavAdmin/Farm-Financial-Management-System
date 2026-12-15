import { useEffect, useRef } from 'react'
import { ChartColumnIncreasing, ChevronsRight, House, UserRoundPlus } from 'lucide-react'
import { useLocalization } from '../LocalizationContext.jsx'
import landscape from '../assets/hiw-landscape-bg.jpg'
import registration from './how-register.svg'
import farm from './how-farm.svg'
import reports from './how-reports.svg'
import './HowItWorks.css'

const steps = [
  { key: 'register', icon: UserRoundPlus, image: registration },
  { key: 'addFarmDetails', icon: House, image: farm },
  { key: 'manageViewReports', icon: ChartColumnIncreasing, image: reports },
]

const systemName = {
  en: 'Farm Financial Management System',
  te: 'వ్యవసాయ ఆర్థిక నిర్వహణ వ్యవస్థ',
  hi: 'कृषि वित्त प्रबंधन प्रणाली',
  ta: 'பண்ணை நிதி மேலாண்மை அமைப்பு',
  ml: 'കാർഷിക ധനകാര്യ മാനേജ്മെന്റ് സംവിധാനം',
}

function BrandMark() {
  return (
    <svg viewBox="0 0 72 64" fill="currentColor" aria-hidden="true">
      <path d="M22 46C5 40 7 23 20 2c3 9 20 22 6 39l-6-21z" />
      <path d="M34 34C31 11 48 8 70 3c-4 19-12 33-32 33l20-21z" />
      <path d="M23 57C35 34 51 41 71 36 60 62 43 68 25 60l26-12z" />
      <path d="M1 60c15-4 20-12 32-22L18 59Q7 66 1 60" />
    </svg>
  )
}

function StepCard({ step, number }) {
  const { t } = useLocalization()
  const Icon = step.icon
  const prefix = 'landing:howItWorks.steps.' + step.key

  return (
    <li className="hiw-step">
      <div className="hiw-card">
        <span className="hiw-number" aria-hidden="true">{number}</span>
        <Icon className="hiw-icon" aria-hidden="true" strokeWidth={2.2} />
        <h3>{t(prefix + '.title')}</h3>
        <p>{t(prefix + '.description')}</p>
        <img src={step.image} alt="" width="400" height="174" loading="lazy" />
      </div>
      {number < steps.length && (
        <span className="hiw-arrow" aria-hidden="true">
          <ChevronsRight strokeWidth={3} />
        </span>
      )}
    </li>
  )
}

export default function HowItWorks() {
  const { t, language } = useLocalization()
  const section = useRef(null)
  const [before, after] = t('landing:howItWorks.heading').split('AGRIMAN')

  useEffect(() => {
    if (!window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const element = section.current
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      element.classList.add('hiw-visible')
      observer.disconnect()
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <section id="how-it-works" className="hiw" lang={language} ref={section} aria-labelledby="hiw-heading">
      <img className="hiw-landscape" src={landscape} alt="" loading="lazy" />
      <header>
        <div className="hiw-brand"><BrandMark />AGRIMAN</div>
        <div className="hiw-label"><BrandMark />{systemName[language] || systemName.en}</div>
        <h2 id="hiw-heading">
          {before}{after !== undefined && <span>AGRIMAN</span>}{after}
        </h2>
        <p>{t('landing:howItWorks.subtitle')}</p>
      </header>
      <ol>
        {steps.map((step, index) => <StepCard key={step.key} step={step} number={index + 1} />)}
      </ol>
    </section>
  )
}

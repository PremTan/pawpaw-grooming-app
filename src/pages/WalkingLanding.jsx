// src/pages/WalkingLanding.jsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore'
import {
  ArrowRight,
  Backpack,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Footprints,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Navigation,
  PackageCheck,
  PawPrint,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Sunset,
  X,
  ZoomIn,
} from 'lucide-react'
import { db } from '../firebase'
import {
  DEFAULT_WALKING_PACKS,
  calculatePackPrice,
  fetchWalkingSettings,
  getCachedWalkingSettings,
} from '../utils/walkingSettings'
import {
  DEFAULT_WALKING_LANDING,
  WALKING_PHOTO_CATEGORIES,
  fetchWalkingLanding,
  getCachedWalkingLanding,
} from '../utils/walkingLanding'
import { fetchBusinessInfo } from '../utils/businessInfo'
import { optimizeCloudinary } from '../utils/imageOptimizer'
import petWalkingHero from '../assets/pet-walking-hero.jpg'
import '../styles/BoardingLanding.css'

const ICON_MAP = {
  ShieldCheck,
  Navigation,
  HeartHandshake,
  Sparkles,
  MessageCircle,
  Calendar,
  Footprints,
  Camera,
  Clock,
}

const CATEGORY_LABELS = {
  walks: 'Walk Moments',
  dogs: 'Happy Dogs',
  gps: 'GPS & Reports',
  handlers: 'Walkers',
}

function AnimatedStatValue({ rawValue, trigger }) {
  const [display, setDisplay] = useState(rawValue)

  useEffect(() => {
    if (!trigger) return
    const match = String(rawValue || '').match(/^(\d+(?:\.\d+)?)(.*)$/)
    if (!match) {
      setDisplay(rawValue)
      return
    }
    const target = parseFloat(match[1])
    const suffix = match[2] || ''
    const hasDecimal = match[1].includes('.')
    const duration = 1100
    let start = null
    let rafId = null

    const step = (ts) => {
      if (!start) start = ts
      const progress = Math.min(1, (ts - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      const current = target * eased
      setDisplay(`${hasDecimal ? current.toFixed(1) : Math.round(current)}${suffix}`)
      if (progress < 1) {
        rafId = requestAnimationFrame(step)
      } else {
        setDisplay(rawValue)
      }
    }

    rafId = requestAnimationFrame(step)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [rawValue, trigger])

  return <>{display}</>
}

export default function WalkingLanding() {
  const [settings, setSettings] = useState(() => getCachedWalkingSettings())
  const [landing, setLanding] = useState(() => getCachedWalkingLanding() || DEFAULT_WALKING_LANDING)
  const [realReviews, setRealReviews] = useState([])
  const [liveRating, setLiveRating] = useState('')
  const [contactPhone, setContactPhone] = useState('')

  const [scrollPct, setScrollPct] = useState(0)
  const [heroSlideIdx, setHeroSlideIdx] = useState(0)
  const [statsTriggered, setStatsTriggered] = useState(false)
  const statsRef = useRef(null)

  const [activeCategory, setActiveCategory] = useState('all')
  const [featureTab, setFeatureTab] = useState('gps')
  const [packTab, setPackTab] = useState('included')
  const [activeRoutineIdx, setActiveRoutineIdx] = useState(0)
  const routinePauseUntilRef = useRef(0)

  const [lightboxIndex, setLightboxIndex] = useState(null)
  const [openFaqId, setOpenFaqId] = useState(DEFAULT_WALKING_LANDING.faqs[0]?.id || null)

  // Plan & Pack Savings Calculator state
  const [calcPlan, setCalcPlan] = useState('weekly')
  const [calcDuration, setCalcDuration] = useState(30)
  const [calcFreq, setCalcFreq] = useState('once_daily')

  useEffect(() => {
    fetchWalkingSettings(db, true)
      .then((ws) => {
        setSettings(ws)
        if (ws?.durations?.length > 0) {
          setCalcDuration(Number(ws.durations[0].duration) || 30)
        }
      })
      .catch(() => {})
    fetchWalkingLanding(db, true)
      .then((data) => {
        setLanding(data)
        if (data?.faqs?.length > 0) {
          setOpenFaqId(prev => prev || data.faqs[0].id)
        }
      })
      .catch(() => {})
    fetchBusinessInfo(db)
      .then((biz) => {
        const phone = biz?.whatsappNumber || biz?.contact?.phone || ''
        if (phone) setContactPhone(phone)
      })
      .catch(() => {})
    getDocs(query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(25)))
      .then((snap) => {
        const allActive = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter(r => r.active !== false)

        if (allActive.length > 0) {
          const avg = (allActive.reduce((s, r) => s + (Number(r.rating) || 5), 0) / allActive.length).toFixed(1)
          setLiveRating(avg)
        }

        const list = allActive
          .filter(r => Number(r.rating || 5) >= 4 && String(r.review || r.comment || '').trim())
          .sort((a, b) => {
            const aText = `${a.review || a.comment || ''}`.toLowerCase()
            const bText = `${b.review || b.comment || ''}`.toLowerCase()
            const aMatch = /walk|gps|walker|daily|leash/.test(aText) ? 1 : 0
            const bMatch = /walk|gps|walker|daily|leash/.test(bText) ? 1 : 0
            return bMatch - aMatch
          })
          .slice(0, 8)
          .map(r => ({
            id: r.id,
            author: r.customerName || r.userName || 'Verified Pet Parent',
            petInfo: r.petName ? `${r.petName}${r.source === 'google' ? ' · Google Review' : ''}` : (r.source === 'google' ? 'Google Review' : 'Verified Customer'),
            rating: Math.min(5, Math.max(1, Number(r.rating) || 5)),
            text: String(r.review || r.comment || '').trim(),
          }))
        setRealReviews(list)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement
      const max = doc.scrollHeight - window.innerHeight
      setScrollPct(max > 0 ? Math.min(100, Math.round((window.scrollY / max) * 100)) : 0)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const els = Array.from(document.querySelectorAll('.bl-reveal'))
    if (els.length === 0) return

    if (typeof IntersectionObserver === 'undefined') {
      els.forEach(el => el.classList.add('in-view'))
      setStatsTriggered(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view')
            if (entry.target === statsRef.current) setStatsTriggered(true)
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.06, rootMargin: '0px 0px -15px 0px' }
    )

    els.forEach((el) => observer.observe(el))

    const safetyTimer = setTimeout(() => {
      els.forEach((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.top < window.innerHeight * 1.2) {
          el.classList.add('in-view')
          if (el === statsRef.current) setStatsTriggered(true)
        }
      })
    }, 450)

    return () => {
      clearTimeout(safetyTimer)
      observer.disconnect()
    }
  }, [landing, activeCategory])

  const heroImage = landing.heroImageUrl
    ? optimizeCloudinary(landing.heroImageUrl, 1000)
    : settings?.bannerImageUrl
    ? optimizeCloudinary(settings.bannerImageUrl, 1000)
    : petWalkingHero

  const gpsFeatureImage = landing.gpsFeatureImageUrl
    ? optimizeCloudinary(landing.gpsFeatureImageUrl, 800)
    : heroImage
  const reportFeatureImage = landing.reportFeatureImageUrl
    ? optimizeCloudinary(landing.reportFeatureImageUrl, 800)
    : heroImage
  const packsFeatureImage = landing.packsFeatureImageUrl
    ? optimizeCloudinary(landing.packsFeatureImageUrl, 800)
    : heroImage

  const heroSlides = useMemo(() => {
    const slides = [
      { url: heroImage, label: 'GPS-Tracked Walks · Pune' },
      ...(Array.isArray(landing.photos)
        ? landing.photos.slice(0, 3).map(p => ({
            url: optimizeCloudinary(p.url, 1000),
            label: p.title || CATEGORY_LABELS[p.category] || 'Walk Moments',
          }))
        : []),
    ]
    return slides.filter(s => s.url)
  }, [heroImage, landing.photos])

  useEffect(() => {
    if (heroSlides.length <= 1) return
    const id = setInterval(() => {
      setHeroSlideIdx(i => (i + 1) % heroSlides.length)
    }, 3800)
    return () => clearInterval(id)
  }, [heroSlides.length])

  useEffect(() => {
    const count = landing.routine?.length || 0
    if (count <= 1) return
    const id = setInterval(() => {
      if (Date.now() < routinePauseUntilRef.current) return
      setActiveRoutineIdx(i => (i + 1) % count)
    }, 2800)
    return () => clearInterval(id)
  }, [landing.routine?.length])

  const galleryPhotos = useMemo(() => {
    if (Array.isArray(landing.photos) && landing.photos.length > 0) {
      return landing.photos
    }
    return [
      {
        id: 'default-walk-1',
        url: heroImage,
        category: 'walks',
        title: 'Energetic Morning & Evening Walks',
        caption: 'Tailored exercise & sniff walks around your neighborhood.',
      },
      {
        id: 'default-walk-2',
        url: gpsFeatureImage,
        category: 'gps',
        title: 'Live GPS Tracking & Distance',
        caption: 'Real-time route trail, walk timer & distance updates.',
      },
    ]
  }, [landing.photos, heroImage, gpsFeatureImage])

  const filteredPhotos = useMemo(() => {
    if (activeCategory === 'all') return galleryPhotos
    return galleryPhotos.filter(p => p.category === activeCategory)
  }, [galleryPhotos, activeCategory])

  useEffect(() => {
    if (lightboxIndex === null) return
    const handleKey = (e) => {
      if (e.key === 'Escape') setLightboxIndex(null)
      if (e.key === 'ArrowRight') setLightboxIndex(i => (i + 1) % filteredPhotos.length)
      if (e.key === 'ArrowLeft') setLightboxIndex(i => (i - 1 + filteredPhotos.length) % filteredPhotos.length)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [lightboxIndex, filteredPhotos.length])

  const durations = useMemo(() => {
    return Array.isArray(settings?.durations) && settings.durations.length > 0 ? settings.durations : []
  }, [settings?.durations])

  const packsCfg = settings?.packs || DEFAULT_WALKING_PACKS
  const bookingsOpen = settings?.acceptBookings !== false

  const calcEstimate = useMemo(() => {
    if (!settings || durations.length === 0) return null
    return calculatePackPrice({
      planType: calcPlan,
      duration: calcDuration,
      settings,
      frequency: calcPlan === 'single' ? 'once_daily' : calcFreq,
    })
  }, [settings, durations.length, calcPlan, calcDuration, calcFreq])

  const tickerItems = useMemo(() => {
    const base = landing.heroHighlights?.length
      ? landing.heroHighlights
      : ['Real-Time GPS Map', 'Doorstep Pick-up', 'Morning & Evening Shifts', 'Photo Updates']
    return [...base, ...base, ...base, ...base]
  }, [landing.heroHighlights])

  const displayStats = useMemo(() => {
    const items = []
    const totalWalks = Number(landing.liveWalksCount || 0) + Number(landing.baseWalksCount || 0)
    if (totalWalks > 0) {
      items.push({
        id: 'dyn-walks',
        value: `${totalWalks}`,
        label: landing.walksLabel || 'Happy Walks',
      })
    }
    const rawRating = String(landing.ratingOverride || '').trim() || liveRating
    if (rawRating) {
      const cleanRating = rawRating.replace(/★+$/g, '')
      items.push({
        id: 'dyn-rating',
        value: `${cleanRating}★`,
        label: landing.ratingLabel || 'Parent Rating',
      })
    }
    if (Array.isArray(landing.stats)) {
      landing.stats.forEach((s) => {
        if (s && String(s.value || '').trim()) items.push(s)
      })
    }
    return items
  }, [landing.liveWalksCount, landing.baseWalksCount, landing.walksLabel, landing.ratingOverride, landing.ratingLabel, landing.stats, liveRating])

  const reviewLoop = useMemo(() => {
    const customList = Array.isArray(landing.testimonials) && landing.testimonials.length > 0
      ? landing.testimonials
      : realReviews
    if (!customList || customList.length === 0) return []
    return [...customList, ...customList, ...customList, ...customList]
  }, [landing.testimonials, realReviews])

  const morningSlots = useMemo(() => {
    return (settings?.slots || []).filter(s => /AM/i.test(s))
  }, [settings?.slots])

  const eveningSlots = useMemo(() => {
    return (settings?.slots || []).filter(s => /PM/i.test(s))
  }, [settings?.slots])

  const serviceableAreas = settings?.serviceableAreas || []

  const currentHeroSlide = heroSlides[heroSlideIdx % heroSlides.length] || {
    url: heroImage,
    label: 'GPS-Tracked Walks · Pune',
  }

  const routineCount = landing.routine?.length || 1
  const routineProgressPct = Math.round(((activeRoutineIdx + 1) / routineCount) * 100)

  return (
    <div className="bl-page">
      <div className="bl-scroll-bar" style={{ width: `${scrollPct}%` }} aria-hidden="true" />

      <div className="bl-glow-canvas" aria-hidden="true">
        <div className="bl-orb bl-orb-1" />
        <div className="bl-orb bl-orb-2" />
      </div>

      <div className="bl-wrap">
        {/* 1. OPEN EDITORIAL HERO */}
        <section className="bl-hero-grid" aria-label="Pet Walking Overview">
          <div>
            <div className="bl-live-pill bl-hero-stagger">
              <span className="bl-pulse-dot" />
              <span>{landing.heroBadge}</span>
            </div>

            <h1 className="bl-hero-h1 bl-hero-stagger bl-hero-stagger-2">
              {landing.heroTitle}
            </h1>

            <p className="bl-hero-lead bl-hero-stagger bl-hero-stagger-3">
              {landing.heroSubtitle}
            </p>

            {/* Live Duration Rates Strip (Zero Hardcoding) */}
            {durations.length > 0 && (
              <div className="bl-inline-rates bl-hero-stagger bl-hero-stagger-3" style={{ flexWrap: 'wrap', gap: '8px 14px' }}>
                {durations.map((tier, idx) => (
                  <span key={tier.duration} style={{ display: 'inline-flex', alignItems: 'center', gap: '12px' }}>
                    {idx > 0 && <span className="bl-rate-sep" />}
                    <span className="bl-inline-rate-item">
                      🐾 {tier.duration}m <strong>₹{tier.price}</strong>
                    </span>
                  </span>
                ))}
              </div>
            )}

            <div className="bl-cta-row bl-hero-stagger bl-hero-stagger-4">
              {bookingsOpen ? (
                <Link to="/book-walking" className="bl-btn-gold">
                  <Footprints size={16} />
                  <span>Book a Walk</span>
                  <ArrowRight size={15} />
                </Link>
              ) : (
                <div className="bl-closed-pill">
                  <Clock size={15} />
                  <span>{settings?.buttonLabel || 'Walking Temporarily Paused'}</span>
                </div>
              )}

              <a href="#walk-areas" className="bl-btn-ghost">
                <MapPin size={15} />
                <span>Areas & Shift Slots</span>
              </a>
            </div>
          </div>

          {/* Interactive Auto-Cycling Photo Deck */}
          <div className="bl-collage-stage">
            <div className="bl-collage-main">
              <img
                key={currentHeroSlide.url}
                src={currentHeroSlide.url}
                alt={currentHeroSlide.label}
                className="bl-hero-slide-img"
                onError={(e) => {
                  e.currentTarget.onerror = null
                  e.currentTarget.src = petWalkingHero
                }}
              />

              {heroSlides.length > 1 && (
                <div className="bl-hero-dots" aria-label="Slide selector">
                  {heroSlides.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`bl-hero-dot ${idx === heroSlideIdx % heroSlides.length ? 'active' : ''}`}
                      onClick={() => setHeroSlideIdx(idx)}
                      aria-label={`View ${s.label}`}
                    />
                  ))}
                </div>
              )}

              <div className="bl-collage-chip">
                <Navigation size={14} color="#FDE68A" />
                <span>{currentHeroSlide.label}</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 2. KINETIC INFINITE MARQUEE RIBBON */}
      <div className="bl-marquee-bar" aria-label="Walking Highlights">
        <div className="bl-marquee-track">
          {tickerItems.map((txt, idx) => (
            <div key={idx} className="bl-marquee-item">
              <PawPrint size={13} />
              <span>{txt}</span>
              <span className="bl-marquee-dot" />
            </div>
          ))}
        </div>
      </div>

      <div className="bl-wrap">
        {/* 3. DYNAMIC COUNT-UP STATS STRIP */}
        {displayStats.length > 0 && (
          <div ref={statsRef} className="bl-stats-strip bl-reveal" aria-label="Walking Trust Statistics">
            {displayStats.map((st, idx) => (
              <div key={st.id || idx} className="bl-stat-cell">
                <div className="bl-stat-val">
                  <AnimatedStatValue rawValue={st.value} trigger={statsTriggered} />
                </div>
                <div className="bl-stat-lbl">{st.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* 4. INTERACTIVE WALK PLAN & PACK SAVINGS CALCULATOR */}
        {settings && durations.length > 0 && (
          <section className="bl-calc-strip bl-reveal" aria-label="Walk Plan and Savings Estimator">
            <div className="bl-calc-head">
              <div>
                <div className="bl-eyebrow" style={{ marginBottom: '2px' }}>
                  <Sparkles size={12} /> Plan & Pack Savings
                </div>
                <div className="bl-calc-title">Estimate Walk Cost</div>
              </div>

              {calcPlan !== 'single' && (
                <div className="bl-calc-pet-toggle">
                  <button
                    type="button"
                    className={`bl-calc-pet-btn ${calcFreq === 'once_daily' ? 'active' : ''}`}
                    onClick={() => setCalcFreq('once_daily')}
                  >
                    1x / Day
                  </button>
                  <button
                    type="button"
                    className={`bl-calc-pet-btn ${calcFreq === 'twice_daily' ? 'active' : ''}`}
                    onClick={() => setCalcFreq('twice_daily')}
                  >
                    2x / Day
                  </button>
                </div>
              )}
            </div>

            <div className="wl-plan-controls">
              <div className="wl-chip-group" role="tablist" aria-label="Walk Plan">
                <button
                  type="button"
                  className={`wl-chip-btn ${calcPlan === 'single' ? 'active' : ''}`}
                  onClick={() => setCalcPlan('single')}
                >
                  Single Walk
                </button>
                {packsCfg?.enabled !== false && packsCfg?.weekly?.enabled !== false && (
                  <button
                    type="button"
                    className={`wl-chip-btn ${calcPlan === 'weekly' ? 'active' : ''}`}
                    onClick={() => setCalcPlan('weekly')}
                  >
                    Weekly
                    {packsCfg?.weekly?.discountPercent > 0 && (
                      <span className="wl-chip-badge">-{packsCfg.weekly.discountPercent}%</span>
                    )}
                  </button>
                )}
                {packsCfg?.enabled !== false && packsCfg?.monthly?.enabled !== false && (
                  <button
                    type="button"
                    className={`wl-chip-btn ${calcPlan === 'monthly' ? 'active' : ''}`}
                    onClick={() => setCalcPlan('monthly')}
                  >
                    Monthly
                    {packsCfg?.monthly?.discountPercent > 0 && (
                      <span className="wl-chip-badge">-{packsCfg.monthly.discountPercent}%</span>
                    )}
                  </button>
                )}
              </div>

              <div className="wl-chip-group" role="tablist" aria-label="Walk Duration">
                {durations.map((d) => (
                  <button
                    key={d.duration}
                    type="button"
                    className={`wl-chip-btn ${Number(calcDuration) === Number(d.duration) ? 'active' : ''}`}
                    onClick={() => setCalcDuration(Number(d.duration))}
                  >
                    {d.duration} Min
                  </button>
                ))}
              </div>
            </div>

            <div className="bl-calc-result">
              {calcEstimate && (
                <div className="bl-calc-price-readout">
                  <div className="bl-calc-price-main">
                    ₹{calcEstimate.finalPrice.toLocaleString('en-IN')}
                  </div>
                  <div className="bl-calc-price-sub">
                    {calcEstimate.walkCount} Walk{calcEstimate.walkCount > 1 ? 's' : ''}
                    {calcEstimate.walkCount > 1 ? ` · ₹${calcEstimate.perWalkPrice}/walk` : ''}
                    {calcEstimate.discountAmount > 0 ? ` · Save ₹${calcEstimate.discountAmount}` : ''}
                  </div>
                </div>
              )}

              {bookingsOpen && (
                <Link
                  to={`/book-walking?planType=${encodeURIComponent(calcPlan)}&duration=${encodeURIComponent(calcDuration)}&frequency=${encodeURIComponent(calcPlan === 'single' ? 'once_daily' : calcFreq)}`}
                  className="bl-btn-gold bl-calc-book-btn"
                >
                  <span>Book Plan</span>
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </section>
        )}

        {/* 5. WALK MOMENTS PHOTO MOSAIC */}
        <section className="bl-sec" id="walking-gallery" aria-label="Walk Moments Gallery">
          <div className="bl-sec-head-split bl-reveal">
            <div>
              <div className="bl-eyebrow">
                <Camera size={13} /> Walk Moments Gallery
              </div>
              <h2 className="bl-sec-h2">{landing.galleryHeading}</h2>
              <p className="bl-sec-sub">{landing.gallerySubheading}</p>
            </div>

            <div className="bl-filter-pills">
              {WALKING_PHOTO_CATEGORIES.map((cat) => {
                const count = cat.id === 'all'
                  ? galleryPhotos.length
                  : galleryPhotos.filter(p => p.category === cat.id).length
                if (cat.id !== 'all' && count === 0) return null
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`bl-pill-tab ${activeCategory === cat.id ? 'active' : ''}`}
                  >
                    {cat.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="bl-mosaic-grid">
            {filteredPhotos.map((photo, idx) => {
              const tileClass = idx === 0 && filteredPhotos.length >= 3
                ? 'is-featured'
                : filteredPhotos.length === 2
                ? 'is-wide'
                : ''
              return (
                <article
                  key={photo.id || idx}
                  className={`bl-mosaic-tile ${tileClass} bl-reveal bl-stagger-${(idx % 4) + 1}`}
                  onClick={() => setLightboxIndex(idx)}
                >
                  <img
                    src={optimizeCloudinary(photo.url, 900)}
                    alt={photo.title || 'Paw Paw Dog Walking'}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src = petWalkingHero
                    }}
                  />
                  <span className="bl-mosaic-cat">
                    {CATEGORY_LABELS[photo.category] || 'Walks'}
                  </span>
                  <span className="bl-mosaic-zoom" aria-hidden="true">
                    <ZoomIn size={14} />
                  </span>
                  {(photo.title || photo.caption) && (
                    <div className="bl-mosaic-overlay">
                      {photo.title && <h3 className="bl-mosaic-title">{photo.title}</h3>}
                      {photo.caption && <p className="bl-mosaic-caption">{photo.caption}</p>}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </section>

        {/* 6. INTERACTIVE WALK EXPERIENCE SWITCHER */}
        <section className="bl-sec" aria-label="Walking Experience Highlights">
          <div className="bl-care-stage bl-reveal">
            <div className="bl-care-switch-bar">
              <div>
                <div className="bl-eyebrow">
                  <Navigation size={13} /> Smart Walk Experience
                </div>
                <h2 className="bl-sec-h2" style={{ fontSize: 'clamp(20px, 2.5vw, 27px)' }}>
                  Everything You Get With Every Walk
                </h2>
              </div>

              <div className="bl-care-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={featureTab === 'gps'}
                  onClick={() => setFeatureTab('gps')}
                  className={`bl-care-tab ${featureTab === 'gps' ? 'active' : ''}`}
                >
                  <span>Live GPS</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={featureTab === 'reports'}
                  onClick={() => setFeatureTab('reports')}
                  className={`bl-care-tab ${featureTab === 'reports' ? 'active' : ''}`}
                >
                  <span>Potty & Photos</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={featureTab === 'packs'}
                  onClick={() => setFeatureTab('packs')}
                  className={`bl-care-tab ${featureTab === 'packs' ? 'active' : ''}`}
                >
                  <span>Skip-Day Packs</span>
                </button>
              </div>
            </div>

            {featureTab === 'gps' && (
              <div key="gps" className="bl-care-panel">
                <div className="bl-care-visual">
                  <img
                    src={gpsFeatureImage}
                    alt={landing.gpsFeatureTitle}
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src = petWalkingHero
                    }}
                  />
                  <span className="bl-care-price-tag bl-care-price-tag--compact">Live GPS Route & Timer</span>
                </div>
                <div className="bl-care-copy">
                  <h3>{landing.gpsFeatureTitle}</h3>
                  <p>{landing.gpsFeatureSubtitle}</p>
                  <ul className="bl-care-checklist">
                    {landing.gpsFeaturePoints.map((pt, i) => (
                      <li key={i}>
                        <Check size={16} strokeWidth={2.8} />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {featureTab === 'reports' && (
              <div key="reports" className="bl-care-panel">
                <div className="bl-care-visual">
                  <img
                    src={reportFeatureImage}
                    alt={landing.reportFeatureTitle}
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src = petWalkingHero
                    }}
                  />
                  <span className="bl-care-price-tag bl-care-price-tag--compact">Potty & Photo Reports</span>
                </div>
                <div className="bl-care-copy">
                  <h3>{landing.reportFeatureTitle}</h3>
                  <p>{landing.reportFeatureSubtitle}</p>
                  <ul className="bl-care-checklist">
                    {landing.reportFeaturePoints.map((pt, i) => (
                      <li key={i}>
                        <Check size={16} strokeWidth={2.8} />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {featureTab === 'packs' && (
              <div key="packs" className="bl-care-panel">
                <div className="bl-care-visual">
                  <img
                    src={packsFeatureImage}
                    alt={landing.packsFeatureTitle}
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src = petWalkingHero
                    }}
                  />
                  <span className="bl-care-price-tag bl-care-price-tag--compact">Weekly & Monthly Savings</span>
                </div>
                <div className="bl-care-copy">
                  <h3>{landing.packsFeatureTitle}</h3>
                  <p>{landing.packsFeatureSubtitle}</p>
                  <ul className="bl-care-checklist">
                    {landing.packsFeaturePoints.map((pt, i) => (
                      <li key={i}>
                        <Check size={16} strokeWidth={2.8} />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 7. SAFETY STANDARDS + AUTO-PROGRESSING HOW IT WORKS RAIL */}
        <section className="bl-sec" aria-label="Walking Safety and Routine">
          <div className="bl-dual-info-grid">
            <div className="bl-reveal">
              <div className="bl-eyebrow">
                <ShieldCheck size={13} /> Safety & Care Promise
              </div>
              <h2 className="bl-sec-h2" style={{ marginBottom: '6px' }}>{landing.amenitiesHeading}</h2>
              <p className="bl-sec-sub" style={{ marginBottom: '18px' }}>{landing.amenitiesSubheading}</p>

              <div className="bl-amenities-clean">
                {landing.amenities.map((item, idx) => {
                  const IconComp = ICON_MAP[item.icon] || ShieldCheck
                  return (
                    <div key={item.id || idx} className="bl-amenity-flat">
                      <div className="bl-amenity-flat-icon">
                        <IconComp size={18} />
                      </div>
                      <div>
                        <h3>{item.title}</h3>
                        <p>{item.description}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="bl-reveal bl-stagger-2">
              <div className="bl-eyebrow">
                <Footprints size={13} /> Step-by-Step Routine
              </div>
              <h2 className="bl-sec-h2" style={{ marginBottom: '6px' }}>{landing.routineHeading}</h2>
              <p className="bl-sec-sub" style={{ marginBottom: '18px' }}>{landing.routineSubheading}</p>

              <div className="bl-timeline-rail">
                <div
                  className="bl-timeline-progress"
                  style={{ height: `calc(${routineProgressPct}% - 16px)` }}
                />
                {landing.routine.map((step, idx) => {
                  const isActive = idx === activeRoutineIdx
                  const isPassed = idx < activeRoutineIdx
                  return (
                    <div
                      key={step.id || idx}
                      className={`bl-timeline-node ${isActive ? 'is-active' : ''} ${isPassed ? 'is-passed' : ''}`}
                      onClick={() => {
                        setActiveRoutineIdx(idx)
                        routinePauseUntilRef.current = Date.now() + 8000
                      }}
                    >
                      <span className="bl-timeline-dot" />
                      <span className="bl-timeline-time">{step.time}</span>
                      <h4>{step.title}</h4>
                      <p>{step.description}</p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 8. WHAT'S INCLUDED VS READY FOR WALK */}
        <section className="bl-sec" aria-label="Walk Preparation Checklist">
          <div className="bl-pack-strip bl-reveal">
            <div>
              <div className="bl-eyebrow">
                <PackageCheck size={13} /> Doorstep Checklist
              </div>
              <h2 className="bl-sec-h2" style={{ fontSize: 'clamp(20px, 2.5vw, 27px)', marginBottom: '8px' }}>
                What’s Included & Quick Prep
              </h2>
              <p className="bl-sec-sub" style={{ marginBottom: '16px' }}>
                Everything our handlers bring plus quick doorstep prep for smooth walks.
              </p>

              <div className="bl-care-tabs">
                <button
                  type="button"
                  className={`bl-care-tab ${packTab === 'included' ? 'active' : ''}`}
                  onClick={() => setPackTab('included')}
                >
                  <PackageCheck size={14} />
                  <span>Walk Includes</span>
                </button>
                <button
                  type="button"
                  className={`bl-care-tab ${packTab === 'tips' ? 'active' : ''}`}
                  onClick={() => setPackTab('tips')}
                >
                  <Backpack size={14} />
                  <span>Parent Prep</span>
                </button>
              </div>
            </div>

            <ul key={packTab} className="bl-pack-list">
              {(packTab === 'included' ? landing.includedItems : landing.safetyTips).map((item, i) => (
                <li key={i}>
                  <Check size={16} strokeWidth={2.8} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 9. REAL VERIFIED PARENT REVIEWS MARQUEE */}
        {reviewLoop.length > 0 && (
          <section className="bl-sec" aria-label="Verified Parent Reviews">
            <div style={{ textAlign: 'center', marginBottom: '12px' }} className="bl-reveal">
              <div className="bl-eyebrow" style={{ justifyContent: 'center' }}>
                <Star size={13} /> Verified Parent Reviews
              </div>
              <h2 className="bl-sec-h2">Loved by Dog Parents in Pune</h2>
            </div>

            <div className="bl-reviews-marquee">
              <div className="bl-reviews-track">
                {reviewLoop.map((rev, idx) => (
                  <article key={`${rev.id || idx}-${idx}`} className="bl-review-card">
                    <div className="bl-review-stars">
                      {Array.from({ length: rev.rating || 5 }).map((_, sIdx) => (
                        <Star key={sIdx} size={13} fill="#eab308" color="#eab308" />
                      ))}
                    </div>
                    <p className="bl-review-text">&ldquo;{rev.text}&rdquo;</p>
                    <div className="bl-review-author">{rev.author}</div>
                    {rev.petInfo && <div className="bl-review-pet">{rev.petInfo}</div>}
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 10. SERVICEABLE AREAS & LIVE SHIFT SLOTS */}
        <section className="bl-sec" id="walk-areas" aria-label="Serviceable Areas and Shift Timings">
          <div className="bl-loc-strip bl-reveal">
            <div>
              <div className="bl-loc-beacon">
                <span className="bl-pulse-dot" />
                <span>Doorstep Pick-up Active</span>
              </div>
              <h2 className="bl-sec-h2" style={{ fontSize: 'clamp(21px, 2.5vw, 28px)' }}>
                {landing.areasHeading}
              </h2>

              {landing.areasNote && (
                <p className="bl-sec-sub">{landing.areasNote}</p>
              )}

              {serviceableAreas.length > 0 && (
                <div className="wl-area-tags">
                  {serviceableAreas.map((area) => (
                    <span key={area} className="wl-area-tag">
                      <MapPin size={12} />
                      <span>{area}</span>
                    </span>
                  ))}
                </div>
              )}

              <div className="bl-cta-row">
                {bookingsOpen && (
                  <Link to="/book-walking" className="bl-btn-gold" style={{ padding: '10px 18px', fontSize: '13px' }}>
                    <Footprints size={14} />
                    <span>Schedule Walk Now</span>
                    <ArrowRight size={13} />
                  </Link>
                )}

                {contactPhone && (
                  <a
                    href={`tel:${contactPhone}`}
                    className="bl-btn-ghost"
                    style={{ padding: '9px 15px', fontSize: '12.5px' }}
                  >
                    <Phone size={14} />
                    <span>Call Us</span>
                  </a>
                )}
              </div>
            </div>

            <div className="wl-shifts-box">
              {morningSlots.length > 0 && (
                <div>
                  <div className="wl-shift-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Sun size={14} /> Morning Shift Slots
                  </div>
                  <div className="wl-slot-pills">
                    {morningSlots.map((slot) => (
                      <span key={slot} className="wl-slot-pill">{slot}</span>
                    ))}
                  </div>
                </div>
              )}

              {eveningSlots.length > 0 && (
                <div>
                  <div className="wl-shift-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Sunset size={14} /> Evening Shift Slots
                  </div>
                  <div className="wl-slot-pills">
                    {eveningSlots.map((slot) => (
                      <span key={slot} className="wl-slot-pill">{slot}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 11. CLEAN HAIRLINE FAQS */}
        {landing.faqs.length > 0 && (
          <section className="bl-sec" aria-label="Walking FAQs">
            <div style={{ textAlign: 'center', marginBottom: '18px' }} className="bl-reveal">
              <div className="bl-eyebrow" style={{ justifyContent: 'center' }}>
                <Sparkles size={13} /> Quick Answers
              </div>
              <h2 className="bl-sec-h2">{landing.faqsHeading}</h2>
            </div>

            <div className="bl-faq-clean bl-reveal">
              {landing.faqs.map((faq, idx) => {
                const isOpen = openFaqId === faq.id
                return (
                  <div key={faq.id || idx} className={`bl-faq-row ${isOpen ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="bl-faq-btn"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      aria-expanded={isOpen}
                    >
                      <span>{faq.question}</span>
                      <ChevronDown size={17} />
                    </button>
                    <div className="bl-faq-collapse">
                      <div className="bl-faq-inner">
                        <p>{faq.answer}</p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* 12. SLEEK FINAL CTA */}
        <section className="bl-final-cta bl-reveal" aria-label="Book Dog Walk">
          <div>
            <h2>Ready for Happy Daily Walks?</h2>
            <p>Book a single session or save up to 22% on Weekly & Monthly walking packs.</p>
          </div>
          <div className="bl-cta-row">
            {bookingsOpen ? (
              <Link to="/book-walking" className="bl-btn-gold">
                <Footprints size={16} />
                <span>Book a Walk Now</span>
                <ArrowRight size={15} />
              </Link>
            ) : (
              <div className="bl-closed-pill">
                <Clock size={15} />
                <span>{settings?.buttonLabel || 'Walking Paused'}</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* FULLSCREEN PHOTO LIGHTBOX */}
      {lightboxIndex !== null && filteredPhotos[lightboxIndex] && (
        <div className="bl-lightbox" onClick={() => setLightboxIndex(null)}>
          <div className="bl-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="bl-lightbox-close"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close photo"
            >
              <X size={18} />
            </button>

            {filteredPhotos.length > 1 && (
              <>
                <button
                  type="button"
                  className="bl-lightbox-nav prev"
                  onClick={() => setLightboxIndex((lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length)}
                  aria-label="Previous photo"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  className="bl-lightbox-nav next"
                  onClick={() => setLightboxIndex((lightboxIndex + 1) % filteredPhotos.length)}
                  aria-label="Next photo"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}

            <img
              src={optimizeCloudinary(filteredPhotos[lightboxIndex].url, 1400)}
              alt={filteredPhotos[lightboxIndex].title || 'Walking gallery preview'}
              className="bl-lightbox-img"
            />

            <div className="bl-lightbox-footer">
              <div>
                <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text)' }}>
                  {filteredPhotos[lightboxIndex].title || 'Paw Paw Dog Walking'}
                </div>
                {filteredPhotos[lightboxIndex].caption && (
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '2px' }}>
                    {filteredPhotos[lightboxIndex].caption}
                  </div>
                )}
              </div>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                {lightboxIndex + 1} / {filteredPhotos.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

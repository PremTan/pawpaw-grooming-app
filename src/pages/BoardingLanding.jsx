// src/pages/BoardingLanding.jsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, addDays, startOfToday } from 'date-fns'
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
  Copy,
  ExternalLink,
  HeartHandshake,
  Home as HomeIcon,
  MapPin,
  MessageCircle,
  Navigation,
  PackageCheck,
  PawPrint,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Utensils,
  X,
  ZoomIn,
} from 'lucide-react'
import { db } from '../firebase'
import {
  DEFAULT_HOSTEL_ADDRESS,
  DEFAULT_HOSTEL_MAP_URL,
  calculateBoardingStay,
  fetchBoardingSettings,
  getCachedBoardingSettings,
} from '../utils/boardingSettings'
import {
  BOARDING_PHOTO_CATEGORIES,
  DEFAULT_BOARDING_LANDING,
  fetchBoardingLanding,
  getCachedBoardingLanding,
} from '../utils/boardingLanding'
import { fetchBusinessInfo } from '../utils/businessInfo'
import { optimizeCloudinary } from '../utils/imageOptimizer'
import boardingHeroPets from '../assets/boarding-hero-pets.png'
import boardingDogAvatar from '../assets/boarding-dog-avatar.png'
import boardingCatAvatar from '../assets/boarding-cat-avatar.png'
import '../styles/BoardingLanding.css'

const ICON_MAP = {
  Home: HomeIcon,
  ShieldCheck,
  Utensils,
  MessageCircle,
  Sparkles,
  HeartHandshake,
  Camera,
  PawPrint,
  Clock,
}

const CATEGORY_LABELS = {
  hostel: 'Hostel & Suites',
  dogs: 'Dog Care',
  cats: 'Cat Care',
  care: 'Play & Meals',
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

export default function BoardingLanding() {
  const [settings, setSettings] = useState(() => getCachedBoardingSettings())
  const [landing, setLanding] = useState(() => getCachedBoardingLanding() || DEFAULT_BOARDING_LANDING)
  const [realReviews, setRealReviews] = useState([])
  const [liveRating, setLiveRating] = useState('')
  const [contactPhone, setContactPhone] = useState('')

  const [scrollPct, setScrollPct] = useState(0)
  const [heroSlideIdx, setHeroSlideIdx] = useState(0)
  const [statsTriggered, setStatsTriggered] = useState(false)
  const statsRef = useRef(null)

  const [activeCategory, setActiveCategory] = useState('all')
  const [careTab, setCareTab] = useState('dogs')
  const [packTab, setPackTab] = useState('included')
  const [activeRoutineIdx, setActiveRoutineIdx] = useState(0)
  const routinePauseUntilRef = useRef(0)

  const [lightboxIndex, setLightboxIndex] = useState(null)
  const [openFaqId, setOpenFaqId] = useState(DEFAULT_BOARDING_LANDING.faqs[0]?.id || null)
  const [copiedAddress, setCopiedAddress] = useState(false)

  // Quick Stay Price Calculator state
  const todayStr = useMemo(() => format(startOfToday(), 'yyyy-MM-dd'), [])
  const tomorrowStr = useMemo(() => format(addDays(startOfToday(), 1), 'yyyy-MM-dd'), [])
  const [calcPetType, setCalcPetType] = useState('Dog')
  const [calcInDate, setCalcInDate] = useState(todayStr)
  const [calcOutDate, setCalcOutDate] = useState(tomorrowStr)

  useEffect(() => {
    fetchBoardingSettings(db).then(setSettings).catch(() => {})
    fetchBoardingLanding(db, true).then((data) => {
      setLanding(data)
      if (data?.faqs?.length > 0) {
        setOpenFaqId(prev => prev || data.faqs[0].id)
      }
    }).catch(() => {})
    fetchBusinessInfo(db).then((biz) => {
      const phone = biz?.whatsappNumber || biz?.contact?.phone || ''
      if (phone) setContactPhone(phone)
    }).catch(() => {})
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
            const aMatch = /board|hostel|stay|overnight|daycare/.test(aText) ? 1 : 0
            const bMatch = /board|hostel|stay|overnight|daycare/.test(bText) ? 1 : 0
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

  // Top scroll progress line
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement
      const max = doc.scrollHeight - window.innerHeight
      setScrollPct(max > 0 ? Math.min(100, Math.round((window.scrollY / max) * 100)) : 0)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Scroll reveal + stats count-up trigger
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
            if (entry.target === statsRef.current) {
              setStatsTriggered(true)
            }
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
    : boardingHeroPets

  const dogCareImage = landing.dogCareImageUrl
    ? optimizeCloudinary(landing.dogCareImageUrl, 800)
    : settings?.dogImageUrl
    ? optimizeCloudinary(settings.dogImageUrl, 800)
    : boardingDogAvatar

  const catCareImage = landing.catCareImageUrl
    ? optimizeCloudinary(landing.catCareImageUrl, 800)
    : settings?.catImageUrl
    ? optimizeCloudinary(settings.catImageUrl, 800)
    : boardingCatAvatar

  // Hero auto-cycling deck slides
  const heroSlides = useMemo(() => {
    const slides = [
      { url: heroImage, label: '24/7 Supervised · Narhe' },
      ...(Array.isArray(landing.photos)
        ? landing.photos.slice(0, 3).map(p => ({
            url: optimizeCloudinary(p.url, 1000),
            label: p.title || CATEGORY_LABELS[p.category] || 'Hostel Tour',
          }))
        : [
            { url: dogCareImage, label: 'Dog Boarding Suites' },
            { url: catCareImage, label: 'Quiet Cat Lounge' },
          ]),
    ]
    return slides.filter(s => s.url)
  }, [heroImage, dogCareImage, catCareImage, landing.photos])

  useEffect(() => {
    if (heroSlides.length <= 1) return
    const id = setInterval(() => {
      setHeroSlideIdx(i => (i + 1) % heroSlides.length)
    }, 3800)
    return () => clearInterval(id)
  }, [heroSlides.length])

  // Auto-progressing routine timeline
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
        id: 'default-hostel',
        url: heroImage,
        category: 'hostel',
        title: 'Sanitized Boarding Suites',
        caption: 'Spacious, airy, cage-free comfort zones monitored round the clock.',
      },
      {
        id: 'default-dog',
        url: dogCareImage,
        category: 'dogs',
        title: 'Happy Dog Boarding & Walks',
        caption: 'Daily walks, playful exercise, and loving bedtime supervision.',
      },
      {
        id: 'default-cat',
        url: catCareImage,
        category: 'cats',
        title: 'Peaceful Cat Lounge',
        caption: 'Quiet, separate cat-friendly sanctuary with cozy lounging spots.',
      },
    ]
  }, [landing.photos, heroImage, dogCareImage, catCareImage])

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

  const hostelAddress = (settings?.hostelAddress || DEFAULT_HOSTEL_ADDRESS).trim()
  const hostelMapUrl = (settings?.hostelMapUrl || DEFAULT_HOSTEL_MAP_URL).trim()
  const mapEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(hostelAddress)}&t=&z=15&ie=UTF8&iwloc=&output=embed`

  const dogRate = settings?.dogDailyRate ?? null
  const catRate = settings?.catDailyRate ?? null
  const bookingsOpen = settings?.acceptBookings !== false

  const calcEstimate = useMemo(() => {
    if (!settings) return null
    return calculateBoardingStay(
      calcInDate,
      settings.checkInTimeDefault || '10:00 AM',
      calcOutDate,
      settings.checkOutTimeDefault || '11:00 PM',
      calcPetType,
      settings
    )
  }, [calcInDate, calcOutDate, calcPetType, settings])

  const tickerItems = useMemo(() => {
    const base = landing.heroHighlights?.length
      ? landing.heroHighlights
      : ['24/7 Caretakers', 'Cage-Free Suites', 'Daily WhatsApp Updates', 'Narhe, Pune Hostel']
    return [...base, ...base, ...base, ...base]
  }, [landing.heroHighlights])

  const displayStats = useMemo(() => {
    const items = []
    const totalStays = Number(landing.liveStaysCount || 0) + Number(landing.baseStaysCount || 0)
    if (totalStays > 0) {
      items.push({
        id: 'dyn-stays',
        value: `${totalStays}`,
        label: landing.staysLabel || 'Happy Stays',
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
        if (s && String(s.value || '').trim() && s.id !== 'stat-stays' && s.id !== 'stat-rating') {
          items.push(s)
        }
      })
    }
    return items
  }, [landing.liveStaysCount, landing.baseStaysCount, landing.staysLabel, landing.ratingOverride, landing.ratingLabel, landing.stats, liveRating])

  const reviewLoop = useMemo(() => {
    const customList = Array.isArray(landing.testimonials) && landing.testimonials.length > 0
      ? landing.testimonials
      : realReviews
    if (!customList || customList.length === 0) return []
    return [...customList, ...customList, ...customList, ...customList]
  }, [landing.testimonials, realReviews])

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(hostelAddress)
      setCopiedAddress(true)
      setTimeout(() => setCopiedAddress(false), 2200)
    } catch {}
  }

  const currentHeroSlide = heroSlides[heroSlideIdx % heroSlides.length] || {
    url: heroImage,
    label: '24/7 Supervised · Narhe',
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
        <section className="bl-hero-grid" aria-label="Pet Boarding Hostel Overview">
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

            {/* Single compact pricing bar */}
            {(dogRate != null || catRate != null) && (
              <div className="bl-inline-rates bl-hero-stagger bl-hero-stagger-3">
                {dogRate != null && (
                  <span className="bl-inline-rate-item">
                    🐶 Dogs <strong>₹{dogRate}/day</strong>
                  </span>
                )}
                {dogRate != null && catRate != null && <span className="bl-rate-sep" />}
                {catRate != null && (
                  <span className="bl-inline-rate-item">
                    🐱 Cats <strong>₹{catRate}/day</strong>
                  </span>
                )}
              </div>
            )}

            <div className="bl-cta-row bl-hero-stagger bl-hero-stagger-4">
              {bookingsOpen ? (
                <Link to="/boarding" className="bl-btn-gold">
                  <Calendar size={16} />
                  <span>Book Pet Boarding</span>
                  <ArrowRight size={15} />
                </Link>
              ) : (
                <div className="bl-closed-pill">
                  <Clock size={15} />
                  <span>{settings?.buttonLabel || 'Bookings Temporarily Paused'}</span>
                </div>
              )}

              <a href="#hostel-location" className="bl-btn-ghost">
                <MapPin size={15} />
                <span>Narhe Location & Map</span>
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
                  e.currentTarget.src = boardingHeroPets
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
                <ShieldCheck size={14} color="#FDE68A" />
                <span>{currentHeroSlide.label}</span>
              </div>
            </div>

            <div className="bl-collage-peek bl-peek-dog" style={{ '--r': '-6deg' }}>
              <img
                src={dogCareImage}
                alt="Dog Care"
                onError={(e) => {
                  e.currentTarget.onerror = null
                  e.currentTarget.src = boardingDogAvatar
                }}
              />
            </div>

            <div className="bl-collage-peek bl-peek-cat" style={{ '--r': '6deg' }}>
              <img
                src={catCareImage}
                alt="Cat Care"
                onError={(e) => {
                  e.currentTarget.onerror = null
                  e.currentTarget.src = boardingCatAvatar
                }}
              />
            </div>
          </div>
        </section>
      </div>

      {/* 2. KINETIC INFINITE MARQUEE RIBBON */}
      <div className="bl-marquee-bar" aria-label="Hostel Highlights">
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
        {/* 3. ANIMATED COUNT-UP STATS STRIP */}
        {displayStats.length > 0 && (
          <div ref={statsRef} className="bl-stats-strip bl-reveal" aria-label="Boarding Trust Statistics">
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

        {/* 4. QUICK INTERACTIVE STAY ESTIMATOR */}
        {settings && (
          <section className="bl-calc-strip bl-reveal" aria-label="Quick Boarding Stay Estimator">
            <div className="bl-calc-head">
              <div>
                <div className="bl-eyebrow" style={{ marginBottom: '2px' }}>
                  <Sparkles size={12} /> Instant Estimate
                </div>
                <div className="bl-calc-title">Check Stay Cost</div>
              </div>

              <div className="bl-calc-pet-toggle">
                <button
                  type="button"
                  className={`bl-calc-pet-btn ${calcPetType === 'Dog' ? 'active' : ''}`}
                  onClick={() => setCalcPetType('Dog')}
                >
                  🐶 Dog
                </button>
                <button
                  type="button"
                  className={`bl-calc-pet-btn ${calcPetType === 'Cat' ? 'active' : ''}`}
                  onClick={() => setCalcPetType('Cat')}
                >
                  🐱 Cat
                </button>
              </div>
            </div>

            <div className="bl-calc-dates">
              <label className="bl-calc-date-field">
                <span>In</span>
                <input
                  type="date"
                  value={calcInDate}
                  min={todayStr}
                  onChange={(e) => {
                    const next = e.target.value
                    setCalcInDate(next)
                    if (next > calcOutDate) setCalcOutDate(next)
                  }}
                />
              </label>

              <label className="bl-calc-date-field">
                <span>Out</span>
                <input
                  type="date"
                  value={calcOutDate}
                  min={calcInDate || todayStr}
                  onChange={(e) => setCalcOutDate(e.target.value)}
                />
              </label>
            </div>

            <div className="bl-calc-result">
              {calcEstimate?.valid ? (
                <div className="bl-calc-price-readout">
                  <div className="bl-calc-price-main">₹{calcEstimate.estimatedTotal.toLocaleString('en-IN')}</div>
                  <div className="bl-calc-price-sub">
                    {calcEstimate.days} Day(s) · {calcEstimate.nights} Night(s)
                  </div>
                </div>
              ) : (
                <div className="bl-calc-price-sub" style={{ color: '#b91c1c' }}>
                  {calcEstimate?.error || 'Pick valid dates'}
                </div>
              )}

              {bookingsOpen && (
                <Link
                  to={`/boarding?petType=${encodeURIComponent(calcPetType)}&checkInDate=${encodeURIComponent(calcInDate)}&checkOutDate=${encodeURIComponent(calcOutDate)}`}
                  className="bl-btn-gold bl-calc-book-btn"
                >
                  <span>Book Dates</span>
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </section>
        )}

        {/* 5. BENTO PHOTO MOSAIC */}
        <section className="bl-sec" id="hostel-gallery" aria-label="Hostel Photos and Care Gallery">
          <div className="bl-sec-head-split bl-reveal">
            <div>
              <div className="bl-eyebrow">
                <Camera size={13} /> Hostel & Care Gallery
              </div>
              <h2 className="bl-sec-h2">{landing.galleryHeading}</h2>
              <p className="bl-sec-sub">{landing.gallerySubheading}</p>
            </div>

            <div className="bl-filter-pills">
              {BOARDING_PHOTO_CATEGORIES.map((cat) => {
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
                    alt={photo.title || 'Paw Paw Pet Boarding Photo'}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src = boardingHeroPets
                    }}
                  />
                  <span className="bl-mosaic-cat">
                    {CATEGORY_LABELS[photo.category] || 'Hostel'}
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

        {/* 6. INTERACTIVE DOG VS CAT CARE STAGE */}
        <section className="bl-sec" aria-label="Dog and Cat Care Zones">
          <div className="bl-care-stage bl-reveal">
            <div className="bl-care-switch-bar">
              <div>
                <div className="bl-eyebrow">
                  <PawPrint size={13} /> Dedicated Care Zones
                </div>
                <h2 className="bl-sec-h2" style={{ fontSize: 'clamp(20px, 2.5vw, 27px)' }}>
                  Tailored Spaces for Dogs & Cats
                </h2>
              </div>

              <div className="bl-care-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={careTab === 'dogs'}
                  onClick={() => setCareTab('dogs')}
                  className={`bl-care-tab ${careTab === 'dogs' ? 'active' : ''}`}
                >
                  <span>🐶 Dog Care{dogRate != null ? ` · ₹${dogRate}/d` : ''}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={careTab === 'cats'}
                  onClick={() => setCareTab('cats')}
                  className={`bl-care-tab ${careTab === 'cats' ? 'active' : ''}`}
                >
                  <span>🐱 Cat Care{catRate != null ? ` · ₹${catRate}/d` : ''}</span>
                </button>
              </div>
            </div>

            {careTab === 'dogs' ? (
              <div key="dogs" className="bl-care-panel">
                <div className="bl-care-visual">
                  <img
                    src={dogCareImage}
                    alt={landing.dogCareTitle}
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src = boardingDogAvatar
                    }}
                  />
                  {dogRate != null && <span className="bl-care-price-tag">🐶 Dog Stay · ₹{dogRate} / day</span>}
                </div>
                <div className="bl-care-copy">
                  <h3>{landing.dogCareTitle}</h3>
                  <p>{landing.dogCareSubtitle}</p>
                  <ul className="bl-care-checklist">
                    {landing.dogCarePoints.map((pt, i) => (
                      <li key={i}>
                        <Check size={16} strokeWidth={2.8} />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div key="cats" className="bl-care-panel">
                <div className="bl-care-visual">
                  <img
                    src={catCareImage}
                    alt={landing.catCareTitle}
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src = boardingCatAvatar
                    }}
                  />
                  {catRate != null && <span className="bl-care-price-tag">🐱 Cat Stay · ₹{catRate} / day</span>}
                </div>
                <div className="bl-care-copy">
                  <h3>{landing.catCareTitle}</h3>
                  <p>{landing.catCareSubtitle}</p>
                  <ul className="bl-care-checklist">
                    {landing.catCarePoints.map((pt, i) => (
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

        {/* 7. AMENITIES + AUTO-PROGRESSING DAILY TIMELINE */}
        <section className="bl-sec" aria-label="Hostel Care Standards and Daily Schedule">
          <div className="bl-dual-info-grid">
            <div className="bl-reveal">
              <div className="bl-eyebrow">
                <ShieldCheck size={13} /> Why Parents Trust Us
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

            {/* Auto-progressing timeline */}
            <div className="bl-reveal bl-stagger-2">
              <div className="bl-eyebrow">
                <Clock size={13} /> Daily Care Rhythm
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

        {/* 8. WHAT WE PROVIDE VS PLEASE BRING SWITCHER */}
        <section className="bl-sec" aria-label="Boarding Packing Checklist">
          <div className="bl-pack-strip bl-reveal">
            <div>
              <div className="bl-eyebrow">
                <PackageCheck size={13} /> Stay Preparation
              </div>
              <h2 className="bl-sec-h2" style={{ fontSize: 'clamp(20px, 2.5vw, 27px)', marginBottom: '8px' }}>
                What’s Included & What to Pack
              </h2>
              <p className="bl-sec-sub" style={{ marginBottom: '16px' }}>
                Switch tabs to see everything ready at our hostel vs. quick essentials to bring during drop-off.
              </p>

              <div className="bl-care-tabs">
                <button
                  type="button"
                  className={`bl-care-tab ${packTab === 'included' ? 'active' : ''}`}
                  onClick={() => setPackTab('included')}
                >
                  <PackageCheck size={14} />
                  <span>We Provide</span>
                </button>
                <button
                  type="button"
                  className={`bl-care-tab ${packTab === 'bring' ? 'active' : ''}`}
                  onClick={() => setPackTab('bring')}
                >
                  <Backpack size={14} />
                  <span>Please Bring</span>
                </button>
              </div>
            </div>

            <ul key={packTab} className="bl-pack-list">
              {(packTab === 'included' ? landing.includedItems : landing.bringItems).map((item, i) => (
                <li key={i}>
                  <Check size={16} strokeWidth={2.8} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 9. AUTO-SCROLLING PARENT TESTIMONIALS */}
        {reviewLoop.length > 0 && (
          <section className="bl-sec" aria-label="Pet Parent Testimonials">
            <div style={{ textAlign: 'center', marginBottom: '12px' }} className="bl-reveal">
              <div className="bl-eyebrow" style={{ justifyContent: 'center' }}>
                <Star size={13} /> Verified Parent Reviews
              </div>
              <h2 className="bl-sec-h2">Loved by Pet Parents in Pune</h2>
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

        {/* 10. COMPACT LOCATION + PULSING BEACON + EMBEDDED MAP */}
        <section className="bl-sec" id="hostel-location" aria-label="Narhe Boarding Hostel Location">
          <div className="bl-loc-strip bl-reveal">
            <div>
              <div className="bl-loc-beacon">
                <span className="bl-pulse-dot" />
                <span>Narhe Boarding Hostel · Live Pin</span>
              </div>
              <h2 className="bl-sec-h2" style={{ fontSize: 'clamp(21px, 2.5vw, 28px)' }}>
                {landing.locationHeading}
              </h2>

              <div className="bl-loc-address">
                <MapPin size={18} />
                <span>{hostelAddress}</span>
              </div>

              {landing.locationNote && (
                <p className="bl-sec-sub" style={{ marginTop: 0 }}>{landing.locationNote}</p>
              )}

              <div className="bl-loc-hours">
                <span>Check-in: {settings?.checkInTimeDefault || '10:00 AM'}</span>
                <span>•</span>
                <span>Check-out: {settings?.checkOutTimeDefault || '11:00 PM'}</span>
              </div>

              <div className="bl-cta-row">
                <a
                  href={hostelMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bl-btn-gold"
                  style={{ padding: '10px 18px', fontSize: '13px' }}
                >
                  <Navigation size={14} />
                  <span>Directions on Maps</span>
                  <ExternalLink size={13} />
                </a>

                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="bl-btn-ghost"
                  style={{ padding: '9px 15px', fontSize: '12.5px' }}
                >
                  {copiedAddress ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                  <span>{copiedAddress ? 'Copied!' : 'Copy Address'}</span>
                </button>

                {contactPhone && (
                  <a
                    href={`tel:${contactPhone}`}
                    className="bl-btn-ghost"
                    style={{ padding: '9px 15px', fontSize: '12.5px' }}
                  >
                    <Phone size={14} />
                    <span>Call</span>
                  </a>
                )}
              </div>
            </div>

            <div className="bl-loc-map">
              <iframe
                title="Paw Paw Pet Boarding Hostel Narhe Pune Map"
                src={mapEmbedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
          </div>
        </section>

        {/* 11. CLEAN HAIRLINE FAQS */}
        {landing.faqs.length > 0 && (
          <section className="bl-sec" aria-label="Boarding FAQs">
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

        {/* 12. SLEEK FINAL CONVERSION STRIP */}
        <section className="bl-final-cta bl-reveal" aria-label="Reserve Pet Boarding Stay">
          <div>
            <h2>Ready to Book Your Pet’s Stay?</h2>
            <p>Zero advance fee online — pay at check-in or pick-up at our Narhe hostel.</p>
          </div>
          <div className="bl-cta-row">
            {bookingsOpen ? (
              <Link to="/boarding" className="bl-btn-gold">
                <Calendar size={16} />
                <span>Reserve Stay Now</span>
                <ArrowRight size={15} />
              </Link>
            ) : (
              <div className="bl-closed-pill">
                <Clock size={15} />
                <span>{settings?.buttonLabel || 'Bookings Paused'}</span>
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
              alt={filteredPhotos[lightboxIndex].title || 'Boarding hostel preview'}
              className="bl-lightbox-img"
            />

            <div className="bl-lightbox-footer">
              <div>
                <div style={{ fontWeight: 700, fontSize: '14.5px', color: 'var(--text)' }}>
                  {filteredPhotos[lightboxIndex].title || 'Paw Paw Pet Hostel'}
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

// src/utils/walkingLanding.js
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'

export const WALKING_PHOTO_CATEGORIES = [
  { id: 'all', label: 'All Photos' },
  { id: 'walks', label: 'Walk Moments' },
  { id: 'dogs', label: 'Happy Dogs' },
  { id: 'gps', label: 'GPS & Reports' },
  { id: 'handlers', label: 'Walkers' },
]

export const DEFAULT_WALKING_LANDING = {
  heroBadge: 'DHAYARI & NEARBY PUNE · GPS-TRACKED WALKS',
  heroTitle: 'Daily Dog Walks, Happy Tails Every Day',
  heroSubtitle:
    'Reliable morning & evening doorstep dog walking around Dhayari, Narhe & Sinhagad Road with live GPS route tracking and verified handlers.',
  heroImageUrl: '',
  heroPhotos: [],
  heroHighlights: [
    'Real-Time GPS Route Map',
    'Doorstep Pick-up & Drop-off',
    'Morning & Evening Shifts',
    'Pee/Poop & Photo Updates',
  ],

  liveWalksCount: 0,
  baseWalksCount: 0,
  walksLabel: 'Happy Walks',
  ratingOverride: '',
  ratingLabel: 'Parent Rating',

  stats: [
    { id: 'stat-gps', value: '100%', label: 'GPS Tracked' },
    { id: 'stat-shifts', value: '2', label: 'Daily Shifts' },
  ],

  galleryHeading: 'Walk Moments & Happy Paws',
  gallerySubheading:
    'Daily outdoor sniff walks, fresh-air adventures, and trained handlers in action.',
  photos: [],

  gpsFeatureTitle: 'Live GPS Map, Distance & Timer',
  gpsFeatureSubtitle:
    'Track your dog’s walk live from pick-up to drop-off inside My Bookings — distance covered, route trail, pace, and duration.',
  gpsFeatureImageUrl: '',
  gpsFeaturePoints: [
    'Live map trail updated throughout the walk session',
    'Exact walk timer, distance in km, pace & calories burned',
    'Arrival & completion notifications for complete peace of mind',
    'Verified GPS pin doorstep pick-up around Dhayari & Narhe',
  ],

  reportFeatureTitle: 'Pee/Poop Logs & Walk Photo Reports',
  reportFeatureSubtitle:
    'Every walk ends with clear potty activity updates, hydration notes, and happy outdoor photos.',
  reportFeatureImageUrl: '',
  reportFeaturePoints: [
    'Pee & poop count logged after every walk session',
    'Fresh water hydration break & clean paw wipe at drop-off',
    'Real outdoor walk photos shared directly on WhatsApp',
    'Personalized notes on mood, energy, and leash behavior',
  ],

  packsFeatureTitle: 'Flexible Weekly & Monthly Value Packs',
  packsFeatureSubtitle:
    'Save up to 22% with recurring walk packs — choose once or twice daily with easy out-of-town skip protection.',
  packsFeatureImageUrl: '',
  packsFeaturePoints: [
    'Single Walk, 7-Walk Weekly Pack, or 26-Walk Monthly Pack',
    'Choose Once Daily or Twice Daily (Morning + Evening)',
    '1-tap Skip Day automatically extends your pack end date',
    'Earn & redeem SuperCoins on completed walking bookings',
  ],

  amenitiesHeading: 'Why Dog Parents Trust Paw Paw Walkers',
  amenitiesSubheading:
    'Safety-first leash handling, predictable timings, and complete transparency on every step.',
  amenities: [
    {
      id: 'verified-handlers',
      icon: 'ShieldCheck',
      title: 'Verified Dog Handlers',
      description: 'Trained, gentle walkers experienced with puppies, senior dogs, and energetic breeds.',
    },
    {
      id: 'gps-route',
      icon: 'Navigation',
      title: 'Live GPS Route Map',
      description: 'Watch your dog’s real-time walking route, speed, and duration anytime.',
    },
    {
      id: 'leashed-safe',
      icon: 'HeartHandshake',
      title: '100% Leashed Safety',
      description: 'Secure harness/collar checks before stepping out; zero off-leash risks.',
    },
    {
      id: 'water-paw',
      icon: 'Sparkles',
      title: 'Hydration & Paw Wipe',
      description: 'Fresh water breaks during walks and clean paw wipe before entering home.',
    },
    {
      id: 'whatsapp-update',
      icon: 'MessageCircle',
      title: 'WhatsApp Walk Summary',
      description: 'Instant walk photos, potty logs, and drop-off confirmation after completion.',
    },
    {
      id: 'skip-flex',
      icon: 'Calendar',
      title: 'Out-of-Town Skip Days',
      description: 'Travelling? Skip any pack day with 2+ hrs notice and your pack auto-extends.',
    },
  ],

  routineHeading: 'How Every Walk Works',
  routineSubheading: 'A structured 5-step doorstep routine from pick-up to happy return.',
  routine: [
    {
      id: 'step-pickup',
      time: 'Step 01',
      title: 'Doorstep Pick-up & Greeting',
      description: 'Your verified walker arrives on time in your slot and greets your dog calmly.',
    },
    {
      id: 'step-harness',
      time: 'Step 02',
      title: 'Leash & Harness Check',
      description: 'Double-check collar/harness fit and carry fresh drinking water & waste bags.',
    },
    {
      id: 'step-gps',
      time: 'Step 03',
      title: 'GPS-Tracked Walk & Sniff Time',
      description: 'Energetic pace matched to your dog’s age & stamina with live route tracking.',
    },
    {
      id: 'step-wipe',
      time: 'Step 04',
      title: 'Water Break & Paw Wipe',
      description: 'Cool hydration pause followed by thorough paw wipe-down before drop-off.',
    },
    {
      id: 'step-report',
      time: 'Step 05',
      title: 'Route, Potty & Photo Report',
      description: 'Receive distance stats, pee/poop log, and happy walk photos on completion.',
    },
  ],

  areasHeading: 'Serviceable Areas & Daily Walk Shifts',
  areasNote:
    'Doorstep pick-up & drop-off across Dhayari, Narhe, and nearby Sinhagad Road neighborhoods. Custom slot requests also available.',

  includedItems: [
    'Doorstep pick-up & safe drop-off by verified handler',
    'Real-time GPS route map, distance & duration tracking',
    'Fresh water break & clean paw wipe after every walk',
    'Pee / poop log + outdoor walk photos on WhatsApp',
    '1-tap skip day & automatic end-date extension on packs',
  ],

  safetyTips: [
    'Keep a sturdy collar/harness & leash ready near the door',
    'Share any triggers (dogs, bikes, loud noises) in booking notes',
    'Keep emergency contact & doorstep entry instructions updated',
    'Notify at least 2 hours early if skipping a scheduled pack day',
  ],

  testimonials: [],

  faqsHeading: 'Frequently Asked Questions',
  faqs: [
    {
      id: 'wfaq-gps',
      question: 'Can I track my dog’s walk live?',
      answer:
        'Yes! Once your walker starts the session, you can open Live Walk Tracking right from My Bookings to view the live GPS map, distance covered, and elapsed timer.',
    },
    {
      id: 'wfaq-skip',
      question: 'What happens if we travel or skip a day in Weekly/Monthly packs?',
      answer:
        'Simply skip the day in advance (2+ hours notice) and your remaining walk count stays safe — your pack end date automatically extends.',
    },
    {
      id: 'wfaq-group',
      question: 'Are walks solo or small group?',
      answer:
        'Walks are solo or carefully matched tiny groups (strict slot capacity limits) handled by verified Paw Paw walkers so every dog gets full attention.',
    },
    {
      id: 'wfaq-custom',
      question: 'What if I need a custom walk timing?',
      answer:
        'Along with our standard morning (6:30 AM – 9:30 AM) and evening (5:00 PM – 8:00 PM) slots, you can request a custom preferred timing directly in the booking flow.',
    },
  ],
}

const CACHE_KEY = 'pawpaw_cached_walking_landing'
let memCache = null
let memCacheTime = 0
const CACHE_TTL_MS = 60 * 1000

const normalizeStringList = (arr, fallback) => {
  if (!Array.isArray(arr)) return [...fallback]
  const cleaned = arr.map(item => String(item || '').trim()).filter(Boolean)
  return cleaned.length > 0 ? cleaned : [...fallback]
}

export function normalizeWalkingLanding(raw = {}) {
  const heroPhotos = Array.isArray(raw.heroPhotos)
    ? raw.heroPhotos
        .filter(p => p && String(p.url || '').trim())
        .map((p, idx) => ({
          id: String(p.id || `whero-${idx + 1}`),
          url: String(p.url).trim(),
          label: String(p.label || '').trim(),
        }))
    : []

  const photos = Array.isArray(raw.photos)
    ? raw.photos
        .filter(p => p && String(p.url || '').trim())
        .map((p, idx) => ({
          id: String(p.id || `wphoto-${idx + 1}`),
          url: String(p.url).trim(),
          category: ['walks', 'dogs', 'gps', 'handlers'].includes(p.category) ? p.category : 'walks',
          title: String(p.title || '').trim(),
          caption: String(p.caption || '').trim(),
        }))
    : []

  const amenities = Array.isArray(raw.amenities) && raw.amenities.length > 0
    ? raw.amenities
        .filter(a => a && String(a.title || '').trim())
        .map((a, idx) => ({
          id: String(a.id || `wamenity-${idx + 1}`),
          icon: String(a.icon || 'ShieldCheck').trim(),
          title: String(a.title || '').trim(),
          description: String(a.description || '').trim(),
        }))
    : DEFAULT_WALKING_LANDING.amenities.map(a => ({ ...a }))

  const routine = Array.isArray(raw.routine) && raw.routine.length > 0
    ? raw.routine
        .filter(r => r && String(r.title || '').trim())
        .map((r, idx) => ({
          id: String(r.id || `wroutine-${idx + 1}`),
          time: String(r.time || '').trim(),
          title: String(r.title || '').trim(),
          description: String(r.description || '').trim(),
        }))
    : DEFAULT_WALKING_LANDING.routine.map(r => ({ ...r }))

  const faqs = Array.isArray(raw.faqs) && raw.faqs.length > 0
    ? raw.faqs
        .filter(f => f && String(f.question || '').trim())
        .map((f, idx) => ({
          id: String(f.id || `wfaq-${idx + 1}`),
          question: String(f.question || '').trim(),
          answer: String(f.answer || '').trim(),
        }))
    : DEFAULT_WALKING_LANDING.faqs.map(f => ({ ...f }))

  return {
    heroBadge: String(raw.heroBadge || DEFAULT_WALKING_LANDING.heroBadge).trim(),
    heroTitle: String(raw.heroTitle || DEFAULT_WALKING_LANDING.heroTitle).trim(),
    heroSubtitle: String(raw.heroSubtitle || DEFAULT_WALKING_LANDING.heroSubtitle).trim(),
    heroImageUrl: String(raw.heroImageUrl || '').trim(),
    heroPhotos,
    heroHighlights: normalizeStringList(raw.heroHighlights, DEFAULT_WALKING_LANDING.heroHighlights),

    liveWalksCount: Math.max(0, Number(raw.liveWalksCount || 0) || 0),
    baseWalksCount: Math.max(0, Number(raw.baseWalksCount || 0) || 0),
    walksLabel: String(raw.walksLabel || DEFAULT_WALKING_LANDING.walksLabel).trim(),
    ratingOverride: String(raw.ratingOverride || '').trim(),
    ratingLabel: String(raw.ratingLabel || DEFAULT_WALKING_LANDING.ratingLabel).trim(),

    stats: Array.isArray(raw.stats) && raw.stats.length > 0
      ? raw.stats
          .filter(s => s && String(s.value || '').trim())
          .map((s, idx) => ({
            id: String(s.id || `wstat-${idx + 1}`),
            value: String(s.value || '').trim(),
            label: String(s.label || '').trim(),
          }))
      : DEFAULT_WALKING_LANDING.stats.map(s => ({ ...s })),

    galleryHeading: String(raw.galleryHeading || DEFAULT_WALKING_LANDING.galleryHeading).trim(),
    gallerySubheading: String(raw.gallerySubheading || DEFAULT_WALKING_LANDING.gallerySubheading).trim(),
    photos,

    gpsFeatureTitle: String(raw.gpsFeatureTitle || DEFAULT_WALKING_LANDING.gpsFeatureTitle).trim(),
    gpsFeatureSubtitle: String(raw.gpsFeatureSubtitle || DEFAULT_WALKING_LANDING.gpsFeatureSubtitle).trim(),
    gpsFeatureImageUrl: String(raw.gpsFeatureImageUrl || '').trim(),
    gpsFeaturePoints: normalizeStringList(raw.gpsFeaturePoints, DEFAULT_WALKING_LANDING.gpsFeaturePoints),

    reportFeatureTitle: String(raw.reportFeatureTitle || DEFAULT_WALKING_LANDING.reportFeatureTitle).trim(),
    reportFeatureSubtitle: String(raw.reportFeatureSubtitle || DEFAULT_WALKING_LANDING.reportFeatureSubtitle).trim(),
    reportFeatureImageUrl: String(raw.reportFeatureImageUrl || '').trim(),
    reportFeaturePoints: normalizeStringList(raw.reportFeaturePoints, DEFAULT_WALKING_LANDING.reportFeaturePoints),

    packsFeatureTitle: String(raw.packsFeatureTitle || DEFAULT_WALKING_LANDING.packsFeatureTitle).trim(),
    packsFeatureSubtitle: String(raw.packsFeatureSubtitle || DEFAULT_WALKING_LANDING.packsFeatureSubtitle).trim(),
    packsFeatureImageUrl: String(raw.packsFeatureImageUrl || '').trim(),
    packsFeaturePoints: normalizeStringList(raw.packsFeaturePoints, DEFAULT_WALKING_LANDING.packsFeaturePoints),

    amenitiesHeading: String(raw.amenitiesHeading || DEFAULT_WALKING_LANDING.amenitiesHeading).trim(),
    amenitiesSubheading: String(raw.amenitiesSubheading || DEFAULT_WALKING_LANDING.amenitiesSubheading).trim(),
    amenities,

    routineHeading: String(raw.routineHeading || DEFAULT_WALKING_LANDING.routineHeading).trim(),
    routineSubheading: String(raw.routineSubheading || DEFAULT_WALKING_LANDING.routineSubheading).trim(),
    routine,

    areasHeading: String(raw.areasHeading || DEFAULT_WALKING_LANDING.areasHeading).trim(),
    areasNote: String(raw.areasNote || DEFAULT_WALKING_LANDING.areasNote).trim(),

    includedItems: normalizeStringList(raw.includedItems, DEFAULT_WALKING_LANDING.includedItems),
    safetyTips: normalizeStringList(raw.safetyTips, DEFAULT_WALKING_LANDING.safetyTips),

    testimonials: Array.isArray(raw.testimonials)
      ? raw.testimonials
          .filter(t => t && String(t.text || '').trim())
          .map((t, idx) => ({
            id: String(t.id || `wtest-${idx + 1}`),
            author: String(t.author || 'Pet Parent').trim(),
            petInfo: String(t.petInfo || '').trim(),
            rating: Math.min(5, Math.max(1, Number(t.rating) || 5)),
            text: String(t.text || '').trim(),
          }))
      : [],

    faqsHeading: String(raw.faqsHeading || DEFAULT_WALKING_LANDING.faqsHeading).trim(),
    faqs,
  }
}

export function getCachedWalkingLanding() {
  if (memCache) return memCache
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(CACHE_KEY)
      if (saved) {
        memCache = normalizeWalkingLanding(JSON.parse(saved))
        return memCache
      }
    } catch {}
  }
  return null
}

export async function fetchWalkingLanding(db, forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh && memCache && now - memCacheTime < CACHE_TTL_MS) {
    return memCache
  }

  try {
    const snap = await getDoc(doc(db, 'settings', 'walkingLandingPage'))
    const normalized = normalizeWalkingLanding(snap.exists() ? snap.data() || {} : {})
    memCache = normalized
    memCacheTime = now
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(normalized))
      } catch {}
    }
    return normalized
  } catch {
    return getCachedWalkingLanding() || normalizeWalkingLanding({})
  }
}

export async function syncWalkingLiveStats(db, bookings = []) {
  const liveWalksCount = Array.isArray(bookings)
    ? bookings.filter(b => b && b.status !== 'cancelled').length
    : 0
  await setDoc(
    doc(db, 'settings', 'walkingLandingPage'),
    {
      liveWalksCount,
      statsUpdatedAt: serverTimestamp(),
    },
    { merge: true }
  )
  if (memCache) {
    memCache = { ...memCache, liveWalksCount }
  }
  return liveWalksCount
}

export async function saveWalkingLanding(db, data) {
  const normalized = normalizeWalkingLanding(data)
  await setDoc(
    doc(db, 'settings', 'walkingLandingPage'),
    {
      ...normalized,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  )
  memCache = normalized
  memCacheTime = Date.now()
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(normalized))
    } catch {}
  }
  return normalized
}

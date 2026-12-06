// src/utils/boardingLanding.js
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'

export const BOARDING_PHOTO_CATEGORIES = [
  { id: 'all', label: 'All Photos' },
  { id: 'hostel', label: 'Hostel & Suites' },
  { id: 'dogs', label: 'Dog Care' },
  { id: 'cats', label: 'Cat Care' },
  { id: 'care', label: 'Play & Meals' },
]

export const DEFAULT_BOARDING_LANDING = {
  heroBadge: 'NARHE, PUNE · CAGE-FREE PET HOSTEL',
  heroTitle: "Your Pet's Cozy Home Away From Home",
  heroSubtitle:
    '24/7 attended, sanitized, cage-free boarding suites for dogs and cats in Narhe, Pune with dedicated play zones & personalized care.',
  heroImageUrl: '',
  heroPhotos: [],
  heroDogPeekUrl: '',
  heroCatPeekUrl: '',
  heroHighlights: [
    '24/7 Loving Caretakers',
    'Sanitized & Cage-Free Suites',
    'Daily WhatsApp Photo & Video Updates',
    'Separate Quiet Zone for Cats',
  ],
  galleryHeading: 'Inside Our Pet Hostel & Care Moments',
  gallerySubheading:
    'Real spaces, cozy beds, happy tails, and gentle care routines at our Narhe boarding facility.',
  photos: [],

  dogCareTitle: 'Happy Dog Boarding & Playtime',
  dogCareSubtitle:
    'Spacious indoor suites and supervised outdoor play sessions tailored to your dog’s energy, size, and routine.',
  dogCareImageUrl: '',
  dogCarePoints: [
    'Cage-free comfortable resting areas with clean bedding',
    'Morning & evening walks plus supervised social or solo play',
    'Regular home-cooked or packaged food matched to their schedule',
    '24/7 attendant supervision and soothing bedtime check-ins',
  ],

  catCareTitle: 'Calm, Quiet Cat Boarding Lounge',
  catCareSubtitle:
    'A peaceful, dog-free cosy space designed specifically so cats feel safe, relaxed, and curled up at home.',
  catCareImageUrl: '',
  catCarePoints: [
    'Separate sound-buffered cat zone away from barking dogs',
    'Cozy perches, hiding nooks, scratching posts & interactive toys',
    'Spotless litter trays refreshed multiple times daily',
    'Gentle, unhurried cuddles and meal-time monitoring',
  ],

  amenitiesHeading: 'Why Pet Parents Trust Paw Paw Hostel',
  amenitiesSubheading:
    'Every detail of our boarding space is built around hygiene, safety, and emotional comfort.',
  amenities: [
    {
      id: 'cage-free',
      icon: 'Home',
      title: '100% Cage-Free Comfort',
      description: 'Open, cozy resting suites and play zones so pets never feel confined or stressed.',
    },
    {
      id: 'cctv-care',
      icon: 'ShieldCheck',
      title: '24/7 Supervision & Safety',
      description: 'Round-the-clock caretakers, secure double-gated entry, and monitored indoor areas.',
    },
    {
      id: 'nutrition',
      icon: 'Utensils',
      title: 'Personalized Meals',
      description: 'Fresh regular food included or custom home/prescription diets served right on time.',
    },
    {
      id: 'updates',
      icon: 'MessageCircle',
      title: 'Daily WhatsApp Updates',
      description: 'Morning and evening photos & short videos so you travel with complete peace of mind.',
    },
    {
      id: 'hygiene',
      icon: 'Sparkles',
      title: 'Hospital-Grade Hygiene',
      description: 'Pet-safe sanitization after every stay, fresh linens, and strict vaccination screening.',
    },
    {
      id: 'walking-play',
      icon: 'HeartHandshake',
      title: 'Walks, Play & Cuddles',
      description: 'Balanced daily exercise, enrichment toys, and gentle human companionship.',
    },
  ],

  routineHeading: 'A Typical Day at Paw Paw Hostel',
  routineSubheading: 'Consistent, comforting routines keep pets happy and stress-free.',
  routine: [
    {
      id: 'morning-walk',
      time: '07:30 AM',
      title: 'Morning Walk & Fresh Air',
      description: 'Energizing morning potty walk, paw wipe-down, and cheerful wake-up cuddles.',
    },
    {
      id: 'breakfast',
      time: '09:00 AM',
      title: 'Nutritious Breakfast & Hydration',
      description: 'Fresh water bowls and tailored meals followed by calm digestion rest.',
    },
    {
      id: 'midday-rest',
      time: '01:00 PM',
      title: 'Afternoon Nap & Indoor Enrichment',
      description: 'Cool, quiet rest hours with soothing music, brushing, and puzzle toys.',
    },
    {
      id: 'evening-play',
      time: '05:30 PM',
      title: 'Evening Play & WhatsApp Updates',
      description: 'Supervised play session, evening walk, and daily photos/videos sent to parents.',
    },
    {
      id: 'dinner-bedtime',
      time: '08:30 PM',
      title: 'Dinner & Goodnight Check',
      description: 'Light dinner, clean bedding check, and peaceful lights-out supervision.',
    },
  ],

  locationHeading: 'Visit Our Boarding Hostel in Narhe, Pune',
  locationNote:
    'Easy drop-off & pick-up access off Abhinav College Road, Narhe. Call ahead if you would like a quick hostel tour before booking.',

  faqsHeading: 'Frequently Asked Questions',
  faqs: [
    {
      id: 'faq-vaccines',
      question: 'Are vaccinations mandatory before boarding?',
      answer:
        'Yes. All dogs and cats must have up-to-date vaccinations and active tick/flea protection before check-in so every guest stays safe and healthy.',
    },
    {
      id: 'faq-food',
      question: 'Should I bring my pet’s food or do you provide it?',
      answer:
        'Regular nutritious food is included in the stay. If your pet prefers a specific kibble, home-cooked meal, or prescription diet, you can bring it along or request special food via Admin.',
    },
    {
      id: 'faq-updates',
      question: 'How will I get updates while I am away?',
      answer:
        'Our boarding team shares daily photo and video updates on WhatsApp showing your pet’s meals, walks, and playtime.',
    },
    {
      id: 'faq-timings',
      question: 'What are the standard check-in and check-out timings?',
      answer:
        'Standard check-in starts at 10:00 AM and check-out runs up to 11:00 PM. You can pick your preferred slots right inside the booking form.',
    },
  ],

  liveStaysCount: 0,
  baseStaysCount: 0,
  staysLabel: 'Happy Stays',
  ratingOverride: '',
  ratingLabel: 'Parent Rating',

  stats: [
    { id: 'stat-care', value: '24/7', label: 'Caretaker Support' },
    { id: 'stat-cage', value: '100%', label: 'Cage-Free Comfort' },
  ],

  includedItems: [
    'Clean, sanitized indoor suites & fresh cozy bedding',
    'Regular nutritious kibble/home food & filtered RO water',
    'Morning & evening potty walks + supervised playtime',
    'Daily photo & short video updates on WhatsApp',
    '24/7 trained caretaker supervision & bedtime check-ins',
  ],

  bringItems: [
    'Up-to-date vaccination card / medical notes (mandatory)',
    'Well-fitted collar or harness & sturdy walking leash',
    'Favorite toy or small comfort blanket with home scent',
    'Special prescription food or regular medicines (if any)',
  ],

  testimonials: [],
}

const CACHE_KEY = 'pawpaw_cached_boarding_landing'
let memCache = null
let memCacheTime = 0
const CACHE_TTL_MS = 60 * 1000

const normalizeStringList = (arr, fallback) => {
  if (!Array.isArray(arr)) return [...fallback]
  const cleaned = arr.map(item => String(item || '').trim()).filter(Boolean)
  return cleaned.length > 0 ? cleaned : [...fallback]
}

export function normalizeBoardingLanding(raw = {}) {
  const photos = Array.isArray(raw.photos)
    ? raw.photos
      .filter(p => p && String(p.url || '').trim())
      .map((p, idx) => ({
        id: String(p.id || `photo-${idx + 1}`),
        url: String(p.url).trim(),
        category: ['hostel', 'dogs', 'cats', 'care'].includes(p.category) ? p.category : 'hostel',
        title: String(p.title || '').trim(),
        caption: String(p.caption || '').trim(),
      }))
    : []

  const heroPhotos = Array.isArray(raw.heroPhotos)
    ? raw.heroPhotos
      .filter(p => p && String(p.url || '').trim())
      .map((p, idx) => ({
        id: String(p.id || `bhero-${idx + 1}`),
        url: String(p.url).trim(),
        label: String(p.label || '').trim(),
      }))
    : []

  const amenities = Array.isArray(raw.amenities) && raw.amenities.length > 0
    ? raw.amenities
      .filter(a => a && String(a.title || '').trim())
      .map((a, idx) => ({
        id: String(a.id || `amenity-${idx + 1}`),
        icon: String(a.icon || 'ShieldCheck').trim(),
        title: String(a.title || '').trim(),
        description: String(a.description || '').trim(),
      }))
    : DEFAULT_BOARDING_LANDING.amenities.map(a => ({ ...a }))

  const routine = Array.isArray(raw.routine) && raw.routine.length > 0
    ? raw.routine
      .filter(r => r && String(r.title || '').trim())
      .map((r, idx) => ({
        id: String(r.id || `routine-${idx + 1}`),
        time: String(r.time || '').trim(),
        title: String(r.title || '').trim(),
        description: String(r.description || '').trim(),
      }))
    : DEFAULT_BOARDING_LANDING.routine.map(r => ({ ...r }))

  const faqs = Array.isArray(raw.faqs) && raw.faqs.length > 0
    ? raw.faqs
      .filter(f => f && String(f.question || '').trim())
      .map((f, idx) => ({
        id: String(f.id || `faq-${idx + 1}`),
        question: String(f.question || '').trim(),
        answer: String(f.answer || '').trim(),
      }))
    : DEFAULT_BOARDING_LANDING.faqs.map(f => ({ ...f }))

  return {
    heroBadge: String(raw.heroBadge || DEFAULT_BOARDING_LANDING.heroBadge).trim(),
    heroTitle: String(raw.heroTitle || DEFAULT_BOARDING_LANDING.heroTitle).trim(),
    heroSubtitle: String(raw.heroSubtitle || DEFAULT_BOARDING_LANDING.heroSubtitle).trim(),
    heroImageUrl: String(raw.heroImageUrl || '').trim(),
    heroPhotos,
    heroDogPeekUrl: String(raw.heroDogPeekUrl || '').trim(),
    heroCatPeekUrl: String(raw.heroCatPeekUrl || '').trim(),
    heroHighlights: normalizeStringList(raw.heroHighlights, DEFAULT_BOARDING_LANDING.heroHighlights),

    galleryHeading: String(raw.galleryHeading || DEFAULT_BOARDING_LANDING.galleryHeading).trim(),
    gallerySubheading: String(raw.gallerySubheading || DEFAULT_BOARDING_LANDING.gallerySubheading).trim(),
    photos,

    dogCareTitle: String(raw.dogCareTitle || DEFAULT_BOARDING_LANDING.dogCareTitle).trim(),
    dogCareSubtitle: String(raw.dogCareSubtitle || DEFAULT_BOARDING_LANDING.dogCareSubtitle).trim(),
    dogCareImageUrl: String(raw.dogCareImageUrl || '').trim(),
    dogCarePoints: normalizeStringList(raw.dogCarePoints, DEFAULT_BOARDING_LANDING.dogCarePoints),

    catCareTitle: String(raw.catCareTitle || DEFAULT_BOARDING_LANDING.catCareTitle).trim(),
    catCareSubtitle: String(raw.catCareSubtitle || DEFAULT_BOARDING_LANDING.catCareSubtitle).trim(),
    catCareImageUrl: String(raw.catCareImageUrl || '').trim(),
    catCarePoints: normalizeStringList(raw.catCarePoints, DEFAULT_BOARDING_LANDING.catCarePoints),

    amenitiesHeading: String(raw.amenitiesHeading || DEFAULT_BOARDING_LANDING.amenitiesHeading).trim(),
    amenitiesSubheading: String(raw.amenitiesSubheading || DEFAULT_BOARDING_LANDING.amenitiesSubheading).trim(),
    amenities,

    routineHeading: String(raw.routineHeading || DEFAULT_BOARDING_LANDING.routineHeading).trim(),
    routineSubheading: String(raw.routineSubheading || DEFAULT_BOARDING_LANDING.routineSubheading).trim(),
    routine,

    locationHeading: String(raw.locationHeading || DEFAULT_BOARDING_LANDING.locationHeading).trim(),
    locationNote: String(raw.locationNote || DEFAULT_BOARDING_LANDING.locationNote).trim(),

    faqsHeading: String(raw.faqsHeading || DEFAULT_BOARDING_LANDING.faqsHeading).trim(),
    faqs,

    liveStaysCount: Math.max(0, Number(raw.liveStaysCount || 0) || 0),
    baseStaysCount: Math.max(0, Number(raw.baseStaysCount || 0) || 0),
    staysLabel: String(raw.staysLabel || DEFAULT_BOARDING_LANDING.staysLabel).trim(),
    ratingOverride: String(raw.ratingOverride || '').trim(),
    ratingLabel: String(raw.ratingLabel || DEFAULT_BOARDING_LANDING.ratingLabel).trim(),

    stats: Array.isArray(raw.stats) && raw.stats.length > 0
      ? (() => {
        const filtered = raw.stats
          .filter(s => s && String(s.value || '').trim() && s.id !== 'stat-stays' && s.id !== 'stat-rating')
          .map((s, idx) => ({
            id: String(s.id || `stat-${idx + 1}`),
            value: String(s.value || '').trim(),
            label: String(s.label || '').trim(),
          }))
        return filtered.length > 0 ? filtered : DEFAULT_BOARDING_LANDING.stats.map(s => ({ ...s }))
      })()
      : DEFAULT_BOARDING_LANDING.stats.map(s => ({ ...s })),

    includedItems: normalizeStringList(raw.includedItems, DEFAULT_BOARDING_LANDING.includedItems),
    bringItems: normalizeStringList(raw.bringItems, DEFAULT_BOARDING_LANDING.bringItems),

    testimonials: Array.isArray(raw.testimonials)
      ? raw.testimonials.filter(t => t && String(t.text || '').trim()).map((t, idx) => ({
        id: String(t.id || `test-${idx + 1}`),
        author: String(t.author || 'Pet Parent').trim(),
        petInfo: String(t.petInfo || '').trim(),
        rating: Math.min(5, Math.max(1, Number(t.rating) || 5)),
        text: String(t.text || '').trim(),
      }))
      : [],
  }
}

export function getCachedBoardingLanding() {
  if (memCache) return memCache
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(CACHE_KEY)
      if (saved) {
        memCache = normalizeBoardingLanding(JSON.parse(saved))
        return memCache
      }
    } catch { }
  }
  return null
}

export function clearBoardingLandingCache() {
  memCache = null
  memCacheTime = 0
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(CACHE_KEY)
    } catch { }
  }
}

export async function fetchBoardingLanding(db, forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh && memCache && now - memCacheTime < CACHE_TTL_MS) {
    return memCache
  }

  try {
    const snap = await getDoc(doc(db, 'settings', 'boardingLandingPage'))
    const normalized = normalizeBoardingLanding(snap.exists() ? snap.data() || {} : {})
    memCache = normalized
    memCacheTime = now
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(normalized))
      } catch { }
    }
    return normalized
  } catch {
    return getCachedBoardingLanding() || normalizeBoardingLanding({})
  }
}

export async function syncBoardingLiveStats(db, bookings = []) {
  const liveStaysCount = Array.isArray(bookings)
    ? bookings.filter(b => b && b.status !== 'cancelled').length
    : 0
  await setDoc(
    doc(db, 'settings', 'boardingLandingPage'),
    {
      liveStaysCount,
      statsUpdatedAt: serverTimestamp(),
    },
    { merge: true }
  )
  if (memCache) {
    memCache = { ...memCache, liveStaysCount }
  }
  return liveStaysCount
}

export async function saveBoardingLanding(db, data) {
  const normalized = normalizeBoardingLanding(data)
  await setDoc(
    doc(db, 'settings', 'boardingLandingPage'),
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
    } catch { }
  }
  return normalized
}

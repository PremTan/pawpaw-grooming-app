// src/utils/homeFaqs.js
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'

export const DEFAULT_HOME_FAQS_LIST = [
  {
    id: 'faq-advance',
    q: 'Do I need to pay an advance online to book?',
    a: 'No online advance fee is required. Book your preferred slot in seconds and pay comfortably at check-in, drop-off, or after confirmation.',
  },
  {
    id: 'faq-visit',
    q: 'What is the difference between Home Visit and Centre Visit grooming?',
    a: 'In Home Visit, our groomer arrives at your doorstep with sanitized equipment so anxious pets stay relaxed. Centre Visit gives access to our full salon spa setup in Dhayari.',
  },
  {
    id: 'faq-updates',
    q: 'Will I receive photos or live updates during Boarding & Dog Walks?',
    a: 'Yes! Pet Boarding guests receive daily WhatsApp photo/video updates on meals, naps & play, while Dog Walks include live GPS route tracking plus potty & hydration logs.',
  },
  {
    id: 'faq-vaccine',
    q: 'Are vaccinations required for Boarding and Dog Walking?',
    a: 'Yes, up-to-date core vaccinations (Rabies & DHPPi/annual boosters) keep all dogs and cats in our hostel and walking community safe.',
  },
  {
    id: 'faq-skip',
    q: 'What if I travel during a Weekly or Monthly Dog Walking pack?',
    a: 'With 1-tap Skip Day (at least 2 hours before the shift), your skipped walk automatically extends your walking pack end date so nothing is wasted.',
  },
]

export const DEFAULT_HOME_FAQS_DATA = {
  heading: 'Quick Answers for Pet Parents',
  subheading: 'Everything you need to know before booking Grooming, Boarding, or Dog Walking.',
  faqs: DEFAULT_HOME_FAQS_LIST,
}

const CACHE_KEY = 'pawpaw_cached_home_faqs'
let memCache = null
let memCacheTime = 0
const CACHE_TTL_MS = 60 * 1000

export function normalizeHomeFaqs(raw = {}) {
  const faqs = Array.isArray(raw.faqs)
    ? raw.faqs
        .filter((f) => f && String(f.q || '').trim())
        .map((f, idx) => ({
          id: String(f.id || `home-faq-${idx + 1}`),
          q: String(f.q || '').trim(),
          a: String(f.a || '').trim(),
        }))
    : DEFAULT_HOME_FAQS_LIST.map((f) => ({ ...f }))

  return {
    heading: String(raw.heading || DEFAULT_HOME_FAQS_DATA.heading).trim(),
    subheading: String(raw.subheading || DEFAULT_HOME_FAQS_DATA.subheading).trim(),
    faqs,
  }
}

export function getCachedHomeFaqs() {
  if (memCache) return memCache
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(CACHE_KEY)
      if (saved) {
        memCache = normalizeHomeFaqs(JSON.parse(saved))
        return memCache
      }
    } catch {}
  }
  return null
}

export async function fetchHomeFaqs(db, forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh && memCache && now - memCacheTime < CACHE_TTL_MS) {
    return memCache
  }

  try {
    const snap = await getDoc(doc(db, 'settings', 'homeFaqs'))
    const normalized = normalizeHomeFaqs(snap.exists() ? snap.data() || {} : {})
    memCache = normalized
    memCacheTime = now
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(normalized))
      } catch {}
    }
    return normalized
  } catch {
    return getCachedHomeFaqs() || normalizeHomeFaqs({})
  }
}

export async function saveHomeFaqs(db, data) {
  const normalized = normalizeHomeFaqs(data)
  await setDoc(
    doc(db, 'settings', 'homeFaqs'),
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

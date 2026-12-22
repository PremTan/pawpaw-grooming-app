import { collection, doc, getCountFromServer, getDocs, limit, query, serverTimestamp, setDoc } from 'firebase/firestore'
import { countOpenDays, fetchBookingSettings } from './bookingSettings'

const STATS_SYNC_TS_KEY = 'pawpaw_last_public_stats_sync'
const STATS_SYNC_COOLDOWN_MS = 30 * 60 * 1000 // 30 minutes

export function calculatePublicStats(bookings, reviews, bookingSettings, totalBookingsOverride) {
  const avgRating = reviews.length
    ? (reviews.reduce((sum, review) => sum + (review.rating || 5), 0) / reviews.length).toFixed(1)
    : 5.0
  const perServiceBookings = {}
  bookings.forEach(booking => {
    const ids = Array.isArray(booking.serviceIds) && booking.serviceIds.length
      ? booking.serviceIds
      : booking.serviceId ? [booking.serviceId] : []
    ids.forEach(id => {
      perServiceBookings[id] = (perServiceBookings[id] || 0) + 1
    })
  })

  return {
    totalBookings: typeof totalBookingsOverride === 'number' ? totalBookingsOverride : bookings.length,
    totalReviews: reviews.length,
    avgRating,
    daysOpen: countOpenDays(bookingSettings),
    perServiceBookings,
  }
}

export async function syncPublicStats(db, options = {}) {
  const { force = false, bookings: providedBookings = null, reviews: providedReviews = null } = options
  const now = Date.now()
  if (!force && typeof window !== 'undefined') {
    try {
      const lastSync = Number(localStorage.getItem(STATS_SYNC_TS_KEY) || 0)
      if (lastSync > 0 && now - lastSync < STATS_SYNC_COOLDOWN_MS) {
        return null
      }
    } catch {}
  }

  let bookings = providedBookings
  let totalBookingsOverride
  if (!Array.isArray(bookings)) {
    const [countSnap, recentSnap] = await Promise.all([
      getCountFromServer(collection(db, 'bookings')),
      getDocs(query(collection(db, 'bookings'), limit(300))),
    ])
    totalBookingsOverride = countSnap.data().count
    bookings = recentSnap.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
  }

  let reviews = providedReviews
  if (!Array.isArray(reviews)) {
    const reviewsSnap = await getDocs(query(collection(db, 'reviews'), limit(200)))
    reviews = reviewsSnap.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
  }

  const bookingSettings = await fetchBookingSettings(db)
  const stats = calculatePublicStats(bookings, reviews, bookingSettings, totalBookingsOverride)

  await setDoc(doc(db, 'settings', 'homeStats'), {
    ...stats,
    updatedAt: serverTimestamp(),
  }, { merge: true })
  await setDoc(doc(db, 'settings', 'general'), {
    publicStats: stats,
    totalBookings: stats.totalBookings,
    totalReviews: stats.totalReviews,
    avgRating: stats.avgRating,
    daysOpen: stats.daysOpen,
    statsUpdatedAt: serverTimestamp(),
  }, { merge: true })

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STATS_SYNC_TS_KEY, String(now))
    } catch {}
  }

  return stats
}

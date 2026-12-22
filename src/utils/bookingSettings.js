import { doc, getDoc } from 'firebase/firestore'
import { isEmergencyClosureActive, isDateWithinClosure } from './commonSettings'

export const DAYS = [
  { key: 'sun', label: 'Sunday' },
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
]

export const VISIT_MODES = [
  { value: 'center', label: 'At center' },
  { value: 'home', label: 'At home' },
  { value: 'hybrid', label: 'Hybrid' },
]

export const DEFAULT_TIME_WINDOWS = [{ start: '09:00', end: '20:30', mode: 'center' }]
export const DURATION_OPTIONS = [15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240]

export const DEFAULT_BOOKING_SETTINGS = {
  appointmentDuration: 30,
  slotCapacity: 1,
  fixedVisitCharges: false,
  homeVisitCharge: '',
  centerVisitCharge: '',
  defaultIncentiveEnabled: true,
  defaultIncentiveType: 'percentage', // 'percentage' | 'flat'
  defaultIncentiveValue: 10, // 10% or flat ₹ amount
  cancellationCutoffMinutes: 60,
  paymentMode: 'cash',
  weekly: DAYS.reduce((acc, day) => ({
    ...acc,
    [day.key]: {
      open: true,
      windows: DEFAULT_TIME_WINDOWS,
    },
  }), {}),
  holidays: [],
  blockedSlots: {},
}

const pad = (value) => String(value).padStart(2, '0')

export function minutesFromTime(value) {
  const [h, m] = String(value || '').split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return h * 60 + m
}

export function labelFromMinutes(total) {
  const h24 = Math.floor(total / 60)
  const mins = total % 60
  const suffix = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 || 12
  return `${pad(h12)}:${pad(mins)} ${suffix}`
}

function timeFromSlotLabel(label) {
  const match = String(label || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!match) return ''
  let hour = Number(match[1])
  const mins = Number(match[2])
  const suffix = match[3].toUpperCase()
  if (suffix === 'PM' && hour !== 12) hour += 12
  if (suffix === 'AM' && hour === 12) hour = 0
  return `${pad(hour)}:${pad(mins)}`
}

export function normalizeSlots(value, fallback = []) {
  if (Array.isArray(value)) return value.map(v => String(v).trim()).filter(Boolean)
  const slots = String(value || '')
    .split(/[\n,]+/)
    .map(v => v.trim())
    .filter(Boolean)
  return slots.length ? slots : fallback
}

function normalizeWindows(saved, legacyDay) {
  if (Array.isArray(saved) && saved.length) {
    return saved.slice(0, 4).map(window => ({
      start: window.start || '09:00',
      end: window.end || '18:00',
      mode: ['center', 'home', 'hybrid'].includes(window.mode) ? window.mode : 'center',
    }))
  }

  const legacyStore = normalizeSlots(legacyDay?.storeSlots, [])
  const legacyHome = normalizeSlots(legacyDay?.homeSlots, [])
  if (legacyStore.length || legacyHome.length) {
    const first = timeFromSlotLabel(legacyStore[0] || legacyHome[0]) || '09:00'
    const last = timeFromSlotLabel(legacyStore.at(-1) || legacyHome.at(-1)) || '18:00'
    return [{ start: first, end: last, mode: legacyStore.length && legacyHome.length ? 'hybrid' : legacyHome.length ? 'home' : 'center' }]
  }

  return DEFAULT_TIME_WINDOWS
}

function normalizeBlockedSlots(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.entries(value).reduce((acc, [dateKey, slots]) => {
    const normalizedSlots = normalizeSlots(slots, [])
    if (dateKey && normalizedSlots.length) acc[dateKey] = normalizedSlots
    return acc
  }, {})
}

export function normalizeBookingSettings(raw = {}) {
  const data = raw || {}
  const weekly = {}
  DAYS.forEach(day => {
    const saved = data?.weekly?.[day.key] || {}
    weekly[day.key] = {
      open: saved.open !== false,
      windows: normalizeWindows(saved.windows, saved),
    }
  })
  return {
    appointmentDuration: Number(data.appointmentDuration || 30),
    slotCapacity: Math.max(1, Number(data.slotCapacity || 1)),
    fixedVisitCharges: data.fixedVisitCharges === true,
    homeVisitCharge: data.homeVisitCharge ?? '',
    centerVisitCharge: data.centerVisitCharge ?? '',
    defaultIncentiveEnabled: data.defaultIncentiveEnabled !== false,
    defaultIncentiveType: data.defaultIncentiveType === 'flat' ? 'flat' : 'percentage',
    defaultIncentiveValue: Number(data.defaultIncentiveValue != null ? data.defaultIncentiveValue : 10),
    cancellationCutoffMinutes: Math.max(0, Number(data.cancellationCutoffMinutes ?? 60)),
    paymentMode: ['prepaid', 'cash', 'both'].includes(data.paymentMode) ? data.paymentMode : 'cash',
    allowCustomerInvoiceDownload: data.allowCustomerInvoiceDownload === true,
    weekly,
    holidays: Array.isArray(data.holidays) ? data.holidays.filter(Boolean) : [],
    blockedSlots: normalizeBlockedSlots(data.blockedSlots),
    emergencyClosure: Boolean(data.emergencyClosure),
    emergencyNotice: String(data.emergencyNotice || '').trim(),
    closureStartDate: String(data.closureStartDate || '').trim(),
    reopenDate: String(data.reopenDate || '').trim(),
    acceptBookings: data.acceptBookings !== false && !data.emergencyClosure,
  }
}

export function countOpenDays(settings) {
  const normalized = normalizeBookingSettings(settings)
  return DAYS.filter(day => normalized.weekly[day.key]?.open !== false).length
}
let cachedBookingSettings = null
let cachedBookingSettingsTime = 0
const CACHE_TTL_MS = 5 * 60 * 1000
const BOOKING_SETTINGS_TS_KEY = 'pawpaw_cached_booking_settings_ts'

export function getCachedBookingSettings() {
  if (cachedBookingSettings) return cachedBookingSettings
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('pawpaw_cached_booking_settings')
      if (saved) {
        const parsed = JSON.parse(saved)
        const savedTs = Number(localStorage.getItem(BOOKING_SETTINGS_TS_KEY) || 0)
        cachedBookingSettings = parsed
        if (savedTs > 0) cachedBookingSettingsTime = savedTs
        return parsed
      }
    } catch {}
  }
  return null
}

export function clearBookingSettingsCache() {
  cachedBookingSettings = null
  cachedBookingSettingsTime = 0
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('pawpaw_cached_booking_settings')
      localStorage.removeItem(BOOKING_SETTINGS_TS_KEY)
    } catch {}
  }
}

export async function fetchBookingSettings(db, forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh) {
    if (!cachedBookingSettings) getCachedBookingSettings()
    if (cachedBookingSettings && (now - cachedBookingSettingsTime < CACHE_TTL_MS)) {
      return cachedBookingSettings
    }
  }
  try {
    const snap = await getDoc(doc(db, 'settings', 'bookingSettings'))
    const normalized = normalizeBookingSettings(snap.exists() ? snap.data() : {})

    // Merge universal holidays and emergency status from commonSettings
    try {
      const commonSnap = await getDoc(doc(db, 'settings', 'commonSettings'))
      if (commonSnap.exists()) {
        const commonData = commonSnap.data() || {}
        if (Array.isArray(commonData.holidays) && commonData.holidays.length) {
          normalized.holidays = Array.from(new Set([...normalized.holidays, ...commonData.holidays])).sort()
        }
        if (commonData.holidayLabels && typeof commonData.holidayLabels === 'object') {
          normalized.holidayLabels = { ...(normalized.holidayLabels || {}), ...commonData.holidayLabels }
        }
        if (commonData.allowCustomerInvoiceDownload !== undefined) {
          normalized.allowCustomerInvoiceDownload = Boolean(commonData.allowCustomerInvoiceDownload)
        }
        const isEmergActive = isEmergencyClosureActive(commonData)
        const isGroomingDisabled = commonData.servicesActive?.grooming === false
        const customServiceNotice = commonData.serviceNotices?.grooming || ''

        // OVERRIDE emergencyClosure strictly from commonSettings (source of truth)
        normalized.emergencyClosure = isEmergActive
        normalized.isServicePaused = isGroomingDisabled
        normalized.closureStartDate = commonData.closureStartDate || ''
        normalized.reopenDate = commonData.reopenDate || ''

        if (isEmergActive) {
          normalized.emergencyNotice = commonData.emergencyNotice || 'Paw Paw Centre is temporarily closed for new online bookings.'
          normalized.acceptBookings = false
          normalized.closureType = 'emergency'
          normalized.closureTitle = 'Center Temporarily Closed for Bookings'
          normalized.buttonLabel = 'Center Temporarily Closed'
        } else if (isGroomingDisabled) {
          normalized.emergencyNotice = customServiceNotice || 'Pet Grooming service is temporarily paused for new bookings.'
          normalized.acceptBookings = false
          normalized.closureType = 'service_paused'
          normalized.closureTitle = 'Pet Grooming Temporarily Paused'
          normalized.buttonLabel = 'Grooming Temporarily Paused'
        } else {
          // If neither emergency nor grooming paused, ensure acceptBookings is not blocked by legacy stale flags
          if (normalized.acceptBookings === false && raw.emergencyClosure) {
            normalized.acceptBookings = true
          }
          normalized.closureType = null
          normalized.closureTitle = ''
          normalized.buttonLabel = ''
        }
      }
    } catch (e) {
      // Common settings fallback
    }

    cachedBookingSettings = normalized
    cachedBookingSettingsTime = now
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('pawpaw_cached_booking_settings', JSON.stringify(normalized))
        localStorage.setItem(BOOKING_SETTINGS_TS_KEY, String(now))
      } catch {}
    }
    return normalized
  } catch {
    return normalizeBookingSettings({})
  }
}

export function dayKeyFromDate(dateString) {
  if (!dateString) return ''
  const date = new Date(`${dateString}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''
  return DAYS[date.getDay()]?.key || ''
}

function buildSlotsForMode(windows, duration, targetMode, blockedLabels = []) {
  const slots = []
  windows.forEach(window => {
    if (window.mode !== targetMode && window.mode !== 'hybrid') return
    const start = minutesFromTime(window.start)
    const end = minutesFromTime(window.end)
    if (start === null || end === null || end <= start) return
    for (let value = start; value < end; value += duration) {
      slots.push(labelFromMinutes(value))
    }
  })
  return Array.from(new Set(slots))
}

export function getAvailabilityForDate(settings, dateString) {
  const normalized = normalizeBookingSettings(settings)
  if (!dateString || normalized.holidays.includes(dateString)) {
    return { open: false, storeSlots: [], homeSlots: [], reasons: ['Holiday'] }
  }
  if (normalized.emergencyClosure && isDateWithinClosure(normalized, dateString)) {
    return { open: false, storeSlots: [], homeSlots: [], reasons: ['Center Temporarily Closed'] }
  }
  if (normalized.isServicePaused || normalized.acceptBookings === false) {
    return { open: false, storeSlots: [], homeSlots: [], reasons: ['Pet Grooming Paused'] }
  }
  const day = normalized.weekly[dayKeyFromDate(dateString)]
  if (!day || day.open === false) {
    return { open: false, storeSlots: [], homeSlots: [], reasons: ['Closed'] }
  }
  const blockedLabels = Array.isArray(normalized.blockedSlots?.[dateString]) ? normalized.blockedSlots[dateString] : []
  return {
    open: true,
    storeSlots: buildSlotsForMode(day.windows, normalized.appointmentDuration, 'center', blockedLabels),
    homeSlots: buildSlotsForMode(day.windows, normalized.appointmentDuration, 'home', blockedLabels),
    reasons: [],
  }
}

export function getBookingTypeLabel(type) {
  if (type === 'home') return 'Home Visit'
  return 'In Store'
}

export function getPaymentModeLabel(mode) {
  if (mode === 'prepaid') return 'Prepaid only'
  if (mode === 'both') return 'Prepaid or Pay in Cash'
  return 'Pay in Cash'
}

export function getPaymentOptionLabel(value) {
  if (value === 'prepaid') return 'Prepaid'
  return 'Pay in Cash'
}


export function formatTimeWindow(window) {
  const start = minutesFromTime(window.start)
  const end = minutesFromTime(window.end)
  if (start === null || end === null) return ''
  const mode = VISIT_MODES.find(item => item.value === window.mode)?.label || 'At center'
  return labelFromMinutes(start) + ' - ' + labelFromMinutes(end) + ' (' + mode + ')'
}

export function getWorkingStatus(settings, now = new Date()) {
  const normalized = normalizeBookingSettings(settings)
  const key = dateKeyLocal(now)
  const dayKey = DAYS[now.getDay()]?.key || ''
  const day = normalized.weekly[dayKey]

  if (!day || normalized.holidays.includes(key) || day.open === false) {
    return { open: false, label: 'Closed', detail: normalized.holidays.includes(key) ? 'Holiday today' : 'Closed today', windows: [] }
  }

  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  const storeWindows = day.windows.filter(window => window.mode === 'center' || window.mode === 'hybrid')
  const openNow = storeWindows.some(window => {
    const start = minutesFromTime(window.start)
    const end = minutesFromTime(window.end)
    return start !== null && end !== null && currentMinutes >= start && currentMinutes < end
  })

  return {
    open: openNow,
    label: openNow ? 'Open now' : 'Closed now',
    detail: storeWindows.length ? storeWindows.map(formatTimeWindow).join(', ') : 'No center hours today',
    windows: day.windows.map(formatTimeWindow).filter(Boolean),
  }
}

function dateKeyLocal(date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
}


import { doc, getDoc, serverTimestamp, setDoc, collection, query, where, getDocs, updateDoc } from 'firebase/firestore'
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging'
import { ADMIN_EMAIL, app, db } from '../firebase'

const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim().replace(/^['"]|['"]$/g, '')
const swPath = '/firebase-messaging-sw.js'

function formatFcmError(prefix, err) {
  if (err?.code === 15 || err?.name === 'InvalidAccessError') {
    return 'Invalid VAPID Key (check Firebase Cloud Messaging Key pair in Vercel)'
  }
  const msg = err?.message || err?.code || err?.name || 'error'
  return `${prefix}:${msg}`.slice(0, 90)
}

const FCM_REG_CACHE_KEY = 'pawpaw_fcm_registered_v1'
const FCM_REG_TTL_MS = 12 * 60 * 60 * 1000 // 12 hours

export async function registerFcmToken(user, { force = false } = {}) {
  if (!user?.uid || !vapidKey) return { ok: false, reason: !vapidKey ? 'missing-vapid-key' : 'missing-user' }
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return { ok: false, reason: 'unsupported-browser' }

  const supported = await isSupported().catch(() => false)
  if (!supported) return { ok: false, reason: 'unsupported-fcm' }

  let permission = Notification.permission
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission()
    } catch (err) {
      console.warn('Notification permission request failed:', err)
      return { ok: false, reason: formatFcmError('permission', err) }
    }
  }

  if (permission !== 'granted') return { ok: false, reason: permission }

  const userEmail = (user.email || '').toLowerCase().trim()

  // Short-circuit if same user already registered a token in the last 12 hours
  if (!force && typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(FCM_REG_CACHE_KEY)
      if (raw) {
        const cached = JSON.parse(raw)
        if (
          cached?.uid === user.uid &&
          cached?.email === userEmail &&
          cached?.token &&
          Date.now() - Number(cached.ts || 0) < FCM_REG_TTL_MS
        ) {
          return { ok: true, token: cached.token, cached: true }
        }
      }
    } catch {}
  }

  let registration
  try {
    registration = await navigator.serviceWorker.register(swPath)
    await navigator.serviceWorker.ready
    await registration.update().catch(() => {})
  } catch (err) {
    console.warn('FCM service worker registration failed:', err)
    return { ok: false, reason: formatFcmError('sw', err) }
  }

  let token
  try {
    const messaging = getMessaging(app)
    token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration })
  } catch (err) {
    console.warn('FCM token fetch initial attempt failed:', err)
    try {
      const existingSub = await registration.pushManager?.getSubscription().catch(() => null)
      if (existingSub) {
        await existingSub.unsubscribe().catch(() => {})
      }
      const messaging = getMessaging(app)
      token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration })
    } catch (retryErr) {
      console.warn('FCM token fetch retry failed:', retryErr)
      return { ok: false, reason: formatFcmError('token', retryErr || err) }
    }
  }

  if (!token) return { ok: false, reason: 'empty-token' }

  const envAdminEmail = (ADMIN_EMAIL || '').toLowerCase().trim()
  const isStandalone = typeof window !== 'undefined' && (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  )
  const platformStr = `${navigator.userAgent || ''} | mode:${isStandalone ? 'standalone' : 'browser'}`

  // Skip server/Firestore writes if exact same token & user already persisted recently
  if (!force && typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(FCM_REG_CACHE_KEY)
      if (raw) {
        const cached = JSON.parse(raw)
        if (cached?.uid === user.uid && cached?.email === userEmail && cached?.token === token) {
          localStorage.setItem(FCM_REG_CACHE_KEY, JSON.stringify({ ...cached, ts: Date.now() }))
          return { ok: true, token, cached: true }
        }
      }
    } catch {}
  }

  // 1. Primary: Register token via server-side Admin SDK endpoint
  let serverSaved = false
  try {
    const resp = await fetch('/api/send-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'register-token',
        token,
        userId: user.uid,
        userEmail,
        platform: platformStr,
      }),
    })
    serverSaved = resp.ok
  } catch (apiErr) {
    console.warn('FCM token server register attempt failed:', apiErr)
  }

  // 2. Fallback only if server Admin SDK write failed (avoids duplicate read/write on every mount)
  if (!serverSaved) {
    try {
      const tokenRef = doc(db, 'fcmTokens', token)
      await setDoc(tokenRef, {
        token,
        userId: user.uid,
        userEmail,
        isAdmin: userEmail === envAdminEmail && envAdminEmail !== '',
        active: true,
        platform: platformStr,
        updatedAt: serverTimestamp(),
      }, { merge: true })
    } catch (err) {
      console.warn('FCM token client Firestore write warning:', err)
    }
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(FCM_REG_CACHE_KEY, JSON.stringify({
        uid: user.uid,
        email: userEmail,
        token,
        ts: Date.now(),
      }))
    } catch {}
  }

  return { ok: true, token }
}

export async function listenForForegroundMessages(onPayload) {
  const supported = await isSupported().catch(() => false)
  if (!supported) return () => {}

  const messaging = getMessaging(app)
  return onMessage(messaging, onPayload)
}

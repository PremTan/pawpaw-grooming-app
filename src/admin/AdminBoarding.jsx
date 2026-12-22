// src/admin/AdminBoarding.jsx
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Cropper from 'react-easy-crop'
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  setDoc,
  getDoc,
} from 'firebase/firestore'
import {
  AlertCircle,
  ArrowRight,
  ArrowUpDown,
  Building2,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crop,
  Droplets,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Footprints,
  Heart,
  IndianRupee,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  PawPrint,
  Phone,
  Plus,
  PlusSquare,
  Receipt,
  ReceiptText,
  RefreshCw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Syringe,
  Tag,
  Trash2,
  User,
  Users,
  Utensils,
  Wallet,
  X,
  Bed,
  ImagePlus,
  Images,
  Upload,
  ZoomIn,
} from 'lucide-react'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationContext'
import Spinner from '../components/Spinner'
import Toast from '../components/Toast'
import BoardingLandingEditorModal from './BoardingLandingEditorModal'
import { syncBoardingLiveStats } from '../utils/boardingLanding'
import { uploadToCloudinary } from '../utils/cloudinary'
import { IMAGE_FILE_ACCEPT, validateImageFile } from '../utils/imageCompression'
import defaultBoardingHeroImg from '../assets/boarding-hero-pets.png'
import defaultDogAvatar from '../assets/boarding-dog-avatar.png'
import defaultCatAvatar from '../assets/boarding-cat-avatar.png'
import {
  BOARDING_STATUS,
  buildBoardingWhatsAppMessage,
  fetchBoardingSettings,
  normalizeBoardingSettings,
  calculateBoardingStay,
  DEFAULT_BOARDING_TERMS,
  DEFAULT_BOARDING_TERMS_CLOSING,
  DEFAULT_BOARDING_SETTINGS,
  DEFAULT_HOSTEL_ADDRESS,
  DEFAULT_HOSTEL_MAP_URL,
  TIME_SLOT_OPTIONS,
  parseTimeStrToMinutes,
  isPastStandardCheckOut,
} from '../utils/boardingSettings'
import { fetchBusinessInfo } from '../utils/businessInfo'
import { fetchSuperCoinSettings, calculateCoinsEarned, creditSuperCoins } from '../utils/superCoins'

const STATUS_OPTS = ['all', 'pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled']

const STATUS_BADGE = {
  pending: 'badge-pending',
  confirmed: 'badge-confirmed',
  checked_in: 'badge-confirmed',
  checked_out: 'badge-completed',
  cancelled: 'badge-cancelled',
}

const statusLabel = (st = 'pending') => {
  if (st === 'checked_in') return 'Checked In'
  if (st === 'checked_out') return 'Checked Out'
  return st.charAt(0).toUpperCase() + st.slice(1)
}

const money = (val) => Number(val || 0).toLocaleString('en-IN')
const shortId = (id = '') => `#${id.slice(0, 8).toUpperCase()}`

const getCustomerBoardingWhatsAppUrl = (booking, shopName, fallbackAdminNumber = '') => {
  const raw = String(booking?.phone || booking?.customerPhone || '').replace(/\D/g, '')
  const targetNumber = raw
    ? (raw.length === 10 ? `91${raw}` : raw)
    : String(fallbackAdminNumber || '').replace(/\D/g, '')
  if (!targetNumber) return '#'
  return `https://wa.me/${targetNumber}?text=${buildBoardingWhatsAppMessage(booking, shopName)}`
}

function formatTime12Hour(timeStr) {
  if (!timeStr) return ''
  if (/am|pm/i.test(timeStr)) return timeStr
  const parts = String(timeStr).split(':')
  let hour = parseInt(parts[0], 10)
  const minute = parts[1] || '00'
  if (isNaN(hour)) return timeStr
  const meridian = hour >= 12 ? 'PM' : 'AM'
  hour = hour % 12 || 12
  return `${String(hour).padStart(2, '0')}:${minute} ${meridian}`
}

function getRecalculatedStay(booking, actualDate) {
  if (!booking) return { days: 1, nights: 0, baseTotal: 0, isChanged: false }
  const inDateStr = booking.checkInDate
  const outDateStr = actualDate || booking.checkOutDate
  const dailyRate = Number(booking.dailyRate || 800)

  if (!inDateStr || !outDateStr) {
    const days = Number(booking.stayDays || 1)
    const nights = Number(booking.stayNights || 0)
    return { days, nights, baseTotal: Number(booking.estimatedTotal || days * dailyRate), isChanged: false }
  }

  const inDate = new Date(`${inDateStr}T00:00:00`)
  const outDate = new Date(`${outDateStr}T00:00:00`)

  if (Number.isNaN(inDate.getTime()) || Number.isNaN(outDate.getTime())) {
    const days = Number(booking.stayDays || 1)
    const nights = Number(booking.stayNights || 0)
    return { days, nights, baseTotal: Number(booking.estimatedTotal || days * dailyRate), isChanged: false }
  }

  const diffMs = outDate.getTime() - inDate.getTime()
  const rawDiffDays = Math.round(diffMs / (1000 * 60 * 60 * 24))
  const days = Math.max(1, rawDiffDays)
  const nights = Math.max(0, rawDiffDays)
  const baseTotal = days * dailyRate

  return {
    days,
    nights,
    baseTotal,
    dailyRate,
    isChanged: outDateStr !== booking.checkOutDate || days !== Number(booking.stayDays || 1),
  }
}

function computeIsLateCheckOut(actualDate, actualTime, scheduledDate, standardDeadline = '11:00 PM') {
  if (!actualDate || !actualTime) return false
  const actualMinutes = parseTimeStrToMinutes(actualTime)
  const deadlineMinutes = parseTimeStrToMinutes(standardDeadline)
  return actualMinutes > deadlineMinutes
}

function formatBoardingDate(dateStr) {
  if (!dateStr) return 'N/A'
  try {
    const parts = String(dateStr).split('-')
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      }
    }
    const d = new Date(dateStr)
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    }
  } catch { }
  return dateStr
}

function formatPetAge(dob) {
  if (!dob) return ''
  try {
    const birth = new Date(dob)
    if (!Number.isNaN(birth.getTime())) {
      const now = new Date()
      let years = now.getFullYear() - birth.getFullYear()
      let months = now.getMonth() - birth.getMonth()
      if (months < 0) {
        years--
        months += 12
      }
      if (years > 0) return `${years} Year${years > 1 ? 's' : ''}`
      if (months > 0) return `${months} Month${months > 1 ? 's' : ''}`
      return 'Puppy / Kitten'
    }
  } catch { }
  return dob
}

// Canvas-based sharp image crop helper
const getCroppedImg = async (imageSrc, pixelCrop, fileName = 'boarding-image.jpg') => {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  if (imageSrc.startsWith('http')) {
    image.src = imageSrc.includes('?') ? `${imageSrc}&_cors=${Date.now()}` : `${imageSrc}?_cors=${Date.now()}`
  } else {
    image.src = imageSrc
  }

  await new Promise((resolve, reject) => {
    image.onload = resolve
    image.onerror = (e) => reject(new Error('Failed to load image for cropping: ' + (e?.message || 'cross-origin error')))
  })

  const maxDim = 1200
  let targetWidth = Math.round(pixelCrop.width)
  let targetHeight = Math.round(pixelCrop.height)
  if (targetWidth > maxDim || targetHeight > maxDim) {
    if (targetWidth >= targetHeight) {
      targetHeight = Math.round((targetHeight * maxDim) / targetWidth)
      targetWidth = maxDim
    } else {
      targetWidth = Math.round((targetWidth * maxDim) / targetHeight)
      targetHeight = maxDim
    }
  }

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = targetWidth
  canvas.height = targetHeight
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    targetWidth,
    targetHeight
  )

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Canvas export failed'))
        return
      }
      const baseName = (fileName || 'image').replace(/\.[^/.]+$/, '')
      resolve(new File([blob], `${baseName}-cropped.jpg`, { type: 'image/jpeg' }))
    }, 'image/jpeg', 0.90)
  })
}

let cachedBoardingData = null
let cachedBoardingTime = 0
const BOARDING_CACHE_TTL = 3 * 60 * 1000

export default function AdminBoarding() {
  const { user } = useAuth()
  const { sendNotification } = useNotifications()
  const navigate = useNavigate()
  const { boardingId } = useParams()
  const [searchParams] = useSearchParams()
  const targetBoardingId = boardingId || searchParams.get('id')

  const [bookings, setBookings] = useState(() => cachedBoardingData || [])
  const [loading, setLoading] = useState(() => !cachedBoardingData)
  const [updating, setUpdating] = useState(null)

  // Filters & Search state
  const [search, setSearch] = useState('')
  const [statusF, setStatusF] = useState('all')
  const [quickFilter, setQuickFilter] = useState('all') // 'all' | 'in_kennel' | 'arriving_today' | 'leaving_today'
  const [dateRangeF, setDateRangeF] = useState('all')
  const [customDateFrom, setCustomDateFrom] = useState('')
  const [customDateTo, setCustomDateTo] = useState('')
  const [petTypeF, setPetTypeF] = useState('all')
  const [customerF, setCustomerF] = useState('')
  const [amountRangeF, setAmountRangeF] = useState('all')
  const [sortBy, setSortBy] = useState('latest')
  const [showFilterDrawer, setShowFilterDrawer] = useState(false)

  // Modals state
  const [selectedBooking, setSelectedBooking] = useState(null)
  const [isEditing, setIsEditing] = useState(false)
  const [editForm, setEditForm] = useState(null)

  // Check-In Advance Payment & Special Food Modal state
  const [checkInModal, setCheckInModal] = useState(null)
  const [hasAdvancePayment, setHasAdvancePayment] = useState(null) // null | 'yes' | 'no'
  const [advanceAmountInput, setAdvanceAmountInput] = useState('')
  const [checkInFoodChargeInput, setCheckInFoodChargeInput] = useState('')
  const [checkInFoodTiming, setCheckInFoodTiming] = useState('check_in') // 'check_in' | 'checkout'

  // Checkout modal
  const [checkoutModal, setCheckoutModal] = useState(null)
  const [checkoutAmount, setCheckoutAmount] = useState('')
  const [checkoutFoodChargeInput, setCheckoutFoodChargeInput] = useState('')
  const [checkoutLateFeeInput, setCheckoutLateFeeInput] = useState('')
  const [isLateCheckOutDetected, setIsLateCheckOutDetected] = useState(false)
  const [actualCheckOutDate, setActualCheckOutDate] = useState('')
  const [actualCheckOutTime, setActualCheckOutTime] = useState('')

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelReason, setCancelReason] = useState('')

  // Settings modal
  const [showSettingsModal, setShowSettingsModal] = useState(false)
  const [showLandingEditor, setShowLandingEditor] = useState(false)
  const [savedSettings, setSavedSettings] = useState(null)
  const [settingsDraft, setSettingsDraft] = useState(null)
  const [uploadingBanner, setUploadingBanner] = useState(false)
  const [optimizingBanner, setOptimizingBanner] = useState(false)
  const [bannerUploadError, setBannerUploadError] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)
  const [termsViewMode, setTermsViewMode] = useState('items') // 'items' | 'text'

  // Cropper state for Boarding Visuals (Banner, Dog Avatar, Cat Avatar)
  const [cropData, setCropData] = useState(null) // { src, fileName, field, label, defaultAspect, shape }
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null)
  const [cropperAspect, setCropperAspect] = useState(1)
  const [uploadingImageField, setUploadingImageField] = useState(null)
  const [optimizingImageField, setOptimizingImageField] = useState(null)

  // UI state
  const [toastMessage, setToastMessage] = useState('')
  const [toastType, setToastType] = useState('success')
  const [adminWhatsappNumber, setAdminWhatsappNumber] = useState('')
  const [shopName, setShopName] = useState('Paw Paw Pet Grooming')
  const [shopAddress, setShopAddress] = useState('')

  // Prevent background scrolling while any modal/drawer is open
  useEffect(() => {
    const isAnyModalOpen = Boolean(
      selectedBooking ||
      showFilterDrawer ||
      checkInModal ||
      checkoutModal ||
      cancelTarget ||
      showSettingsModal
    )
    if (isAnyModalOpen) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = prev
      }
    }
  }, [selectedBooking, showFilterDrawer, checkInModal, checkoutModal, cancelTarget, showSettingsModal])

  const handleCloseDetails = useCallback(() => {
    setSelectedBooking(null)
    setIsEditing(false)
    if (targetBoardingId) {
      navigate('/admin/boarding')
    }
  }, [targetBoardingId, navigate])

  useEffect(() => {
    if (!targetBoardingId) return
    const match = bookings.find(b => b.id === targetBoardingId)
    if (match) {
      setSelectedBooking(match)
      setIsEditing(false)
    } else {
      getDoc(doc(db, 'boardingBookings', targetBoardingId)).then(snap => {
        if (snap.exists()) {
          setSelectedBooking({ id: snap.id, ...snap.data() })
          setIsEditing(false)
        }
      }).catch(err => console.error('Failed to load boarding booking:', err))
    }
  }, [targetBoardingId, bookings])

  const fetchBoardings = async (isBackground = false) => {
    const isFresh = cachedBoardingData && (Date.now() - cachedBoardingTime < BOARDING_CACHE_TTL)
    if (isFresh && !isBackground) {
      setBookings(cachedBoardingData)
      setLoading(false)
      return
    }

    if (!isBackground && !cachedBoardingData) {
      setLoading(true)
    }

    const safetyTimer = setTimeout(() => {
      setLoading(false)
    }, 4500)

    try {
      const q = query(collection(db, 'boardingBookings'), orderBy('createdAt', 'desc'), limit(250))
      const snap = await getDocs(q)
      const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      setBookings(rows)
      cachedBoardingData = rows
      cachedBoardingTime = Date.now()
      syncBoardingLiveStats(db, rows).catch(() => { })
    } catch {
      try {
        const snap2 = await getDocs(query(collection(db, 'boardingBookings'), limit(250)))
        const r = snap2.docs.map(d => ({ id: d.id, ...d.data() }))
        r.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
        setBookings(r)
        cachedBoardingData = r
        cachedBoardingTime = Date.now()
      } catch (err) {
        console.error('Fetch boarding error:', err)
      }
    } finally {
      clearTimeout(safetyTimer)
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchBoardings()
    fetchBusinessInfo(db).then(biz => {
      setAdminWhatsappNumber(biz.whatsappNumber || '')
      setShopName(biz.contact?.shopName || 'Paw Paw Pet Grooming')
      setShopAddress(biz.contact?.address || '')
    })
    fetchBoardingSettings(db).then(s => setSavedSettings(s))
  }, [])

  useEffect(() => {
    if (!toastMessage) return
    const t = window.setTimeout(() => setToastMessage(''), 3500)
    return () => window.clearTimeout(t)
  }, [toastMessage])

  const patchLocal = (id, patch) => {
    setBookings(prev => {
      const next = prev.map(b => b.id === id ? { ...b, ...patch } : b)
      cachedBoardingData = next
      return next
    })
    setSelectedBooking(prev => prev?.id === id ? { ...prev, ...patch } : prev)
  }

  const todayStr = useMemo(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  }, [])

  const inKennelCount = useMemo(() => {
    return bookings.filter(b => b.status === 'checked_in').length
  }, [bookings])

  const arrivingTodayCount = useMemo(() => {
    return bookings.filter(b => b.checkInDate === todayStr && b.status !== 'cancelled' && b.status !== 'checked_out').length
  }, [bookings, todayStr])

  const leavingTodayCount = useMemo(() => {
    return bookings.filter(b => b.checkOutDate === todayStr && b.status !== 'cancelled').length
  }, [bookings, todayStr])

  const hasActiveFilters = useMemo(() => {
    return (
      quickFilter !== 'all' ||
      statusF !== 'all' ||
      dateRangeF !== 'all' ||
      petTypeF !== 'all' ||
      customerF.trim() !== '' ||
      amountRangeF !== 'all' ||
      sortBy !== 'latest'
    )
  }, [quickFilter, statusF, dateRangeF, petTypeF, customerF, amountRangeF, sortBy])

  const clearAllFilters = () => {
    setQuickFilter('all')
    setStatusF('all')
    setDateRangeF('all')
    setCustomDateFrom('')
    setCustomDateTo('')
    setPetTypeF('all')
    setCustomerF('')
    setAmountRangeF('all')
    setSortBy('latest')
    setSearch('')
  }

  const filtered = useMemo(() => {
    let r = [...bookings]

    // Quick schedule run-sheet filters
    if (quickFilter === 'in_kennel') {
      r = r.filter(b => b.status === 'checked_in')
    } else if (quickFilter === 'arriving_today') {
      r = r.filter(b => b.checkInDate === todayStr && b.status !== 'cancelled')
    } else if (quickFilter === 'leaving_today') {
      r = r.filter(b => b.checkOutDate === todayStr && b.status !== 'cancelled')
    }

    // Status filter
    if (statusF !== 'all') {
      r = r.filter(b => String(b.status || '').toLowerCase() === statusF.toLowerCase())
    }

    // Pet Type
    if (petTypeF !== 'all') {
      r = r.filter(b => String(b.petType || '').toLowerCase() === petTypeF.toLowerCase())
    }

    // Customer name / email / phone
    if (customerF.trim()) {
      const s = customerF.toLowerCase()
      r = r.filter(b =>
        b.ownerName?.toLowerCase().includes(s) ||
        b.userEmail?.toLowerCase().includes(s) ||
        b.phone?.includes(s)
      )
    }

    // Search query
    if (search.trim()) {
      const s = search.toLowerCase()
      r = r.filter(b =>
        b.ownerName?.toLowerCase().includes(s) ||
        b.petName?.toLowerCase().includes(s) ||
        b.petBreed?.toLowerCase().includes(s) ||
        b.phone?.includes(s) ||
        b.id?.toLowerCase().includes(s)
      )
    }

    // Date Range
    if (dateRangeF !== 'all') {
      const now = new Date()
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      if (dateRangeF === 'today') {
        r = r.filter(b => b.checkInDate === todayStr || (b.checkInDate <= todayStr && b.checkOutDate >= todayStr))
      } else if (dateRangeF === 'week') {
        const nextWeek = new Date(now.getTime() + 7 * 86400000)
        const nextWeekStr = `${nextWeek.getFullYear()}-${String(nextWeek.getMonth() + 1).padStart(2, '0')}-${String(nextWeek.getDate()).padStart(2, '0')}`
        r = r.filter(b => b.checkInDate >= todayStr && b.checkInDate <= nextWeekStr)
      } else if (dateRangeF === 'month') {
        const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
        r = r.filter(b => b.checkInDate?.startsWith(currentMonth))
      } else if (dateRangeF === 'custom') {
        if (customDateFrom) r = r.filter(b => b.checkInDate >= customDateFrom)
        if (customDateTo) r = r.filter(b => b.checkInDate <= customDateTo)
      }
    }

    // Amount Range
    if (amountRangeF !== 'all') {
      r = r.filter(b => {
        const amt = Number(b.estimatedTotal || 0)
        if (amountRangeF === 'under_2000') return amt < 2000
        if (amountRangeF === '2000_5000') return amt >= 2000 && amt <= 5000
        if (amountRangeF === '5000_10000') return amt >= 5000 && amt <= 10000
        if (amountRangeF === 'above_10000') return amt > 10000
        return true
      })
    }

    // Sorting
    r.sort((a, b) => {
      if (sortBy === 'latest') {
        const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (new Date(a.createdAt || 0).getTime() || 0)
        const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (new Date(b.createdAt || 0).getTime() || 0)
        return tB - tA
      }
      if (sortBy === 'oldest') {
        const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (new Date(a.createdAt || 0).getTime() || 0)
        const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (new Date(b.createdAt || 0).getTime() || 0)
        return tA - tB
      }
      if (sortBy === 'checkin_asc') {
        return String(a.checkInDate || '').localeCompare(String(b.checkInDate || ''))
      }
      if (sortBy === 'checkin_desc') {
        return String(b.checkInDate || '').localeCompare(String(a.checkInDate || ''))
      }
      if (sortBy === 'amount_desc') {
        return (Number(b.estimatedTotal) || 0) - (Number(a.estimatedTotal) || 0)
      }
      if (sortBy === 'amount_asc') {
        return (Number(a.estimatedTotal) || 0) - (Number(b.estimatedTotal) || 0)
      }
      return 0
    })

    return r
  }, [bookings, quickFilter, todayStr, statusF, petTypeF, customerF, search, dateRangeF, customDateFrom, customDateTo, amountRangeF, sortBy])

  const stats = useMemo(() => {
    const total = bookings.length
    const checkedIn = bookings.filter(b => b.status === BOARDING_STATUS.CHECKED_IN).length
    const upcoming = bookings.filter(b => b.status === BOARDING_STATUS.CONFIRMED).length
    const pending = bookings.filter(b => b.status === BOARDING_STATUS.PENDING).length
    const completed = bookings.filter(b => b.status === BOARDING_STATUS.CHECKED_OUT)
    const revenue = completed.reduce((sum, b) => sum + (Number(b.amountCollected || b.estimatedTotal) || 0), 0)

    return { total, checkedIn, upcoming, pending, revenue }
  }, [bookings])

  // Confirm / Approve
  const handleConfirm = async (b) => {
    setUpdating(b.id)
    try {
      const patch = { status: BOARDING_STATUS.CONFIRMED, updatedAt: serverTimestamp(), confirmedAt: serverTimestamp() }
      await updateDoc(doc(db, 'boardingBookings', b.id), patch)
      patchLocal(b.id, { ...patch, updatedAt: new Date(), confirmedAt: new Date() })

      if (b.userId) {
        await sendNotification(b.userId, {
          userEmail: b.userEmail || b.customerEmail || b.email || '',
          title: 'Pet Boarding Confirmed!',
          message: `Your pet ${b.petName}'s stay from ${b.checkInDate} to ${b.checkOutDate} has been confirmed. We look forward to hosting them!`,
          type: 'boarding_confirmed',
          bookingId: b.id,
          actionUrl: '/my-bookings',
        })
      }
      setToastType('success')
      setToastMessage('Boarding request confirmed.')
    } catch {
      setToastType('error')
      setToastMessage('Could not confirm boarding.')
    }
    setUpdating(null)
  }

  // Open Check-In Dialog
  const openCheckInDialog = (b) => {
    setCheckInModal(b)
    setHasAdvancePayment(null)
    setAdvanceAmountInput('')
    setCheckInFoodChargeInput('')
    setCheckInFoodTiming('check_in')
  }

  // Confirm Check In (with advance payment & optional special food charge logic)
  const confirmCheckIn = async () => {
    if (!checkInModal) return
    setUpdating(checkInModal.id)
    try {
      const existingCollected = Number(checkInModal.amountCollected || 0)
      const advanceNow = hasAdvancePayment === 'yes' ? (Number(advanceAmountInput) || 0) : 0

      const isPawPawSpecialFood = Boolean(
        checkInModal.specialFoodRequired && checkInModal.specialFoodProvider === 'pawpaw'
      )
      const foodCharge = (isPawPawSpecialFood && Number(checkInFoodChargeInput) > 0)
        ? Math.round(Number(checkInFoodChargeInput))
        : 0
      const foodCollectedNow = (foodCharge > 0 && checkInFoodTiming === 'check_in') ? foodCharge : 0

      const newTotalCollected = existingCollected + advanceNow + foodCollectedNow
      const totalStayWithFood = Number(checkInModal.estimatedTotal || 0) + foodCharge

      const patch = {
        status: BOARDING_STATUS.CHECKED_IN,
        amountCollected: newTotalCollected,
        advanceAmount: (Number(checkInModal.advanceAmount || 0)) + advanceNow,
        updatedAt: serverTimestamp(),
        checkedInAt: serverTimestamp(),
      }

      if (foodCharge > 0) {
        patch.specialFoodCharge = foodCharge
        patch.specialFoodChargeRecordedAt = 'check_in'
        patch.specialFoodChargeCollectedAt = checkInFoodTiming
        patch.totalAmount = totalStayWithFood
      }

      await updateDoc(doc(db, 'boardingBookings', checkInModal.id), patch)
      patchLocal(checkInModal.id, { ...patch, updatedAt: new Date(), checkedInAt: new Date() })

      if (checkInModal.userId) {
        let msg = `${checkInModal.petName} is safely settled into their cozy suite.`
        if (advanceNow > 0 || foodCollectedNow > 0) {
          msg += ` Payment of ₹${money(advanceNow + foodCollectedNow)} recorded at check-in.`
        }
        await sendNotification(checkInModal.userId, {
          userEmail: checkInModal.userEmail || checkInModal.customerEmail || checkInModal.email || '',
          title: `${checkInModal.petName} has Checked In!`,
          message: msg,
          type: 'boarding_checked_in',
          bookingId: checkInModal.id,
          actionUrl: '/my-bookings',
        })
      }
      setToastType('success')
      let toast = `${checkInModal.petName} marked as checked in.`
      if (advanceNow > 0) toast += ` Advance: ₹${money(advanceNow)}.`
      if (foodCharge > 0) {
        toast += ` Special food charge: ₹${money(foodCharge)} (${checkInFoodTiming === 'check_in' ? 'Collected' : 'Due at checkout'}).`
      }
      setToastMessage(toast)
      setCheckInModal(null)
    } catch {
      setToastType('error')
      setToastMessage('Could not complete check-in.')
    }
    setUpdating(null)
  }

  // Check Out
  const openCheckOutModal = (b) => {
    setCheckoutModal(b)
    setCheckoutFoodChargeInput('')

    const now = new Date()
    const defaultDate = b.checkOutDate || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

    setActualCheckOutDate(defaultDate)
    setActualCheckOutTime(defaultTime)

    const standardOutTime = savedSettings?.checkOutTimeDefault || '11:00 PM'
    const isLate = computeIsLateCheckOut(defaultDate, defaultTime, b.checkOutDate, standardOutTime)
    setIsLateCheckOutDetected(isLate)

    const defaultLateFee = isLate ? (savedSettings?.lateCheckOutFee ?? 400) : 0
    setCheckoutLateFeeInput(isLate ? String(defaultLateFee) : '0')

    const recalculated = getRecalculatedStay(b, defaultDate)
    const previousCollected = Number(b.amountCollected || 0)
    const existingFoodCharge = Number(b.specialFoodCharge || 0)
    const discountAmt = Number(b.discountAmount || 0)
    const netBaseTotal = Math.max(0, recalculated.baseTotal - discountAmt)
    const totalStay = netBaseTotal + existingFoodCharge + defaultLateFee
    const remaining = Math.max(0, totalStay - previousCollected)
    setCheckoutAmount(String(remaining))
  }

  const handleActualCheckOutDateChange = (newDate) => {
    setActualCheckOutDate(newDate)
    recalcCheckoutCalculations(newDate, actualCheckOutTime)
  }

  const handleActualCheckOutTimeChange = (newTime) => {
    setActualCheckOutTime(newTime)
    recalcCheckoutCalculations(actualCheckOutDate, newTime)
  }

  const recalcCheckoutCalculations = (dateVal, timeVal) => {
    if (!checkoutModal) return
    const standardOutTime = savedSettings?.checkOutTimeDefault || '11:00 PM'
    const isLate = computeIsLateCheckOut(dateVal, timeVal, checkoutModal.checkOutDate, standardOutTime)
    setIsLateCheckOutDetected(isLate)

    const fee = isLate ? (savedSettings?.lateCheckOutFee ?? 400) : 0
    setCheckoutLateFeeInput(String(fee))

    const recalculated = getRecalculatedStay(checkoutModal, dateVal)

    const isPawPawFood = Boolean(
      checkoutModal.specialFoodRequired && checkoutModal.specialFoodProvider === 'pawpaw'
    )
    const alreadyFood = Number(checkoutModal.specialFoodCharge || 0)
    const isRecordedAtCheckIn = Boolean(
      checkoutModal.specialFoodChargeRecordedAt === 'check_in' || alreadyFood > 0
    )
    const effectiveFood = isRecordedAtCheckIn
      ? alreadyFood
      : ((isPawPawFood && Number(checkoutFoodChargeInput) > 0) ? Math.round(Number(checkoutFoodChargeInput)) : 0)

    const discountAmt = Number(checkoutModal.discountAmount || 0)
    const netBaseTotal = Math.max(0, recalculated.baseTotal - discountAmt)
    const newTotalStay = netBaseTotal + effectiveFood + fee
    const prevCollected = Number(checkoutModal.amountCollected || 0)
    setCheckoutAmount(String(Math.max(0, newTotalStay - prevCollected)))
  }

  const confirmCheckOut = async () => {
    if (!checkoutModal) return

    if (!actualCheckOutDate || !actualCheckOutTime) {
      setToastType('error')
      setToastMessage('Please enter both Actual Check-out Date and Time.')
      return
    }

    const recalculated = getRecalculatedStay(checkoutModal, actualCheckOutDate)
    const effectiveStayDays = recalculated.days
    const effectiveStayNights = recalculated.nights
    const effectiveBaseTotal = recalculated.baseTotal
    const discountAmt = Number(checkoutModal.discountAmount || 0)
    const netBaseTotal = Math.max(0, effectiveBaseTotal - discountAmt)

    const additionalAmt = Number(checkoutAmount) || 0
    const previousCollected = Number(checkoutModal.amountCollected || 0)
    const finalTotalCollected = previousCollected + additionalAmt

    setUpdating(checkoutModal.id)
    try {
      const isPawPawSpecialFood = Boolean(
        checkoutModal.specialFoodRequired && checkoutModal.specialFoodProvider === 'pawpaw'
      )
      const alreadyRecordedFoodCharge = Number(checkoutModal.specialFoodCharge || 0)
      const hasRecordedAtCheckIn = Boolean(
        checkoutModal.specialFoodChargeRecordedAt === 'check_in' || alreadyRecordedFoodCharge > 0
      )

      const newlyAddedFoodCharge = (!hasRecordedAtCheckIn && isPawPawSpecialFood && Number(checkoutFoodChargeInput) > 0)
        ? Math.round(Number(checkoutFoodChargeInput))
        : 0

      const effectiveFoodCharge = hasRecordedAtCheckIn ? alreadyRecordedFoodCharge : newlyAddedFoodCharge
      const effectiveLateFee = isLateCheckOutDetected ? Math.max(0, Math.round(Number(checkoutLateFeeInput) || 0)) : 0
      const finalTotalAmount = netBaseTotal + effectiveFoodCharge + effectiveLateFee

      const patch = {
        status: BOARDING_STATUS.CHECKED_OUT,
        stayDays: effectiveStayDays,
        stayNights: effectiveStayNights,
        originalSubtotal: effectiveBaseTotal,
        estimatedTotal: netBaseTotal,
        amountCollected: finalTotalCollected,
        totalAmount: finalTotalAmount,
        actualCheckOutDate: String(actualCheckOutDate).trim(),
        actualCheckOutTime: formatTime12Hour(actualCheckOutTime) || String(actualCheckOutTime).trim(),
        updatedAt: serverTimestamp(),
        checkedOutAt: serverTimestamp(),
      }

      if (effectiveLateFee > 0) {
        patch.lateCheckOutCharge = effectiveLateFee
        patch.lateCheckOutApplied = true
      } else {
        patch.lateCheckOutCharge = 0
        patch.lateCheckOutApplied = false
      }

      if (newlyAddedFoodCharge > 0) {
        patch.specialFoodCharge = newlyAddedFoodCharge
        patch.specialFoodChargeRecordedAt = 'checkout'
        patch.specialFoodChargeCollectedAt = 'checkout'
      } else if (hasRecordedAtCheckIn) {
        if (checkoutModal.specialFoodChargeCollectedAt === 'checkout' || !checkoutModal.specialFoodChargeCollectedAt) {
          patch.specialFoodChargeCollectedAt = 'checkout'
        }
      }

      await updateDoc(doc(db, 'boardingBookings', checkoutModal.id), patch)
      patchLocal(checkoutModal.id, { ...patch, updatedAt: new Date(), checkedOutAt: new Date() })

      if (checkoutModal.userId && !checkoutModal.superCoinsCredited) {
        try {
          const scSettings = await fetchSuperCoinSettings(db)
          const earnedCoins = calculateCoinsEarned(finalTotalCollected || netBaseTotal || 0, scSettings, 1)
          if (earnedCoins > 0) {
            await creditSuperCoins(db, {
              userId: checkoutModal.userId,
              coins: earnedCoins,
              bookingId: checkoutModal.id,
              serviceType: 'boarding',
              description: `Earned on Pet Boarding stay #${checkoutModal.id.slice(0, 6).toUpperCase()}`
            })
            await updateDoc(doc(db, 'boardingBookings', checkoutModal.id), {
              superCoinsCredited: true,
              superCoinsEarned: earnedCoins
            }).catch(() => { })
          }
        } catch (scErr) {
          console.warn('SuperCoins credit failed:', scErr)
        }
      }

      if (checkoutModal.userId) {
        await sendNotification(checkoutModal.userId, {
          userEmail: checkoutModal.userEmail || checkoutModal.customerEmail || checkoutModal.email || '',
          title: 'Pet Boarding Completed',
          message: `Thank you for trusting Paw Paw with ${checkoutModal.petName}'s stay! Hope to see them again soon.`,
          type: 'boarding_completed',
          bookingId: checkoutModal.id,
          actionUrl: '/my-bookings',
        })
      }
      setToastType('success')
      setToastMessage('Pet checked out and payment recorded.')
      setCheckoutModal(null)
    } catch {
      setToastType('error')
      setToastMessage('Could not complete check-out.')
    }
    setUpdating(null)
  }

  // Cancel / Reject
  const confirmCancel = async () => {
    if (!cancelTarget) return
    setUpdating(cancelTarget.id)
    try {
      const patch = {
        status: BOARDING_STATUS.CANCELLED,
        cancelledBy: 'admin',
        cancellationReason: cancelReason.trim() || 'Unavailable suite dates',
        updatedAt: serverTimestamp(),
        cancelledAt: serverTimestamp(),
      }
      await updateDoc(doc(db, 'boardingBookings', cancelTarget.id), patch)
      patchLocal(cancelTarget.id, { ...patch, updatedAt: new Date(), cancelledAt: new Date() })

      if (cancelTarget.userId) {
        await sendNotification(cancelTarget.userId, {
          userEmail: cancelTarget.userEmail || cancelTarget.customerEmail || cancelTarget.email || '',
          title: 'Boarding Request Cancelled',
          message: `Your boarding request for ${cancelTarget.petName} was cancelled by admin. Reason: ${cancelReason.trim() || 'Suite unavailable'}`,
          type: 'boarding_cancelled',
          bookingId: cancelTarget.id,
          actionUrl: '/my-bookings',
        })
      }
      setToastType('success')
      setToastMessage('Boarding request cancelled.')
      setCancelTarget(null)
      setCancelReason('')
    } catch {
      setToastType('error')
      setToastMessage('Could not cancel boarding request.')
    }
    setUpdating(null)
  }

  // Toggle bookings open/closed quickly from header pill (operates strictly on savedSettings)
  const toggleBookingsOpen = async () => {
    if (!savedSettings) return
    const nextVal = !(savedSettings.acceptBookings !== false)
    try {
      const updated = {
        ...savedSettings,
        acceptBookings: nextVal,
        updatedAt: serverTimestamp(),
      }
      await setDoc(doc(db, 'settings', 'boardingSettings'), updated, { merge: true })
      setSavedSettings(prev => ({ ...prev, acceptBookings: nextVal }))
      setToastType('success')
      setToastMessage(`Boarding bookings are now ${nextVal ? 'OPEN' : 'CLOSED'}.`)
    } catch {
      setToastType('error')
      setToastMessage('Could not update booking status.')
    }
  }

  // Open Settings Modal: loads fresh saved settings and initializes a local draft state
  const openSettingsModal = async () => {
    try {
      const current = await fetchBoardingSettings(db)
      setSavedSettings(current)
      setSettingsDraft({
        ...current,
        terms: Array.isArray(current.terms) && current.terms.length > 0 ? [...current.terms] : [...DEFAULT_BOARDING_TERMS],
        termsClosingMessage: current.termsClosingMessage || DEFAULT_BOARDING_TERMS_CLOSING,
      })
      setTermsViewMode('items')
      setShowSettingsModal(true)
    } catch {
      const fallback = savedSettings ? { ...savedSettings } : normalizeBoardingSettings({})
      setSettingsDraft({
        ...fallback,
        terms: Array.isArray(fallback.terms) && fallback.terms.length > 0 ? [...fallback.terms] : [...DEFAULT_BOARDING_TERMS],
        termsClosingMessage: fallback.termsClosingMessage || DEFAULT_BOARDING_TERMS_CLOSING,
      })
      setTermsViewMode('items')
      setShowSettingsModal(true)
    }
  }

  // Cancel / Close Settings Modal: discards uncommitted draft changes
  const closeSettingsModal = () => {
    setShowSettingsModal(false)
    setSettingsDraft(null)
  }

  // Helper functions for editing Pet Boarding Terms & Conditions in Settings Modal
  const handleAddTerm = () => {
    setSettingsDraft(p => ({
      ...p,
      terms: [...(p.terms || []), ''],
    }))
  }

  const handleUpdateTerm = (idx, val) => {
    setSettingsDraft(p => {
      const list = [...(p.terms || [])]
      list[idx] = val
      return { ...p, terms: list }
    })
  }

  const handleRemoveTerm = (idx) => {
    setSettingsDraft(p => {
      const list = (p.terms || []).filter((_, i) => i !== idx)
      return { ...p, terms: list }
    })
  }

  const handleMoveTerm = (idx, direction) => {
    setSettingsDraft(p => {
      const list = [...(p.terms || [])]
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1
      if (targetIdx < 0 || targetIdx >= list.length) return p
      const temp = list[idx]
      list[idx] = list[targetIdx]
      list[targetIdx] = temp
      return { ...p, terms: list }
    })
  }

  const handleResetTermsToDefault = () => {
    setSettingsDraft(p => ({
      ...p,
      terms: [...DEFAULT_BOARDING_TERMS],
      termsClosingMessage: DEFAULT_BOARDING_TERMS_CLOSING,
    }))
  }

  const handleRawTextChange = (text) => {
    const lines = text.split('\n')
    setSettingsDraft(p => ({
      ...p,
      terms: lines,
    }))
  }

  const onCropComplete = useCallback((_croppedArea, pixels) => {
    setCroppedAreaPixels(pixels)
  }, [])

  const handleSelectImageForCrop = (file, field, label, defaultAspect = 1, shape = 'rect') => {
    if (!file) return
    try {
      validateImageFile(file)
    } catch (err) {
      setBannerUploadError(err.message)
      return
    }
    setBannerUploadError('')

    const reader = new FileReader()
    reader.onload = () => {
      setCrop({ x: 0, y: 0 })
      setZoom(1)
      setCroppedAreaPixels(null)
      setCropperAspect(defaultAspect)
      setCropData({
        src: reader.result,
        fileName: file.name,
        field,
        label,
        defaultAspect,
        shape,
      })
    }
    reader.readAsDataURL(file)
  }

  const handleOpenExistingCropper = (imageUrl, field, label, defaultAspect = 1, shape = 'rect') => {
    if (!imageUrl) return
    setBannerUploadError('')
    setCrop({ x: 0, y: 0 })
    setZoom(1)
    setCroppedAreaPixels(null)
    setCropperAspect(defaultAspect)
    setCropData({
      src: imageUrl,
      fileName: `${field}.jpg`,
      field,
      label,
      defaultAspect,
      shape,
    })
  }

  const handleCropConfirm = async () => {
    if (!cropData || !croppedAreaPixels) return

    const { field, fileName, src, label } = cropData
    setUploadingImageField(field)
    setBannerUploadError('')

    try {
      const croppedFile = await getCroppedImg(src, croppedAreaPixels, fileName)

      const url = await uploadToCloudinary(croppedFile, {
        onOptimizeStart: () => setOptimizingImageField(field),
        onOptimizeEnd: () => setOptimizingImageField(null),
      })

      setSettingsDraft(p => ({ ...p, [field]: url }))
      setToastType('success')
      setToastMessage(`${label} cropped & uploaded! Click "Save Settings" to persist.`)
      setCropData(null)
      setCrop({ x: 0, y: 0 })
      setZoom(1)
    } catch (err) {
      setBannerUploadError(err.message || 'Image crop/upload failed. Please try again.')
    } finally {
      setOptimizingImageField(null)
      setUploadingImageField(null)
    }
  }

  const handleBannerUpload = async (file) => {
    if (!file) return
    try {
      validateImageFile(file)
    } catch (err) {
      setBannerUploadError(err.message)
      return
    }
    setBannerUploadError('')
    setUploadingBanner(true)
    try {
      const url = await uploadToCloudinary(file, {
        onOptimizeStart: () => setOptimizingBanner(true),
        onOptimizeEnd: () => setOptimizingBanner(false),
      })
      setSettingsDraft(p => ({ ...p, bannerImageUrl: url }))
      setToastType('success')
      setToastMessage('Boarding banner image uploaded. Click Save Settings to persist.')
    } catch (err) {
      setBannerUploadError(err.message || 'Image upload failed. Please try again.')
    } finally {
      setUploadingBanner(false)
      setOptimizingBanner(false)
    }
  }

  // Save Settings Modal: validates all fields and explicitly persists all settings at once
  const saveBoardingSettings = async () => {
    if (!settingsDraft) return

    const dogRate = Number(settingsDraft.dogDailyRate)
    const catRate = Number(settingsDraft.catDailyRate)
    const maxDog = Number(settingsDraft.maxDogCapacity)
    const maxCat = Number(settingsDraft.maxCatCapacity)

    if (isNaN(dogRate) || dogRate <= 0) {
      setToastType('error')
      setToastMessage('Please enter a valid Dog Daily Rate (greater than 0).')
      return
    }
    if (isNaN(catRate) || catRate <= 0) {
      setToastType('error')
      setToastMessage('Please enter a valid Cat Daily Rate (greater than 0).')
      return
    }
    if (isNaN(maxDog) || maxDog <= 0) {
      setToastType('error')
      setToastMessage('Please enter a valid Max Dog Capacity (at least 1).')
      return
    }
    if (isNaN(maxCat) || maxCat <= 0) {
      setToastType('error')
      setToastMessage('Please enter a valid Max Cat Capacity (at least 1).')
      return
    }

    // Validate Terms & Conditions are not empty
    const cleanedTerms = (settingsDraft.terms || [])
      .map(t => String(t || '').trim())
      .filter(Boolean)

    if (cleanedTerms.length === 0) {
      setToastType('error')
      setToastMessage('Terms & Conditions cannot be empty. Please include at least one term.')
      return
    }

    const lateFee = settingsDraft.lateCheckOutFee !== undefined && settingsDraft.lateCheckOutFee !== ''
      ? Math.max(0, Math.round(Number(settingsDraft.lateCheckOutFee)))
      : 400

    setSavingSettings(true)
    try {
      const payload = {
        ...settingsDraft,
        dogDailyRate: Math.round(dogRate),
        catDailyRate: Math.round(catRate),
        maxDogCapacity: Math.round(maxDog),
        maxCatCapacity: Math.round(maxCat),
        checkInTimeDefault: String(settingsDraft.checkInTimeDefault || '10:00 AM').trim(),
        checkOutTimeDefault: String(settingsDraft.checkOutTimeDefault || '11:00 PM').trim(),
        lateCheckOutFee: lateFee,
        bannerImageUrl: String(settingsDraft.bannerImageUrl || '').trim(),
        dogImageUrl: String(settingsDraft.dogImageUrl || '').trim(),
        catImageUrl: String(settingsDraft.catImageUrl || '').trim(),
        hostelAddress: String(settingsDraft.hostelAddress !== undefined && settingsDraft.hostelAddress !== null ? settingsDraft.hostelAddress : DEFAULT_HOSTEL_ADDRESS).trim(),
        hostelMapUrl: String(settingsDraft.hostelMapUrl !== undefined && settingsDraft.hostelMapUrl !== null ? settingsDraft.hostelMapUrl : DEFAULT_HOSTEL_MAP_URL).trim(),
        acceptBookings: settingsDraft.acceptBookings !== false,
        showNewBadge: settingsDraft.showNewBadge !== false,
        terms: cleanedTerms,
        termsClosingMessage: String(settingsDraft.termsClosingMessage || '').trim(),
        updatedAt: serverTimestamp(),
      }

      await setDoc(doc(db, 'settings', 'boardingSettings'), payload, { merge: true })

      const normalized = normalizeBoardingSettings(payload)
      setSavedSettings(normalized)
      setToastType('success')
      setToastMessage('Boarding settings & terms updated successfully.')
      setShowSettingsModal(false)
      setSettingsDraft(null)
    } catch (err) {
      console.error('Failed to save boarding settings:', err)
      setToastType('error')
      setToastMessage('Failed to save boarding settings. Please try again.')
    } finally {
      setSavingSettings(false)
    }
  }

  // Single Edit workflow in details modal
  const openEditMode = (b) => {
    setEditForm({ ...b })
    setIsEditing(true)
  }

  const saveReservationEdit = async () => {
    if (!editForm || !selectedBooking) return
    setUpdating(selectedBooking.id)
    try {
      const stayCalc = calculateBoardingStay(
        editForm.checkInDate,
        editForm.checkInTime,
        editForm.checkOutDate,
        editForm.checkOutTime,
        editForm.petType,
        {
          dogDailyRate: editForm.dailyRate || 800,
          catDailyRate: editForm.dailyRate || 600,
          otherDailyRate: editForm.dailyRate || 500,
        }
      )

      const estTotal = editForm.estimatedTotal !== undefined && editForm.estimatedTotal !== ''
        ? Number(editForm.estimatedTotal)
        : (stayCalc.estimatedTotal || 0)

      const foodCharge = Number(editForm.specialFoodCharge || 0)
      const lateFee = Number(editForm.lateCheckOutCharge || 0)
      const computedTotal = estTotal + foodCharge + lateFee
      const totalAmt = editForm.totalAmount !== undefined && editForm.totalAmount !== ''
        ? Number(editForm.totalAmount)
        : computedTotal

      const amtCollected = Number(editForm.amountCollected || 0)
      const advAmount = Number(editForm.advanceAmount || 0)

      const patch = {
        ...editForm,
        stayDays: stayCalc.days || editForm.stayDays || 1,
        stayNights: stayCalc.nights || editForm.stayNights || 0,
        dailyRate: Number(editForm.dailyRate) || stayCalc.dailyRate || 800,
        estimatedTotal: estTotal,
        totalAmount: totalAmt,
        amountCollected: amtCollected,
        advanceAmount: advAmount,
        specialFoodCharge: foodCharge,
        lateCheckOutCharge: lateFee,
        updatedAt: serverTimestamp(),
      }
      delete patch.id

      await updateDoc(doc(db, 'boardingBookings', selectedBooking.id), patch)
      const updated = { ...selectedBooking, ...patch, updatedAt: new Date() }
      patchLocal(selectedBooking.id, updated)
      setSelectedBooking(updated)
      setIsEditing(false)
      setToastType('success')
      setToastMessage('Reservation snapshot updated successfully.')
    } catch (err) {
      setToastType('error')
      setToastMessage('Could not save reservation changes.')
    }
    setUpdating(null)
  }

  return (
    <div className="admin-page">
      {toastMessage && (
        <div style={{ position: 'fixed', top: '18px', right: '18px', zIndex: 1400 }}>
          <Toast message={toastMessage} type={toastType} onClose={() => setToastMessage('')} />
        </div>
      )}

      {/* Header */}
      <div className="boarding-admin-header">
        <div className="header-title-group">
          <div className="header-icon-badge">
            <Building2 size={26} />
          </div>
          <div>
            <h1 className="header-title">Pet Boarding Reservations</h1>
          </div>
        </div>

        <div className="header-actions">
          <button onClick={() => setShowLandingEditor(true)} className="btn btn-secondary action-btn" title="Edit Hostel Landing Page & Photos">
            <Images size={14} />
            <span>Landing Page</span>
          </button>

          <button onClick={openSettingsModal} className="btn btn-secondary action-btn">
            <Settings size={14} />
            <span>Rates & Settings</span>
          </button>

          <button onClick={fetchBoardings} className="btn btn-secondary action-btn">
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary Cards: 4 in 1 single row */}
      <div className="boarding-stats-grid">
        <div className="boarding-stat-card stays">
          <div className="stat-card-head">
            <div className="stat-icon-box">
              <Calendar size={14} className="stat-icon" />
            </div>
            <span className="stat-label">Total Stays</span>
          </div>
          <div className="stat-val">{stats.total}</div>
        </div>

        <div className="boarding-stat-card checked-in">
          <div className="stat-card-head">
            <div className="stat-icon-box">
              <LogIn size={14} className="stat-icon" />
            </div>
            <span className="stat-label">Checked In</span>
          </div>
          <div className="stat-val">{stats.checkedIn}</div>
        </div>

        <div className="boarding-stat-card pending">
          <div className="stat-card-head">
            <div className="stat-icon-box">
              <Clock size={14} className="stat-icon" />
            </div>
            <span className="stat-label">Pending</span>
          </div>
          <div className="stat-val">{stats.pending}</div>
        </div>

        <div className="boarding-stat-card revenue">
          <div className="stat-card-head">
            <div className="stat-icon-box">
              <IndianRupee size={14} className="stat-icon" />
            </div>
            <span className="stat-label">Revenue</span>
          </div>
          <div className="stat-val revenue-val">₹{money(stats.revenue)}</div>
        </div>
      </div>

      {/* Search & Filter Bar: Single row with Search, Filters, and Latest First */}
      <div className="boarding-filter-bar">
        <div className="boarding-search-wrap">
          <Search size={15} className="search-icon" />
          <input
            className="input search-input"
            placeholder="Search by customer, pet, phone..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="search-clear-btn" onClick={() => setSearch('')}>
              <X size={13} />
            </button>
          )}
        </div>

        <button
          type="button"
          className={`boarding-filter-btn ${hasActiveFilters ? 'active' : ''}`}
          onClick={() => setShowFilterDrawer(true)}
        >
          <SlidersHorizontal size={14} />
          <span>Filters</span>
          {hasActiveFilters && <span className="active-filter-dot" />}
        </button>
      </div>

      {/* Quick Run Sheet Filter Pills */}
      <div className="admin-quick-filter-scroll" role="tablist" aria-label="Quick boarding schedule filter">
        <button
          type="button"
          className={`admin-quick-pill ${quickFilter === 'all' ? 'active' : ''}`}
          onClick={() => setQuickFilter('all')}
        >
          All Stays
        </button>
        <button
          type="button"
          className={`admin-quick-pill ${quickFilter === 'in_kennel' ? 'active' : ''}`}
          onClick={() => setQuickFilter(prev => prev === 'in_kennel' ? 'all' : 'in_kennel')}
          title="Pets currently checked in"
        >
          <Bed size={13} />
          <span>In Hostel Now</span>
          <span className="admin-quick-pill-count">{inKennelCount}</span>
        </button>
        <button
          type="button"
          className={`admin-quick-pill ${quickFilter === 'arriving_today' ? 'active' : ''}`}
          onClick={() => setQuickFilter(prev => prev === 'arriving_today' ? 'all' : 'arriving_today')}
          title="Pets arriving today"
        >
          <LogIn size={13} />
          <span>Arriving Today</span>
          <span className="admin-quick-pill-count">{arrivingTodayCount}</span>
        </button>
        <button
          type="button"
          className={`admin-quick-pill ${quickFilter === 'leaving_today' ? 'active' : ''}`}
          onClick={() => setQuickFilter(prev => prev === 'leaving_today' ? 'all' : 'leaving_today')}
          title="Pets checking out today"
        >
          <LogOut size={13} />
          <span>Leaving Today</span>
          <span className="admin-quick-pill-count">{leavingTodayCount}</span>
        </button>
      </div>

      {/* Booking count row */}
      <div className="boarding-count-row">
        <span className="boarding-results-count">
          <strong>{filtered.length}</strong> {filtered.length === 1 ? 'Booking' : 'Bookings'}
          {quickFilter !== 'all' && (
            <span style={{ marginLeft: '8px', fontSize: '12px', color: 'var(--accent)', fontWeight: 600 }}>
              ({quickFilter === 'in_kennel' ? 'Currently in facility' : quickFilter === 'arriving_today' ? "Today's check-ins" : "Today's check-outs"})
            </span>
          )}
        </span>
      </div>

      {/* Bookings List */}
      {loading ? (
        <Spinner text="Loading boarding reservations..." />
      ) : filtered.length === 0 ? (
        <div className="boarding-empty-state">
          <Building2 size={40} className="empty-icon" />
          <h3>No boarding requests found</h3>
          <p>
            {hasActiveFilters || search
              ? 'No reservations match your current filters. Try resetting filters.'
              : 'Reservations made by customers will appear here.'}
          </p>
          {(hasActiveFilters || search) && (
            <button type="button" className="btn btn-secondary" onClick={clearAllFilters} style={{ marginTop: '12px' }}>
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="boarding-cards-grid">
          {filtered.map(b => {
            const isPending = b.status === BOARDING_STATUS.PENDING
            const isConfirmed = b.status === BOARDING_STATUS.CONFIRMED
            const isCheckedIn = b.status === BOARDING_STATUS.CHECKED_IN
            const isCheckedOut = b.status === BOARDING_STATUS.CHECKED_OUT
            const isCancelled = b.status === BOARDING_STATUS.CANCELLED

            return (
              <div key={b.id} className="boarding-admin-card">
                <div className="boarding-card-top">
                  <div
                    className="boarding-card-pet-avatar"
                    onClick={() => { setSelectedBooking(b); setIsEditing(false) }}
                    style={{ cursor: 'pointer' }}
                  >
                    {b.petPhotoUrl ? (
                      <img
                        src={b.petPhotoUrl}
                        alt={b.petName}
                        onError={e => {
                          e.currentTarget.style.display = 'none'
                          if (e.currentTarget.nextSibling) e.currentTarget.nextSibling.style.display = 'flex'
                        }}
                      />
                    ) : null}
                    <div className="avatar-fallback" style={{ display: b.petPhotoUrl ? 'none' : 'flex' }}>
                      <PawPrint size={22} />
                    </div>
                  </div>

                  <div
                    className="boarding-card-header-info"
                    onClick={() => { setSelectedBooking(b); setIsEditing(false) }}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="boarding-card-title-row">
                      <strong className="boarding-card-pet-name">{b.petName}</strong>
                      <span className={`boarding-status-pill ${b.status || 'pending'}`}>
                        {statusLabel(b.status)}
                      </span>
                    </div>

                    <div className="boarding-card-breed">
                      {b.petType || 'Pet'} · {b.petBreed || 'Breed Not Specified'}
                    </div>

                    <div className="boarding-card-owner">
                      <span><User size={12} /> Owner: <strong>{b.ownerName}</strong></span>
                      {b.phone && <span><Phone size={12} /> {b.phone}</span>}
                    </div>
                  </div>

                  {/* Top-Right Edit Icon Button */}
                  <button
                    type="button"
                    className="boarding-card-edit-btn"
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedBooking(b)
                      openEditMode(b)
                    }}
                    aria-label={`Edit ${b.petName}'s reservation`}
                    title="Edit Reservation"
                  >
                    <Edit3 size={15} />
                  </button>
                </div>

                {/* Middle details strip: 2 columns, clean and uncrowded */}
                <div className="boarding-card-strip">
                  <div className="boarding-strip-item">
                    <div className="strip-icon-box">
                      <Calendar size={14} />
                    </div>
                    <div className="boarding-strip-text">
                      <span className="strip-label">Stay Schedule</span>
                      <strong className="strip-val">
                        {formatBoardingDate(b.checkInDate)} → {formatBoardingDate(b.actualCheckOutDate || b.checkOutDate)}
                      </strong>
                      <span className="strip-sub">
                        {b.stayDays || 1} Day(s)
                        {b.actualCheckOutDate && b.actualCheckOutDate !== b.checkOutDate && (
                          <span style={{ color: '#d97706', marginLeft: '4px', fontWeight: 600 }} title={`Scheduled: ${formatBoardingDate(b.checkOutDate)}`}>
                            (Actual)
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="boarding-strip-item">
                    <div className="strip-icon-box">
                      <IndianRupee size={14} />
                    </div>
                    <div className="boarding-strip-text">
                      <span className="strip-label">Total Amount</span>
                      <strong className="strip-val amount">
                        ₹{money(b.totalAmount || (Number(b.estimatedTotal || 0) + Number(b.specialFoodCharge || 0)))}
                      </strong>
                      {b.couponCode && (
                        <span style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: '3px', marginTop: '2px' }}>
                          <Tag size={10} /> {b.couponCode} (-₹{money(b.discountAmount || 0)})
                        </span>
                      )}
                      {b.superCoinsUsed > 0 && (
                        <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: '3px', marginTop: '2px' }}>
                          🪙 {b.superCoinsUsed} coins (-₹{money(b.superCoinsDiscount || b.superCoinsUsed)})
                        </span>
                      )}
                      {Number(b.specialFoodCharge || 0) > 0 && (
                        <span className="strip-sub" style={{ color: '#16a34a' }}>
                          inc. ₹{money(b.specialFoodCharge)} food
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Status-Specific Action Buttons */}
                <div className="boarding-card-actions">
                  {isPending && (
                    <>
                      <button
                        type="button"
                        className="card-action-btn confirm"
                        onClick={() => handleConfirm(b)}
                        disabled={updating === b.id}
                      >
                        <CheckCircle2 size={16} />
                        <span>{updating === b.id ? 'Confirming...' : 'Confirm Booking'}</span>
                      </button>
                      <button
                        type="button"
                        className="card-action-btn cancel"
                        onClick={() => setCancelTarget(b)}
                      >
                        <X size={16} />
                        <span>Cancel Request</span>
                      </button>
                    </>
                  )}

                  {isConfirmed && (
                    <>
                      <button
                        type="button"
                        className="card-action-btn checkin"
                        onClick={() => openCheckInDialog(b)}
                      >
                        <LogIn size={16} />
                        <span>Check In</span>
                      </button>
                      <button
                        type="button"
                        className="card-action-btn cancel"
                        onClick={() => setCancelTarget(b)}
                      >
                        <X size={16} />
                        <span>Cancel Request</span>
                      </button>
                    </>
                  )}

                  {isCheckedIn && (
                    <>
                      <button
                        type="button"
                        className="card-action-btn checkout"
                        onClick={() => openCheckOutModal(b)}
                      >
                        <LogOut size={16} />
                        <span>Check Out</span>
                      </button>
                      <button
                        type="button"
                        className="card-action-btn details"
                        onClick={() => { setSelectedBooking(b); setIsEditing(false) }}
                      >
                        <Eye size={15} />
                        <span>View Details</span>
                      </button>
                    </>
                  )}

                  {(isCheckedOut || isCancelled) && (
                    <>
                      <button
                        type="button"
                        className="card-action-btn details"
                        onClick={() => { setSelectedBooking(b); setIsEditing(false) }}
                      >
                        <Eye size={15} />
                        <span>View Details</span>
                      </button>
                      {(isCheckedOut || b.status === 'completed') && (
                        <button
                          type="button"
                          className="card-action-btn invoice"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            background: 'rgba(212, 175, 55, 0.12)',
                            color: 'var(--accent)',
                            border: '1px solid rgba(212, 175, 55, 0.3)',
                            fontWeight: 600,
                            cursor: 'pointer',
                            borderRadius: '8px',
                            padding: '6px 12px',
                            fontSize: '13px'
                          }}
                          onClick={() => navigate(`/admin/invoices?mode=boarding&id=${b.id}`)}
                          title="Invoice"
                        >
                          <ReceiptText size={15} />
                          <span>Invoice</span>
                        </button>
                      )}
                      {(b.phone || adminWhatsappNumber) && (
                        <a
                          href={getCustomerBoardingWhatsAppUrl(b, shopName, adminWhatsappNumber)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="card-action-btn whatsapp"
                          title={b.phone ? `WhatsApp customer: ${b.phone}` : 'Send details to WhatsApp'}
                        >
                          <MessageCircle size={15} />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ============================================================
          FILTERS & SORTING BOTTOM SHEET / MODAL
          ============================================================ */}
      {showFilterDrawer && (
        <div className="modal-overlay filter-drawer-overlay" onClick={() => setShowFilterDrawer(false)}>
          <div className="filters-bottom-sheet" onClick={e => e.stopPropagation()}>
            <div className="bottom-sheet-handle" />

            <div className="bottom-sheet-head">
              <div className="head-title">
                <SlidersHorizontal size={18} color="var(--accent)" />
                <h3>Filters & Sorting</h3>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowFilterDrawer(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="bottom-sheet-body">
              {/* Status pills */}
              <div className="filter-group">
                <label className="filter-label">Booking Status</label>
                <div className="filter-pills-row">
                  {STATUS_OPTS.map(st => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusF(st)}
                      className={`filter-pill-opt ${statusF === st ? 'active' : ''}`}
                    >
                      {statusLabel(st)}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2-col: Date range & Sort by */}
              <div className="filter-two-col">
                <div className="filter-group">
                  <label className="filter-label"><Calendar size={13} /> Date Range</label>
                  <select
                    className="input"
                    value={dateRangeF}
                    onChange={e => setDateRangeF(e.target.value)}
                  >
                    <option value="all">All Dates</option>
                    <option value="today">Today / Active Today</option>
                    <option value="week">Next 7 Days</option>
                    <option value="month">This Month</option>
                    <option value="custom">Custom Date Range</option>
                  </select>
                </div>

                <div className="filter-group">
                  <label className="filter-label"><ArrowUpDown size={13} /> Sort By</label>
                  <select
                    className="input"
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value)}
                  >
                    <option value="latest">Latest First</option>
                    <option value="oldest">Oldest First</option>
                    <option value="checkin_asc">Stay Date (Earliest)</option>
                    <option value="checkin_desc">Stay Date (Latest)</option>
                    <option value="amount_desc">Amount (High to Low)</option>
                    <option value="amount_asc">Amount (Low to High)</option>
                  </select>
                </div>
              </div>

              {dateRangeF === 'custom' && (
                <div className="filter-two-col" style={{ marginTop: '-6px' }}>
                  <div className="filter-group">
                    <label className="filter-label">From Date</label>
                    <input
                      type="date"
                      className="input"
                      value={customDateFrom}
                      onChange={e => setCustomDateFrom(e.target.value)}
                    />
                  </div>
                  <div className="filter-group">
                    <label className="filter-label">To Date</label>
                    <input
                      type="date"
                      className="input"
                      value={customDateTo}
                      onChange={e => setCustomDateTo(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {/* 3-col: Pet type, Customer, Amount Range */}
              <div className="filter-three-col">
                <div className="filter-group">
                  <label className="filter-label"><PawPrint size={13} /> Pet Type</label>
                  <select
                    className="input"
                    value={petTypeF}
                    onChange={e => setPetTypeF(e.target.value)}
                  >
                    <option value="all">All (Dog & Cat)</option>
                    <option value="Dog">Dogs Only</option>
                    <option value="Cat">Cats Only</option>
                  </select>
                </div>

                <div className="filter-group">
                  <label className="filter-label"><User size={13} /> Customer</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="Search customer..."
                    value={customerF}
                    onChange={e => setCustomerF(e.target.value)}
                  />
                </div>

                <div className="filter-group">
                  <label className="filter-label"><IndianRupee size={13} /> Amount Range</label>
                  <select
                    className="input"
                    value={amountRangeF}
                    onChange={e => setAmountRangeF(e.target.value)}
                  >
                    <option value="all">All Amounts</option>
                    <option value="under_2000">Under ₹2,000</option>
                    <option value="2000_5000">₹2,000 – ₹5,000</option>
                    <option value="5000_10000">₹5,000 – ₹10,000</option>
                    <option value="above_10000">Above ₹10,000</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="bottom-sheet-footer">
              <button type="button" className="btn btn-secondary" onClick={clearAllFilters}>
                <RefreshCw size={14} /> Clear All
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setShowFilterDrawer(false)}>
                <Check size={15} /> Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          BOARDING RESERVATION DETAILS MODAL (Matches Screenshot 1)
          ============================================================ */}
      {selectedBooking && (
        <div className="modal-overlay" onClick={handleCloseDetails}>
          <div className="boarding-details-modal" onClick={e => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="details-modal-header">
              {/* Row 1: Title on left, Close button on right */}
              <div className="details-header-top-row">
                <h2 className="details-title">
                  {isEditing ? 'Edit Boarding Reservation' : 'Boarding Reservation'}
                </h2>

                <button
                  type="button"
                  className="details-close-btn"
                  onClick={handleCloseDetails}
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Row 2: Status badge and Reservation ID on left, Quick Actions on right */}
              <div className="details-header-sub-row">
                <div className="details-header-badges">
                  <span className={`boarding-status-pill ${selectedBooking.status || 'pending'}`}>
                    {selectedBooking.status === 'checked_out' && <CheckCircle2 size={13} />}
                    {selectedBooking.status === 'checked_in' && <LogIn size={13} />}
                    {selectedBooking.status === 'confirmed' && <Check size={13} />}
                    {selectedBooking.status === 'cancelled' && <X size={13} />}
                    <span>{statusLabel(selectedBooking.status)}</span>
                  </span>
                  <span className="details-ref-id">{shortId(selectedBooking.id)}</span>
                </div>

                <div className="header-actions-row">
                  {!isEditing && (selectedBooking.status === 'checked_out' || selectedBooking.status === 'completed') && (
                    <button
                      type="button"
                      className="details-header-btn invoice"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: 'rgba(212, 175, 55, 0.12)',
                        color: 'var(--accent)',
                        border: '1px solid rgba(212, 175, 55, 0.3)',
                      }}
                      onClick={() => navigate(`/admin/invoices?mode=boarding&id=${selectedBooking.id}`)}
                      aria-label="Generate Invoice"
                    >
                      <ReceiptText size={14} /> <span>Invoice</span>
                    </button>
                  )}
                  {!isEditing && (selectedBooking.phone || adminWhatsappNumber) && (
                    <a
                      href={getCustomerBoardingWhatsAppUrl(selectedBooking, shopName, adminWhatsappNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="details-header-btn whatsapp"
                      aria-label="Send details to WhatsApp"
                      title={selectedBooking.phone ? `WhatsApp customer: ${selectedBooking.phone}` : 'Send details to WhatsApp'}
                    >
                      <MessageCircle size={14} /> <span>WhatsApp</span>
                    </a>
                  )}

                  {!isEditing ? (
                    <button
                      type="button"
                      className="details-header-btn edit"
                      onClick={() => openEditMode(selectedBooking)}
                      aria-label="Edit Reservation"
                    >
                      <Edit3 size={14} /> <span>Edit</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="details-header-btn cancel-edit"
                      onClick={() => setIsEditing(false)}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div className="details-modal-body">
              {!isEditing ? (
                <>
                  {/* CARD A: Pet & Owner Details */}
                  <div className="boarding-section-card">
                    <div className="section-card-header">
                      <div className="section-icon-wrap paw">
                        <PawPrint size={16} />
                      </div>
                      <h3>Pet & Owner Details</h3>
                    </div>

                    <div className="pet-hero-row">
                      <div className="pet-avatar-large">
                        {selectedBooking.petPhotoUrl ? (
                          <img
                            src={selectedBooking.petPhotoUrl}
                            alt={selectedBooking.petName}
                            onError={e => {
                              e.currentTarget.style.display = 'none'
                              if (e.currentTarget.nextSibling) e.currentTarget.nextSibling.style.display = 'flex'
                            }}
                          />
                        ) : null}
                        <div className="avatar-fallback" style={{ display: selectedBooking.petPhotoUrl ? 'none' : 'flex' }}>
                          <PawPrint size={24} />
                        </div>
                      </div>

                      <div className="pet-hero-info">
                        <strong className="pet-hero-name">{selectedBooking.petName || 'Pet'}</strong>
                        <div className="pet-hero-subtitle">
                          {selectedBooking.petType || 'Pet'} • {selectedBooking.petBreed || 'Breed Not Specified'}
                        </div>

                        <div className="pet-pills-row">
                          {selectedBooking.petGender && (
                            <span className="pet-pill">
                              <Users size={12} /> {selectedBooking.petGender}
                            </span>
                          )}
                          {selectedBooking.petDob && (
                            <span className="pet-pill">
                              <Calendar size={12} /> {formatPetAge(selectedBooking.petDob)}
                            </span>
                          )}
                          {selectedBooking.petWeight && (
                            <span className="pet-pill">
                              <Scale size={12} /> {selectedBooking.petWeight} kg
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="detail-two-col-grid">
                      <div className="detail-item">
                        <span className="detail-label"><User size={14} /> Owner Name</span>
                        <strong className="detail-val">{selectedBooking.ownerName || 'N/A'}</strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><ShieldCheck size={14} /> Emergency Contact</span>
                        <strong className="detail-val">
                          {selectedBooking.emergencyContactPhone
                            ? `${selectedBooking.emergencyContactName ? selectedBooking.emergencyContactName + ' ' : ''}(${selectedBooking.emergencyContactPhone})`
                            : 'None'}
                        </strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><Phone size={14} /> Phone Number</span>
                        <strong className="detail-val">{selectedBooking.phone || 'N/A'}</strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><Mail size={14} /> Email</span>
                        <strong className="detail-val email">{selectedBooking.userEmail || 'N/A'}</strong>
                      </div>
                    </div>
                  </div>

                  {/* CARD B: Health & Vaccinations */}
                  <div className="boarding-section-card">
                    <div className="section-card-header">
                      <div className="section-icon-wrap shield">
                        <ShieldCheck size={16} />
                      </div>
                      <h3>Health & Vaccinations</h3>
                    </div>

                    <div className="detail-two-col-grid">
                      <div className="detail-item">
                        <span className="detail-label"><Syringe size={14} /> Vaccination Status</span>
                        <span className="badge-vaccine">
                          {selectedBooking.vaccinationStatus || 'Fully Vaccinated'}
                        </span>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><Calendar size={14} /> Last Vaccination / Notes</span>
                        <strong className="detail-val">{selectedBooking.vaccinationNotes || 'None'}</strong>
                      </div>
                    </div>

                    <div className="detail-item full" style={{ marginTop: '12px' }}>
                      <span className="detail-label"><PlusSquare size={14} /> Medical Conditions / Medicines</span>
                      <strong className="detail-val">
                        {selectedBooking.medicalConditions || selectedBooking.medicines || selectedBooking.allergies || 'No'}
                      </strong>
                    </div>
                  </div>

                  {/* CARD C: Stay & Billing Details */}
                  <div className="boarding-section-card">
                    <div className="section-card-header">
                      <div className="section-icon-wrap calendar">
                        <Calendar size={16} />
                      </div>
                      <h3>Stay & Billing Details</h3>
                    </div>

                    <div className="stay-banner-strip">
                      <div className="stay-banner-item">
                        <span className="stay-label"><Calendar size={13} /> Check-In</span>
                        <strong className="stay-val">{formatBoardingDate(selectedBooking.checkInDate)}</strong>
                        <span className="stay-sub">{selectedBooking.checkInTime || '10:00 AM'}</span>
                      </div>

                      <div className="stay-arrow">
                        <ArrowRight size={18} />
                      </div>

                      <div className="stay-banner-item">
                        <span className="stay-label"><Calendar size={13} /> Check-Out</span>
                        <strong className="stay-val">
                          {formatBoardingDate(selectedBooking.actualCheckOutDate || selectedBooking.checkOutDate)}
                        </strong>
                        <span className="stay-sub">
                          {selectedBooking.actualCheckOutTime || selectedBooking.checkOutTime || '11:00 PM'}
                          {selectedBooking.actualCheckOutDate && selectedBooking.actualCheckOutDate !== selectedBooking.checkOutDate && (
                            <span style={{ color: '#d97706', display: 'block', fontSize: '10px', fontWeight: 600 }}>
                              (Sched: {formatBoardingDate(selectedBooking.checkOutDate)})
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="stay-banner-item total">
                        <span className="stay-label"><Moon size={13} /> Total Stay</span>
                        <strong className="stay-val duration">
                          {selectedBooking.stayDays || 1} Days
                        </strong>
                        <span className="stay-sub">({selectedBooking.stayNights || 0} Nights)</span>
                      </div>
                    </div>

                    {/* Hostel Drop-off & Pick-up Location */}
                    <div style={{
                      marginTop: '12px',
                      background: 'var(--card-bg, #F9FAFB)',
                      border: '1px solid var(--border-color, #E5E7EB)',
                      borderRadius: '10px',
                      padding: '11px 13px',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '10px',
                    }}>
                      <MapPin size={16} style={{ flexShrink: 0, marginTop: '2px', color: '#C08820' }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text, #1F2937)', marginBottom: '2px' }}>
                          Hostel Drop-off & Pick-up Location
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'var(--muted, #4B5563)', lineHeight: 1.45, marginBottom: '6px' }}>
                          {selectedBooking.hostelAddress || savedSettings?.hostelAddress || DEFAULT_HOSTEL_ADDRESS}
                        </div>
                        <a
                          href={selectedBooking.hostelMapUrl || (selectedBooking.hostelAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedBooking.hostelAddress)}` : (savedSettings?.hostelMapUrl || DEFAULT_HOSTEL_MAP_URL))}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontSize: '11.5px',
                            color: '#C08820',
                            fontWeight: 600,
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                          onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                          onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}
                        >
                          Get Directions / View on Google Maps →
                        </a>
                      </div>
                    </div>

                    <div className="billing-three-col-row">
                      <div className="billing-item">
                        <span className="billing-label"><Tag size={14} /> Daily Rate</span>
                        <strong className="billing-val">₹{money(selectedBooking.dailyRate || 800)}</strong>
                      </div>

                      {Number(selectedBooking.originalSubtotal || 0) > 0 && selectedBooking.couponCode && (
                        <div className="billing-item">
                          <span className="billing-label"><Receipt size={14} /> Subtotal</span>
                          <strong className="billing-val">₹{money(selectedBooking.originalSubtotal)}</strong>
                        </div>
                      )}

                      {selectedBooking.couponCode && (
                        <div className="billing-item">
                          <span className="billing-label"><Tag size={14} /> Coupon Applied</span>
                          <strong className="billing-val" style={{ color: '#10b981' }}>
                            {selectedBooking.couponCode} (-₹{money(selectedBooking.discountAmount || 0)})
                          </strong>
                        </div>
                      )}

                      {selectedBooking.superCoinsUsed > 0 && (
                        <div className="billing-item">
                          <span className="billing-label">🪙 SuperCoins Redeemed</span>
                          <strong className="billing-val" style={{ color: '#d97706' }}>
                            {selectedBooking.superCoinsUsed} coins (-₹{money(selectedBooking.superCoinsDiscount || selectedBooking.superCoinsUsed)})
                          </strong>
                        </div>
                      )}

                      <div className="billing-item">
                        <span className="billing-label"><Receipt size={14} /> Base Boarding Stay</span>
                        <strong className="billing-val estimated">₹{money(selectedBooking.estimatedTotal)}</strong>
                      </div>

                      {Number(selectedBooking.specialFoodCharge || 0) > 0 && (
                        <div className="billing-item">
                          <span className="billing-label"><Utensils size={14} /> Special Food Charge</span>
                          <strong className="billing-val" style={{ color: '#16a34a' }}>
                            +₹{money(selectedBooking.specialFoodCharge)}
                          </strong>
                          <span style={{ fontSize: '10.5px', color: 'var(--muted)', marginTop: '2px' }}>
                            {selectedBooking.specialFoodChargeCollectedAt === 'check_in' ? 'Collected at Check-In' : 'Collected at Checkout'}
                          </span>
                        </div>
                      )}

                      {Number(selectedBooking.lateCheckOutCharge || 0) > 0 && (
                        <div className="billing-item">
                          <span className="billing-label"><Clock size={14} /> Late Check-Out Fee</span>
                          <strong className="billing-val" style={{ color: '#d97706' }}>
                            +₹{money(selectedBooking.lateCheckOutCharge)}
                          </strong>
                          <span style={{ fontSize: '10.5px', color: 'var(--muted)', marginTop: '2px' }}>
                            Collected at Checkout
                          </span>
                        </div>
                      )}

                      {(Number(selectedBooking.specialFoodCharge || 0) > 0 || Number(selectedBooking.lateCheckOutCharge || 0) > 0) && (
                        <div className="billing-item">
                          <span className="billing-label"><Receipt size={14} /> Total Stay Amount</span>
                          <strong className="billing-val" style={{ color: 'var(--text)' }}>
                            ₹{money(selectedBooking.totalAmount || (Number(selectedBooking.estimatedTotal || 0) + Number(selectedBooking.specialFoodCharge || 0) + Number(selectedBooking.lateCheckOutCharge || 0)))}
                          </strong>
                        </div>
                      )}

                      <div className="billing-item">
                        <span className="billing-label"><Wallet size={14} /> Amount Collected</span>
                        <strong className="billing-val collected">₹{money(selectedBooking.amountCollected || 0)}</strong>
                      </div>

                      <div className="billing-item">
                        <span className="billing-label"><Receipt size={14} /> Remaining Balance</span>
                        <strong className="billing-val" style={{ color: Math.max(0, (Number(selectedBooking.totalAmount || (Number(selectedBooking.estimatedTotal || 0) + Number(selectedBooking.specialFoodCharge || 0) + Number(selectedBooking.lateCheckOutCharge || 0)))) - Number(selectedBooking.amountCollected || 0)) > 0 ? 'var(--accent)' : '#16a34a' }}>
                          ₹{money(Math.max(0, (Number(selectedBooking.totalAmount || (Number(selectedBooking.estimatedTotal || 0) + Number(selectedBooking.specialFoodCharge || 0) + Number(selectedBooking.lateCheckOutCharge || 0)))) - Number(selectedBooking.amountCollected || 0)))}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* CARD D: Food & Care Instructions */}
                  <div className="boarding-section-card">
                    <div className="section-card-header">
                      <div className="section-icon-wrap food">
                        <Utensils size={16} />
                      </div>
                      <h3>Food & Care Instructions</h3>
                    </div>

                    <div className="detail-two-col-grid care">
                      <div className="detail-item">
                        <span className="detail-label"><Utensils size={14} /> Regular Food</span>
                        <strong className="detail-val" style={{ color: '#16a34a' }}>
                          ✓ Included (Provided by Paw Paw)
                        </strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><Utensils size={14} /> Special Food Required</span>
                        <strong className="detail-val">
                          {selectedBooking.specialFoodRequired
                            ? 'Yes'
                            : (selectedBooking.specialFoodRequired === false ? 'No (Regular food fine)' : (selectedBooking.foodType || 'No'))}
                        </strong>
                      </div>

                      {selectedBooking.specialFoodRequired && (
                        <div className="detail-item">
                          <span className="detail-label"><Users size={14} /> Special Food Provider</span>
                          <strong className="detail-val">
                            {selectedBooking.specialFoodProvider === 'pawpaw'
                              ? 'Paw Paw will provide it'
                              : selectedBooking.specialFoodProvider === 'customer'
                                ? 'Owner will provide (No extra charge)'
                                : (selectedBooking.foodProvider || 'Owner')}
                          </strong>
                        </div>
                      )}

                      {selectedBooking.specialFoodRequired && (
                        <div className="detail-item">
                          <span className="detail-label"><Receipt size={14} /> Special Food Charge</span>
                          <strong className="detail-val" style={{ color: Number(selectedBooking.specialFoodCharge || 0) > 0 ? '#16a34a' : 'var(--text)' }}>
                            {Number(selectedBooking.specialFoodCharge || 0) > 0
                              ? `₹${money(selectedBooking.specialFoodCharge)} (${selectedBooking.specialFoodChargeCollectedAt === 'check_in' ? 'Collected at Check-In' : selectedBooking.specialFoodChargeCollectedAt === 'checkout' ? 'Collected at Checkout' : 'Recorded'})`
                              : selectedBooking.specialFoodProvider === 'customer'
                                ? '₹0 (Owner provides food)'
                                : 'Not recorded / To be confirmed by hostel'}
                          </strong>
                        </div>
                      )}

                      <div className="detail-item">
                        <span className="detail-label"><Clock size={14} /> Feeding Schedule</span>
                        <strong className="detail-val">{selectedBooking.feedingSchedule || 'Twice a day'}</strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><AlertCircle size={14} /> Food Allergies / Dislikes</span>
                        <strong className="detail-val">
                          {selectedBooking.foodAllergies || selectedBooking.allergies || 'None'}
                        </strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><Droplets size={14} /> Diet / Water Notes</span>
                        <strong className="detail-val">
                          {selectedBooking.specialDietInstructions || selectedBooking.waterInstructions || selectedBooking.dietInstructions || 'None'}
                        </strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><PawPrint size={14} /> Walking Routine</span>
                        <strong className="detail-val">{selectedBooking.walkingFrequency || '2 walks per day (Standard)'}</strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><Bed size={14} /> Sleeping Habits</span>
                        <strong className="detail-val">{selectedBooking.sleepingHabits || 'None'}</strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><Footprints size={14} /> Toilet Habits</span>
                        <strong className="detail-val">{selectedBooking.toiletHabits || 'Outdoor breaks'}</strong>
                      </div>

                      <div className="detail-item">
                        <span className="detail-label"><Users size={14} /> Behaviour around pets</span>
                        <strong className="detail-val">{selectedBooking.behaviorNotes || 'Friendly'}</strong>
                      </div>

                      <div className="detail-item full">
                        <span className="detail-label"><FileText size={14} /> Special Requests</span>
                        <strong className="detail-val">{selectedBooking.additionalInstructions || 'None'}</strong>
                      </div>

                      <div className="detail-item full">
                        <span className="detail-label"><ShieldCheck size={14} /> Terms & Conditions</span>
                        <strong className="detail-val" style={{ color: selectedBooking.termsAccepted ? '#16a34a' : 'var(--text)' }}>
                          {selectedBooking.termsAccepted ? (
                            <>
                              ✓ Accepted & Agreed by Customer at Booking
                              {selectedBooking.termsSnapshot?.length ? ` (${selectedBooking.termsSnapshot.length} conditions snapshotted)` : ''}
                            </>
                          ) : (
                            'Standard Paw Paw Boarding Terms'
                          )}
                        </strong>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                /* EDIT FORM — Essential Stay & Payment details only, ultra-compact matching details style */
                <div className="boarding-edit-form">
                  {/* COMPACT SUMMARY HERO */}
                  <div className="boarding-section-card" style={{ padding: '12px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                        <div style={{ width: '42px', height: '42px', borderRadius: '50%', overflow: 'hidden', flexShrink: 0, background: 'var(--accent-bg)', border: '1.5px solid var(--accent-border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {editForm.petPhotoUrl || selectedBooking.petPhotoUrl ? (
                            <img
                              src={editForm.petPhotoUrl || selectedBooking.petPhotoUrl}
                              alt={editForm.petName || 'Pet'}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              onError={e => {
                                e.currentTarget.style.display = 'none'
                                if (e.currentTarget.nextSibling) e.currentTarget.nextSibling.style.display = 'flex'
                              }}
                            />
                          ) : null}
                          <div style={{ display: (editForm.petPhotoUrl || selectedBooking.petPhotoUrl) ? 'none' : 'flex', color: 'var(--accent)' }}>
                            <PawPrint size={20} />
                          </div>
                        </div>

                        <div style={{ minWidth: 0 }}>
                          <strong style={{ fontSize: '15.5px', color: 'var(--text)', display: 'block', lineHeight: 1.2 }}>
                            {editForm.petName || selectedBooking.petName || 'Pet'}
                          </strong>
                          <div style={{ fontSize: '11.5px', color: 'var(--muted)', marginTop: '2px', lineHeight: 1.3 }}>
                            {editForm.petType || 'Pet'} {editForm.petBreed ? `• ${editForm.petBreed}` : ''}
                          </div>
                          <div style={{ fontSize: '11.5px', color: 'var(--text)', fontWeight: 600, marginTop: '1px' }}>
                            Owner: <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{editForm.ownerName || selectedBooking.ownerName || 'N/A'}</span>
                          </div>
                        </div>
                      </div>

                      {(editForm.phone || selectedBooking.phone) && (
                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-bg)', border: '1px solid var(--accent-border)', padding: '4px 10px', borderRadius: '999px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                          {editForm.phone || selectedBooking.phone}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* STAY DATES & TIMES (Side-by-side) */}
                  <div className="boarding-section-card">
                    <div className="section-card-header">
                      <div className="section-icon-wrap calendar">
                        <Calendar size={15} />
                      </div>
                      <h3>Stay Schedule & Dates</h3>
                    </div>

                    <div className="edit-form-grid">
                      <div>
                        <label className="edit-input-label">Check-In Date</label>
                        <input
                          type="date"
                          className="input"
                          value={editForm.checkInDate || ''}
                          onChange={e => setEditForm(p => ({ ...p, checkInDate: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="edit-input-label">Check-Out Date</label>
                        <input
                          type="date"
                          className="input"
                          value={editForm.checkOutDate || ''}
                          onChange={e => setEditForm(p => ({ ...p, checkOutDate: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="edit-input-label">Check-In Time</label>
                        <input
                          className="input"
                          value={editForm.checkInTime || '10:00 AM'}
                          onChange={e => setEditForm(p => ({ ...p, checkInTime: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="edit-input-label">Check-Out Time</label>
                        <input
                          className="input"
                          value={editForm.checkOutTime || '11:00 PM'}
                          onChange={e => setEditForm(p => ({ ...p, checkOutTime: e.target.value }))}
                        />
                      </div>
                      {/* Actual Check-out fields shown only when reservation is completed / checked-out */}
                      {(editForm.status === 'checked_out' || editForm.status === 'completed' || selectedBooking.status === 'checked_out' || selectedBooking.status === 'completed') && (
                        <>
                          <div>
                            <label className="edit-input-label">Actual Check-Out Date</label>
                            <input
                              type="date"
                              className="input"
                              value={editForm.actualCheckOutDate || ''}
                              onChange={e => setEditForm(p => ({ ...p, actualCheckOutDate: e.target.value }))}
                            />
                          </div>
                          <div>
                            <label className="edit-input-label">Actual Check-Out Time</label>
                            <input
                              className="input"
                              value={editForm.actualCheckOutTime || ''}
                              placeholder="e.g. 06:30 PM"
                              onChange={e => setEditForm(p => ({ ...p, actualCheckOutTime: e.target.value }))}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* BILLING & PAYMENT AMOUNTS (Side-by-side) */}
                  <div className="boarding-section-card">
                    <div className="section-card-header">
                      <div className="section-icon-wrap wallet">
                        <Wallet size={15} />
                      </div>
                      <h3>Billing & Payment Amounts</h3>
                    </div>

                    <div className="edit-form-grid">
                      <div>
                        <label className="edit-input-label">Daily Rate (₹)</label>
                        <input
                          type="number"
                          className="input"
                          value={editForm.dailyRate !== undefined ? editForm.dailyRate : 800}
                          onChange={e => setEditForm(p => ({ ...p, dailyRate: Number(e.target.value) }))}
                        />
                      </div>
                      <div>
                        <label className="edit-input-label">Base Stay Total (₹)</label>
                        <input
                          type="number"
                          className="input"
                          value={editForm.estimatedTotal !== undefined ? editForm.estimatedTotal : ''}
                          onChange={e => setEditForm(p => ({ ...p, estimatedTotal: e.target.value === '' ? '' : Number(e.target.value) }))}
                          placeholder="Auto-calculated from dates"
                        />
                      </div>
                      <div>
                        <label className="edit-input-label">Advance Paid (₹)</label>
                        <input
                          type="number"
                          className="input"
                          style={{ borderColor: 'rgba(212, 175, 55, 0.5)', fontWeight: 600 }}
                          value={editForm.advanceAmount !== undefined ? editForm.advanceAmount : (editForm.advancePaid || 0)}
                          onChange={e => setEditForm(p => ({ ...p, advanceAmount: Number(e.target.value) }))}
                          placeholder="Advance payment"
                        />
                      </div>
                      <div>
                        <label className="edit-input-label">Amount Collected (₹)</label>
                        <input
                          type="number"
                          className="input"
                          style={{ borderColor: '#16a34a', fontWeight: 700, color: '#16a34a' }}
                          value={editForm.amountCollected !== undefined ? editForm.amountCollected : 0}
                          onChange={e => setEditForm(p => ({ ...p, amountCollected: Number(e.target.value) }))}
                        />
                      </div>
                      <div>
                        <label className="edit-input-label">Special Food Charge (₹)</label>
                        <input
                          type="number"
                          className="input"
                          value={editForm.specialFoodCharge !== undefined ? editForm.specialFoodCharge : 0}
                          onChange={e => setEditForm(p => ({ ...p, specialFoodCharge: Number(e.target.value) }))}
                        />
                      </div>
                      <div>
                        <label className="edit-input-label">Late Checkout Charge (₹)</label>
                        <input
                          type="number"
                          className="input"
                          value={editForm.lateCheckOutCharge !== undefined ? editForm.lateCheckOutCharge : 0}
                          onChange={e => setEditForm(p => ({ ...p, lateCheckOutCharge: Number(e.target.value) }))}
                        />
                      </div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label className="edit-input-label">Total Amount (₹)</label>
                        <input
                          type="number"
                          className="input"
                          style={{ borderColor: 'var(--accent)', fontWeight: 700 }}
                          value={editForm.totalAmount !== undefined ? editForm.totalAmount : ''}
                          onChange={e => setEditForm(p => ({ ...p, totalAmount: e.target.value === '' ? '' : Number(e.target.value) }))}
                          placeholder="Final total"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer (Only shown when editing) */}
            {isEditing && (
              <div className="details-modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsEditing(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={updating === selectedBooking.id}
                  onClick={saveReservationEdit}
                >
                  {updating === selectedBooking.id ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          CHECK-IN MODAL: ADVANCE PAYMENT & SPECIAL FOOD WORKFLOW
          ============================================================ */}
      {checkInModal && (() => {
        const estTotal = Number(checkInModal.estimatedTotal || 0)
        const prevCollected = Number(checkInModal.amountCollected || 0)
        const advanceNow = hasAdvancePayment === 'yes' ? (Number(advanceAmountInput) || 0) : 0
        const isPawPawSpecialFood = Boolean(
          checkInModal.specialFoodRequired && checkInModal.specialFoodProvider === 'pawpaw'
        )
        const isCustomerSpecialFood = Boolean(
          checkInModal.specialFoodRequired && checkInModal.specialFoodProvider === 'customer'
        )
        const foodCharge = (isPawPawSpecialFood && Number(checkInFoodChargeInput) > 0)
          ? Math.round(Number(checkInFoodChargeInput))
          : 0
        const foodCollectedNow = (foodCharge > 0 && checkInFoodTiming === 'check_in') ? foodCharge : 0
        const totalStayWithFood = estTotal + foodCharge
        const totalCollectingNow = advanceNow + foodCollectedNow
        const newTotalCollected = prevCollected + totalCollectingNow
        const remainingBalance = Math.max(0, totalStayWithFood - newTotalCollected)

        return (
          <div className="modal-overlay" onClick={() => setCheckInModal(null)}>
            <div className="reschedule-modal-card" style={{ maxWidth: '480px', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
              <div className="reschedule-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <LogIn size={20} color="#0284c7" />
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Check In Pet — {checkInModal.petName}</h3>
                </div>
                <button type="button" className="icon-btn" onClick={() => setCheckInModal(null)}><X size={18} /></button>
              </div>

              <div style={{ padding: '6px 0 16px' }}>
                {/* 1. Food Arrangement Snapshot Card */}
                <div style={{
                  background: '#fefce8',
                  border: '1.5px solid #fef08a',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  marginBottom: '16px',
                  fontSize: '12.5px',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 800, color: '#854d0e', marginBottom: '8px' }}>
                    <Utensils size={14} color="#854d0e" />
                    <span>Food & Dietary Arrangement (Snapshot)</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                    <div>
                      <span style={{ fontSize: '11px', color: '#713f12', fontWeight: 700, display: 'block' }}>Regular Food:</span>
                      <strong style={{ color: '#16a34a' }}>✓ Included (Paw Paw)</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: '11px', color: '#713f12', fontWeight: 700, display: 'block' }}>Special Food:</span>
                      <strong style={{ color: checkInModal.specialFoodRequired ? '#b45309' : '#16a34a' }}>
                        {checkInModal.specialFoodRequired
                          ? (isPawPawSpecialFood ? 'Yes — Paw Paw will provide' : 'Yes — Owner will provide (₹0)')
                          : 'No (Regular food fine)'}
                      </strong>
                    </div>
                  </div>

                  {checkInModal.feedingSchedule && (
                    <div style={{ fontSize: '11.5px', color: '#713f12', marginBottom: '4px' }}>
                      <strong>Schedule:</strong> {checkInModal.feedingSchedule}
                    </div>
                  )}

                  {(checkInModal.foodAllergies || checkInModal.allergies) && (
                    <div style={{ fontSize: '11.5px', color: '#713f12', marginBottom: '4px' }}>
                      <strong>Allergies / Dislikes:</strong> {checkInModal.foodAllergies || checkInModal.allergies}
                    </div>
                  )}

                  {(checkInModal.specialDietInstructions || checkInModal.waterInstructions || checkInModal.dietInstructions) && (
                    <div style={{ fontSize: '11.5px', color: '#713f12' }}>
                      <strong>Diet / Water Notes:</strong> {checkInModal.specialDietInstructions || checkInModal.waterInstructions || checkInModal.dietInstructions}
                    </div>
                  )}
                </div>

                {/* 2. Special Food Charge Recording (Only if Paw Paw provides special food) */}
                {isPawPawSpecialFood && (
                  <div style={{
                    background: '#f0fdf4',
                    border: '1.5px solid #bbf7d0',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    marginBottom: '16px',
                  }}>
                    <label style={{ fontSize: '12px', fontWeight: 800, color: '#166534', display: 'block', marginBottom: '4px' }}>
                      Record Special Food Charge (Optional at Check-In)
                    </label>
                    <p style={{ fontSize: '11.5px', color: '#15803d', margin: '0 0 10px', lineHeight: 1.4 }}>
                      Customer requested Paw Paw to provide special food. Enter confirmed charge now, or leave blank if collecting at checkout.
                    </p>
                    <input
                      type="number"
                      min="0"
                      className="input"
                      value={checkInFoodChargeInput}
                      onChange={e => setCheckInFoodChargeInput(e.target.value)}
                      placeholder="Enter special food charge in ₹ (Optional)"
                    />

                    {Number(checkInFoodChargeInput) > 0 && (
                      <div style={{ marginTop: '10px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#166534', display: 'block', marginBottom: '6px' }}>
                          When will you collect this food charge?
                        </span>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                          <button
                            type="button"
                            className={`btn ${checkInFoodTiming === 'check_in' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setCheckInFoodTiming('check_in')}
                            style={{ fontSize: '11.5px', padding: '7px 8px', justifyContent: 'center' }}
                          >
                            Collect Now
                          </button>
                          <button
                            type="button"
                            className={`btn ${checkInFoodTiming === 'checkout' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setCheckInFoodTiming('checkout')}
                            style={{ fontSize: '11.5px', padding: '7px 8px', justifyContent: 'center' }}
                          >
                            Collect at Checkout
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Advance Payment Question */}
                <p style={{ fontSize: '14px', color: 'var(--text)', fontWeight: 600, margin: '0 0 10px' }}>
                  Have you collected any advance payment?
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                  <button
                    type="button"
                    className={`btn ${hasAdvancePayment === 'yes' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setHasAdvancePayment('yes')}
                    style={{ justifyContent: 'center', padding: '11px 14px', fontWeight: 700 }}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    className={`btn ${hasAdvancePayment === 'no' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => { setHasAdvancePayment('no'); setAdvanceAmountInput('') }}
                    style={{ justifyContent: 'center', padding: '11px 14px', fontWeight: 700 }}
                  >
                    No
                  </button>
                </div>

                {hasAdvancePayment === 'yes' && (
                  <div style={{ marginBottom: '14px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)', display: 'block', marginBottom: '6px' }}>
                      Advance Amount Collected (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      className="input"
                      value={advanceAmountInput}
                      onChange={e => setAdvanceAmountInput(e.target.value)}
                      placeholder="Enter advance amount, e.g. 2000"
                      autoFocus
                    />
                  </div>
                )}

                {/* 4. Payment Summary Before Saving */}
                {hasAdvancePayment !== null && (
                  <div style={{
                    background: 'var(--surface)',
                    border: '1.5px solid var(--border)',
                    borderRadius: '14px',
                    padding: '14px 16px',
                    fontSize: '12.5px',
                    display: 'grid',
                    gap: '8px',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                      <span>Original Boarding Stay:</span>
                      <strong style={{ color: 'var(--text)' }}>₹{money(estTotal)}</strong>
                    </div>

                    {foodCharge > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#166534' }}>
                        <span>Special Food Charge ({checkInFoodTiming === 'check_in' ? 'Collecting Now' : 'Due at Checkout'}):</span>
                        <strong>+₹{money(foodCharge)}</strong>
                      </div>
                    )}

                    {foodCharge > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '12px' }}>
                        <span>Total Stay (Boarding + Food):</span>
                        <strong style={{ color: 'var(--text)' }}>₹{money(totalStayWithFood)}</strong>
                      </div>
                    )}

                    {prevCollected > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                        <span>Existing Recorded Payment:</span>
                        <strong style={{ color: '#16a34a' }}>₹{money(prevCollected)}</strong>
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                      <span>Advance Collected Now:</span>
                      <strong style={{ color: hasAdvancePayment === 'yes' ? '#16a34a' : 'var(--text)' }}>
                        ₹{hasAdvancePayment === 'yes' ? money(advanceAmountInput || 0) : '0'}
                      </strong>
                    </div>

                    {foodCollectedNow > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                        <span>Food Charge Collected Now:</span>
                        <strong style={{ color: '#16a34a' }}>₹{money(foodCollectedNow)}</strong>
                      </div>
                    )}

                    <div style={{ borderTop: '1px dashed var(--border)', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                      <span style={{ color: 'var(--text)' }}>Resulting Total Collected:</span>
                      <span style={{ color: '#16a34a', fontSize: '14px' }}>
                        ₹{money(newTotalCollected)}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--muted)' }}>
                      <span>Remaining Balance:</span>
                      <span style={{ fontWeight: 700, color: 'var(--accent)' }}>
                        ₹{money(remainingBalance)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="reschedule-modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setCheckInModal(null)}>Cancel</button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ background: '#0284c7' }}
                  disabled={
                    hasAdvancePayment === null ||
                    (hasAdvancePayment === 'yes' && (!advanceAmountInput || Number(advanceAmountInput) <= 0)) ||
                    updating === checkInModal.id
                  }
                  onClick={confirmCheckIn}
                >
                  {updating === checkInModal.id ? 'Processing...' : 'Confirm Check-In'}
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ============================================================
          CHECKOUT MODAL
          ============================================================ */}
      {checkoutModal && (() => {
        const isPawPawFood = Boolean(
          checkoutModal.specialFoodRequired && checkoutModal.specialFoodProvider === 'pawpaw'
        )
        const isCustomerFood = Boolean(
          checkoutModal.specialFoodRequired && checkoutModal.specialFoodProvider === 'customer'
        )
        const alreadyRecordedCharge = Number(checkoutModal.specialFoodCharge || 0)
        const isRecordedAtCheckIn = Boolean(
          checkoutModal.specialFoodChargeRecordedAt === 'check_in' || alreadyRecordedCharge > 0
        )

        const newlyEnteredCharge = (!isRecordedAtCheckIn && isPawPawFood && Number(checkoutFoodChargeInput) > 0)
          ? Math.round(Number(checkoutFoodChargeInput))
          : 0

        const effectiveFoodCharge = isRecordedAtCheckIn ? alreadyRecordedCharge : newlyEnteredCharge
        const effectiveLateFee = isLateCheckOutDetected ? Math.max(0, Math.round(Number(checkoutLateFeeInput) || 0)) : 0

        const recalculatedStay = getRecalculatedStay(checkoutModal, actualCheckOutDate)
        const effectiveStayDays = recalculatedStay.days
        const effectiveStayNights = recalculatedStay.nights
        const effectiveBaseTotal = recalculatedStay.baseTotal
        const isStayRecalculated = recalculatedStay.isChanged
        const discountAmount = Number(checkoutModal.discountAmount || 0)
        const netBaseTotal = Math.max(0, effectiveBaseTotal - discountAmount)

        const totalStayAmount = netBaseTotal + effectiveFoodCharge + effectiveLateFee
        const previouslyCollected = Number(checkoutModal.amountCollected || 0)
        const additionalAtCheckout = Number(checkoutAmount) || 0
        const totalCollectedAfter = previouslyCollected + additionalAtCheckout
        const remainingBalance = Math.max(0, totalStayAmount - totalCollectedAfter)

        return (
          <div className="modal-overlay" onClick={() => setCheckoutModal(null)}>
            <div className="reschedule-modal-card" style={{ maxWidth: '480px', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
              <div className="reschedule-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <LogOut size={20} color="#16a34a" />
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Check Out Pet — {checkoutModal.petName}</h3>
                </div>
                <button type="button" className="icon-btn" onClick={() => setCheckoutModal(null)}><X size={18} /></button>
              </div>

              <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '4px 0 14px' }}>
                Confirm check-out for <strong>{checkoutModal.petName}</strong> and record final payment collected.
              </p>

              {/* Special Food Status / Input if Paw Paw provided and not yet recorded */}
              {isRecordedAtCheckIn ? (
                <div style={{
                  background: '#f0fdf4',
                  border: '1.5px solid #bbf7d0',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  marginBottom: '14px',
                  fontSize: '12px',
                  color: '#166534',
                }}>
                  <strong>Special Food Charge (Recorded at Check-In):</strong> ₹{money(alreadyRecordedCharge)}
                  <span style={{ display: 'block', fontSize: '11px', color: '#15803d', marginTop: '2px' }}>
                    {checkoutModal.specialFoodChargeCollectedAt === 'check_in'
                      ? 'Already collected at check-in.'
                      : 'Included in balance due for checkout collection.'}
                  </span>
                </div>
              ) : isPawPawFood ? (
                <div style={{
                  background: '#fefce8',
                  border: '1.5px solid #fef08a',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  marginBottom: '14px',
                }}>
                  <label style={{ fontSize: '12px', fontWeight: 800, color: '#854d0e', display: 'block', marginBottom: '4px' }}>
                    Record Special Food Charge (₹)
                  </label>
                  <p style={{ fontSize: '11.5px', color: '#713f12', margin: '0 0 8px', lineHeight: 1.4 }}>
                    Paw Paw provided special food for {checkoutModal.petName}. Enter the confirmed food charge below (or leave 0 if included).
                  </p>
                  <input
                    type="number"
                    min="0"
                    className="input"
                    value={checkoutFoodChargeInput}
                    onChange={e => {
                      const val = e.target.value
                      setCheckoutFoodChargeInput(val)
                      const extra = Number(val) || 0
                      const newRem = Math.max(0, (netBaseTotal + extra + effectiveLateFee) - previouslyCollected)
                      setCheckoutAmount(String(newRem))
                    }}
                    placeholder="Enter special food charge, e.g. 500"
                  />
                </div>
              ) : isCustomerFood ? (
                <div style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  marginBottom: '14px',
                  fontSize: '12px',
                  color: 'var(--muted)',
                }}>
                  Special Food Provider: <strong>Customer provided food (₹0 extra charge)</strong>
                </div>
              ) : null}

              {/* Actual Pet Check-out Section */}
              <div style={{
                background: 'var(--surface)',
                border: '1.5px solid var(--border)',
                borderRadius: '12px',
                padding: '12px 14px',
                marginBottom: '14px',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <CalendarCheck size={16} color="var(--accent)" />
                  <label style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text)', margin: 0 }}>
                    Actual Pet Check-out
                  </label>
                </div>
                <p style={{ fontSize: '11.5px', color: 'var(--muted)', margin: '0 0 10px', lineHeight: 1.4 }}>
                  Scheduled check-out: <strong>{checkoutModal.checkOutDate}</strong> ({checkoutModal.checkOutTime || savedSettings?.checkOutTimeDefault || '11:00 PM'}). Late deadline is <strong>{savedSettings?.checkOutTimeDefault || '11:00 PM'}</strong>.
                </p>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '10px',
                }}>
                  <div>
                    <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text)', display: 'block', marginBottom: '4px' }}>
                      Actual Check-out Date *
                    </label>
                    <input
                      type="date"
                      className="input"
                      required
                      min={checkoutModal.checkInDate || undefined}
                      value={actualCheckOutDate}
                      onChange={e => handleActualCheckOutDateChange(e.target.value)}
                      style={{ fontSize: '13px', padding: '8px 10px' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text)', display: 'block', marginBottom: '4px' }}>
                      Actual Check-out Time *
                    </label>
                    <input
                      type="time"
                      className="input"
                      required
                      value={actualCheckOutTime}
                      onChange={e => handleActualCheckOutTimeChange(e.target.value)}
                      style={{ fontSize: '13px', padding: '8px 10px' }}
                    />
                  </div>
                </div>

                <div style={{
                  marginTop: '10px',
                  padding: '8px 12px',
                  background: isStayRecalculated ? '#fefce8' : 'var(--card)',
                  border: isStayRecalculated ? '1.5px solid #fef08a' : '1px solid var(--border)',
                  borderRadius: '8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '12px',
                  flexWrap: 'wrap',
                  gap: '6px',
                }}>
                  <div>
                    <span style={{ color: 'var(--muted)', display: 'block', fontSize: '11px' }}>
                      {isStayRecalculated ? 'Stay Duration (Recalculated):' : 'Stay Duration:'}
                    </span>
                    <strong style={{ color: 'var(--text)' }}>
                      {effectiveStayDays} Day(s) ({effectiveStayNights} Night(s))
                    </strong>
                    {isStayRecalculated && (
                      <span style={{ color: '#854d0e', fontSize: '10.5px', display: 'block', fontWeight: 600 }}>
                        Scheduled was {checkoutModal.stayDays || 1} day(s)
                      </span>
                    )}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ color: 'var(--muted)', display: 'block', fontSize: '11px' }}>
                      Base Stay (@ ₹{money(recalculatedStay.dailyRate || checkoutModal.dailyRate || 800)}/day):
                    </span>
                    <strong style={{ color: isStayRecalculated ? '#854d0e' : 'var(--text)', fontSize: '13px' }}>
                      ₹{money(effectiveBaseTotal)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Late Check-out Section */}
              {isLateCheckOutDetected ? (
                <div style={{
                  background: '#fef3c7',
                  border: '1.5px solid #fde68a',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  marginBottom: '14px',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', flexWrap: 'wrap', gap: '6px' }}>
                    <label style={{ fontSize: '12.5px', fontWeight: 800, color: '#92400e', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={15} color="#b45309" /> Late Check-out Charge (₹)
                    </label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {Number(checkoutLateFeeInput) > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCheckoutLateFeeInput('0')
                            const newTotal = netBaseTotal + effectiveFoodCharge
                            setCheckoutAmount(String(Math.max(0, newTotal - previouslyCollected)))
                          }}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #d97706',
                            color: '#b45309',
                            fontSize: '11px',
                            fontWeight: 700,
                            borderRadius: '6px',
                            padding: '2px 8px',
                            cursor: 'pointer',
                          }}
                        >
                          Waive Fee (₹0)
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const fee = savedSettings?.lateCheckOutFee ?? 400
                            setCheckoutLateFeeInput(String(fee))
                            const newTotal = netBaseTotal + effectiveFoodCharge + fee
                            setCheckoutAmount(String(Math.max(0, newTotal - previouslyCollected)))
                          }}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #16a34a',
                            color: '#15803d',
                            fontSize: '11px',
                            fontWeight: 700,
                            borderRadius: '6px',
                            padding: '2px 8px',
                            cursor: 'pointer',
                          }}
                        >
                          Reset to ₹{savedSettings?.lateCheckOutFee ?? 400}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setIsLateCheckOutDetected(false)
                          setCheckoutLateFeeInput('0')
                          const newTotal = netBaseTotal + effectiveFoodCharge
                          setCheckoutAmount(String(Math.max(0, newTotal - previouslyCollected)))
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#78350f',
                          fontSize: '11px',
                          textDecoration: 'underline',
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <p style={{ fontSize: '11.5px', color: '#78350f', margin: '0 0 8px', lineHeight: 1.4 }}>
                    Actual pick-up ({actualCheckOutDate} at {formatTime12Hour(actualCheckOutTime) || actualCheckOutTime}) is after standard check-out deadline ({savedSettings?.checkOutTimeDefault || '11:00 PM'}) on scheduled date ({checkoutModal.checkOutDate}). Standard fee is shown below; you can edit or waive it.
                  </p>
                  <input
                    type="number"
                    min="0"
                    className="input"
                    value={checkoutLateFeeInput}
                    onChange={e => {
                      const val = e.target.value
                      setCheckoutLateFeeInput(val)
                      const lateFeeVal = Number(val) || 0
                      const newTotal = netBaseTotal + effectiveFoodCharge + lateFeeVal
                      setCheckoutAmount(String(Math.max(0, newTotal - previouslyCollected)))
                    }}
                    placeholder="Enter late check-out fee, e.g. 400"
                  />
                </div>
              ) : (
                <div style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  marginBottom: '14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '12px',
                  color: 'var(--muted)',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}>
                  <span>Check-out time: on schedule ({actualCheckOutDate} at {formatTime12Hour(actualCheckOutTime) || actualCheckOutTime}, at or before {savedSettings?.checkOutTimeDefault || '11:00 PM'}). Late fee not applied.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLateCheckOutDetected(true)
                      const fee = savedSettings?.lateCheckOutFee ?? 400
                      setCheckoutLateFeeInput(String(fee))
                      const newTotal = netBaseTotal + effectiveFoodCharge + fee
                      setCheckoutAmount(String(Math.max(0, newTotal - previouslyCollected)))
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent)',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                      padding: 0,
                    }}
                  >
                    Apply Late Fee
                  </button>
                </div>
              )}

              {/* Complete Breakdown matching requirements */}
              <div style={{
                background: 'var(--surface)',
                padding: '14px 16px',
                borderRadius: '14px',
                border: '1.5px solid var(--border)',
                marginBottom: '16px',
                fontSize: '12.5px',
                display: 'grid',
                gap: '8px',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                  <span>
                    Base Boarding Stay ({effectiveStayDays} Day{effectiveStayDays > 1 ? 's' : ''}):
                    {isStayRecalculated && (
                      <span style={{ fontSize: '10.5px', color: '#b45309', marginLeft: '4px', fontWeight: 600 }}>
                        (Recalculated)
                      </span>
                    )}
                  </span>
                  <strong style={{ color: 'var(--text)' }}>₹{money(effectiveBaseTotal)}</strong>
                </div>

                {discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a', fontWeight: 700 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Tag size={12} /> Offer Applied ({checkoutModal.couponCode || 'PROMO'}):
                    </span>
                    <strong>-₹{money(discountAmount)}</strong>
                  </div>
                )}

                {Number(checkoutModal.superCoinsUsed) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#d97706', fontWeight: 700 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      🪙 SuperCoins Redeemed ({checkoutModal.superCoinsUsed} coins):
                    </span>
                    <strong>-₹{money(checkoutModal.superCoinsDiscount || checkoutModal.superCoinsUsed)}</strong>
                  </div>
                )}

                {discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text)', fontWeight: 600 }}>
                    <span>Net Stay (After Discount):</span>
                    <strong>₹{money(netBaseTotal)}</strong>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', color: effectiveFoodCharge > 0 ? '#166534' : 'var(--muted)' }}>
                  <span>
                    Special-Food Charge:
                    {effectiveFoodCharge > 0 && (
                      <span style={{ fontSize: '11px', color: 'var(--muted)', marginLeft: '4px' }}>
                        ({isRecordedAtCheckIn ? 'Recorded at Check-In' : 'Adding at Checkout'})
                      </span>
                    )}
                  </span>
                  <strong>
                    {effectiveFoodCharge > 0 ? `+₹${money(effectiveFoodCharge)}` : '₹0'}
                  </strong>
                </div>

                {effectiveLateFee > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#b45309' }}>
                    <span>Late Check-out Charge:</span>
                    <strong>+₹{money(effectiveLateFee)}</strong>
                  </div>
                )}

                {(discountAmount > 0 || effectiveFoodCharge > 0 || effectiveLateFee > 0) && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text)', fontWeight: 700, borderTop: '1px dotted var(--border)', paddingTop: '6px' }}>
                    <span>Total Final Stay Amount:</span>
                    <span>₹{money(totalStayAmount)}</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                  <span>Previously Collected Payments (inc. Advance):</span>
                  <strong style={{ color: '#16a34a' }}>₹{money(previouslyCollected)}</strong>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                  <span>Additional Amount Collecting Now:</span>
                  <strong style={{ color: additionalAtCheckout > 0 ? '#16a34a' : 'var(--text)' }}>
                    ₹{money(additionalAtCheckout)}
                  </strong>
                </div>

                <div style={{ borderTop: '1px dashed var(--border)', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                  <span style={{ color: 'var(--text)' }}>Total Amount Collected After Checkout:</span>
                  <span style={{ color: '#16a34a', fontSize: '14px' }}>
                    ₹{money(totalCollectedAfter)}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--muted)' }}>
                  <span>Remaining Balance:</span>
                  <span style={{ fontWeight: 700, color: remainingBalance > 0 ? 'var(--accent)' : '#16a34a' }}>
                    ₹{money(remainingBalance)}
                  </span>
                </div>
              </div>

              {/* Amount collecting now input */}
              <div style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>
                    Amount Collecting Now at Check-Out (₹)
                  </label>
                  <button
                    type="button"
                    onClick={() => setCheckoutAmount(String(Math.max(0, totalStayAmount - previouslyCollected)))}
                    style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  >
                    Set to Balance Due (₹{money(Math.max(0, totalStayAmount - previouslyCollected))})
                  </button>
                </div>
                <input
                  className="input"
                  type="number"
                  min="0"
                  value={checkoutAmount}
                  onChange={e => setCheckoutAmount(e.target.value)}
                  placeholder="Enter amount collected at checkout"
                />
              </div>

              <div className="reschedule-modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setCheckoutModal(null)}>Cancel</button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={updating === checkoutModal.id}
                  onClick={confirmCheckOut}
                >
                  {updating === checkoutModal.id ? 'Processing...' : 'Confirm Check-Out'}
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ============================================================
          CANCEL REQUEST MODAL
          ============================================================ */}
      {cancelTarget && (
        <div className="modal-overlay" onClick={() => setCancelTarget(null)}>
          <div className="reschedule-modal-card" style={{ maxWidth: '440px' }} onClick={e => e.stopPropagation()}>
            <div className="reschedule-modal-header">
              <h3>Reject / Cancel Request</h3>
              <button type="button" className="icon-btn" onClick={() => setCancelTarget(null)}><X size={18} /></button>
            </div>
            <p style={{ fontSize: '13px', color: 'var(--muted)', marginBottom: '14px' }}>
              Are you sure you want to cancel the boarding request for <strong>{cancelTarget.petName}</strong>?
            </p>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)', display: 'block', marginBottom: '6px' }}>
                Cancellation Reason
              </label>
              <input
                className="input"
                value={cancelReason}
                onChange={e => setCancelReason(e.target.value)}
                placeholder="e.g. Suites fully occupied for requested dates"
              />
            </div>
            <div className="reschedule-modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setCancelTarget(null)}>Back</button>
              <button type="button" className="btn btn-primary" style={{ background: '#ef4444' }} onClick={confirmCancel}>
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          RATES & SETTINGS MODAL
          ============================================================ */}
      {showSettingsModal && settingsDraft && (
        <div className="modal-overlay" onClick={closeSettingsModal}>
          <div
            className="boarding-settings-modal-card"
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="boarding-settings-title"
          >
            {/* Modal Header */}
            <div className="boarding-settings-modal-header">
              <h3 id="boarding-settings-title">Boarding Rates & Settings</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={closeSettingsModal}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body (Vertically Scrollable) */}
            <div className="boarding-settings-modal-body">
              {/* Accept Bookings */}
              <div className="boarding-settings-toggle-card">
                <div className="boarding-settings-toggle-info">
                  <div className="boarding-settings-toggle-title">
                    Accept Boarding Bookings
                  </div>
                  <div className="boarding-settings-toggle-desc">
                    Allow customers to submit new pet boarding requests. When OFF, shows &ldquo;Boarding Bookings Temporarily Closed&rdquo;.
                  </div>
                </div>
                <input
                  type="checkbox"
                  id="acceptBookingsToggle"
                  checked={settingsDraft.acceptBookings !== false}
                  onChange={e => setSettingsDraft(p => ({ ...p, acceptBookings: e.target.checked }))}
                  className="boarding-settings-checkbox"
                  aria-label="Accept Boarding Bookings"
                />
              </div>

              {/* Show NEW Badge */}
              <div className="boarding-settings-toggle-card">
                <div className="boarding-settings-toggle-info">
                  <div className="boarding-settings-toggle-title">
                    <span>Show NEW Badge</span>
                    <span className="boarding-settings-new-badge">NEW</span>
                  </div>
                  <div className="boarding-settings-toggle-desc">
                    Display the golden &ldquo;NEW&rdquo; feature announcement badge at the top-right of the homepage boarding card.
                  </div>
                </div>
                <input
                  type="checkbox"
                  id="showNewBadgeToggle"
                  checked={settingsDraft.showNewBadge !== false}
                  onChange={e => setSettingsDraft(p => ({ ...p, showNewBadge: e.target.checked }))}
                  className="boarding-settings-checkbox"
                  aria-label="Show NEW Badge"
                />
              </div>

              {/* Daily Rates */}
              <div className="boarding-settings-section">
                <span className="boarding-settings-section-heading">
                  Daily Rates
                </span>
                <div className="boarding-settings-field-grid">
                  <div className="boarding-settings-field">
                    <label htmlFor="dogDailyRateInput">Dog Rate (₹/day)</label>
                    <input
                      id="dogDailyRateInput"
                      type="number"
                      min="1"
                      className="input"
                      value={settingsDraft.dogDailyRate ?? ''}
                      onChange={e => setSettingsDraft(p => ({ ...p, dogDailyRate: e.target.value === '' ? '' : Number(e.target.value) }))}
                    />
                  </div>
                  <div className="boarding-settings-field">
                    <label htmlFor="catDailyRateInput">Cat Rate (₹/day)</label>
                    <input
                      id="catDailyRateInput"
                      type="number"
                      min="1"
                      className="input"
                      value={settingsDraft.catDailyRate ?? ''}
                      onChange={e => setSettingsDraft(p => ({ ...p, catDailyRate: e.target.value === '' ? '' : Number(e.target.value) }))}
                    />
                  </div>
                </div>
              </div>

              {/* Room Capacity */}
              <div className="boarding-settings-section">
                <span className="boarding-settings-section-heading">
                  Room Capacity
                </span>
                <div className="boarding-settings-field-grid">
                  <div className="boarding-settings-field">
                    <label htmlFor="maxDogCapacityInput">Max Dog Capacity</label>
                    <input
                      id="maxDogCapacityInput"
                      type="number"
                      min="1"
                      className="input"
                      value={settingsDraft.maxDogCapacity ?? ''}
                      onChange={e => setSettingsDraft(p => ({ ...p, maxDogCapacity: e.target.value === '' ? '' : Number(e.target.value) }))}
                    />
                  </div>
                  <div className="boarding-settings-field">
                    <label htmlFor="maxCatCapacityInput">Max Cat Capacity</label>
                    <input
                      id="maxCatCapacityInput"
                      type="number"
                      min="1"
                      className="input"
                      value={settingsDraft.maxCatCapacity ?? ''}
                      onChange={e => setSettingsDraft(p => ({ ...p, maxCatCapacity: e.target.value === '' ? '' : Number(e.target.value) }))}
                    />
                  </div>
                </div>
              </div>

              {/* Standard Timings & Late Check-out Fee */}
              <div className="boarding-settings-section">
                <span className="boarding-settings-section-heading">
                  Standard Timings & Late Check-out Fee
                </span>
                <div className="boarding-settings-field-grid">
                  <div className="boarding-settings-field">
                    <label htmlFor="checkInTimeDefaultInput">Standard Check-in Time</label>
                    <select
                      id="checkInTimeDefaultInput"
                      className="input"
                      value={settingsDraft.checkInTimeDefault || '10:00 AM'}
                      onChange={e => setSettingsDraft(p => ({ ...p, checkInTimeDefault: e.target.value }))}
                    >
                      {TIME_SLOT_OPTIONS.map(slot => (
                        <option key={`in-${slot}`} value={slot}>{slot}</option>
                      ))}
                    </select>
                  </div>
                  <div className="boarding-settings-field">
                    <label htmlFor="checkOutTimeDefaultInput">Standard Check-out Time</label>
                    <select
                      id="checkOutTimeDefaultInput"
                      className="input"
                      value={settingsDraft.checkOutTimeDefault || '11:00 PM'}
                      onChange={e => setSettingsDraft(p => ({ ...p, checkOutTimeDefault: e.target.value }))}
                    >
                      {TIME_SLOT_OPTIONS.map(slot => (
                        <option key={`out-${slot}`} value={slot}>{slot}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div style={{ marginTop: '12px' }}>
                  <div className="boarding-settings-field">
                    <label htmlFor="lateCheckOutFeeInput">Late Check-out Fee (₹)</label>
                    <input
                      id="lateCheckOutFeeInput"
                      type="number"
                      min="0"
                      className="input"
                      placeholder="400"
                      value={settingsDraft.lateCheckOutFee ?? 400}
                      onChange={e => setSettingsDraft(p => ({
                        ...p,
                        lateCheckOutFee: e.target.value === '' ? '' : Math.max(0, Number(e.target.value)),
                      }))}
                    />
                    <span style={{ fontSize: '11px', color: 'var(--muted)', marginTop: '4px', display: 'block' }}>
                      Charged once per booking when pet is picked up after standard check-out time ({settingsDraft.checkOutTimeDefault || '11:00 PM'}).
                    </span>
                  </div>
                </div>
              </div>

              {/* Pet Boarding Hostel Address & Google Maps Location */}
              <div className="boarding-settings-section">
                <span className="boarding-settings-section-heading">
                  Boarding Hostel Address & Google Maps Location
                </span>
                <p style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '14px', lineHeight: 1.5 }}>
                  Set the hostel drop-off & pick-up location and Google Maps link. Any new boarding booking will automatically use this address and map link, while past bookings retain their original address.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div className="boarding-settings-field">
                    <label htmlFor="hostelAddressInput" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <MapPin size={14} color="#C08820" /> Boarding Hostel Address
                    </label>
                    <textarea
                      id="hostelAddressInput"
                      rows={3}
                      className="input"
                      style={{ resize: 'vertical', minHeight: '64px', fontSize: '13px', lineHeight: 1.45 }}
                      value={settingsDraft.hostelAddress ?? DEFAULT_HOSTEL_ADDRESS}
                      onChange={e => setSettingsDraft(p => ({ ...p, hostelAddress: e.target.value }))}
                      placeholder="Laxmi nagar, Abhinav College Rd, behind balaji microcraft works, Narhe, Pune, Maharashtra 411041"
                    />
                  </div>

                  <div className="boarding-settings-field">
                    <label htmlFor="hostelMapUrlInput" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <ExternalLink size={14} color="#C08820" /> Google Maps Link (URL)
                    </label>
                    <input
                      id="hostelMapUrlInput"
                      type="url"
                      className="input"
                      style={{ fontSize: '13px' }}
                      value={settingsDraft.hostelMapUrl ?? DEFAULT_HOSTEL_MAP_URL}
                      onChange={e => setSettingsDraft(p => ({ ...p, hostelMapUrl: e.target.value }))}
                      placeholder="https://maps.app.goo.gl/KpXjqso8nBE5q8Jf8?g_st=iw"
                    />
                    {Boolean(settingsDraft.hostelMapUrl) && (
                      <div style={{ marginTop: '6px' }}>
                        <a
                          href={settingsDraft.hostelMapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontSize: '11.5px',
                            color: '#C08820',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            textDecoration: 'none',
                          }}
                          onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                          onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}
                        >
                          <ExternalLink size={12} /> Test Google Maps Link in New Tab
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Pet Boarding Homepage Banner & Animal Avatars */}
              <div className="boarding-settings-section">
                <span className="boarding-settings-section-heading">
                  Boarding Banner & Animal Avatars
                </span>
                <p style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '14px', lineHeight: 1.5 }}>
                  Customize the suite banner and dog/cat pricing badge avatars shown on the homepage. If left empty, default handcrafted illustrations are used automatically.
                </p>

                {/* 1. Large Suite Banner */}
                <div style={{ background: '#FAF6ED', border: '1px solid #EADBBE', borderRadius: '12px', padding: '12px 14px', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)' }}>
                      Homepage Boarding Banner (Large Suite)
                    </span>
                    <span style={{ fontSize: '10px', fontWeight: 600, padding: '2px 8px', borderRadius: '12px', background: settingsDraft.bannerImageUrl ? '#ECFDF5' : '#F3F4F6', color: settingsDraft.bannerImageUrl ? '#059669' : '#6B7280' }}>
                      {settingsDraft.bannerImageUrl ? 'Custom Active' : 'Default Active'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', width: '130px', height: '82px', borderRadius: '10px', overflow: 'hidden', border: '1.5px solid var(--border)', background: '#FAF3E3', flexShrink: 0 }}>
                      <img
                        src={settingsDraft.bannerImageUrl || defaultBoardingHeroImg}
                        alt="Banner Preview"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={e => {
                          e.currentTarget.onerror = null
                          e.currentTarget.src = defaultBoardingHeroImg
                        }}
                      />
                    </div>

                    <div style={{ flex: 1, minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <label className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: uploadingImageField === 'bannerImageUrl' ? 'not-allowed' : 'pointer', fontSize: '11.5px', padding: '6px 10px' }}>
                          <Upload size={13} />
                          {uploadingImageField === 'bannerImageUrl' ? (optimizingImageField === 'bannerImageUrl' ? 'Optimizing...' : 'Uploading...') : 'Upload & Crop'}
                          <input
                            type="file"
                            accept={IMAGE_FILE_ACCEPT}
                            disabled={uploadingImageField !== null}
                            style={{ display: 'none' }}
                            onChange={e => {
                              if (e.target.files?.[0]) {
                                handleSelectImageForCrop(e.target.files[0], 'bannerImageUrl', 'Boarding Banner', 16 / 10, 'rect')
                                e.target.value = ''
                              }
                            }}
                          />
                        </label>

                        {settingsDraft.bannerImageUrl && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', padding: '6px 10px' }}
                              onClick={() => handleOpenExistingCropper(settingsDraft.bannerImageUrl, 'bannerImageUrl', 'Boarding Banner', 16 / 10, 'rect')}
                            >
                              <Crop size={13} /> Re-crop
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ color: '#ef4444', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', padding: '6px 8px' }}
                              onClick={() => setSettingsDraft(p => ({ ...p, bannerImageUrl: '' }))}
                            >
                              <Trash2 size={13} /> Reset
                            </button>
                          </>
                        )}
                      </div>
                      <span style={{ fontSize: '10.5px', color: 'var(--muted)' }}>
                        Recommended wide ratio (~16:10). Shown on homepage and service page.
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Dog Boarding Avatar */}
                <div style={{ background: '#FAF6ED', border: '1px solid #EADBBE', borderRadius: '12px', padding: '12px 14px', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--text)' }}>
                      🐶 Dog Boarding Avatar (Price Badge)
                    </span>
                    <span style={{ fontSize: '10px', fontWeight: 600, padding: '2px 8px', borderRadius: '12px', background: settingsDraft.dogImageUrl ? '#ECFDF5' : '#F3F4F6', color: settingsDraft.dogImageUrl ? '#059669' : '#6B7280' }}>
                      {settingsDraft.dogImageUrl ? 'Custom Active' : 'Default Active'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', width: '64px', height: '64px', borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--accent)', background: '#fff', flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
                      <img
                        src={settingsDraft.dogImageUrl || defaultDogAvatar}
                        alt="Dog Avatar Preview"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={e => {
                          e.currentTarget.onerror = null
                          e.currentTarget.src = defaultDogAvatar
                        }}
                      />
                    </div>

                    <div style={{ flex: 1, minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <label className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: uploadingImageField === 'dogImageUrl' ? 'not-allowed' : 'pointer', fontSize: '11.5px', padding: '6px 10px' }}>
                          <Upload size={13} />
                          {uploadingImageField === 'dogImageUrl' ? (optimizingImageField === 'dogImageUrl' ? 'Optimizing...' : 'Uploading...') : 'Upload & Crop'}
                          <input
                            type="file"
                            accept={IMAGE_FILE_ACCEPT}
                            disabled={uploadingImageField !== null}
                            style={{ display: 'none' }}
                            onChange={e => {
                              if (e.target.files?.[0]) {
                                handleSelectImageForCrop(e.target.files[0], 'dogImageUrl', 'Dog Boarding Avatar', 1, 'round')
                                e.target.value = ''
                              }
                            }}
                          />
                        </label>

                        {settingsDraft.dogImageUrl && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', padding: '6px 10px' }}
                              onClick={() => handleOpenExistingCropper(settingsDraft.dogImageUrl, 'dogImageUrl', 'Dog Boarding Avatar', 1, 'round')}
                            >
                              <Crop size={13} /> Re-crop
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ color: '#ef4444', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', padding: '6px 8px' }}
                              onClick={() => setSettingsDraft(p => ({ ...p, dogImageUrl: '' }))}
                            >
                              <Trash2 size={13} /> Reset
                            </button>
                          </>
                        )}
                      </div>
                      <span style={{ fontSize: '10.5px', color: 'var(--muted)' }}>
                        Square (1:1) avatar. Displayed inside the ₹{settingsDraft.dogDailyRate || 800}/day Dog Boarding pill.
                      </span>
                    </div>
                  </div>
                </div>

                {/* 3. Cat Boarding Avatar */}
                <div style={{ background: '#FAF6ED', border: '1px solid #EADBBE', borderRadius: '12px', padding: '12px 14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--text)' }}>
                      🐱 Cat Boarding Avatar (Price Badge)
                    </span>
                    <span style={{ fontSize: '10px', fontWeight: 600, padding: '2px 8px', borderRadius: '12px', background: settingsDraft.catImageUrl ? '#ECFDF5' : '#F3F4F6', color: settingsDraft.catImageUrl ? '#059669' : '#6B7280' }}>
                      {settingsDraft.catImageUrl ? 'Custom Active' : 'Default Active'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', width: '64px', height: '64px', borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--accent)', background: '#fff', flexShrink: 0, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
                      <img
                        src={settingsDraft.catImageUrl || defaultCatAvatar}
                        alt="Cat Avatar Preview"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={e => {
                          e.currentTarget.onerror = null
                          e.currentTarget.src = defaultCatAvatar
                        }}
                      />
                    </div>

                    <div style={{ flex: 1, minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <label className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: uploadingImageField === 'catImageUrl' ? 'not-allowed' : 'pointer', fontSize: '11.5px', padding: '6px 10px' }}>
                          <Upload size={13} />
                          {uploadingImageField === 'catImageUrl' ? (optimizingImageField === 'catImageUrl' ? 'Optimizing...' : 'Uploading...') : 'Upload & Crop'}
                          <input
                            type="file"
                            accept={IMAGE_FILE_ACCEPT}
                            disabled={uploadingImageField !== null}
                            style={{ display: 'none' }}
                            onChange={e => {
                              if (e.target.files?.[0]) {
                                handleSelectImageForCrop(e.target.files[0], 'catImageUrl', 'Cat Boarding Avatar', 1, 'round')
                                e.target.value = ''
                              }
                            }}
                          />
                        </label>

                        {settingsDraft.catImageUrl && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', padding: '6px 10px' }}
                              onClick={() => handleOpenExistingCropper(settingsDraft.catImageUrl, 'catImageUrl', 'Cat Boarding Avatar', 1, 'round')}
                            >
                              <Crop size={13} /> Re-crop
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ color: '#ef4444', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', padding: '6px 8px' }}
                              onClick={() => setSettingsDraft(p => ({ ...p, catImageUrl: '' }))}
                            >
                              <Trash2 size={13} /> Reset
                            </button>
                          </>
                        )}
                      </div>
                      <span style={{ fontSize: '10.5px', color: 'var(--muted)' }}>
                        Square (1:1) avatar. Displayed inside the ₹{settingsDraft.catDailyRate || 600}/day Cat Boarding pill.
                      </span>
                    </div>
                  </div>
                </div>

                {bannerUploadError && (
                  <span style={{ fontSize: '12px', color: '#ef4444', fontWeight: 500, display: 'block', marginTop: '8px' }}>
                    {bannerUploadError}
                  </span>
                )}
              </div>

              {/* Pet Boarding Terms & Conditions */}
              <div className="boarding-settings-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                  <span className="boarding-settings-section-heading" style={{ margin: 0 }}>
                    Pet Boarding Terms & Conditions
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className={`btn ${termsViewMode === 'items' ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ padding: '4px 10px', fontSize: '11.5px', height: '28px' }}
                      onClick={() => setTermsViewMode('items')}
                    >
                      Bullet Items ({(settingsDraft.terms || []).length})
                    </button>
                    <button
                      type="button"
                      className={`btn ${termsViewMode === 'text' ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ padding: '4px 10px', fontSize: '11.5px', height: '28px' }}
                      onClick={() => setTermsViewMode('text')}
                    >
                      Multiline Text
                    </button>
                  </div>
                </div>

                <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '0 0 12px', lineHeight: 1.45 }}>
                  These terms are presented to customers on Step 5 (Review & Confirm) for mandatory acceptance. You can edit, add, remove, and reorder bullet points.
                </p>

                {termsViewMode === 'items' ? (
                  <div style={{ display: 'grid', gap: '10px' }}>
                    {(settingsDraft.terms || []).map((term, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          gap: '8px',
                          alignItems: 'flex-start',
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          borderRadius: '10px',
                          padding: '10px 12px',
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 800,
                            fontSize: '11.5px',
                            color: '#C08820',
                            marginTop: '6px',
                            minWidth: '24px',
                          }}
                        >
                          #{idx + 1}
                        </span>

                        <textarea
                          rows={2}
                          className="input"
                          style={{
                            flex: 1,
                            fontSize: '12.5px',
                            lineHeight: 1.4,
                            padding: '8px 10px',
                            minHeight: '48px',
                            resize: 'vertical',
                          }}
                          value={term}
                          onChange={e => handleUpdateTerm(idx, e.target.value)}
                          placeholder={`Enter term #${idx + 1}...`}
                        />

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: '26px', height: '26px', padding: 0 }}
                            disabled={idx === 0}
                            onClick={() => handleMoveTerm(idx, 'up')}
                            title="Move up"
                          >
                            <ChevronUp size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: '26px', height: '26px', padding: 0 }}
                            disabled={idx === (settingsDraft.terms || []).length - 1}
                            onClick={() => handleMoveTerm(idx, 'down')}
                            title="Move down"
                          >
                            <ChevronDown size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: '26px', height: '26px', padding: 0, color: '#ef4444' }}
                            onClick={() => handleRemoveTerm(idx)}
                            title="Delete term"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: '12px', padding: '7px 12px', gap: '5px' }}
                        onClick={handleAddTerm}
                      >
                        <Plus size={14} /> Add Another Term
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: '11.5px', padding: '7px 12px', color: 'var(--muted)' }}
                        onClick={handleResetTermsToDefault}
                      >
                        Reset to Official Defaults
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <textarea
                      rows={12}
                      className="input"
                      style={{
                        width: '100%',
                        fontSize: '12.5px',
                        lineHeight: 1.5,
                        padding: '10px 12px',
                        fontFamily: 'inherit',
                      }}
                      value={(settingsDraft.terms || []).join('\n')}
                      onChange={e => handleRawTextChange(e.target.value)}
                      placeholder="Enter one term per line..."
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '11px', color: 'var(--muted)' }}>
                      <span>Each line represents an individual bullet point.</span>
                      <button
                        type="button"
                        style={{ background: 'none', border: 'none', color: '#C08820', cursor: 'pointer', padding: 0, fontSize: '11px', fontWeight: 600 }}
                        onClick={handleResetTermsToDefault}
                      >
                        Reset to Defaults
                      </button>
                    </div>
                  </div>
                )}

                {/* Closing Message */}
                <div style={{ marginTop: '14px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)', display: 'block', marginBottom: '6px' }}>
                    Closing Message / Note
                  </label>
                  <input
                    type="text"
                    className="input"
                    value={settingsDraft.termsClosingMessage ?? ''}
                    onChange={e => setSettingsDraft(p => ({ ...p, termsClosingMessage: e.target.value }))}
                    placeholder="e.g. Your pet's safety, comfort, and happiness are our priority! ❤️🐶🐱"
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer (Pinned at Bottom, Never Overlaps Content) */}
            <div className="boarding-settings-modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={closeSettingsModal}
                disabled={savingSettings}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={savingSettings}
                onClick={saveBoardingSettings}
              >
                {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Crop Modal for Pet Boarding Visuals */}
      {cropData && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            backdropFilter: 'blur(4px)',
            zIndex: 10005,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={() => !uploadingImageField && setCropData(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '600px',
              background: '#FCFAF6',
              borderRadius: '16px',
              border: '1.5px solid #EADBBE',
              boxShadow: '0 24px 48px rgba(0,0,0,0.35)',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: '92vh',
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid #EADBBE',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#FAF5EC',
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontFamily: '"Playfair Display",serif', fontSize: '18px', fontWeight: 800, color: 'var(--text)' }}>
                  {cropData.label}
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '12px', color: 'var(--muted)' }}>
                  Drag to frame, pinch or use slider to zoom.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCropData(null)}
                disabled={uploadingImageField !== null}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--muted)',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  borderRadius: '50%',
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Aspect Ratio Buttons (for Banner only, avatar is 1:1) */}
            {cropData.field === 'bannerImageUrl' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 20px',
                  background: '#fff',
                  borderBottom: '1px solid #F0E6D2',
                  overflowX: 'auto',
                }}
              >
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--muted)' }}>
                  Aspect:
                </span>
                {[
                  { label: '16:10 (Default)', val: 16 / 10 },
                  { label: '16:9 (Wide)', val: 16 / 9 },
                  { label: '4:3', val: 4 / 3 },
                  { label: 'Free', val: undefined },
                ].map(opt => {
                  const active = cropperAspect === opt.val || (cropperAspect === undefined && opt.val === undefined)
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setCropperAspect(opt.val)}
                      style={{
                        border: active ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                        background: active ? 'var(--accent)' : 'var(--surface)',
                        color: active ? '#fff' : 'var(--text)',
                        borderRadius: '20px',
                        padding: '4px 12px',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Cropper Canvas */}
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: '360px',
                background: '#1A1412',
              }}
            >
              <Cropper
                image={cropData.src}
                crop={crop}
                zoom={zoom}
                aspect={cropperAspect}
                cropShape={cropData.shape === 'round' ? 'round' : 'rect'}
                showGrid={cropData.shape !== 'round'}
                onCropChange={setCrop}
                onCropComplete={onCropComplete}
                onZoomChange={setZoom}
              />
            </div>

            {/* Zoom Slider */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '12px 20px',
                background: '#fff',
                borderTop: '1px solid #F0E6D2',
              }}
            >
              <ZoomIn size={16} style={{ color: 'var(--muted)' }} />
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)', minWidth: '40px' }}>Zoom</span>
              <input
                type="range"
                min="1"
                max="3"
                step="0.01"
                value={zoom}
                onChange={e => setZoom(Number(e.target.value))}
                style={{ flex: 1, accentColor: 'var(--accent)', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)', minWidth: '34px', textAlign: 'right' }}>
                {zoom.toFixed(1)}x
              </span>
            </div>

            {/* Footer */}
            <div
              style={{
                padding: '14px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#FAF5EC',
                borderTop: '1px solid #EADBBE',
              }}
            >
              <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted)' }}>
                {cropData.shape === 'round' ? 'Circular preview matches the price badge.' : 'Drag to adjust framing.'}
              </p>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCropData(null)}
                  disabled={uploadingImageField !== null}
                  style={{ fontSize: '13px', padding: '8px 16px' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleCropConfirm}
                  disabled={uploadingImageField !== null}
                  style={{ fontSize: '13px', padding: '8px 18px', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Crop size={15} />
                  {uploadingImageField ? (optimizingImageField ? 'Optimizing...' : 'Uploading...') : 'Confirm & Upload'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <BoardingLandingEditorModal
        isOpen={showLandingEditor}
        onClose={() => setShowLandingEditor(false)}
        liveStaysCount={bookings.filter(b => b.status !== 'cancelled').length}
        onSaved={(msg) => {
          setToastType('success')
          setToastMessage(msg || 'Landing page updated!')
        }}
      />

      {/* ============================================================
          SCOPED STYLES FOR ADMIN BOARDING & MODALS
          ============================================================ */}
      <style>{`
        /* ============================================================
           BOARDING RATES & SETTINGS MODAL (Responsive Mobile Layout)
           ============================================================ */
        .boarding-settings-modal-card {
          width: min(calc(100vw - 28px), 480px);
          max-height: min(90vh, 720px);
          background: var(--card);
          border: 1.5px solid var(--border);
          border-radius: 18px;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.22);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          margin: auto;
          box-sizing: border-box;
        }

        .boarding-settings-modal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 18px;
          border-bottom: 1px solid var(--border);
          background: var(--card);
          flex-shrink: 0;
          gap: 12px;
          box-sizing: border-box;
        }

        .boarding-settings-modal-header h3 {
          margin: 0;
          color: var(--text);
          font-size: 17px;
          font-weight: 800;
          line-height: 1.25;
        }

        .boarding-settings-modal-header .icon-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--surface);
          color: var(--muted);
          cursor: pointer;
          flex-shrink: 0;
          transition: all 0.15s ease;
        }

        .boarding-settings-modal-header .icon-btn:hover {
          color: var(--text);
          border-color: var(--accent);
        }

        .boarding-settings-modal-body {
          flex: 1 1 auto;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          padding: 16px 18px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          box-sizing: border-box;
        }

        .boarding-settings-toggle-card {
          padding: 14px 16px;
          border-radius: 14px;
          background: var(--surface);
          border: 1.5px solid var(--border);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          box-sizing: border-box;
        }

        .boarding-settings-toggle-info {
          min-width: 0;
          flex: 1;
        }

        .boarding-settings-toggle-title {
          font-weight: 800;
          font-size: 13.5px;
          color: var(--text);
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .boarding-settings-new-badge {
          background: var(--accent-bg);
          color: var(--accent);
          font-size: 10px;
          padding: 2px 6px;
          border-radius: 6px;
          font-weight: 800;
          display: inline-block;
        }

        .boarding-settings-toggle-desc {
          font-size: 12px;
          color: var(--muted);
          margin-top: 4px;
          line-height: 1.45;
          word-break: normal;
          overflow-wrap: break-word;
        }

        .boarding-settings-checkbox {
          width: 20px;
          height: 20px;
          accent-color: var(--accent);
          cursor: pointer;
          flex-shrink: 0;
          margin: 0;
        }

        .boarding-settings-section {
          border-top: 1px solid var(--border);
          padding-top: 14px;
        }

        .boarding-settings-section-heading {
          font-size: 11px;
          font-weight: 800;
          text-transform: uppercase;
          color: var(--muted);
          letter-spacing: 0.8px;
          display: block;
          margin-bottom: 10px;
        }

        .boarding-settings-field-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }

        .boarding-settings-field {
          min-width: 0;
        }

        .boarding-settings-field label {
          font-size: 12px;
          font-weight: 700;
          color: var(--muted);
          display: block;
          margin-bottom: 6px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .boarding-settings-field .input {
          width: 100%;
          box-sizing: border-box;
        }

        .boarding-settings-modal-footer {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
          padding: 14px 18px;
          border-top: 1px solid var(--border);
          background: var(--card);
          flex-shrink: 0;
          box-sizing: border-box;
        }

        @media (max-width: 480px) {
          .boarding-settings-modal-card {
            width: min(calc(100vw - 20px), 480px);
            max-height: min(92vh, 680px);
            border-radius: 16px;
          }

          .boarding-settings-modal-header {
            padding: 14px 14px;
          }

          .boarding-settings-modal-body {
            padding: 14px 14px;
            gap: 14px;
          }

          .boarding-settings-toggle-card {
            padding: 12px 14px;
            gap: 12px;
          }

          .boarding-settings-field-grid {
            grid-template-columns: 1fr;
            gap: 10px;
          }

          .boarding-settings-field label {
            white-space: normal;
          }

          .boarding-settings-modal-footer {
            flex-direction: column-reverse;
            gap: 8px;
            padding: 12px 14px;
          }

          .boarding-settings-modal-footer button {
            width: 100%;
            height: 44px;
            display: flex;
            align-items: center;
            justify-content: center;
          }
        }

        .boarding-admin-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 22px;
          flex-wrap: wrap;
          gap: 14px;
        }

        .header-title-group {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .header-icon-badge {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          background: #FAF3E3;
          border: 1px solid #EADBBE;
          color: #B8860B;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .header-title {
          font-size: 24px;
          font-weight: 800;
          color: var(--text);
          margin: 0;
          letter-spacing: -0.3px;
        }

        .header-subtitle {
          color: var(--muted);
          font-size: 13px;
          margin: 4px 0 0;
        }

        .header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: nowrap;
        }

        .pill-status-btn {
          font-size: 12.5px;
          font-weight: 700;
          padding: 8px 12px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: all 0.15s;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .pill-status-btn.open {
          background: #ECFDF3;
          color: #027A48;
          border: 1.5px solid #A6F4C5;
        }

        .pill-status-btn.closed {
          background: #FEF3F2;
          color: #B42318;
          border: 1.5px solid #FECDCA;
        }

        .pill-status-btn .dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          flex-shrink: 0;
        }

        .pill-status-btn.open .dot {
          background: #12B76A;
        }

        .pill-status-btn.closed .dot {
          background: #F04438;
        }

        .action-btn {
          font-size: 12.5px;
          padding: 8px 12px;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
          flex-shrink: 0;
        }

        /* Stats Grid: Always 4 columns in 1 row */
        .boarding-stats-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          margin-bottom: 20px;
        }

        .boarding-stat-card {
          padding: 12px 14px;
          border-radius: 14px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 0;
        }

        .boarding-stat-card.stays {
          background: #FFF9F3;
          border: 1.5px solid #FDE8D3;
        }
        .boarding-stat-card.stays .stat-icon { color: #E07A5F; }
        .boarding-stat-card.stays .stat-icon-box { background: #FEECE0; }

        .boarding-stat-card.checked-in {
          background: #F0F9FF;
          border: 1.5px solid #D0ECFD;
        }
        .boarding-stat-card.checked-in .stat-icon { color: #0284C7; }
        .boarding-stat-card.checked-in .stat-icon-box { background: #E0F2FE; }

        .boarding-stat-card.pending {
          background: #FEFCE8;
          border: 1.5px solid #FEF08A;
        }
        .boarding-stat-card.pending .stat-icon { color: #D97706; }
        .boarding-stat-card.pending .stat-icon-box { background: #FEF9C3; }

        .boarding-stat-card.revenue {
          background: #F0FDF4;
          border: 1.5px solid #DCFCE7;
        }
        .boarding-stat-card.revenue .stat-icon { color: #16A34A; }
        .boarding-stat-card.revenue .stat-icon-box { background: #DCFCE7; }

        .stat-card-head {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }

        .stat-icon-box {
          width: 24px;
          height: 24px;
          border-radius: 7px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .stat-label {
          font-size: 11px;
          font-weight: 800;
          text-transform: uppercase;
          color: var(--muted);
          letter-spacing: 0.4px;
          min-width: 0;
          white-space: nowrap;
        }

        .stat-val {
          font-size: 22px;
          font-weight: 800;
          color: var(--text);
          line-height: 1.1;
        }
        .boarding-stat-card.checked-in .stat-val { color: #0284C7; }
        .boarding-stat-card.pending .stat-val { color: #D97706; }
        .boarding-stat-card.revenue .stat-val { color: #16A34A; }
        .stat-val.revenue-val {
          font-size: 18px;
        }

        /* Search & Filter Bar: Single row with Search, Filters, and Latest First */
        .boarding-filter-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
        }

        .boarding-search-wrap {
          flex: 1;
          min-width: 0;
          position: relative;
          display: flex;
          align-items: center;
        }

        .boarding-search-wrap .search-icon {
          position: absolute;
          left: 12px;
          color: var(--muted);
          pointer-events: none;
        }

        .boarding-search-wrap .search-input {
          padding-left: 34px;
          padding-right: 28px;
          width: 100%;
          border-radius: 12px;
          height: 40px;
          font-size: 13px;
          background: var(--card);
          border: 1.2px solid var(--border);
        }

        .search-clear-btn {
          position: absolute;
          right: 8px;
          background: none;
          border: none;
          color: var(--muted);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 4px;
        }

        .boarding-filter-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 40px;
          padding: 0 12px;
          border-radius: 12px;
          background: var(--card);
          border: 1.2px solid var(--border);
          color: var(--text);
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          flex-shrink: 0;
          position: relative;
          transition: all 0.15s;
          white-space: nowrap;
        }

        .boarding-filter-btn.active {
          border-color: var(--accent);
          background: #FAF3E3;
          color: #B8860B;
        }

        .active-filter-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #B8860B;
        }

        /* Results count row */
        .boarding-count-row {
          margin-bottom: 12px;
          font-size: 13.5px;
          color: var(--text);
          font-weight: 600;
        }

        .boarding-results-count {
          color: var(--muted);
        }

        .boarding-results-count strong {
          color: var(--text);
          font-weight: 800;
        }

        /* Booking Cards Grid */
        .boarding-cards-grid {
          display: grid;
          gap: 14px;
        }

        .boarding-admin-card {
          background: var(--card);
          border: 1.2px solid var(--border);
          border-radius: 18px;
          padding: 16px 18px;
          box-shadow: 0 3px 12px rgba(60, 40, 20, 0.03);
          transition: border-color 0.15s, box-shadow 0.15s;
        }
        .boarding-admin-card:hover {
          border-color: #E2D7C5;
          box-shadow: 0 6px 18px rgba(60, 40, 20, 0.05);
        }

        .boarding-card-top {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          position: relative;
        }

        .boarding-card-pet-avatar {
          width: 50px;
          height: 50px;
          border-radius: 14px;
          background: #FAF3E3;
          color: #B8860B;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          border: 1px solid #EFE6D8;
        }
        .boarding-card-pet-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .boarding-card-header-info {
          flex: 1;
          min-width: 0;
          padding-right: 36px;
        }

        .boarding-card-title-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .boarding-card-pet-name {
          font-size: 16px;
          font-weight: 800;
          color: var(--text);
        }

        .boarding-status-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 800;
          text-transform: capitalize;
        }

        .boarding-status-pill.pending {
          background: #FEFCE8;
          color: #B45309;
          border: 1px solid #FEF08A;
        }
        .boarding-status-pill.confirmed {
          background: #EFF8FF;
          color: #0284C7;
          border: 1px solid #B2DDFF;
        }
        .boarding-status-pill.checked_in {
          background: #F0F9FF;
          color: #0369A1;
          border: 1.2px solid #BAE6FD;
        }
        .boarding-status-pill.checked_out {
          background: #ECFDF3;
          color: #027A48;
          border: 1px solid #A6F4C5;
        }
        .boarding-status-pill.cancelled {
          background: #FEF3F2;
          color: #B42318;
          border: 1px solid #FECDCA;
        }

        .boarding-card-breed {
          font-size: 12.5px;
          color: var(--muted);
          margin-top: 2px;
        }

        .boarding-card-owner {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 12px;
          color: var(--text);
          margin-top: 4px;
          flex-wrap: wrap;
        }
        .boarding-card-owner span {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }

        /* Top-Right Edit Button */
        .boarding-card-edit-btn {
          position: absolute;
          top: 0;
          right: 0;
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: #FFFFFF;
          border: 1.2px solid #E4DACB;
          color: #B8860B;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.15s;
          flex-shrink: 0;
        }
        .boarding-card-edit-btn:hover {
          background: #FAF3E3;
          border-color: #C08820;
        }

        /* Middle details strip: 2 columns, clean and uncrowded */
        .boarding-card-strip {
          background: #FDFBF7;
          border: 1.2px solid #F2ECE1;
          border-radius: 14px;
          padding: 12px 14px;
          margin: 12px 0 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .boarding-strip-item {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }

        .strip-icon-box {
          width: 32px;
          height: 32px;
          border-radius: 9px;
          background: #FAF3E3;
          color: #B8860B;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .boarding-strip-text {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }

        .strip-label {
          font-size: 10.5px;
          font-weight: 800;
          text-transform: capitalize;
          color: var(--muted);
        }

        .strip-val {
          font-size: 13.5px;
          font-weight: 700;
          color: var(--text);
          white-space: nowrap;
        }

        .strip-val.amount {
          color: #C08820;
          font-size: 16px;
          font-weight: 800;
        }

        .strip-sub {
          font-size: 11px;
          color: var(--muted);
          font-weight: 600;
        }

        /* Card Bottom Actions: Status-specific direct action buttons */
        .boarding-card-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
        }

        .card-action-btn {
          flex: 1 1 0;
          min-width: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          height: 38px;
          padding: 0 12px;
          border-radius: 10px;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
          text-decoration: none;
          white-space: nowrap;
        }

        .card-action-btn.confirm {
          background: #FFFFFF;
          border: 1.5px solid #16A34A;
          color: #15803D;
        }
        .card-action-btn.confirm:hover {
          background: #F0FDF4;
        }

        .card-action-btn.checkin {
          background: #FFFFFF;
          border: 1.5px solid #0284C7;
          color: #0369A1;
        }
        .card-action-btn.checkin:hover {
          background: #F0F9FF;
        }

        .card-action-btn.checkout {
          background: #FFFFFF;
          border: 1.5px solid #16A34A;
          color: #15803D;
        }
        .card-action-btn.checkout:hover {
          background: #F0FDF4;
        }

        .card-action-btn.cancel {
          background: #FFFFFF;
          border: 1.5px solid #EF4444;
          color: #DC2626;
        }
        .card-action-btn.cancel:hover {
          background: #FEF2F2;
        }

        .card-action-btn.details {
          background: #FFFFFF;
          border: 1.3px solid #E0D7C9;
          color: #3B2E25;
        }
        .card-action-btn.details:hover {
          background: #FAF6EE;
          border-color: #C08820;
          color: #B8860B;
        }

        .card-action-btn.whatsapp {
          background: #FFFFFF;
          border: 1.3px solid #25D366;
          color: #128C7E;
        }
        .card-action-btn.whatsapp:hover {
          background: #F0FDF4;
        }

        /* Bottom Sheet Modal */
        .filter-drawer-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(4px);
          z-index: 1200 !important;
          display: flex;
          align-items: flex-end;
          justify-content: center;
          padding: 0 !important;
        }

        .filters-bottom-sheet {
          background: var(--card);
          border: 1px solid var(--border);
          border-radius: 24px 24px 0 0;
          width: 100%;
          max-width: 600px;
          max-height: 85vh;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          margin: 0;
          box-shadow: 0 -8px 32px rgba(0,0,0,0.25);
          animation: slideUp 0.25s ease-out;
        }

        @media (min-width: 641px) {
          .filter-drawer-overlay {
            align-items: center !important;
            padding: 20px !important;
          }
          .filters-bottom-sheet {
            border-radius: 24px;
            margin: auto;
            max-height: 80vh;
          }
        }

        @keyframes slideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }

        .bottom-sheet-handle {
          width: 44px;
          height: 4px;
          border-radius: 999px;
          background: #D5CBBF;
          margin: 12px auto 6px;
        }

        .bottom-sheet-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 20px 14px;
          border-bottom: 1px solid var(--border);
        }

        .bottom-sheet-head .head-title {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .bottom-sheet-head h3 {
          margin: 0;
          font-size: 17px;
          font-weight: 800;
          color: var(--text);
        }

        .bottom-sheet-body {
          padding: 16px 20px;
          display: grid;
          gap: 16px;
          overflow-y: auto;
        }

        .filter-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .filter-label {
          font-size: 11.5px;
          font-weight: 800;
          text-transform: uppercase;
          color: var(--muted);
          letter-spacing: 0.6px;
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .filter-pills-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .filter-pill-opt {
          padding: 7px 14px;
          border-radius: 10px;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          background: var(--surface);
          border: 1.2px solid var(--border);
          color: var(--muted);
          transition: all 0.15s;
        }

        .filter-pill-opt.active {
          background: #FAF3E3;
          border-color: #C08820;
          color: #B8860B;
        }

        .filter-two-col {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }

        .filter-three-col {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
        }

        .bottom-sheet-footer {
          padding: 14px 20px;
          border-top: 1px solid var(--border);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .bottom-sheet-footer .btn {
          flex: 1;
          justify-content: center;
          padding: 11px;
          font-size: 13px;
        }

        /* Details Modal (Screenshot 1 match) */
        .boarding-details-modal {
          background: #FFFDF9;
          border: 1.5px solid #EFE6D8;
          border-radius: 22px;
          width: min(calc(100vw - 24px), 620px);
          max-height: calc(100dvh - 32px);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: 0 16px 48px rgba(60, 40, 20, 0.18);
          margin: auto;
          box-sizing: border-box;
        }

        .details-modal-header {
          padding: 14px 18px 12px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          border-bottom: 1.2px solid #EFE6D8;
          background: #FFFDF9;
          flex-shrink: 0;
          box-sizing: border-box;
        }

        .details-header-top-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          width: 100%;
        }

        .details-title {
          font-size: 18px;
          font-weight: 800;
          color: #221711;
          margin: 0;
          line-height: 1.25;
          min-width: 0;
          flex: 1;
        }

        .details-header-sub-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          width: 100%;
        }

        .details-header-badges {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .header-actions-row {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .details-ref-id {
          font-size: 12px;
          font-weight: 800;
          color: #9E6B18;
          background: #FAF3E5;
          border: 1px solid #EEDBC2;
          padding: 3px 8px;
          border-radius: 6px;
          letter-spacing: 0.5px;
          display: inline-flex;
          align-items: center;
          line-height: 1;
        }

        .details-header-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 11px;
          border-radius: 9px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          text-decoration: none;
          transition: all 0.15s;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .details-header-btn.whatsapp {
          background: #FFFFFF;
          border: 1.3px solid #25D366;
          color: #128C7E;
        }
        .details-header-btn.whatsapp:hover {
          background: #F0FDF4;
        }

        .details-header-btn.edit {
          background: #FFFFFF;
          border: 1.3px solid #C08820;
          color: #B8860B;
        }
        .details-header-btn.edit:hover {
          background: #FAF3E3;
        }

        .details-header-btn.cancel-edit {
          background: var(--surface);
          border: 1.2px solid var(--border);
          color: var(--muted);
        }

        .details-close-btn {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          border: 1px solid #EFE6D8;
          background: #FFFDF9;
          color: var(--muted);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: all 0.15s ease;
        }
        .details-close-btn:hover {
          background: #FAF3E5;
          border-color: var(--accent);
          color: var(--text);
        }

        .details-modal-body {
          flex: 1 1 auto;
          padding: 16px 18px;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          display: grid;
          gap: 14px;
        }

        /* Section Cards */
        .boarding-section-card {
          background: #FFFFFF;
          border: 1.2px solid #EFE6D8;
          border-radius: 16px;
          padding: 16px 18px;
          box-shadow: 0 2px 8px rgba(60, 40, 20, 0.02);
        }

        .section-card-header {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 14px;
        }

        .section-icon-wrap {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #FAF3E3;
          color: #B8860B;
          flex-shrink: 0;
        }

        .section-card-header h3 {
          margin: 0;
          font-size: 15px;
          font-weight: 800;
          color: #2B1D15;
        }

        /* Pet Hero Row */
        .pet-hero-row {
          display: flex;
          align-items: center;
          gap: 14px;
          padding-bottom: 14px;
          border-bottom: 1px solid #F5EFE6;
          margin-bottom: 12px;
        }

        .pet-avatar-large {
          width: 60px;
          height: 60px;
          border-radius: 14px;
          background: #FAF3E3;
          color: #B8860B;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          border: 1px solid #EFE6D8;
        }
        .pet-avatar-large img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .pet-hero-name {
          font-size: 18px;
          font-weight: 800;
          color: #221711;
          display: block;
        }

        .pet-hero-subtitle {
          font-size: 13px;
          color: #7D6B60;
          margin: 2px 0 6px;
        }

        .pet-pills-row {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .pet-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 9px;
          border-radius: 999px;
          background: #F8F5EE;
          border: 1px solid #EADBCE;
          color: #55443A;
          font-size: 11.5px;
          font-weight: 700;
        }

        /* 2-col detail grid */
        .detail-two-col-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px 14px;
        }

        .detail-two-col-grid.care {
          gap: 10px 14px;
        }

        .detail-item {
          display: flex;
          flex-direction: column;
          gap: 3px;
          min-width: 0;
        }

        .detail-item.full {
          grid-column: 1 / -1;
        }

        .detail-label {
          font-size: 11px;
          font-weight: 800;
          color: #8C786E;
          text-transform: capitalize;
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .detail-label svg {
          color: #C08820;
        }

        .detail-val {
          font-size: 13.5px;
          font-weight: 700;
          color: #2B1D15;
          word-break: break-word;
        }
        .detail-val.email {
          font-size: 12.5px;
          font-weight: 600;
        }

        .badge-vaccine {
          display: inline-block;
          width: fit-content;
          background: #ECFDF3;
          color: #027A48;
          border: 1px solid #A6F4C5;
          padding: 3px 9px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 700;
        }

        /* Stay Banner Strip inside Card C */
        .stay-banner-strip {
          background: #FDFBF7;
          border: 1px solid #EFE6D8;
          border-radius: 14px;
          padding: 12px 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 14px;
          gap: 8px;
        }

        .stay-banner-item {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .stay-banner-item.total {
          text-align: right;
        }

        .stay-arrow {
          color: #C08820;
          opacity: 0.7;
          flex-shrink: 0;
        }

        .stay-label {
          font-size: 11px;
          font-weight: 800;
          color: #8C786E;
          display: flex;
          align-items: center;
          gap: 4px;
          text-transform: uppercase;
        }

        .stay-val {
          font-size: 14px;
          font-weight: 800;
          color: #221711;
        }

        .stay-val.duration {
          color: #D97706;
          font-size: 15px;
        }

        .stay-sub {
          font-size: 11px;
          color: #8C786E;
          font-weight: 600;
        }

        /* Billing 3-col */
        .billing-three-col-row {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
          padding-top: 4px;
        }

        .billing-item {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .billing-label {
          font-size: 11px;
          font-weight: 800;
          color: #8C786E;
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .billing-val {
          font-size: 15px;
          font-weight: 800;
          color: #2B1D15;
        }
        .billing-val.estimated {
          color: #C08820;
          font-size: 16.5px;
        }
        .billing-val.collected {
          color: #16A34A;
          font-size: 16.5px;
        }

        /* Edit Form inside Modal */
        .boarding-edit-form {
          display: grid;
          gap: 14px;
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }

        .boarding-edit-form .boarding-section-card {
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }

        .boarding-edit-form .filter-two-col {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }

        .boarding-edit-form {
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .boarding-edit-form .boarding-section-card {
          padding: 14px 16px;
          margin-bottom: 0;
        }

        .boarding-edit-form .section-card-header {
          margin-bottom: 10px;
          padding-bottom: 6px;
        }

        .edit-form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px 12px;
          width: 100%;
          box-sizing: border-box;
        }

        .edit-form-grid > div {
          min-width: 0;
          box-sizing: border-box;
        }

        .boarding-edit-form input,
        .boarding-edit-form select,
        .boarding-edit-form textarea,
        .boarding-edit-form .input {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          padding: 7px 11px;
          font-size: 13px;
          border-radius: 9px;
          box-sizing: border-box;
        }

        .edit-sec-title {
          font-size: 13px;
          font-weight: 800;
          text-transform: uppercase;
          color: #B8860B;
          margin: 0 0 10px;
          letter-spacing: 0.5px;
        }

        .edit-input-label {
          font-size: 11.5px;
          font-weight: 700;
          color: var(--muted);
          display: block;
          margin-bottom: 4px;
        }

        /* Details Modal Footer */
        .details-modal-footer {
          padding: 14px 20px;
          border-top: 1.2px solid #EFE6D8;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
          background: #FFFDF9;
          flex-shrink: 0;
          box-sizing: border-box;
        }

        .btn-details-close-wide {
          width: 100%;
          justify-content: center;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 11px;
          border-radius: 12px;
          background: #FFFFFF;
          border: 1.5px solid #C08820;
          color: #9A6C16;
          font-size: 13.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
        }
        .btn-details-close-wide:hover {
          background: #FAF3E3;
        }

        /* Empty state */
        .boarding-empty-state {
          padding: 48px 20px;
          text-align: center;
          background: var(--card);
          border-radius: 18px;
          border: 1.2px solid var(--border);
        }
        .boarding-empty-state .empty-icon {
          color: var(--muted);
          margin-bottom: 12px;
        }
        .boarding-empty-state h3 {
          margin: 0 0 6px;
          font-size: 16px;
          font-weight: 800;
          color: var(--text);
        }
        .boarding-empty-state p {
          color: var(--muted);
          font-size: 13px;
          margin: 0;
        }

        /* Mobile Adjustments (<= 640px) */
        @media (max-width: 640px) {
          .boarding-admin-header {
            margin-bottom: 14px;
          }

          .header-title {
            font-size: 20px;
          }

          .header-subtitle {
            font-size: 12px;
          }

          /* Requirement 1: All three management actions in a single horizontal row on mobile */
          .header-actions {
            width: 100%;
            display: flex;
            flex-wrap: nowrap;
            align-items: center;
            gap: 6px;
            justify-content: space-between;
          }

          .pill-status-btn,
          .header-actions .action-btn {
            flex: 1 1 0;
            min-width: 0;
            padding: 7px 4px;
            font-size: 11px;
            gap: 4px;
            justify-content: center;
            text-align: center;
          }

          /* Requirement: All four summary statistics in a single horizontal row on mobile */
          .boarding-stats-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 4px;
            margin-bottom: 14px;
          }

          .boarding-stat-card {
            padding: 7px 4px;
            border-radius: 12px;
            gap: 4px;
            min-width: 0;
            box-sizing: border-box;
          }

          .stat-card-head {
            gap: 3px;
            min-width: 0;
          }

          .stat-icon-box {
            width: 17px;
            height: 17px;
            border-radius: 5px;
            flex-shrink: 0;
          }

          .stat-icon-box svg {
            width: 10px;
            height: 10px;
          }

          .stat-label {
            font-size: 9px;
            font-weight: 700;
            text-transform: none;
            letter-spacing: -0.15px;
            white-space: nowrap;
            overflow: visible;
            text-overflow: clip;
            line-height: 1.1;
          }

          .stat-val {
            font-size: 16px;
            font-weight: 800;
            line-height: 1.1;
            white-space: nowrap;
            overflow: visible;
          }

          .stat-val.revenue-val {
            font-size: 12px;
            font-weight: 800;
            letter-spacing: -0.3px;
            white-space: nowrap;
            overflow: visible;
          }

          /* Requirement 3: Search, Filters, and Latest First on single row */
          .boarding-filter-bar {
            gap: 6px;
            margin-bottom: 10px;
          }

          .boarding-search-wrap .search-input {
            height: 38px;
            font-size: 12px;
            padding-left: 30px;
            padding-right: 24px;
          }

          .boarding-search-wrap .search-icon {
            left: 10px;
            width: 14px;
            height: 14px;
          }

          .boarding-filter-btn {
            height: 38px;
            padding: 0 8px;
            font-size: 11.5px;
            gap: 4px;
          }

          /* Requirement 4: Strip layout with 2 columns */
          .boarding-admin-card {
            padding: 14px;
            border-radius: 16px;
          }

          .boarding-card-strip {
            padding: 10px 12px;
            margin: 10px 0 12px;
            gap: 8px;
          }

          .strip-icon-box {
            width: 28px;
            height: 28px;
          }

          .strip-icon-box svg {
            width: 13px;
            height: 13px;
          }

          .strip-label {
            font-size: 10px;
          }

          .strip-val {
            font-size: 12.5px;
          }

          .strip-val.amount {
            font-size: 14.5px;
          }

          .strip-sub {
            font-size: 10.5px;
          }

          /* Requirement 5 & 6: Action buttons side-by-side */
          .boarding-card-actions {
            gap: 6px;
          }

          .card-action-btn {
            height: 36px;
            font-size: 11.5px;
            padding: 0 8px;
            gap: 4px;
          }

          .card-action-btn svg {
            width: 14px;
            height: 14px;
          }

          .detail-two-col-grid {
            grid-template-columns: 1fr;
            gap: 10px;
          }

          .filter-three-col,
          .filter-two-col {
            grid-template-columns: 1fr;
            gap: 10px;
          }

          .stay-banner-strip {
            flex-wrap: wrap;
            gap: 10px;
          }

          .billing-three-col-row {
            grid-template-columns: 1fr 1fr;
            gap: 10px;
          }

          .modal-overlay {
            padding: 10px !important;
            box-sizing: border-box;
          }

          .boarding-details-modal {
            width: min(calc(100vw - 20px), 620px);
            max-width: calc(100vw - 20px);
            max-height: calc(100dvh - 20px);
            border-radius: 18px;
            margin: auto;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            box-sizing: border-box;
          }

          .details-modal-header {
            padding: 12px 14px 10px;
            gap: 6px;
            flex-shrink: 0;
            width: 100%;
            box-sizing: border-box;
          }

          .details-header-top-row {
            gap: 10px;
            width: 100%;
            box-sizing: border-box;
          }

          .details-title {
            font-size: 16px;
            font-weight: 800;
            line-height: 1.25;
            min-width: 0;
            word-break: normal;
          }

          .details-header-sub-row {
            gap: 8px;
            justify-content: space-between;
            width: 100%;
          }

          .details-header-badges {
            display: flex;
            align-items: center;
            gap: 8px;
          }

          .header-actions-row {
            gap: 6px;
            flex-wrap: wrap;
          }

          .details-header-btn {
            padding: 5px 9px;
            font-size: 11.5px;
          }

          .details-close-btn {
            width: 30px;
            height: 30px;
          }

          .details-modal-body {
            padding: 12px 14px;
            gap: 12px;
            overflow-x: hidden;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            box-sizing: border-box;
            width: 100%;
            min-width: 0;
          }

          .boarding-edit-form {
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
            gap: 12px;
          }

          .boarding-edit-form .boarding-section-card {
            padding: 12px 12px;
            border-radius: 14px;
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
          }

          .boarding-edit-form .edit-form-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px 10px;
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
          }

          .boarding-edit-form .edit-form-grid > div {
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
          }

          .boarding-edit-form .filter-two-col {
            grid-template-columns: 1fr;
            gap: 10px;
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
          }

          .boarding-edit-form .filter-two-col > div {
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
          }

          .boarding-edit-form input,
          .boarding-edit-form select,
          .boarding-edit-form textarea,
          .boarding-edit-form .input {
            width: 100% !important;
            max-width: 100% !important;
            min-width: 0 !important;
            box-sizing: border-box !important;
          }

          .details-modal-footer {
            padding: 12px 14px;
            gap: 8px;
            flex-shrink: 0;
            width: 100%;
            box-sizing: border-box;
          }

          .details-modal-footer .btn {
            flex: 1;
            min-width: 0;
            justify-content: center;
            text-align: center;
            padding: 10px 12px;
            font-size: 13px;
            box-sizing: border-box;
          }
        }

        @media (max-width: 360px) {
          .pill-status-btn,
          .header-actions .action-btn {
            font-size: 10px;
            padding: 6px 2px;
          }

          .boarding-stats-grid {
            gap: 3px;
          }

          .boarding-stat-card {
            padding: 6px 3px;
          }

          .stat-card-head {
            gap: 2.5px;
          }

          .stat-icon-box {
            width: 15px;
            height: 15px;
            border-radius: 4px;
          }

          .stat-icon-box svg {
            width: 9px;
            height: 9px;
          }

          .stat-label {
            font-size: 8px;
            letter-spacing: -0.25px;
            white-space: nowrap;
            overflow: visible;
            text-overflow: clip;
          }

          .stat-val {
            font-size: 14px;
          }

          .stat-val.revenue-val {
            font-size: 10.5px;
            letter-spacing: -0.4px;
          }

          .card-action-btn {
            font-size: 10.5px;
            padding: 0 4px;
          }

          .details-modal-header {
            padding: 10px 12px 8px;
          }

          .details-title {
            font-size: 14px;
          }

          .details-modal-body {
            padding: 10px 10px;
            gap: 10px;
          }

          .boarding-edit-form .boarding-section-card {
            padding: 10px 10px;
          }

          .details-modal-footer {
            padding: 10px 10px;
          }

          .details-modal-footer .btn {
            padding: 9px 8px;
            font-size: 12px;
          }
        }

        @media (max-width: 320px) {
          .boarding-stats-grid {
            gap: 2px;
          }

          .boarding-stat-card {
            padding: 6px 2px;
          }

          .stat-card-head {
            gap: 2px;
          }

          .stat-icon-box {
            width: 13px;
            height: 13px;
          }

          .stat-icon-box svg {
            width: 8px;
            height: 8px;
          }

          .stat-label {
            font-size: 7.5px;
            letter-spacing: -0.3px;
          }

          .stat-val {
            font-size: 12.5px;
          }

          .stat-val.revenue-val {
            font-size: 9.5px;
            letter-spacing: -0.4px;
          }

          .details-modal-header {
            padding: 8px 8px 6px;
          }

          .details-title {
            font-size: 13px;
          }

          .details-modal-body {
            padding: 8px 8px;
          }

          .boarding-edit-form .boarding-section-card {
            padding: 8px 8px;
          }
        }
      `}</style>
    </div>
  )
}

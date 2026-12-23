// src/pages/Book.jsx
import { useState, useEffect, useRef } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { collection, addDoc, getDocs, limit, query, where, serverTimestamp, doc, getDoc, setDoc, Timestamp } from 'firebase/firestore'
import { ADMIN_EMAIL, db } from '../firebase'
import { useAuth } from '../context/AuthContext'
import { PET_TYPES, DOG_BREEDS, CAT_BREEDS, BOOKING_STATUS, buildWhatsAppMessage, normalizeSlotString } from '../utils/services'
import { ArrowRight, Calendar, Clock, CheckCircle, ChevronLeft, Home, MessageCircle, Package as PackageIcon, PawPrint, Plus, Store, Tag, X, Check, ShieldAlert, Hourglass, IndianRupee } from 'lucide-react'
import { format, addDays, startOfToday } from 'date-fns'
import { fetchBookingSettings, getAvailabilityForDate, getBookingTypeLabel, getPaymentModeLabel, getCachedBookingSettings } from '../utils/bookingSettings'
import { fetchBusinessInfo } from '../utils/businessInfo'
import { buildServiceCatalog } from '../utils/serviceCatalog'
import { renderServiceIcon } from '../utils/serviceIcons.jsx'
import Toast from '../components/Toast'
import { fetchActiveOffers, calculateDiscount, checkCouponUsage, checkFirstTimeCustomer } from '../utils/offers'
import {
  DEFAULT_SUPERCOIN_SETTINGS,
  fetchSuperCoinSettings,
  calculateMaxRedeemableCoins,
  calculateCoinsEarned,
  redeemSuperCoins,
} from '../utils/superCoins'

const parseSlotStart = (dateString, slotLabel) => {
  const match = String(slotLabel || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!dateString || !match) return null
  let hour = Number(match[1])
  const minute = Number(match[2])
  const suffix = match[3].toUpperCase()
  if (suffix === 'PM' && hour !== 12) hour += 12
  if (suffix === 'AM' && hour === 12) hour = 0
  const date = new Date(`${dateString}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

const dateKeyLocal = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const isFutureSlotForDate = (dateString, slotLabel) => {
  const start = parseSlotStart(dateString, slotLabel)
  if (!start) return false
  return start.getTime() > Date.now()
}

const getPriceRange = (value) => {
  const values = String(value || '')
    .match(/\d[\d,]*(?:\.\d+)?/g)
    ?.map(item => Number(item.replace(/,/g, '')))
    .filter(item => Number.isFinite(item) && item > 0) || []
  if (!values.length) return { min: 0, max: 0 }
  return { min: Math.min(...values), max: Math.max(...values) }
}

const getPackagePriceRange = (pkg) => getPriceRange(pkg.priceRange || pkg.price)
const SERVICE_PASTELS = ['#fde8ec', '#e8f4ff', '#fff4cf', '#e8f7ed', '#ffe9dd', '#f2e8ff', '#e8fbf7', '#fff0da']

export default function Book() {
  const { user, profile, isBlocked } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preServices = searchParams.getAll('service')
  const preService = searchParams.get('service') || ''
  const prePackage = searchParams.get('package') || ''
  const preVisit = searchParams.get('visit') || ''
  const preServiceName = searchParams.get('serviceName') || ''
  const preDate = searchParams.get('date') || ''
  const prePetName = searchParams.get('petName') || ''
  const prePetType = searchParams.get('petType') || ''
  const prePetBreed = searchParams.get('petBreed') || ''
  const preCustomBreed = searchParams.get('customBreed') || ''
  const preAddress = searchParams.get('address') || ''
  const preCoupon = searchParams.get('coupon') || ''
  const prePhone = searchParams.get('phone') || ''
  const preOwnerName = searchParams.get('ownerName') || ''
  const preStep = searchParams.get('step') ? Number(searchParams.get('step')) : 1

  const bookingTopRef = useRef(null)

  const [step, setStep] = useState(
    preStep === 3 && (preServices.length > 0 || prePackage) && prePetName ? 3 : 1
  )
  const [packages, setPackages] = useState([])
  const [pets, setPets] = useState([])
  const [serviceDetails, setServiceDetails] = useState({})
  const [selectedPetId, setSelectedPetId] = useState('')
  const [couponInput, setCouponInput] = useState(preCoupon)
  const [appliedOffer, setAppliedOffer] = useState(null)
  const [couponError, setCouponError] = useState('')
  const [availableOffers, setAvailableOffers] = useState([])
  const [showOffersList, setShowOffersList] = useState(false)
  const [superCoinsSettings, setSuperCoinsSettings] = useState(DEFAULT_SUPERCOIN_SETTINGS)
  const [useSuperCoins, setUseSuperCoins] = useState(false)
  const [customCoinsInput, setCustomCoinsInput] = useState('')
  const [selectedServices, setSelectedServices] = useState(preServices.length ? preServices : preService ? [preService] : [])
  const [selectedPackages, setSelectedPackages] = useState([])
  const [profileAddresses, setProfileAddresses] = useState([])
  const [showAddressOptions, setShowAddressOptions] = useState(false)
  const [form, setForm] = useState({
    serviceId: preServices[0] || preService || '',
    petName: prePetName,
    petType: prePetType || 'Dog',
    petBreed: prePetBreed,
    customBreed: preCustomBreed,
    ownerName: preOwnerName || user?.displayName || '',
    phone: prePhone,
    date: preDate || format(addDays(startOfToday(), 1), 'yyyy-MM-dd'),
    slot: '',
    bookingType: preVisit === 'home' ? 'home' : 'store',
    address: preAddress,
    notes: '',
  })
  const [bookedSlots, setBookedSlots] = useState([])
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [bookingRef, setBookingRef] = useState(null)
  const [adminWhatsappNumber, setAdminWhatsappNumber] = useState('')
  const [shopName, setShopName] = useState('Paw Paw Pet Grooming')
  const [bookingSettings, setBookingSettings] = useState(() => getCachedBookingSettings())
  const [bookingToast, setBookingToast] = useState('')
  const [hasProfilePhone, setHasProfilePhone] = useState(true)
  const [savePhoneToProfile, setSavePhoneToProfile] = useState(true)

  useEffect(() => {
    bookingTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [step, done])

  useEffect(() => {
    if (!bookingToast) return
    const t = window.setTimeout(() => setBookingToast(''), 3500)
    return () => window.clearTimeout(t)
  }, [bookingToast])

  // Fetch packages and service details
  useEffect(() => {
    async function init() {
      try {
        const [pSnap, dSnap] = await Promise.all([
          getDocs(query(collection(db, 'packages'), limit(40))),
          getDocs(query(collection(db, 'serviceDetails'), limit(40))),
        ])
        const details = {}
        dSnap.docs.forEach(d => { details[d.id] = { id: d.id, ...d.data() } })
        setServiceDetails(details)
        setPackages(pSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.active !== false))
      } catch { }
    }
    init()
    if (prePackage) setSelectedPackages([prePackage])
  }, [prePackage])

  useEffect(() => {
    async function fetchAdminBookingConfig() {
      const [settings, businessInfo] = await Promise.all([
        fetchBookingSettings(db),
        fetchBusinessInfo(db),
      ])
      setBookingSettings(settings)
      setAdminWhatsappNumber(businessInfo.whatsappNumber || '')
      setShopName(businessInfo.contact.shopName || 'Paw Paw Pet Grooming')
    }
    fetchAdminBookingConfig()
  }, [])
  useEffect(() => {
    async function fetchPets() {
      try {
        const q = query(collection(db, 'pets'), where('userId', '==', user.uid))
        const snap = await getDocs(q)
        const results = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        results.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
        setPets(results)
      } catch { }
    }
    fetchPets()
  }, [user])

  useEffect(() => {
    async function fetchProfile() {
      try {
        const snap = await getDoc(doc(db, 'profiles', user.uid))
        if (!snap.exists()) return
        const data = snap.data()
        const profileAddresses = Array.isArray(data.addresses) && data.addresses.length ? data.addresses : []
        const normalizedAddresses = profileAddresses.length ? profileAddresses : data.address ? [{ id: `address-${Date.now()}`, type: 'Home', address: data.address, isDefault: true }] : []
        const defaultProfileAddress = normalizedAddresses.find(item => item.isDefault) || normalizedAddresses[0] || null
        const existingPhone = String(data.phone || '').trim()
        setHasProfilePhone(Boolean(existingPhone))
        setProfileAddresses(normalizedAddresses)
        setForm(prev => ({
          ...prev,
          ownerName: prev.ownerName || data.name || '',
          phone: prev.phone || existingPhone,
          address: prev.address || defaultProfileAddress?.address || data.address || '',
        }))
      } catch { }
    }
    fetchProfile()
  }, [user])

  // Fetch active promotional offers
  useEffect(() => {
    let ignore = false
    fetchActiveOffers(db).then(offers => {
      if (!ignore) {
        const list = (Array.isArray(offers) ? offers : []).filter(o => o.applicableService !== 'boarding')
        setAvailableOffers(list)
        if (preCoupon && list.length) {
          const matched = list.find(o => o.code.toUpperCase() === preCoupon.toUpperCase())
          if (matched) {
            setAppliedOffer(matched)
            setCouponInput(matched.code)
          }
        }
      }
    }).catch(err => {
      console.warn('[Book] Failed to fetch offers:', err)
    })
    return () => { ignore = true }
  }, [preCoupon])

  // Fetch SuperCoins loyalty settings
  useEffect(() => {
    fetchSuperCoinSettings(db).then(setSuperCoinsSettings).catch(() => {})
  }, [])

  const bookedSlotCacheRef = useRef(new Map())

  // Fetch booked slots once per date (with 20s short cache) instead of keeping an active listener
  useEffect(() => {
    if (!form.date) {
      setBookedSlots([])
      return
    }
    let cancelled = false
    const applySlotRows = (rows) => {
      const slotCounts = {}
      rows
        .filter(b => String(b.status || '').toLowerCase() !== BOOKING_STATUS.CANCELLED)
        .forEach(b => {
          const slot = String(b.slot || '').trim()
          if (!slot) return
          slotCounts[slot] = (slotCounts[slot] || 0) + 1
        })
      const capacity = Math.max(1, Number(bookingSettings?.slotCapacity || 1))
      const nextBooked = Object.entries(slotCounts).filter(([, count]) => count >= capacity).map(([slot]) => slot)
      setBookedSlots(nextBooked)
      setForm(prev => (prev.slot && nextBooked.includes(prev.slot) ? { ...prev, slot: '' } : prev))
    }

    const cachedEntry = bookedSlotCacheRef.current.get(form.date)
    if (cachedEntry && (Date.now() - cachedEntry.ts < 20000)) {
      applySlotRows(cachedEntry.rows)
      return
    }

    const q = query(
      collection(db, 'bookings'),
      where('date', '==', form.date),
      limit(60)
    )
    getDocs(q)
      .then((snap) => {
        if (cancelled) return
        const rows = snap.docs.map(d => d.data())
        bookedSlotCacheRef.current.set(form.date, { ts: Date.now(), rows })
        applySlotRows(rows)
      })
      .catch(() => {
        if (!cancelled) setBookedSlots([])
      })

    return () => {
      cancelled = true
    }
  }, [form.date, bookingSettings?.slotCapacity])

  const availability = bookingSettings
    ? getAvailabilityForDate(bookingSettings, form.date)
    : { open: false, storeSlots: [], homeSlots: [], reasons: [] }
  const availableSlots = form.bookingType === 'home' ? availability.homeSlots : availability.storeSlots
  const blockedDateSlots = Array.isArray(bookingSettings?.blockedSlots?.[form.date]) ? bookingSettings.blockedSlots[form.date] : []
  const isToday = form.date === dateKeyLocal()
  const bookableSlots = isToday ? availableSlots.filter(slot => isFutureSlotForDate(form.date, slot)) : availableSlots
  const visitOptions = [
    { type: 'store', label: 'In Store', icon: <Store size={15} />, slots: availability.storeSlots },
    { type: 'home', label: 'Home Visit', icon: <Home size={15} />, slots: availability.homeSlots },
  ].filter(option => option.slots.length > 0)
  const update = (k, v) => setForm(p => ({ ...p, [k]: v }))
  const visibleServices = buildServiceCatalog(serviceDetails)
  const selectedService = visibleServices.find(s => s.id === selectedServices[0])
  const selectedServiceList = visibleServices.filter(s => selectedServices.includes(s.id))
  const serviceLabel = selectedServiceList.map(s => s.name).join(', ')
  const selectedPet = pets.find(p => p.id === selectedPetId)
  const breedSuggestions = form.petType === 'Dog' ? DOG_BREEDS : form.petType === 'Cat' ? CAT_BREEDS : []
  const selectedPkgs = packages.filter(p => selectedPackages.includes(p.id))
  const bookingLabel = serviceLabel || selectedPkgs.map(p => p.name).join(', ')
  const paymentMode = bookingSettings?.paymentMode || 'cash'

  useEffect(() => {
    if (!Object.keys(serviceDetails).length) return
    const visibleIds = new Set(visibleServices.map(s => s.id))
    setSelectedServices(prev => {
      const filtered = prev.filter(id => visibleIds.has(id))
      if (filtered.length) return filtered
      if (preServices.length) {
        const matchedIds = preServices.filter(id => visibleIds.has(id))
        if (matchedIds.length) return matchedIds
      }
      if (preServiceName) {
        const matched = visibleServices.find(s => String(s.name || '').toLowerCase() === preServiceName.toLowerCase())
        return matched ? [matched.id] : []
      }
      return []
    })
  }, [serviceDetails, preServiceName, preServices])

  useEffect(() => {
    if (!prePetName || !pets.length || selectedPetId) return
    const matchedPet = pets.find(p => String(p.name || '').trim().toLowerCase() === String(prePetName || '').trim().toLowerCase())
    if (!matchedPet) return
    const petBreedOptions = matchedPet.type === 'Dog' ? DOG_BREEDS : matchedPet.type === 'Cat' ? CAT_BREEDS : []
    setSelectedPetId(matchedPet.id)
    setForm(prev => ({
      ...prev,
      petName: matchedPet.name || '',
      petType: matchedPet.type || 'Dog',
      petBreed: matchedPet.breed && petBreedOptions.includes(matchedPet.breed) ? matchedPet.breed : '',
      customBreed: matchedPet.breed && !petBreedOptions.includes(matchedPet.breed) ? matchedPet.breed : '',
      notes: prev.notes || matchedPet.notes || '',
    }))
  }, [pets, prePetName, selectedPetId])

  const applyPet = (pet) => {
    const petBreedOptions = pet.type === 'Dog' ? DOG_BREEDS : pet.type === 'Cat' ? CAT_BREEDS : []
    setSelectedPetId(pet.id)
    setForm(prev => ({
      ...prev,
      petName: pet.name || '',
      petType: pet.type || 'Dog',
      petBreed: pet.breed && petBreedOptions.includes(pet.breed) ? pet.breed : '',
      customBreed: pet.breed && !petBreedOptions.includes(pet.breed) ? pet.breed : '',
      notes: prev.notes || pet.notes || '',
    }))
  }

  const toggleService = (serviceId) => {
    setSelectedServices(prev => {
      const next = prev.includes(serviceId)
        ? prev.filter(id => id !== serviceId)
        : [...prev, serviceId]

      setForm(formPrev => ({ ...formPrev, serviceId: next[0] || '', slot: '' }))
      return next
    })
  }

  const servicePriceRange = () => selectedServiceList.reduce((total, service) => {
    const range = getPriceRange(service.price)
    const fallback = Number(service.basePrice || 0)
    const min = range.min || fallback
    const max = range.max || min
    return { min: total.min + min, max: total.max + max }
  }, { min: 0, max: 0 })

  const packagePriceRange = () => selectedPkgs.reduce((total, pkg) => {
    const range = getPackagePriceRange(pkg)
    return { min: total.min + range.min, max: total.max + (range.max || range.min) }
  }, { min: 0, max: 0 })

  const serviceTotal = () => servicePriceRange().min + packagePriceRange().min

  const visitCharge = () => {
    if (!bookingSettings?.fixedVisitCharges) return 0
    const raw = form.bookingType === 'home' ? bookingSettings.homeVisitCharge : bookingSettings.centerVisitCharge
    return Number(raw || 0) || 0
  }

  const rawTotalAmount = () => serviceTotal() + visitCharge()
  const rawTotalAmountMax = () => servicePriceRange().max + packagePriceRange().max + visitCharge()

  const discountCalc = appliedOffer ? calculateDiscount(appliedOffer, rawTotalAmount()) : { valid: false, discountAmount: 0 }
  const currentDiscount = discountCalc.valid ? discountCalc.discountAmount : 0

  const maxCoinsRedeemable = calculateMaxRedeemableCoins(
    Math.max(0, rawTotalAmount() - currentDiscount),
    profile?.superCoins || 0,
    superCoinsSettings
  )
  const userRequestedCoins = customCoinsInput !== '' ? (parseInt(customCoinsInput, 10) || 0) : maxCoinsRedeemable
  const coinsToApply = useSuperCoins ? Math.min(Math.max(0, userRequestedCoins), maxCoinsRedeemable) : 0
  const coinDiscount = coinsToApply * (superCoinsSettings.coinValueInRupees || 1)

  const totalAmount = () => Math.max(0, rawTotalAmount() - currentDiscount - coinDiscount)
  const totalAmountMax = () => Math.max(0, rawTotalAmountMax() - currentDiscount - coinDiscount)

  const totalPrice = () => {
    const min = totalAmount()
    const max = totalAmountMax()
    if (min > 0 && max > min) return `Rs ${min} - Rs ${max}+`
    return min > 0 ? `Rs ${min}+` : selectedService?.price || ''
  }

  const handleApplyCoupon = async (offerToApply = null) => {
    const target = offerToApply || availableOffers.find(o => o.code.toUpperCase() === couponInput.trim().toUpperCase())
    if (!target) {
      setCouponError('Invalid or expired coupon code')
      setAppliedOffer(null)
      return
    }
    const res = calculateDiscount(target, rawTotalAmount(), { serviceType: 'grooming' })
    if (!res.valid) {
      setCouponError(res.error || 'Coupon cannot be applied to this booking')
      setAppliedOffer(null)
      return
    }

    if (target.customerEligibility === 'first_time') {
      const isFirst = await checkFirstTimeCustomer(db, {
        userId: user?.uid,
        phone: form.phone,
        serviceType: target.applicableService || 'grooming',
      })
      if (!isFirst) {
        setCouponError('This coupon is valid for first-time customers only.')
        setAppliedOffer(null)
        return
      }
    }

    if (target.usageLimit === 'once') {
      const alreadyUsed = await checkCouponUsage(db, target.code, {
        userId: user?.uid,
        phone: form.phone,
      })
      if (alreadyUsed) {
        setCouponError('You have already used this coupon code.')
        setAppliedOffer(null)
        return
      }
    }

    setAppliedOffer(target)
    setCouponInput(target.code)
    setCouponError('')
    setShowOffersList(false)
  }

  const handleRemoveCoupon = () => {
    setAppliedOffer(null)
    setCouponInput('')
    setCouponError('')
  }

  const checkSlotCapacity = async (slotLabel) => {
    if (!slotLabel || !form.date) return false
    try {
      const latestSettings = await fetchBookingSettings(db)
      const q = query(
        collection(db, 'bookings'),
        where('date', '==', form.date)
      )
      const snap = await getDocs(q)
      const capacity = Math.max(1, Number(latestSettings?.slotCapacity || bookingSettings?.slotCapacity || 1))
      const count = snap.docs
        .map(d => d.data())
        .filter(b => {
          const status = String(b.status || '').toLowerCase()
          return status !== BOOKING_STATUS.CANCELLED && String(b.slot || '').trim() === String(slotLabel || '').trim()
        })
        .length
      return count >= capacity
    } catch {
      return false
    }
  }

  const isFacilityClosed = Boolean(bookingSettings?.emergencyClosure || bookingSettings?.acceptBookings === false || bookingSettings?.isServicePaused)

  const pastelFor = (index) => ({ '--service-pastel': SERVICE_PASTELS[index % SERVICE_PASTELS.length] })
  const handleSubmit = async () => {
    if (isFacilityClosed) {
      alert(bookingSettings?.emergencyNotice || 'Our facility is temporarily closed for online bookings. Please check back later.')
      return
    }
    if (isBlocked) {
      alert('Your account is blocked from booking. Please contact the admin.')
      return
    }
    if ((selectedServices.length === 0 && selectedPackages.length === 0) || !form.petName || !form.ownerName || !form.phone || !form.date || !form.slot || !bookableSlots.includes(form.slot) || bookedSlots.includes(form.slot) || blockedDateSlots.includes(form.slot) || (form.bookingType === 'home' && !form.address.trim())) return
    setLoading(true)
    try {
      const capacityReached = await checkSlotCapacity(form.slot)
      if (capacityReached) {
        alert('That time slot is no longer available. Please choose another time.')
        setLoading(false)
        return
      }
      const breed = form.customBreed || form.petBreed
      const normalizedSlot = normalizeSlotString(form.slot)
      const bookingStart = parseSlotStart(form.date, normalizedSlot)
      const bookingData = {
        ...form, slot: normalizedSlot, serviceId: selectedServices[0] || '', petBreed: breed,
        petId: selectedPetId,
        petPhotoUrl: selectedPet?.photoUrl || '',
        petDob: selectedPet?.dob || '',
        petWeight: selectedPet?.weight || '',
        petGender: selectedPet?.gender || '',
        serviceIds: selectedServices,
        serviceNames: selectedServiceList.map(s => s.name),
        selectedPackages,
        packageNames: selectedPkgs.map(p => p.name),
        userId: user.uid, userEmail: user.email,
        serviceName: bookingLabel,
        serviceTotal: serviceTotal(),
        visitCharge: visitCharge(),
        originalSubtotal: rawTotalAmount(),
        couponCode: appliedOffer ? appliedOffer.code : null,
        discountAmount: currentDiscount,
        superCoinsUsed: coinsToApply,
        superCoinsDiscount: coinDiscount,
        estimatedTotal: totalAmount(),
        estimatedTotalMax: totalAmountMax(),
        paymentMode,
        isWalkIn: false,
        status: BOOKING_STATUS.PENDING,
        bookingStartAt: bookingStart ? Timestamp.fromDate(bookingStart) : null,
        createdAt: serverTimestamp(),
      }
      const ref = await addDoc(collection(db, 'bookings'), bookingData)
      setBookingRef({ id: ref.id, ...bookingData })

      // Deduct redeemed SuperCoins from user profile if applied
      if (coinsToApply > 0 && user?.uid) {
        redeemSuperCoins(db, {
          userId: user.uid,
          coins: coinsToApply,
          bookingId: ref.id,
          serviceType: 'grooming',
          description: `Redeemed on Grooming Booking #${ref.id.slice(-6).toUpperCase()}`,
        }).catch(err => console.warn('Could not deduct SuperCoins:', err))
      }

      if (savePhoneToProfile && user?.uid && form.phone.trim()) {
        const cleanPhone = form.phone.replace(/\D/g, '').slice(0, 10)
        setDoc(doc(db, 'profiles', user.uid), {
          phone: cleanPhone,
          updatedAt: serverTimestamp(),
        }, { merge: true }).catch(err => console.warn('Could not save phone to profile:', err))
        setHasProfilePhone(true)
      }

      // Notify Admin via notifications collection and push notification
      try {
        const notifTitle = `New Appointment Request: ${form.petName}`
        const notifMsg = `${form.petName} (${form.petType}) - ${bookingLabel} on ${form.date} at ${form.slot} by ${form.ownerName}`
        await addDoc(collection(db, 'notifications'), {
          userId: '',
          userEmail: ADMIN_EMAIL,
          title: notifTitle,
          message: notifMsg,
          type: 'booking_request',
          bookingId: ref.id,
          actionUrl: `/admin/bookings`,
          read: false,
          createdAt: serverTimestamp(),
        })

        fetch('/api/send-push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userEmail: ADMIN_EMAIL,
            toAdmin: true,
            title: notifTitle,
            body: notifMsg,
            bookingId: ref.id,
            actionUrl: `/admin/bookings`,
          }),
        }).catch(() => { })
      } catch { }

      setBookingToast('Thank you! Your appointment request has been submitted successfully.')
      setDone(true)
    } catch (err) { alert(err?.message || 'Booking failed. Please try again.') }
    setLoading(false)
  }

  const whatsappLink = bookingRef
    ? (adminWhatsappNumber ? `https://wa.me/${adminWhatsappNumber}?text=${buildWhatsAppMessage({ ...bookingRef, id: bookingRef.id }, shopName)}` : '#')
    : '#'

  const today = format(startOfToday(), 'yyyy-MM-dd')
  const maxDate = format(addDays(startOfToday(), 30), 'yyyy-MM-dd')

  const S = {
    page: { background: 'var(--bg)', paddingTop: 'var(--navbar-height, 98px)', minHeight: '100vh', transition: 'padding-top 0.25s ease' },
    wrap: { maxWidth: '680px', margin: '0 auto', padding: '20px 16px 100px' },
    card: { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '20px', padding: '24px 18px' },
    label: { fontSize: '11px', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--muted)', display: 'block', marginBottom: '6px' },
    back: { display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--muted)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '13px', marginBottom: '20px', padding: 0 },
    stepNum: (s) => ({
      width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: '11px', fontWeight: 700,
      background: step > s ? 'var(--gradient)' : step === s ? 'var(--accent-bg)' : 'var(--surface)',
      color: step > s ? '#000' : step === s ? 'var(--accent)' : 'var(--muted)',
      border: step > s ? 'none' : step === s ? '2px solid var(--accent)' : '1px solid var(--border)',
    }),
  }

  if (done && bookingRef) {
    const rawCoins = calculateCoinsEarned(bookingRef?.estimatedTotal || totalAmount(), superCoinsSettings)
    const fallbackCoins = Math.max(0, Math.round(((Number(bookingRef?.estimatedTotal || totalAmount()) || 0) * (superCoinsSettings?.earnPercentage || 5)) / 100))
    const potentialCoins = rawCoins > 0 ? rawCoins : fallbackCoins

    return (
      <div ref={bookingTopRef} style={{ background: 'var(--bg)', minHeight: '100vh', paddingTop: 'calc(var(--navbar-height, 70px) + 6px)', paddingBottom: '32px', paddingLeft: '10px', paddingRight: '10px', overflowX: 'hidden' }}>
        {bookingToast && (
          <div style={{ position: 'fixed', top: '18px', right: '18px', zIndex: 1300 }}>
            <Toast message={bookingToast} type="success" onClose={() => setBookingToast('')} />
          </div>
        )}
        <div style={{ maxWidth: '460px', margin: '0 auto', width: '100%', textAlign: 'center' }}>
          {/* Top Hero Section with Floating Paws & Check Badge */}
          <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '8px', paddingTop: '0px' }}>
            {/* Subtle background floating paws */}
            <div style={{ position: 'absolute', color: '#D6BA8F', opacity: 0.28, pointerEvents: 'none', zIndex: 1, top: '-2px', left: '20%', transform: 'rotate(-15deg)' }} aria-hidden="true">
              <PawPrint size={26} />
            </div>
            <div style={{ position: 'absolute', color: '#D6BA8F', opacity: 0.28, pointerEvents: 'none', zIndex: 1, top: '-2px', right: '20%', transform: 'rotate(15deg)' }} aria-hidden="true">
              <PawPrint size={26} />
            </div>

            {/* Green Success Badge with Gold Sunburst Radiance */}
            <div style={{ position: 'relative', width: '64px', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 8px', zIndex: 2 }}>
              <svg style={{ position: 'absolute', width: '78px', height: '78px', top: '-7px', left: '-7px', pointerEvents: 'none' }} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <line x1="50" y1="4" x2="50" y2="13" stroke="#E2B768" strokeWidth="3" strokeLinecap="round" />
                <line x1="75" y1="14" x2="69" y2="22" stroke="#E2B768" strokeWidth="3" strokeLinecap="round" />
                <line x1="88" y1="36" x2="79" y2="40" stroke="#E2B768" strokeWidth="3" strokeLinecap="round" />
                <line x1="25" y1="14" x2="31" y2="22" stroke="#E2B768" strokeWidth="3" strokeLinecap="round" />
                <line x1="12" y1="36" x2="21" y2="40" stroke="#E2B768" strokeWidth="3" strokeLinecap="round" />
              </svg>

              <div style={{ position: 'absolute', pointerEvents: 'none', opacity: 0.45, left: '-12px', top: '18px', transform: 'rotate(-20deg)' }} aria-hidden="true">
                <PawPrint size={18} color="#DEC49C" />
              </div>
              <div style={{ position: 'absolute', pointerEvents: 'none', opacity: 0.45, right: '-12px', top: '18px', transform: 'rotate(20deg)' }} aria-hidden="true">
                <PawPrint size={18} color="#DEC49C" />
              </div>

              <div style={{ width: '52px', height: '52px', borderRadius: '50%', background: '#DCFCE7', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px rgba(22, 163, 74, 0.16)' }}>
                <div style={{ width: '34px', height: '34px', borderRadius: '50%', border: '2.4px solid #16A34A', background: '#DCFCE7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Check size={18} strokeWidth={3.4} color="#16A34A" />
                </div>
              </div>
            </div>

            <h2 style={{ fontFamily: '"Playfair Display",serif', fontSize: '21px', fontWeight: 800, color: 'var(--text)', margin: '0 0 3px', textAlign: 'center', letterSpacing: '-0.2px' }}>Booking Request Sent!</h2>
            <p style={{ color: 'var(--muted)', fontSize: '12px', margin: '0 auto 8px', lineHeight: 1.4, textAlign: 'center' }}>Your appointment request has been received. We'll confirm it shortly.</p>
          </div>

          {/* Booking Summary Card */}
          <div style={{ background: 'var(--card)', border: '1.5px solid var(--border)', borderRadius: '16px', padding: '12px 14px 8px', margin: '8px auto 12px', boxShadow: '0 4px 20px rgba(0,0,0,0.04)', textAlign: 'left' }}>
            {/* Card Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '8px', marginBottom: '2px', borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '26px', height: '26px', borderRadius: '7px', background: 'var(--accent-bg)', border: '1.2px solid var(--accent-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}>
                  <Calendar size={14} />
                </div>
                <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--accent)', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                  BOOKING SUMMARY
                </span>
              </div>
              <span style={{ background: 'var(--accent-bg)', border: '1.2px solid var(--accent-border)', color: 'var(--accent)', fontWeight: 800, fontSize: '11px', letterSpacing: '0.6px', padding: '2px 8px', borderRadius: '999px', whiteSpace: 'nowrap' }}>
                #{bookingRef.id.slice(0, 8).toUpperCase()}
              </span>
            </div>

            {/* 1. Pet Name */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', flexShrink: 0 }}>
                  <PawPrint size={14} />
                </div>
                <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--muted)' }}>Pet Name</span>
              </div>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>
                {form.petName} ({form.petType})
              </span>
            </div>

            {/* 2. Service */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', flexShrink: 0 }}>
                  <PackageIcon size={14} />
                </div>
                <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--muted)' }}>Service</span>
              </div>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', textAlign: 'right', maxWidth: '65%' }}>
                {bookingLabel}
              </span>
            </div>

            {/* 3. Visit Type */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', flexShrink: 0 }}>
                  {form.bookingType === 'home' ? <Home size={14} /> : <Store size={14} />}
                </div>
                <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--muted)' }}>Visit Type</span>
              </div>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>
                {getBookingTypeLabel(form.bookingType)}
              </span>
            </div>

            {/* 4. Date & Time */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', flexShrink: 0 }}>
                  <Calendar size={14} />
                </div>
                <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--muted)' }}>Schedule</span>
              </div>
              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>
                {form.date} · {form.slot}
              </span>
            </div>

            {/* 5. Visit Charge */}
            {visitCharge() > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', flexShrink: 0 }}>
                    <Home size={14} />
                  </div>
                  <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--muted)' }}>Visit Charge</span>
                </div>
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>
                  Rs {visitCharge()}
                </span>
              </div>
            )}

            {/* 6. SuperCoins Used */}
            {bookingRef.superCoinsUsed > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', flexShrink: 0 }}>
                    🪙
                  </div>
                  <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--muted)' }}>SuperCoins Used</span>
                </div>
                <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#D97706', textAlign: 'right' }}>
                  {bookingRef.superCoinsUsed} coins (-Rs {bookingRef.superCoinsDiscount || bookingRef.superCoinsUsed})
                </span>
              </div>
            )}

            {/* 7. Est. Total */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', flexShrink: 0 }}>
                  <IndianRupee size={14} strokeWidth={2.4} />
                </div>
                <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--muted)' }}>Est. Total</span>
              </div>
              <span style={{ fontSize: '17px', fontWeight: 800, color: 'var(--accent)', textAlign: 'right' }}>
                {totalPrice()}
              </span>
            </div>

            {/* 8. Cashback on Completion */}
            {potentialCoins > 0 && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '7px 10px',
                margin: '6px 0',
                background: 'linear-gradient(135deg, #FFFDF5 0%, #FEF9C3 100%)',
                border: '1px solid #FDE68A',
                borderRadius: '10px',
                gap: '8px',
                boxSizing: 'border-box',
                width: '100%',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flexShrink: 1 }}>
                  <span style={{ fontSize: '13.5px', lineHeight: 1, flexShrink: 0 }}>🪙</span>
                  <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#78350F', whiteSpace: 'nowrap' }}>
                    Cashback on Completion
                  </span>
                </div>
                <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#16A34A', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  +{potentialCoins} SuperCoins
                </span>
              </div>
            )}

            {/* 9. Payment */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', flexShrink: 0 }}>
                  <Tag size={14} />
                </div>
                <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--muted)' }}>Payment</span>
              </div>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text)', textAlign: 'right' }}>
                {getPaymentModeLabel(bookingRef.paymentMode || paymentMode)}
              </span>
            </div>

            {/* 10. Status */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0 2px', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', flexShrink: 0 }}>
                  <Hourglass size={14} />
                </div>
                <span style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--muted)' }}>Status</span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: 'var(--accent-bg)', border: '1.2px solid var(--accent-border)', color: 'var(--accent)', padding: '4px 10px', borderRadius: '8px', fontSize: '11.5px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                <Hourglass size={11} strokeWidth={2.5} />
                <span>Pending Confirmation</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', maxWidth: '420px', margin: '0 auto', paddingBottom: '24px' }}>
            <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="btn" style={{ background: '#25D366', color: '#fff', padding: '10px 18px', height: '42px', borderRadius: '12px', justifyContent: 'center', fontWeight: 700, fontSize: '14px', boxSizing: 'border-box' }}><MessageCircle size={16} /> Send to WhatsApp</a>
            <button onClick={() => navigate('/my-bookings')} className="btn btn-primary" style={{ padding: '10px 18px', height: '42px', borderRadius: '12px', justifyContent: 'center', fontSize: '14px', boxSizing: 'border-box' }}>View My Bookings</button>
            <button onClick={() => { setDone(false); setStep(1); setForm(p => ({ ...p, slot: '' })) }} className="btn btn-secondary" style={{ padding: '6px 18px', height: '36px', borderRadius: '10px', justifyContent: 'center', fontSize: '13px', boxSizing: 'border-box' }}>Book Another</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={S.page}>
      {bookingToast && (
        <div style={{ position: 'fixed', top: '18px', right: '18px', zIndex: 1300 }}>
          <Toast message={bookingToast} type="success" onClose={() => setBookingToast('')} />
        </div>
      )}
      <div ref={bookingTopRef} className="book-page-wrap" style={S.wrap}>
        <h1 style={{ fontFamily: '"Playfair Display",serif', fontSize: '22px', fontWeight: 800, color: 'var(--text)', marginBottom: '4px' }}>Book Appointment</h1>
        <p style={{ color: 'var(--muted)', marginBottom: '16px', fontSize: '12.5px' }}>Fill the details below to schedule your visit</p>

        {isFacilityClosed && (
          <div style={{
            background: '#FEF2F2',
            border: '1.5px solid #F87171',
            borderRadius: '14px',
            padding: '12px 18px',
            marginBottom: '16px',
            textAlign: 'center',
            boxShadow: '0 2px 12px rgba(239, 68, 68, 0.06)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#991B1B', marginBottom: '4px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '26px', height: '26px', borderRadius: '50%', background: '#FEE2E2', color: '#DC2626', flexShrink: 0 }}>
                <ShieldAlert size={16} />
              </span>
              <strong style={{ fontSize: '14.5px', fontWeight: 800 }}>
                {bookingSettings?.closureTitle || (bookingSettings?.emergencyClosure ? 'Center Temporarily Closed for Bookings' : 'Pet Grooming Temporarily Paused')}
              </strong>
            </div>
            {bookingSettings?.emergencyNotice && (
              <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#B91C1C', lineHeight: 1.45 }}>
                {bookingSettings.emergencyNotice}
              </p>
            )}
            {bookingSettings?.reopenDate && (
              <div style={{ marginTop: '8px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 700, color: '#7F1D1D', background: '#FEE2E2', padding: '3px 10px', borderRadius: '999px', border: '1px solid #FCA5A5' }}>
                  📅 Expected to reopen on: {bookingSettings.reopenDate}
                </span>
              </div>
            )}
          </div>
        )}

        {isBlocked && (
          <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.22)', color: '#ef4444', fontSize: '13px', padding: '12px 14px', borderRadius: '12px', marginBottom: '16px' }}>
            Your account is blocked from creating new bookings. You can still log in and view your account.
          </div>
        )}

        {/* Steps */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '18px', flexWrap: 'wrap' }}>
          {[{ n: 1, label: 'Service' }, { n: 2, label: 'Pet Details' }, { n: 3, label: 'Date & Time' }].map((s, i, arr) => (
            <div key={s.n} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                <div style={S.stepNum(s.n)}>{step > s.n ? <CheckCircle size={13} /> : s.n}</div>
                <span style={{ fontSize: '10px', color: step === s.n ? 'var(--accent)' : 'var(--muted)', fontWeight: step === s.n ? 700 : 400 }}>{s.label}</span>
              </div>
              {i < arr.length - 1 && <div style={{ width: '24px', height: '2px', background: step > s.n ? 'var(--accent)' : 'var(--border)', borderRadius: '1px', marginBottom: '14px' }} />}
            </div>
          ))}
        </div>

        <div className={step === 1 ? 'book-step-one' : 'book-card-responsive'} style={step === 1 ? undefined : S.card}>
          {/* Step 1 - Service */}
          {step === 1 && (
            <div className="book-step-one-inner">
              <section className="book-service-panel">
                <div className="book-section-head">
                  <h2>Choose a Service</h2>
                  <p>Select one or more services</p>
                </div>

                <div className="book-service-grid">
                  {visibleServices.map((s, index) => {
                    const sel = selectedServices.includes(s.id)
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleService(s.id)}
                        className={`book-selection-card${sel ? ' selected' : ''}`}
                        style={pastelFor(index)}
                      >
                        <div className="book-selection-icon" aria-hidden="true">
                          {s.iconImageUrl ? (
                            <img className="book-selection-icon-image" src={s.iconImageUrl} alt="" loading="lazy" />
                          ) : (
                            <span className="book-selection-fallback-icon">{renderServiceIcon(s.iconKey, s.icon, 28)}</span>
                          )}
                        </div>
                        <div className="book-selection-copy">
                          <strong>{s.name}</strong>
                          <span>{s.price}</span>
                        </div>
                        <div className="book-card-checkbox" aria-hidden="true">
                          {sel && <Check size={12} strokeWidth={3.5} />}
                        </div>
                      </button>
                    )
                  })}
                </div>

                {packages.length > 0 && (
                  <div className="book-packages-section">
                    <div className="book-section-head book-section-head-compact">
                      <h2>Add-on Packages</h2>
                      <p>Select multiple packages to combine services</p>
                    </div>
                    <div className="book-package-grid">
                      {packages.map((pkg, index) => {
                        const sel = selectedPackages.includes(pkg.id)
                        const togglePkg = (pkgId) => {
                          setSelectedPackages(prev =>
                            prev.includes(pkgId)
                              ? prev.filter(id => id !== pkgId)
                              : [...prev, pkgId]
                          )
                        }
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => togglePkg(pkg.id)}
                            className={`book-selection-card book-package-card${sel ? ' selected' : ''}`}
                            style={pastelFor(index + visibleServices.length)}
                          >
                            <div className="book-selection-icon" aria-hidden="true">
                              {(pkg.iconImageUrl || pkg.imageUrl || pkg.image) ? (
                                <img className="book-selection-icon-image" src={pkg.iconImageUrl || pkg.imageUrl || pkg.image} alt="" loading="lazy" />
                              ) : (
                                <span className="book-selection-fallback-icon"><PackageIcon size={24} /></span>
                              )}
                            </div>
                            <div className="book-selection-copy">
                              <strong>{pkg.name}</strong>
                              {pkg.description && <small>{pkg.description}</small>}
                              <span>{pkg.priceRange || (pkg.price ? `Rs ${pkg.price}` : '')}</span>
                            </div>
                            <div className="book-card-checkbox" aria-hidden="true">
                              {sel && <Check size={12} strokeWidth={3.5} />}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {(selectedServices.length > 0 || selectedPackages.length > 0) && (
                  <div className="book-estimate-card">
                    <span>Estimated Total</span>
                    <strong>{totalPrice()}</strong>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (isFacilityClosed) {
                      alert(bookingSettings?.emergencyNotice || 'Our facility is temporarily closed for online bookings.')
                      return
                    }
                    setStep(2)
                  }}
                  disabled={selectedServices.length === 0 && selectedPackages.length === 0}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    justifyContent: 'center',
                    gap: '8px',
                    marginTop: '18px',
                    height: '44px',
                    fontSize: '14.5px',
                    fontWeight: 700,
                    borderRadius: '12px',
                    boxSizing: 'border-box',
                    ...(isFacilityClosed ? { opacity: 0.6, cursor: 'not-allowed' } : {}),
                  }}
                >
                  {isFacilityClosed ? (
                    bookingSettings?.buttonLabel || 'Grooming Temporarily Paused'
                  ) : (
                    <>
                      Continue <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </section>
            </div>
          )}

          {/* Step 2 - Pet & Owner details */}
          {step === 2 && (
            <div>
              <button style={S.back} onClick={() => setStep(1)}><ChevronLeft size={16} /> Back</button>
              <h2 style={{ fontWeight: 700, color: 'var(--text)', fontSize: '18px', marginBottom: '20px' }}>Your Details</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' }}>
                    <label style={{ ...S.label, marginBottom: 0 }}>Select Pet Profile</label>
                    <Link to="/my-pets" style={{ color: 'var(--accent)', fontSize: '12px', fontWeight: 700, textDecoration: 'none' }}>Manage pets</Link>
                  </div>
                  {pets.length > 0 ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                      {pets.map(pet => {
                        const sel = selectedPetId === pet.id
                        return (
                          <button
                            key={pet.id}
                            type="button"
                            onClick={() => applyPet(pet)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '8px 10px',
                              borderRadius: '12px',
                              textAlign: 'left',
                              cursor: 'pointer',
                              border: `1.5px solid ${sel ? 'var(--accent)' : 'var(--border)'}`,
                              background: sel ? 'var(--accent-bg)' : 'var(--surface)',
                              transition: 'all 0.15s ease',
                              minWidth: 0,
                            }}
                          >
                            {pet.photoUrl ? (
                              <img
                                src={pet.photoUrl}
                                alt={pet.name}
                                style={{
                                  width: '36px',
                                  height: '36px',
                                  borderRadius: '50%',
                                  objectFit: 'cover',
                                  border: `1px solid ${sel ? 'var(--accent)' : 'var(--border)'}`,
                                  flexShrink: 0,
                                }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: '36px',
                                  height: '36px',
                                  borderRadius: '50%',
                                  background: 'var(--card)',
                                  border: `1px solid ${sel ? 'var(--accent)' : 'var(--border)'}`,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color: 'var(--accent)',
                                  flexShrink: 0,
                                }}
                              >
                                <PawPrint size={16} />
                              </div>
                            )}
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div
                                style={{
                                  color: sel ? 'var(--accent)' : 'var(--text)',
                                  fontSize: '12.5px',
                                  fontWeight: 800,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {pet.name}
                              </div>
                              <div
                                style={{
                                  color: 'var(--muted)',
                                  fontSize: '10.5px',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {pet.breed || pet.type}
                              </div>
                            </div>
                            <div
                              style={{
                                width: '18px',
                                height: '18px',
                                borderRadius: '50%',
                                flexShrink: 0,
                                border: `1.5px solid ${sel ? 'var(--accent)' : 'var(--border)'}`,
                                background: sel ? 'var(--accent)' : 'transparent',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#000',
                                fontWeight: 700,
                                fontSize: '10px',
                              }}
                            >
                              {sel ? <CheckCircle size={12} /> : ''}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <div style={{ background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: '12px', padding: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                      <span style={{ color: 'var(--muted)', fontSize: '13px' }}>No saved pets yet. You can add one or continue manually.</span>
                      <Link to="/my-pets" className="btn btn-secondary" style={{ padding: '8px 12px', fontSize: '12px' }}>
                        <Plus size={14} /> Add Pet
                      </Link>
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={S.label}>Your Name *</label>
                    <input className="input" placeholder="Full name" value={form.ownerName} onChange={e => update('ownerName', e.target.value)} />
                  </div>
                  <div>
                    <label style={S.label}>Phone *</label>
                    <input className="input" placeholder="10-digit number" value={form.phone} maxLength={10} onChange={e => update('phone', e.target.value.replace(/\D/g, ''))} />
                    {!hasProfilePhone && user?.uid && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontSize: '11.5px', color: 'var(--muted)', cursor: 'pointer', userSelect: 'none' }}>
                        <input
                          type="checkbox"
                          checked={savePhoneToProfile}
                          onChange={e => setSavePhoneToProfile(e.target.checked)}
                          style={{ accentColor: 'var(--accent)', cursor: 'pointer', width: '14px', height: '14px' }}
                        />
                        <span>Save to profile</span>
                      </label>
                    )}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={S.label}>Pet Name *</label>
                    <input className="input" placeholder="e.g. Bruno" value={form.petName} onChange={e => { setSelectedPetId(''); update('petName', e.target.value) }} />
                  </div>
                  <div>
                    <label style={S.label}>Pet Type *</label>
                    <select className="input" value={form.petType} onChange={e => { setSelectedPetId(''); update('petType', e.target.value); update('petBreed', ''); update('customBreed', '') }}>
                      {PET_TYPES.map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                </div>

                {/* Breed selection */}
                <div>
                  <label style={S.label}>Breed {breedSuggestions.length > 0 ? '(select or type)' : '(optional)'}</label>
                  {breedSuggestions.length > 0 ? (
                    <div>
                      <select className="input" value={form.petBreed} onChange={e => { setSelectedPetId(''); update('petBreed', e.target.value); if (e.target.value !== 'other') update('customBreed', '') }} style={{ marginBottom: '8px' }}>
                        <option value="">Select breed</option>
                        {breedSuggestions.map(b => <option key={b}>{b}</option>)}
                        <option value="other">Other / Mixed</option>
                      </select>
                      {(form.petBreed === 'other' || !breedSuggestions.includes(form.petBreed)) && (
                        <input className="input" placeholder="Type breed name..." value={form.customBreed} onChange={e => { setSelectedPetId(''); update('customBreed', e.target.value) }} />
                      )}
                    </div>
                  ) : (
                    <input className="input" placeholder="Enter breed (optional)" value={form.customBreed} onChange={e => { setSelectedPetId(''); update('customBreed', e.target.value) }} />
                  )}
                </div>

                <div>
                  <label style={S.label}>Special Notes (optional)</label>
                  <textarea className="input" style={{ resize: 'none' }} rows={3} placeholder="Allergies, behaviour notes, special requests..." value={form.notes} onChange={e => update('notes', e.target.value)} />
                </div>
              </div>
              <button
                onClick={() => {
                  if (isFacilityClosed) {
                    alert(bookingSettings?.emergencyNotice || 'Our facility is temporarily closed for online bookings.')
                    return
                  }
                  if (savePhoneToProfile && user?.uid && form.phone.trim()) {
                    const cleanPhone = form.phone.replace(/\D/g, '').slice(0, 10)
                    setDoc(doc(db, 'profiles', user.uid), {
                      phone: cleanPhone,
                      updatedAt: serverTimestamp(),
                    }, { merge: true }).catch(err => console.warn('Could not save phone to profile:', err))
                  }
                  setStep(3)
                }}
                disabled={!form.ownerName || !form.phone || !form.petName || isFacilityClosed}
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center', marginTop: '20px', ...(isFacilityClosed ? { opacity: 0.6, cursor: 'not-allowed' } : {}) }}
              >
                {isFacilityClosed ? (bookingSettings?.buttonLabel || 'Grooming Temporarily Paused') : 'Continue to Date & Time'}
              </button>
            </div>
          )}

          {/* Step 3 - Date & Slot */}
          {step === 3 && (
            <div>
              <button style={S.back} onClick={() => setStep(2)}><ChevronLeft size={16} /> Back</button>
              <h2 style={{ fontWeight: 700, color: 'var(--text)', fontSize: '18px', marginBottom: '20px' }}>Pick Date & Time</h2>

              <div style={{ marginBottom: '20px' }}>
                <label style={S.label}><Calendar size={11} style={{ display: 'inline', marginRight: '4px' }} /> Date *</label>
                <input type="date" className="input" min={today} max={maxDate} value={form.date} onChange={e => { update('date', e.target.value); update('slot', '') }} />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={S.label}>Visit Type *</label>
                {!bookingSettings ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                    <div style={{ padding: '12px 10px', borderRadius: '12px', background: 'var(--surface)', border: '1.5px solid var(--border)', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
                      In Store
                    </div>
                    <div style={{ padding: '12px 10px', borderRadius: '12px', background: 'var(--surface)', border: '1.5px solid var(--border)', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
                      Home Visit
                    </div>
                  </div>
                ) : visitOptions.length === 0 ? (
                  <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#ef4444', borderRadius: '12px', padding: '12px', fontSize: '13px' }}>No appointments are available for this date.</div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                    {visitOptions.map(option => (
                      <button
                        key={option.type}
                        type="button"
                        onClick={() => setForm(p => ({ ...p, bookingType: option.type, slot: '' }))}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          padding: '12px 10px',
                          borderRadius: '12px',
                          cursor: 'pointer',
                          border: `1.5px solid ${form.bookingType === option.type ? 'var(--accent)' : 'var(--border)'}`,
                          background: form.bookingType === option.type ? 'var(--accent-bg)' : 'var(--surface)',
                          color: form.bookingType === option.type ? 'var(--accent)' : 'var(--text)',
                          fontWeight: 700,
                          fontSize: '13px',
                          whiteSpace: 'nowrap',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {option.icon} {option.label}
                      </button>
                    ))}
                  </div>
                )}
                {bookingSettings?.fixedVisitCharges && (
                  <div style={{ marginTop: '10px', padding: '11px 12px', borderRadius: '12px', background: 'var(--accent-bg)', border: '1px solid var(--accent-border)', color: 'var(--text)', fontSize: '13px', display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                    <span>{getBookingTypeLabel(form.bookingType)} charge</span>
                    <strong style={{ color: 'var(--accent)' }}>{visitCharge() > 0 ? 'Rs ' + visitCharge() : 'No extra charge'}</strong>
                  </div>
                )}
              </div>

              {form.bookingType === 'home' && (
                <div style={{ marginBottom: '20px' }}>
                  <label style={S.label}>Home Visit Address *</label>
                  <div style={{ marginBottom: '12px', padding: '16px', borderRadius: '16px', border: '1px solid var(--border)', background: 'var(--surface)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', flexWrap: 'nowrap' }}>
                      <span style={{ color: 'var(--muted)', fontSize: '12px', fontWeight: 700, letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>Selected address</span>
                      <span style={{ color: 'var(--text)', fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap' }}>Type - {profileAddresses.find(addr => addr.address === form.address)?.type || 'Home'}</span>
                    </div>
                    <textarea
                      className="input"
                      rows={3}
                      value={form.address}
                      onChange={e => update('address', e.target.value)}
                      placeholder="Enter complete visit address"
                      style={{ width: '100%', resize: 'vertical', minHeight: '72px', color: 'var(--text)', background: 'var(--card)', borderRadius: '12px', border: '1px solid var(--border)', padding: '12px' }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', marginTop: '14px' }}>
                      <button type="button" className="btn btn-secondary" style={{ whiteSpace: 'nowrap' }} onClick={() => setShowAddressOptions(prev => !prev)}>
                        {showAddressOptions ? 'Hide' : 'Choose'}
                      </button>
                      <button type="button" className="btn btn-secondary" style={{ whiteSpace: 'nowrap' }} onClick={() => navigate('/profile')}>
                        Manage
                      </button>
                    </div>
                  </div>
                  {showAddressOptions && (
                    <div style={{ display: 'grid', gap: '10px', marginBottom: '12px' }}>
                      {profileAddresses.length > 0 ? profileAddresses.map(address => (
                        <button key={address.id} type="button" onClick={() => { update('address', address.address); setShowAddressOptions(false) }}
                          style={{ textAlign: 'left', padding: '14px 16px', borderRadius: '14px', border: `1px solid ${address.address === form.address ? 'var(--accent)' : 'var(--border)'}`, background: address.address === form.address ? 'var(--accent-bg)' : 'var(--card)', color: 'var(--text)', cursor: 'pointer' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '6px' }}>
                            <span style={{ fontWeight: 700 }}>{address.type}</span>
                            {address.isDefault && <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent)', background: 'rgba(255,201,61,0.2)', borderRadius: '999px', padding: '4px 8px' }}>Default</span>}
                          </div>
                          <div style={{ color: 'var(--muted)', fontSize: '13px', lineHeight: 1.5 }}>{address.address}</div>
                        </button>
                      )) : (
                        <div style={{ color: 'var(--muted)', fontSize: '13px' }}>No saved addresses found. Use Manage Addresses to add one.</div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div style={{ marginBottom: '20px' }}>
                <label style={S.label}><Clock size={11} style={{ display: 'inline', marginRight: '4px' }} /> Time Slot *</label>
                {!bookingSettings ? (
                  <div style={{ padding: '24px 16px', textAlign: 'center', background: 'var(--surface)', borderRadius: '14px', border: '1px solid var(--border)', marginTop: '8px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--muted)', fontSize: '13px', fontWeight: 600 }}>
                      <Clock size={16} style={{ animation: 'spin 1.5s linear infinite' }} />
                      <span>Loading available slots...</span>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="book-slot-grid" style={{ marginTop: '8px', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                      {availableSlots.map(slot => {
                        const isPast = isToday && !isFutureSlotForDate(form.date, slot)
                        const isBooked = bookedSlots.includes(slot)
                        const isBlocked = blockedDateSlots.includes(slot)
                        const isFull = isBooked
                        const disabled = isPast || isFull || isBlocked
                        const isSelected = form.slot === slot
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              if (!disabled) update('slot', slot)
                            }}
                            style={{
                              background: isFull
                                ? '#f3f4f6'
                                : isBlocked
                                  ? 'rgba(239, 68, 68, 0.08)'
                                  : isPast
                                    ? 'var(--surface)'
                                    : isSelected
                                      ? '#16a34a'
                                      : '#f0fdf4',
                              color: isFull
                                ? '#9ca3af'
                                : isBlocked
                                  ? '#ef4444'
                                  : isPast
                                    ? 'var(--muted)'
                                    : isSelected
                                      ? '#ffffff'
                                      : '#15803d',
                              border: `1.5px solid ${isFull
                                ? '#e5e7eb'
                                : isBlocked
                                  ? 'rgba(239, 68, 68, 0.35)'
                                  : isPast
                                    ? 'var(--border)'
                                    : isSelected
                                      ? '#15803d'
                                      : '#86efac'
                              }`,
                              borderRadius: '10px',
                              padding: '10px 4px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: disabled ? 'not-allowed' : 'pointer',
                              opacity: isFull ? 0.7 : isPast ? 0.45 : 1,
                              textAlign: 'center',
                              position: 'relative',
                              whiteSpace: 'nowrap',
                              minWidth: 0,
                              width: '100%',
                              boxSizing: 'border-box',
                              transition: 'all 0.15s ease',
                              boxShadow: isSelected ? '0 2px 8px rgba(22, 163, 74, 0.35)' : 'none',
                            }}
                            title={isBlocked ? 'Blocked by admin' : isFull ? 'This slot is full' : undefined}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                              {!disabled && !isSelected && (
                                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
                              )}
                              {isSelected && (
                                <Check size={12} strokeWidth={3} />
                              )}
                              <span>{slot}</span>
                            </div>

                            {isFull && (
                              <span style={{ display: 'block', fontSize: '9px', fontWeight: 700, color: '#9ca3af', marginTop: '2px', textTransform: 'uppercase' }}>
                                Full
                              </span>
                            )}
                            {isBlocked && (
                              <span style={{ display: 'block', fontSize: '9px', fontWeight: 700, color: '#ef4444', marginTop: '2px', textTransform: 'uppercase' }}>
                                Blocked
                              </span>
                            )}
                            {isPast && !isFull && !isBlocked && (
                              <span style={{ display: 'block', fontSize: '9px', fontWeight: 600, color: 'var(--muted)', marginTop: '2px' }}>
                                Passed
                              </span>
                            )}
                            {!disabled && !isSelected && (
                              <span style={{ display: 'block', fontSize: '9px', fontWeight: 700, color: '#16a34a', marginTop: '2px' }}>
                                Available
                              </span>
                            )}
                            {isSelected && (
                              <span style={{ display: 'block', fontSize: '9px', fontWeight: 800, color: '#ffffff', marginTop: '2px' }}>
                                Selected
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                    {availableSlots.length === 0 ? (
                      <p style={{ color: '#ef4444', fontSize: '11px', marginTop: '8px' }}>No slots are available for this visit type.</p>
                    ) : bookableSlots.length === 0 ? (
                      <p style={{ color: '#ef4444', fontSize: '11px', marginTop: '8px' }}>No future slots are available for this visit type today.</p>
                    ) : null}
                  </>
                )}
              </div>

              <div style={{ marginBottom: '20px', padding: '14px', borderRadius: '14px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <label style={S.label}>Payment Accepted</label>
                <div style={{ color: 'var(--text)', fontSize: '14px', fontWeight: 800, marginBottom: '4px' }}>Owner accepts {getPaymentModeLabel(paymentMode)}</div>
                <p style={{ color: 'var(--muted)', fontSize: '12px', lineHeight: 1.5 }}>Payment is handled directly with the owner.</p>
              </div>
              {/* Coupon / Promo Code Section */}
              <div style={{ marginBottom: '20px', padding: '16px', borderRadius: '14px', background: 'var(--surface)', border: '1px solid var(--border)', boxSizing: 'border-box', width: '100%', overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                  <label style={{ ...S.label, marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Tag size={13} style={{ color: 'var(--accent)' }} /> HAVE A PROMO CODE?
                  </label>
                  {availableOffers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowOffersList(prev => !prev)}
                      style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: '12px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                    >
                      {showOffersList ? 'Hide Offers' : `View Offers (${availableOffers.length})`}
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', width: '100%', boxSizing: 'border-box', alignItems: 'stretch' }}>
                  <input
                    type="text"
                    placeholder="ENTER COUPON CODE"
                    value={couponInput}
                    disabled={Boolean(appliedOffer)}
                    onChange={e => { setCouponInput(e.target.value.toUpperCase().replace(/\s+/g, '')); setCouponError('') }}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      width: '100%',
                      boxSizing: 'border-box',
                      height: '42px',
                      padding: '0 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--border)',
                      background: 'var(--card)',
                      color: 'var(--text)',
                      fontSize: '13px',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                      outline: 'none',
                    }}
                  />
                  {appliedOffer ? (
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="btn btn-secondary"
                      style={{ height: '42px', padding: '0 16px', fontSize: '13px', flexShrink: 0, whiteSpace: 'nowrap', boxSizing: 'border-box' }}
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleApplyCoupon()}
                      disabled={!couponInput.trim()}
                      className="btn btn-primary"
                      style={{ height: '42px', padding: '0 18px', fontSize: '13px', flexShrink: 0, whiteSpace: 'nowrap', boxSizing: 'border-box' }}
                    >
                      Apply
                    </button>
                  )}
                </div>

                {couponError && (
                  <p style={{ color: '#ef4444', fontSize: '12px', margin: '8px 0 0', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <X size={13} /> {couponError}
                  </p>
                )}

                {appliedOffer && (
                  <div style={{ marginTop: '10px', padding: '8px 12px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.25)', borderRadius: '8px', color: '#10b981', fontSize: '12.5px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Check size={14} /> Coupon {appliedOffer.code} applied! You save ₹{currentDiscount}
                  </div>
                )}

                {/* Available Offers Accordion */}
                {showOffersList && availableOffers.length > 0 && (
                  <div style={{ display: 'grid', gap: '8px', marginTop: '12px', paddingTop: '12px', borderTop: '1px dashed var(--border)' }}>
                    {availableOffers.map(off => {
                      const isPercent = off.discountType === 'percentage'
                      const isSel = appliedOffer?.id === off.id
                      return (
                        <div key={off.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: '10px', background: 'var(--card)', border: '1px solid var(--border)' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <strong style={{ fontSize: '13px', color: 'var(--accent)', letterSpacing: '0.6px' }}>{off.code}</strong>
                              <span style={{ fontSize: '11px', color: 'var(--muted)' }}>• {isPercent ? `${off.discountValue}% OFF` : `₹${off.discountValue} OFF`}</span>
                            </div>
                            <p style={{ margin: '2px 0 0', fontSize: '11.5px', color: 'var(--muted)' }}>{off.title}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleApplyCoupon(off)}
                            disabled={isSel}
                            className="btn btn-secondary"
                            style={{ height: '32px', padding: '0 12px', fontSize: '11.5px', fontWeight: 700 }}
                          >
                            {isSel ? 'Applied' : 'Apply'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* 🪙 SuperCoins Redemption Box */}
              {superCoinsSettings.enabled && (profile?.superCoins || 0) > 0 && maxCoinsRedeemable > 0 && (
                <div style={{ marginBottom: '20px', padding: '14px 16px', borderRadius: '14px', background: useSuperCoins ? '#FFFDF5' : 'var(--surface)', border: useSuperCoins ? '1.5px solid #FCD34D' : '1px solid var(--border)', boxSizing: 'border-box' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '20px' }}>🪙</span>
                      <div>
                        <strong style={{ fontSize: '13px', color: '#92400E', display: 'block' }}>
                          Redeem SuperCoins (Balance: {profile?.superCoins || 0})
                        </strong>
                        <p style={{ margin: '2px 0 0', fontSize: '11.5px', color: 'var(--muted)' }}>
                          Available: {profile?.superCoins || 0} coins · 1 coin = ₹1 discount
                        </p>
                      </div>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontWeight: 800, fontSize: '12.5px', color: '#B45309' }}>
                      <input
                        type="checkbox"
                        checked={useSuperCoins}
                        onChange={e => {
                          setUseSuperCoins(e.target.checked)
                          if (e.target.checked) {
                            setCustomCoinsInput(String(maxCoinsRedeemable))
                          } else {
                            setCustomCoinsInput('')
                          }
                        }}
                        style={{ width: '18px', height: '18px', accentColor: '#D97706', cursor: 'pointer' }}
                      />
                      {useSuperCoins ? `Applied (-₹${coinDiscount})` : 'Apply'}
                    </label>
                  </div>

                  {useSuperCoins && (
                    <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed #FCD34D', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#92400E' }}>Coins to use:</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={customCoinsInput}
                          placeholder="0"
                          onChange={e => {
                            const val = e.target.value.replace(/\D/g, '')
                            setCustomCoinsInput(val)
                          }}
                          onBlur={() => {
                            const num = parseInt(customCoinsInput, 10)
                            if (isNaN(num) || num <= 0) {
                              setCustomCoinsInput('0')
                            } else if (num > maxCoinsRedeemable) {
                              setCustomCoinsInput(String(maxCoinsRedeemable))
                            }
                          }}
                          style={{
                            width: '76px',
                            height: '32px',
                            padding: '0 8px',
                            borderRadius: '8px',
                            border: '1.5px solid #FCD34D',
                            background: '#FFFFFF',
                            fontWeight: 800,
                            fontSize: '13px',
                            color: '#92400E',
                            textAlign: 'center',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setCustomCoinsInput(String(maxCoinsRedeemable))}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            border: '1px solid #D97706',
                            background: '#FEF3C7',
                            color: '#92400E',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                          }}
                        >
                          Max ({maxCoinsRedeemable})
                        </button>
                      </div>

                      <span style={{ fontSize: '12px', fontWeight: 800, color: '#16A34A' }}>
                        Discount: -₹{coinDiscount}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {form.slot && (
                <div style={{ background: 'var(--accent-bg)', border: '1px solid var(--accent-border)', borderRadius: '14px', padding: '16px', marginBottom: '20px' }}>
                  <p style={{ color: 'var(--accent)', fontWeight: 700, fontSize: '13px', marginBottom: '12px' }}>Booking Summary</p>
                  {[
                    { k: 'Service', v: serviceLabel },
                    { k: 'Package', v: !serviceLabel && selectedPkgs.length > 0 ? selectedPkgs.map(p => p.name).join(', ') : null },
                    { k: 'Add-ons', v: serviceLabel && selectedPkgs.length > 0 ? selectedPkgs.map(p => p.name).join(', ') : null },
                    { k: 'Pet', v: `${form.petName} (${form.petType})` },
                    { k: 'Visit Type', v: getBookingTypeLabel(form.bookingType) },
                    { k: 'Date', v: form.date },
                    { k: 'Time', v: form.slot },
                    { k: 'Address', v: form.bookingType === 'home' ? form.address : null },
                    { k: 'Subtotal', v: rawTotalAmount() > 0 ? `Rs ${rawTotalAmount()}` : null },
                    { k: `Discount (${appliedOffer?.code || 'Coupon'})`, v: currentDiscount > 0 ? `-Rs ${currentDiscount}` : null },
                    { k: `SuperCoins (${coinsToApply} coins)`, v: coinDiscount > 0 ? `-Rs ${coinDiscount}` : null },
                    { k: 'Visit Charge', v: visitCharge() > 0 ? `Rs ${visitCharge()}` : null },
                    { k: 'Est. Total', v: totalPrice() },
                    { k: 'Payment', v: getPaymentModeLabel(paymentMode) },
                  ].filter(r => r.v).map(row => (
                    <div key={row.k} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ color: 'var(--muted)', fontSize: '13px' }}>{row.k}</span>
                      <span style={{ color: 'var(--text)', fontSize: '13px', fontWeight: 500, maxWidth: '200px', textAlign: 'right' }}>{row.v}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={handleSubmit}
                disabled={isFacilityClosed || isBlocked || !form.slot || !bookableSlots.includes(form.slot) || bookedSlots.includes(form.slot) || (form.bookingType === 'home' && !form.address.trim()) || loading}
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center', ...(isFacilityClosed ? { opacity: 0.6, cursor: 'not-allowed' } : {}) }}
              >
                {loading ? 'Booking...' : isFacilityClosed ? (bookingSettings?.buttonLabel || 'Grooming Temporarily Paused') : 'Confirm Booking'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
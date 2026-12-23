// src/utils/services.js

export const SERVICES = [
  {
    id: 'haircut',
    name: 'Hair Cut',
    icon: '✂️',
    description: 'Breed-specific styling cuts for all dog & cat breeds. Our groomers are trained in the latest cuts.',
    duration: '45 min',
    basePrice: 400,
    price: '₹400 – ₹800',
    color: '#D4AF37',
    image: '',
  },
  {
    id: 'spa_bath',
    name: 'Spa Bath',
    icon: '🛁',
    description: 'Luxurious bath with premium shampoos, conditioning treatment, blow dry & ear cleaning.',
    duration: '60 min',
    basePrice: 500,
    price: '₹500 – ₹1000',
    color: '#4A9EBF',
    image: '',
  },
  {
    id: 'hairstyle',
    name: 'Hair Style',
    icon: '💅',
    description: 'Creative styling, bows, bandanas & finishing touches to make your pet look their best.',
    duration: '30 min',
    basePrice: 300,
    price: '₹300 – ₹600',
    color: '#BF6FA0',
    image: '',
  },
  {
    id: 'nail_cutting',
    name: 'Nail Cutting',
    icon: '🐾',
    description: 'Safe & precise nail trimming with nail filing. Includes paw pad moisturizing treatment.',
    duration: '20 min',
    basePrice: 150,
    price: '₹150 – ₹300',
    color: '#6BAF6B',
    image: '',
  },
  {
    id: 'full_grooming',
    name: 'Full Grooming Package',
    icon: '⭐',
    description: 'Complete grooming — bath, haircut, hairstyle, nail cutting, ear cleaning & more.',
    duration: '2 hrs',
    basePrice: 1000,
    price: '₹1000 – ₹2000',
    color: '#D4AF37',
    image: '',
  },
  {
    id: 'teeth_cleaning',
    name: 'Teeth Cleaning',
    icon: '🦷',
    description: 'Gentle dental hygiene service to keep your pet\'s teeth clean and breath fresh.',
    duration: '25 min',
    basePrice: 200,
    price: '₹200 – ₹400',
    color: '#7BA7BC',
    image: '',
  },
  {
    id: 'ear_cleaning',
    name: 'Ear Cleaning',
    icon: '👂',
    description: 'Thorough ear canal cleaning to prevent infections and keep ears healthy.',
    duration: '15 min',
    basePrice: 100,
    price: '₹100 – ₹200',
    color: '#E8A87C',
    image: '',
  },
  {
    id: 'de_shedding',
    name: 'De-Shedding Treatment',
    icon: '🌿',
    description: 'Reduces excessive shedding by up to 80%. Includes special shampoo and blow-out treatment.',
    duration: '75 min',
    basePrice: 700,
    price: '₹700 – ₹1400',
    color: '#5DB075',
    image: '',
  },
]


export const PET_TYPES = [
  'Dog', 'Cat', 'Other'
]

// export const PET_TYPES = [
//   'Dog', 'Cat', 'Rabbit', 'Bird',
//   'Hamster', 'Guinea Pig', 'Fish',
//   'Turtle', 'Parrot', 'Other'
// ]

export const DOG_BREEDS = [
  'Lhasa',
  'Shih Tzu',
  'Golden Retriever',
  'Labrador Retriever',
  'German Shepherd',
  'Bulldog',
  'Dalmatian',
  'Chow Chow',
  'Pug',
  'Beagle',
  'Poodle',
  'Rottweiler',
  'Yorkshire Terrier',
  'Boxer',
  'Dachshund',
  'Siberian Husky',
  'Dobermann',
  'Great Dane',
  'Cocker Spaniel',
  'Border Collie',
  'Maltese',
  'Pomeranian',
  'Chihuahua',
  'Pashmi',
  'Akita',
  'Samoyed',
  'Saint Bernard',
  'Basset Hound',
  'Weimaraner',
  'Australian Shepherd',
  'Cavalier King Charles Spaniel',
  'Bull Terrier',
  'Alaskan Malamute',
  'Bichon Frise',
  'Papillon',
  'Tibetan Mastiff',
  'Shar Pei',
  'Whippet',
  'Irish Setter',
  'Newfoundland',
  'Basenji',
  'Belgian Malinois',
  'American Staffordshire Terrier',
  'Australian Cattle Dog',
  'Bloodhound',
  'Dogo Argentino',
  'Finnish Spitz',
  'Indian Spitz',
  'Rajapalayam',
  'Mudhol Hound',
  'Mixed Breed / Indie',
]

export const CAT_BREEDS = [
  'Persian',
  'Siamese',
  'Maine Coon',
  'Bengal',
  'Ragdoll',
  'British Shorthair',
  'Abyssinian',
  'Scottish Fold',
  'Sphynx',
  'Russian Blue',
  'Himalayan',
  'Bombay',
  'American Shorthair',
  'Exotic Shorthair',
  'Turkish Angora',
  'Norwegian Forest Cat',
  'Birman',
  'Burmese',
  'Oriental Shorthair',
  'Devon Rex',
  'Cornish Rex',
  'Selkirk Rex',
  'Manx',
  'Balinese',
  'Tonkinese',
  'Somali',
  'Egyptian Mau',
  'Japanese Bobtail',
  'American Curl',
  'Persian Chinchilla',
  'Indian Domestic Cat',
  'Mixed Breed',
]

export const BOOKING_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
}

function extractSlotParts(value) {
  if (value === null || value === undefined || value === '') return null

  const dateObj = typeof value?.toDate === 'function'
    ? value.toDate()
    : value instanceof Date
      ? value
      : null
  if (dateObj && !Number.isNaN(dateObj.getTime())) {
    return { h24: dateObj.getHours(), minute: dateObj.getMinutes() }
  }

  const text = String(value).trim()
  if (!text) return null

  const amPmMatch = text.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)\b/i)
  if (amPmMatch) {
    let h24 = Number(amPmMatch[1])
    const minute = Number(amPmMatch[2])
    const suffix = amPmMatch[3].toUpperCase()
    if (h24 >= 1 && h24 <= 12 && minute >= 0 && minute <= 59) {
      if (suffix === 'PM' && h24 !== 12) h24 += 12
      if (suffix === 'AM' && h24 === 12) h24 = 0
      return { h24, minute }
    }
  }

  const plain24 = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (plain24) {
    const h24 = Number(plain24[1])
    const minute = Number(plain24[2])
    if (h24 >= 0 && h24 <= 23 && minute >= 0 && minute <= 59) {
      return { h24, minute }
    }
  }

  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const parsed = new Date(text)
    if (!Number.isNaN(parsed.getTime())) {
      return { h24: parsed.getHours(), minute: parsed.getMinutes() }
    }
  }

  return null
}

/** Normalizes any slot input to a plain 12h string matching bookingSettings slots ("07:00 PM"). */
export function normalizeSlotString(value) {
  const parts = extractSlotParts(value)
  if (!parts) return String(value || '').trim()
  const h12 = parts.h24 % 12 || 12
  const suffix = parts.h24 >= 12 ? 'PM' : 'AM'
  return `${String(h12).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')} ${suffix}`
}

/** Formats any slot value as plain "7:00 PM" consistently across all browsers/OS (incl. iOS Safari). */
export function formatSlot(value) {
  const parts = extractSlotParts(value)
  if (!parts) return String(value || '').trim() || '-'
  const h12 = parts.h24 % 12 || 12
  const suffix = parts.h24 >= 12 ? 'PM' : 'AM'
  return `${h12}:${String(parts.minute).padStart(2, '0')} ${suffix}`
}


export const buildWhatsAppMessage = (booking, shopName = '') => {
  const source = booking.isWalkIn ? 'Walk-in' : 'Online'
  const visitType = booking.bookingType === 'home' ? 'Home Visit' : booking.bookingType === 'store' ? 'In Store' : ''
  const business = shopName || 'Paw Paw Pet Grooming'
  return encodeURIComponent(
    `*New Booking - ${business}*\n\n` +
    `${source} Appointment\n` +
    `*Owner:* ${booking.ownerName || '-'}\n` +
    `*Phone:* ${booking.phone || '-'}\n` +
    `*Pet:* ${booking.petName || '-'} (${booking.petType || '-'}${booking.petBreed ? `, ${booking.petBreed}` : ''})\n` +
    `*Service:* ${booking.serviceName || '-'}\n` +
    (visitType ? `*Visit Type:* ${visitType}\n` : '') +
    (booking.visitCharge > 0 ? `*Visit Charge:* Rs ${booking.visitCharge}\n` : '') +
    (booking.estimatedTotal > 0 ? `*Estimated Total:* Rs ${booking.estimatedTotal}+\n` : '') +
    `*Date:* ${booking.date || '-'}\n` +
    `*Time:* ${booking.slot ? formatSlot(booking.slot) : '-'}\n` +
    (booking.notes ? `*Notes:* ${booking.notes}\n` : '') +
    `\n_Booking ID: #${(booking.id || '').slice(0, 8).toUpperCase()}_`
  )
}






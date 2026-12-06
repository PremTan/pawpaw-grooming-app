// src/components/SEO.jsx
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { fetchBusinessInfo } from '../utils/businessInfo'
import { DEFAULT_HOME_FAQS_DATA, fetchHomeFaqs, getCachedHomeFaqs } from '../utils/homeFaqs'

const ROUTE_SEO = {
  '/': {
    title: 'Paw Paw | Best Pet Grooming, Boarding & Dog Walking in Pune',
    description: 'Paw Paw is Pune\'s premier pet care centre in Dhayari offering salon & home pet grooming, cage-free pet boarding hostel in Narhe, and daily GPS-tracked dog walking.',
    keywords: 'pet grooming Pune, dog grooming Dhayari, cat grooming Pune, pet boarding Narhe Pune, dog hostel Narhe, dog hostel Pune, dog walker Pune, pet salon',
  },
  '/services': {
    title: 'Pet Grooming & Spa Packages in Pune | Paw Paw Centre',
    description: 'Full-service dog & cat grooming, warm spa baths, breed haircuts, hygiene wash, nail clipping, and anti-tick treatments in Pune. Center & home visits.',
    keywords: 'pet grooming services Pune, dog haircut Dhayari, cat bath Pune, pet spa Pune, home pet grooming Pune',
  },
  '/book': {
    title: 'Book Pet Grooming Appointment in Pune | Paw Paw Salon & Home Visit',
    description: 'Instant online slot booking for dog and cat grooming at Paw Paw Centre or doorstep home visits in Pune. Certified stylists & gentle handling.',
    keywords: 'book pet grooming online, dog grooming appointment Pune, home visit dog groomer, cat grooming booking',
  },
  '/book-walking': {
    title: 'Daily Dog Walking Packages in Pune | GPS Tracked | Paw Paw',
    description: 'Professional daily dog walking service with certified walkers, live GPS tracking, pee/poop updates, and photo reports in Dhayari, Pune.',
    keywords: 'dog walking service Pune, dog walker Dhayari, monthly dog walking package, pet exercise Pune',
  },
  '/pet-walking': {
    title: 'GPS-Tracked Daily Dog Walking in Dhayari & Narhe, Pune | Paw Paw',
    description: 'Doorstep daily dog walking in Dhayari, Narhe & Sinhagad Road, Pune. View live GPS tracking features, weekly & monthly walk packs, shift timings, and verified handlers.',
    keywords: 'dog walking Dhayari Pune, dog walker Narhe, GPS tracked dog walking Pune, monthly dog walking pack Pune, paw paw dog walking',
  },
  '/book-boarding': {
    title: 'Cage-Free Pet Boarding & Dog Hostel in Narhe, Pune | Paw Paw',
    description: 'Hygienic, 24/7 attended, cage-free dog and cat boarding hostel in Narhe, Pune. Nutritious meals, play areas, and daily video/photo updates.',
    keywords: 'pet boarding Narhe Pune, dog hostel Narhe, cat boarding Narhe Pune, pet boarding Pune, dog hostel near Dhayari, dog daycare Narhe, pet hotel Pune',
  },
  '/pet-boarding': {
    title: 'Pet Boarding Hostel in Narhe, Pune | Dog & Cat Care Photos & Location | Paw Paw',
    description: 'Tour Paw Paw’s cage-free dog & cat boarding hostel in Narhe, Pune. View real hostel photos, dog & cat care routines, daily rates, safety standards, and directions.',
    keywords: 'pet boarding hostel Narhe Pune, dog hostel Narhe photos, cat boarding Narhe Pune, cage free dog boarding Pune, paw paw pet hostel Narhe',
  },
  '/gallery': {
    title: 'Pet Transformations & Boarding Gallery | Paw Paw Pune',
    description: 'See happy pets after their haircuts, baths, spa treatments, and fun play sessions at Paw Paw Pet Care Centre in Pune.',
    keywords: 'pet grooming gallery, dog haircuts Pune, pet photos, cat grooming photos',
  },
  '/reviews': {
    title: 'Customer Reviews & Ratings | Paw Paw Pet Care Pune',
    description: 'Read 5-star Google ratings and verified customer reviews from pet parents across Pune for Grooming, Boarding, and Dog Walking.',
    keywords: 'paw paw pet grooming reviews, best pet groomer Pune ratings, dog boarding reviews Pune',
  },
  '/team': {
    title: 'Certified Pet Groomers & Care Team | Paw Paw Pune',
    description: 'Meet our passionate certified groomers, professional dog walkers, and 24/7 boarding caregivers dedicated to treating your pet with love.',
    keywords: 'certified pet groomers Pune, professional dog handlers, paw paw team',
  },
}

function updateMetaTag(name, content, isProperty = false) {
  if (!content) return
  const attr = isProperty ? 'property' : 'name'
  let tag = document.querySelector(`meta[${attr}="${name}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attr, name)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', content)
}

function updateCanonical(url) {
  let link = document.querySelector('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', url)
}

export default function SEO() {
  const { pathname } = useLocation()
  const [seoContext, setSeoContext] = useState(() => ({
    businessInfo: null,
    stats: null,
    homeFaqs: getCachedHomeFaqs() || DEFAULT_HOME_FAQS_DATA,
  }))

  useEffect(() => {
    let cancelled = false
    if (pathname.startsWith('/admin') || pathname.startsWith('/walker')) return

    Promise.allSettled([
      fetchBusinessInfo(db),
      getDoc(doc(db, 'settings', 'homeStats')),
      fetchHomeFaqs(db),
    ]).then(([bizRes, statsRes, faqRes]) => {
      if (cancelled) return
      setSeoContext({
        businessInfo: bizRes.status === 'fulfilled' ? bizRes.value : null,
        stats: statsRes.status === 'fulfilled' && statsRes.value.exists() ? statsRes.value.data() : null,
        homeFaqs: faqRes.status === 'fulfilled' && faqRes.value ? faqRes.value : (getCachedHomeFaqs() || DEFAULT_HOME_FAQS_DATA),
      })
    }).catch(() => {})

    return () => {
      cancelled = true
    }
  }, [pathname.startsWith('/admin') || pathname.startsWith('/walker')])

  useEffect(() => {
    // Only manage SEO for public customer routes (skip admin & walker pages)
    if (pathname.startsWith('/admin') || pathname.startsWith('/walker')) {
      document.title = 'Paw Paw Staff Portal'
      let robots = document.querySelector('meta[name="robots"]')
      if (!robots) {
        robots = document.createElement('meta')
        robots.setAttribute('name', 'robots')
        document.head.appendChild(robots)
      }
      robots.setAttribute('content', 'noindex, nofollow')
      return
    }

    const seoData = ROUTE_SEO[pathname] || ROUTE_SEO['/']
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://pawpawpetgrooming.in'
    const fullUrl = `${origin}${pathname}`

    // 1. Update Title & Meta
    document.title = seoData.title
    updateMetaTag('description', seoData.description)
    if (seoData.keywords) updateMetaTag('keywords', seoData.keywords)
    updateMetaTag('robots', 'index, follow')

    // 2. Canonical URL (always dynamic origin)
    updateCanonical(fullUrl)

    // 3. OpenGraph tags
    updateMetaTag('og:title', seoData.title, true)
    updateMetaTag('og:description', seoData.description, true)
    updateMetaTag('og:url', fullUrl, true)
    updateMetaTag('og:type', 'website', true)

    // 4. Twitter tags
    updateMetaTag('twitter:title', seoData.title)
    updateMetaTag('twitter:description', seoData.description)

    // 5. Enriched JSON-LD LocalBusiness, Entity Links & FAQPage Schema
    const schemaId = 'pawpaw-local-schema'
    let schemaScript = document.getElementById(schemaId)
    if (!schemaScript) {
      schemaScript = document.createElement('script')
      schemaScript.id = schemaId
      schemaScript.type = 'application/ld+json'
      document.head.appendChild(schemaScript)
    }

    const biz = seoContext.businessInfo
    const contact = biz?.contact || {}
    const footer = biz?.footer || {}
    const rawPhone = String(biz?.whatsappNumber || '919021459467').replace(/\D/g, '')
    const formattedPhone = rawPhone ? `+${rawPhone}` : '+919021459467'
    const streetAddr = contact.address?.trim() || 'Dhayari'
    const gbpMapUrl = contact.googleMapsUrl?.trim() || 'https://share.google/B5WBWBrrZSI0TqhP0'
    const socialUrls = Array.isArray(footer.socials)
      ? footer.socials.map(s => String(s?.url || '').trim()).filter(u => /^https?:\/\//i.test(u))
      : []
    const sameAs = Array.from(new Set([gbpMapUrl, ...socialUrls].filter(u => /^https?:\/\//i.test(u))))

    const ratingVal = Number(seoContext.stats?.avgRating)
    const reviewCnt = Number(seoContext.stats?.totalReviews)
    const hasValidRating = Number.isFinite(ratingVal) && ratingVal > 0 && ratingVal <= 5 && Number.isFinite(reviewCnt) && reviewCnt > 0

    const businessNode = {
      '@type': ['PetStore', 'LocalBusiness'],
      '@id': `${origin}/#business`,
      'name': contact.shopName?.trim() || 'Paw Paw Pet Grooming, Boarding & Dog Walking Centre',
      'alternateName': 'Paw Paw Pet Care',
      'description': 'Pet grooming salon and doorstep home-visit pet grooming in Dhayari, Pune, cage-free dog & cat boarding hostel in Narhe, and GPS-tracked daily dog walking across Pune.',
      'url': origin,
      'logo': contact.logoUrl?.trim() || `${origin}/icon-512.png`,
      'image': `${origin}/icon-512.png`,
      'telephone': formattedPhone,
      'email': footer.email?.trim() || 'pawpawgrooming@gmail.com',
      'priceRange': '₹₹',
      'hasMap': gbpMapUrl,
      ...(sameAs.length > 0 ? { 'sameAs': sameAs } : {}),
      ...(hasValidRating ? {
        'aggregateRating': {
          '@type': 'AggregateRating',
          'ratingValue': ratingVal.toFixed(1),
          'reviewCount': Math.round(reviewCnt),
          'bestRating': '5',
          'worstRating': '1',
        },
      } : {}),
      'knowsAbout': [
        'Dog Grooming',
        'Cat Grooming',
        'Home Visit Pet Grooming',
        'Anti-Tick Bath & Treatment',
        'Cage-Free Pet Boarding Hostel',
        'Cat Boarding Lounge',
        'GPS-Tracked Dog Walking',
      ],
      'address': {
        '@type': 'PostalAddress',
        'streetAddress': streetAddr,
        'addressLocality': 'Pune',
        'addressRegion': 'Maharashtra',
        'postalCode': '411041',
        'addressCountry': 'IN',
      },
      'geo': {
        '@type': 'GeoCoordinates',
        'latitude': 18.4484,
        'longitude': 73.8090,
      },
      'areaServed': [
        { '@type': 'City', 'name': 'Pune' },
        { '@type': 'AdministrativeArea', 'name': 'Dhayari' },
        { '@type': 'AdministrativeArea', 'name': 'Narhe' },
        { '@type': 'AdministrativeArea', 'name': 'Sinhagad Road' },
        { '@type': 'AdministrativeArea', 'name': 'Katraj' },
        { '@type': 'AdministrativeArea', 'name': 'Kothrud' },
        { '@type': 'AdministrativeArea', 'name': 'Warje' },
      ],
      'openingHoursSpecification': [
        {
          '@type': 'OpeningHoursSpecification',
          'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
          'opens': '09:00',
          'closes': '20:30',
        },
      ],
      'hasOfferCatalog': {
        '@type': 'OfferCatalog',
        'name': 'Pet Care Services in Pune',
        'itemListElement': [
          {
            '@type': 'Offer',
            'itemOffered': {
              '@type': 'Service',
              'name': 'Professional Pet Grooming & Spa (Salon & Home Visit)',
              'description': 'Bath, breed haircuts, styling, nail trimming, ear cleaning, and anti-tick treatments for dogs and cats in Pune.',
            },
          },
          {
            '@type': 'Offer',
            'itemOffered': {
              '@type': 'Service',
              'name': 'Daily Dog Walking Packages (Live GPS Tracked)',
              'description': 'Certified dog walkers with live GPS tracking, pee/poop logs, and flexible morning/evening slots in Pune.',
            },
          },
          {
            '@type': 'Offer',
            'itemOffered': {
              '@type': 'Service',
              'name': 'Cage-Free Pet Boarding & Hostel',
              'description': '24/7 supervised overnight stay, nutritious meals, separate cat lounge, and daily WhatsApp updates in Narhe, Pune.',
            },
          },
        ],
      },
    }

    const activeFaqs = (seoContext.homeFaqs?.faqs || [])
      .filter(f => f && String(f.q || '').trim() && String(f.a || '').trim())
      .map(f => ({
        '@type': 'Question',
        'name': String(f.q).trim(),
        'acceptedAnswer': {
          '@type': 'Answer',
          'text': String(f.a).trim(),
        },
      }))

    const graph = [businessNode]
    if ((pathname === '/' || pathname === '') && activeFaqs.length > 0) {
      graph.push({
        '@type': 'FAQPage',
        '@id': `${origin}/#faq`,
        'mainEntity': activeFaqs,
      })
    }

    const localBusinessSchema = {
      '@context': 'https://schema.org',
      '@graph': graph,
    }

    schemaScript.text = JSON.stringify(localBusinessSchema)
  }, [pathname, seoContext])

  return null
}

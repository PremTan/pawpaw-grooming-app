import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

const MAX_INVOICE_BYTES = 1024 * 1024

const money = value => `Rs ${Number(value || 0).toLocaleString('en-IN')}`
const clean = value => String(value || '').trim()
const shortId = id => String(id || '').slice(0, 8).toUpperCase()

export const getInvoiceNumber = booking => {
  if (booking?.isBoarding) {
    const rawDate = booking?.actualCheckOutDate || booking?.checkOutDate || booking?.checkInDate || booking?.date
    const date = clean(rawDate).replaceAll('-', '') || new Date().toISOString().slice(0, 10).replaceAll('-', '')
    return `BRD${date}${shortId(booking?.id) || 'STAY'}`
  }
  if (booking?.isWalking || booking?.serviceType === 'walking') {
    const rawDate = booking?.walkingDate || booking?.date
    const date = clean(rawDate).replaceAll('-', '') || new Date().toISOString().slice(0, 10).replaceAll('-', '')
    return `WLK${date}${shortId(booking?.id) || 'WALK'}`
  }
  const date = clean(booking?.date).replaceAll('-', '') || new Date().toISOString().slice(0, 10).replaceAll('-', '')
  return `INV${date}${shortId(booking?.id) || 'BOOKING'}`
}

export const getInvoiceFileName = booking => `${getInvoiceNumber(booking)}.pdf`

export const getInvoiceSummary = (booking, businessInfo = {}) => {
  const shopName = businessInfo.contact?.shopName || 'Paw Paw Pet Grooming'
  const invoiceNo = getInvoiceNumber(booking)
  const amountPaid = getAmountPaid(booking)
  const gstAmount = getGstAmount(booking)
  const total = getTotalAmount(booking)

  if (booking?.isBoarding) {
    return [
      `${shopName} Pet Boarding Invoice`,
      `Invoice No: ${invoiceNo}`,
      `Customer: ${booking?.ownerName || '-'}`,
      `Phone: ${booking?.phone || '-'}`,
      `Pet: ${buildPetLabel(booking)}`,
      `Stay: ${booking?.checkInDate || '-'} to ${booking?.actualCheckOutDate || booking?.checkOutDate || '-'} (${booking?.stayDays || 1} Days)`,
      `Amount Paid: ${money(amountPaid)}`,
      `GST: ${gstAmount > 0 ? money(gstAmount) : 'Not applicable'}`,
      `Total: ${money(total)}`,
    ].join('\n')
  }

  if (booking?.isWalking || booking?.serviceType === 'walking') {
    const isPack = booking?.planType && booking?.planType !== 'single'
    const serviceName = isPack
      ? (booking?.planType === 'monthly' ? `Monthly Subscription Pass (${booking.totalWalks || 26} Walks)` : `7-Day Weekly Pass (${booking.totalWalks || 7} Walks)`)
      : `Dog Walking (${booking?.duration || booking?.durationMinutes || 30} Mins Session)`
    return [
      `${shopName} Dog Walking Invoice`,
      `Invoice No: ${invoiceNo}`,
      `Customer: ${booking?.ownerName || '-'}`,
      `Phone: ${booking?.phone || '-'}`,
      `Pet: ${buildPetLabel(booking)}`,
      `Service: ${serviceName}`,
      isPack
        ? `Validity: ${booking?.startDate || booking?.date || '-'} to ${booking?.estimatedEndDate || '-'}`
        : `Schedule: ${booking?.date || '-'} ${booking?.slot || ''}`.trim(),
      isPack && `Progress: ${booking?.completedWalks || 0}/${booking?.totalWalks || 0} completed${booking?.skippedDates?.length ? ` (${booking.skippedDates.length} skipped)` : ''}`,
      `Pickup: ${booking?.pickupAddress || booking?.address || booking?.area || '-'}`,
      `Amount Paid: ${money(amountPaid)}`,
      `GST: ${gstAmount > 0 ? money(gstAmount) : 'Not applicable'}`,
      `Total: ${money(total)}`,
    ].filter(Boolean).join('\n')
  }

  return [
    `${shopName} invoice`,
    `Invoice No: ${invoiceNo}`,
    `Customer: ${booking?.ownerName || '-'}`,
    `Phone: ${booking?.phone || '-'}`,
    `Pet: ${buildPetLabel(booking)}`,
    `Service: ${booking?.serviceName || '-'}`,
    `Date/Time: ${booking?.date || '-'} ${booking?.slot || ''}`.trim(),
    `Amount Paid: ${money(amountPaid)}`,
    `GST: ${gstAmount > 0 ? money(gstAmount) : 'Not applicable'}`,
    `Total: ${money(total)}`,
  ].join('\n')
}

export function encodeInvoicePayload(booking) {
  try {
    if (!booking) return ''
    const payload = {
      id: booking.id || '',
      ownerName: booking.ownerName || '',
      phone: booking.phone || '',
      userEmail: booking.userEmail || '',
      petName: booking.petName || booking.dogName || '',
      petType: booking.petType || 'Dog',
      petBreed: booking.petBreed || booking.breed || '',
      serviceName: booking.serviceName || '',
      serviceNames: Array.isArray(booking.serviceNames) ? booking.serviceNames : [],
      date: booking.date || '',
      slot: booking.slot || '',
      bookingType: booking.bookingType || 'store',
      address: booking.address || booking.pickupAddress || '',
      amountCollected: booking.amountCollected ?? booking.totalAmount ?? booking.totalPrice ?? booking.serviceTotal ?? 0,
      totalAmount: booking.totalAmount ?? booking.totalPrice ?? booking.amountCollected ?? 0,
      serviceTotal: booking.serviceTotal || 0,
      visitCharge: booking.visitCharge || 0,
      gstAmount: booking.gstAmount || 0,
      isBoarding: !!booking.isBoarding,
      isWalking: !!(booking.isWalking || booking.serviceType === 'walking'),
      walkingDate: booking.walkingDate || booking.date || '',
      walkingSlot: booking.walkingSlot || booking.slot || '',
      duration: booking.duration || booking.durationMinutes || 30,
      pickupAddress: booking.pickupAddress || booking.address || '',
      area: booking.area || '',
      checkInDate: booking.checkInDate || '',
      checkInTime: booking.checkInTime || '',
      checkOutDate: booking.checkOutDate || '',
      checkOutTime: booking.checkOutTime || '',
      actualCheckOutDate: booking.actualCheckOutDate || '',
      stayDays: booking.stayDays || 1,
      stayNights: booking.stayNights || 0,
      dailyRate: booking.dailyRate || 0,
      specialFoodCharge: booking.specialFoodCharge || 0,
      lateCheckOutCharge: booking.lateCheckOutCharge || 0,
      invoiceItems: Array.isArray(booking.invoiceItems) ? booking.invoiceItems : [],
      invoiceNumber: getInvoiceNumber(booking),
    }
    const json = JSON.stringify(payload)
    return btoa(unescape(encodeURIComponent(json)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
  } catch {
    return ''
  }
}

export function decodeInvoicePayload(str) {
  try {
    if (!str) return null
    let base64 = str.replace(/-/g, '+').replace(/_/g, '/')
    while (base64.length % 4) {
      base64 += '='
    }
    const json = decodeURIComponent(escape(atob(base64)))
    return JSON.parse(json)
  } catch {
    return null
  }
}

export const buildCustomerInvoiceWhatsAppMessage = (booking, businessInfo = {}) => {
  const shopName = businessInfo.contact?.shopName || 'Paw Paw Pet Grooming'
  const invoiceNo = getInvoiceNumber(booking)
  const isBoarding = !!booking?.isBoarding
  const isWalking = !!(booking?.isWalking || booking?.serviceType === 'walking')
  const ownerName = booking?.ownerName || 'Customer'
  const petLabel = buildPetLabel(booking)
  const amountPaid = Number(getAmountPaid(booking) || 0).toLocaleString('en-IN')

  let detailsText = ''
  if (isBoarding) {
    const stayStr = `${booking?.checkInDate || '-'} to ${booking?.actualCheckOutDate || booking?.checkOutDate || '-'}`
    const days = booking?.stayDays || 1
    detailsText = [
      `🐕 *Pet:* ${petLabel}`,
      `🏨 *Stay:* ${stayStr} (${days} Day${days > 1 ? 's' : ''})`,
    ].join('\n')
  } else if (isWalking) {
    const isPack = booking?.planType && booking?.planType !== 'single'
    const durationMins = booking?.duration || booking?.durationMinutes || 30
    const packLabel = booking?.planType === 'monthly' ? `Monthly Subscription Pass (${booking.totalWalks || 26} Walks)` :
                      booking?.planType === 'weekly' ? `7-Day Weekly Pass (${booking.totalWalks || 7} Walks)` :
                      `Dog Walking (${durationMins} Mins Session)`
    if (isPack) {
      detailsText = [
        `🐕 *Pet:* ${petLabel}`,
        `🦮 *Subscription:* ${packLabel}`,
        `📅 *Validity:* ${booking?.startDate || booking?.date || '-'} to ${booking?.estimatedEndDate || '-'}`,
        `🚶 *Walks Progress:* ${booking?.completedWalks || 0}/${booking?.totalWalks || 0} completed${booking?.skippedDates?.length ? ` (${booking.skippedDates.length} extended/skipped)` : ''}`,
        `📍 *Pickup:* ${booking?.pickupAddress || booking?.address || booking?.area || 'Doorstep Pickup'}`,
      ].join('\n')
    } else {
      const dateSlot = `${booking?.walkingDate || booking?.date || '-'}${booking?.slot || booking?.walkingSlot ? ` at ${booking.slot || booking.walkingSlot}` : ''}`
      detailsText = [
        `🐕 *Pet:* ${petLabel}`,
        `🦮 *Service:* Dog Walking (${durationMins} Mins Session)`,
        `📅 *Schedule:* ${dateSlot}`,
        `📍 *Pickup:* ${booking?.pickupAddress || booking?.address || booking?.area || 'Doorstep Pickup'}`,
      ].join('\n')
    }
  } else {
    const serviceName = booking?.serviceName || 'Grooming Service'
    const dateSlot = `${booking?.date || '-'}${booking?.slot ? ` at ${booking.slot}` : ''}`
    detailsText = [
      `🐕 *Pet:* ${petLabel}`,
      `✂️ *Service:* ${serviceName}`,
      `📅 *Date:* ${dateSlot}`,
    ].join('\n')
  }

  const baseUrl = (typeof window !== 'undefined' && window.location?.origin)
    ? window.location.origin
    : 'https://pawpawpetgrooming.com'
  const invoiceId = booking?.id || ''
  const invoiceLink = invoiceId ? `${baseUrl}/invoice/${encodeURIComponent(invoiceId)}` : ''

  const lines = [
    `*Invoice from ${shopName}* 🐾`,
    ``,
    `Dear ${ownerName},`,
    `Thank you for visiting us! Here is your invoice summary:`,
    ``,
    `📄 *Invoice No:* ${invoiceNo}`,
    detailsText,
    `💰 *Amount Paid:* Rs ${amountPaid}`,
    ``,
    ...(invoiceLink ? [
      `📥 *View & Download Official PDF Invoice:*`,
      `${invoiceLink}`,
      ``,
    ] : []),
    `Have a pawsome day! 🐾`,
  ]

  return encodeURIComponent(lines.join('\n'))
}

export async function createInvoicePdfBlob(booking, businessInfo = {}) {
  const withLogo = await buildInvoicePdf(booking, businessInfo, true)
  let blob = withLogo.output('blob')
  if (blob.size <= MAX_INVOICE_BYTES) return blob

  const withoutLogo = await buildInvoicePdf(booking, businessInfo, false)
  blob = withoutLogo.output('blob')
  return blob
}


export async function createInvoicePdfFile(booking, businessInfo = {}) {
  const blob = await createInvoicePdfBlob(booking, businessInfo)
  return new File([blob], getInvoiceFileName(booking), { type: 'application/pdf' })
}

export async function shareInvoicePdfFile(booking, businessInfo = {}, title = 'Share Invoice PDF') {
  const file = await createInvoicePdfFile(booking, businessInfo)
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({
      title,
      text: `${businessInfo.contact?.shopName || 'Paw Paw Pet Grooming'} invoice ${getInvoiceNumber(booking)}`,
      files: [file],
    })
    return true
  }

  await downloadInvoicePdf(booking, businessInfo)
  return false
}
export async function downloadInvoicePdf(booking, businessInfo = {}) {
  const blob = await createInvoicePdfBlob(booking, businessInfo)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = getInvoiceFileName(booking)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function viewInvoicePdf(booking, businessInfo = {}) {
  const blob = await createInvoicePdfBlob(booking, businessInfo)
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener,noreferrer')
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function getAmountPaid(booking) {
  if (booking?.isBoarding) {
    return Number(booking?.amountCollected || booking?.totalAmount || booking?.estimatedTotal || 0)
  }
  if (booking?.isWalking || booking?.serviceType === 'walking') {
    return Number(booking?.totalPrice || booking?.amountCollected || booking?.totalAmount || 0)
  }
  return Number(booking?.amountCollected || booking?.estimatedTotal || 0)
}

function getGstAmount(booking) {
  const raw = booking?.gstAmount ?? booking?.gst ?? booking?.taxAmount ?? booking?.tax
  const parsed = Number(raw || 0)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

function getTotalAmount(booking) {
  const explicitTotal = Number(booking?.totalAmount || 0)
  if (explicitTotal > 0) return explicitTotal
  return getAmountPaid(booking) + getGstAmount(booking)
}

function buildPetLabel(booking) {
  const details = [booking?.petType, booking?.petBreed].filter(Boolean).join(', ')
  return `${booking?.petName || '-'}${details ? ` (${details})` : ''}`
}

function addDays(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function formatDate(value) {
  const date = value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return value || '-'
  return date.toLocaleDateString('en-IN')
}

function numberToWords(value) {
  const n = Math.round(Number(value || 0))
  if (n === 0) return 'Zero rupees only'

  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
  const belowHundred = num => num < 20 ? ones[num] : `${tens[Math.floor(num / 10)]}${num % 10 ? ` ${ones[num % 10]}` : ''}`
  const belowThousand = num => {
    const hundred = Math.floor(num / 100)
    const rest = num % 100
    return `${hundred ? `${ones[hundred]} hundred` : ''}${hundred && rest ? ' ' : ''}${rest ? belowHundred(rest) : ''}`.trim()
  }

  const parts = []
  const crore = Math.floor(n / 10000000)
  const lakh = Math.floor((n % 10000000) / 100000)
  const thousand = Math.floor((n % 100000) / 1000)
  const rest = n % 1000
  if (crore) parts.push(`${belowThousand(crore)} crore`)
  if (lakh) parts.push(`${belowThousand(lakh)} lakh`)
  if (thousand) parts.push(`${belowThousand(thousand)} thousand`)
  if (rest) parts.push(belowThousand(rest))
  return `${parts.join(' ')} rupees only`.replace(/^./, c => c.toUpperCase())
}

function getLogoDataUrl(url) {
  return new Promise(resolve => {
    if (!url) {
      resolve('')
      return
    }

    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      try {
        const maxSide = 180
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.68))
      } catch {
        resolve('')
      }
    }
    image.onerror = () => resolve('')
    image.src = url
  })
}

function drawBox(doc, x, y, width, height) {
  doc.setDrawColor(210, 214, 220)
  doc.setLineWidth(1)
  doc.rect(x, y, width, height)
}

function drawTextBox(doc, title, lines, x, y, width, height) {
  drawBox(doc, x, y, width, height)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(42, 45, 50)
  doc.text(title, x + 10, y + 18)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(65, 70, 78)
  doc.text(lines.filter(Boolean), x + 10, y + 38, { maxWidth: width - 20, lineHeightFactor: 1.25 })
}

async function buildInvoicePdf(booking, businessInfo, includeLogo) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const contact = businessInfo.contact || {}
  const footer = businessInfo.footer || {}
  const shopName = contact.shopName || 'Paw Paw Pet Grooming'
  const invoiceNo = getInvoiceNumber(booking)
  const invoiceDate = new Date()
  const amountPaid = getAmountPaid(booking)
  const gstAmount = getGstAmount(booking)
  const total = getTotalAmount(booking)
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 26
  const contentWidth = pageWidth - margin * 2

  doc.setTextColor(35, 38, 43)
  doc.setDrawColor(210, 214, 220)
  doc.setLineWidth(1)
  doc.rect(10, 20, pageWidth - 20, pageHeight - 40)

  const logoData = includeLogo ? await getLogoDataUrl(contact.logoUrl) : ''
  drawBox(doc, margin + 8, 66, 92, 92)
  if (logoData) {
    doc.addImage(logoData, 'JPEG', margin + 16, 74, 76, 76, undefined, 'FAST')
  } else {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(20)
    doc.text('Paw Paw Pet Grooming', margin + 25, 118, { maxWidth: 60 })
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text(shopName, margin + 122, 80)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(65, 70, 78)
  doc.text([
    contact.address || '',
    footer.email || '',
    businessInfo.whatsappNumber || '',
  ].filter(Boolean), margin + 122, 102, { maxWidth: 250, lineHeightFactor: 1.35 })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(24)
  doc.setTextColor(20, 22, 26)
  doc.text('Invoice', pageWidth - margin - 8, 92, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(105, 111, 122)
  doc.text(`Invoice No: ${invoiceNo}`, pageWidth - margin - 8, 116, { align: 'right' })
  doc.text(`Invoice Date: ${formatDate(invoiceDate)}`, pageWidth - margin - 8, 136, { align: 'right' })
  doc.text(`Due Date: ${formatDate(addDays(invoiceDate, 3))}`, pageWidth - margin - 8, 156, { align: 'right' })

  drawBox(doc, margin + 8, 205, 260, 28)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(60, 64, 72)
  doc.text('Bill To', margin + 18, 223)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text(booking?.ownerName || '-', margin + 18, 262)
  doc.setFont('helvetica', 'normal')
  doc.text([booking?.userEmail || '', booking?.phone || ''].filter(Boolean), margin + 18, 280, { lineHeightFactor: 1.35 })

  const address = booking?.address || contact.address || '-'
  doc.setFont('helvetica', 'bold')
  doc.text('Billing Address', margin + 18, 326)
  doc.setFont('helvetica', 'normal')
  doc.text(address, margin + 18, 344, { maxWidth: 225, lineHeightFactor: 1.3 })

  const isWalking = !!(booking?.isWalking || booking?.serviceType === 'walking')
  const serviceTitle = booking?.isBoarding ? 'Boarding Facility' : isWalking ? 'Pickup Location' : 'Service Address'
  const serviceValue = booking?.isBoarding
    ? (booking?.hostelAddress || contact.address || 'Paw Paw Pet Boarding Facility')
    : isWalking
    ? (booking?.pickupAddress || booking?.address || (booking?.area ? `${booking.area}, Pune` : contact.address || 'Pickup at doorstep'))
    : (booking?.bookingType === 'home' ? address : (contact.address || 'In-store visit'))

  doc.setFont('helvetica', 'bold')
  doc.text(serviceTitle, margin + 300, 326)
  doc.setFont('helvetica', 'normal')
  doc.text(serviceValue, margin + 300, 344, { maxWidth: 230, lineHeightFactor: 1.3 })

  const isWalkingPack = isWalking && booking?.planType && booking?.planType !== 'single'
  const tableBody = (Array.isArray(booking?.invoiceItems) && booking.invoiceItems.length > 0)
    ? booking.invoiceItems
    : isWalkingPack
    ? [[
      '01',
      [
        booking?.planType === 'monthly'
          ? `Monthly Dog Walking Pass (${booking?.totalWalks || 26} Walks)`
          : `7-Day Weekly Dog Walking Pass (${booking?.totalWalks || 7} Walks)`,
        `Pet: ${buildPetLabel(booking)}`,
        `Validity: ${booking?.startDate || booking?.date || '-'} to ${booking?.estimatedEndDate || '-'}`,
        `Daily Frequency: ${booking?.walksPerDay || 1} Walk/Day (${booking?.slot || booking?.walkingSlot || 'Morning & Evening'})`,
        `Progress: ${booking?.completedWalks || 0} completed, ${(booking?.skippedDates && booking.skippedDates.length) || booking?.skippedWalks || 0} extended/skipped`,
        `Pickup: ${booking?.pickupAddress || booking?.address || booking?.area || '-'}`,
      ].join('\n'),
      `${booking?.totalWalks || (booking?.planType === 'monthly' ? 26 : 7)} Walks`,
      Number(booking?.perWalkPrice || 199).toLocaleString('en-IN'),
      Number(booking?.originalSubtotal || (booking?.perWalkPrice ? booking.perWalkPrice * (booking?.totalWalks || 7) : amountPaid)).toLocaleString('en-IN'),
    ]]
    : isWalking
    ? [[
      '01',
      [
        `Dog Walking (${booking?.duration || booking?.durationMinutes || 30} Mins Session)`,
        `Pet: ${buildPetLabel(booking)}`,
        `Schedule: ${booking?.date || '-'} at ${booking?.slot || '-'}`,
        `Pickup: ${booking?.pickupAddress || booking?.address || booking?.area || '-'}`,
      ].join('\n'),
      '1 Session',
      Number(amountPaid || 0).toLocaleString('en-IN'),
      Number(amountPaid || 0).toLocaleString('en-IN'),
    ]]
    : [[
      '01',
      [booking?.serviceName || '-', `Pet: ${buildPetLabel(booking)}`, `Appointment: ${booking?.date || '-'} ${booking?.slot || '-'}`].join('\n'),
      '1',
      Number(amountPaid || 0).toLocaleString('en-IN'),
      Number(amountPaid || 0).toLocaleString('en-IN'),
    ]]

  autoTable(doc, {
    startY: 382,
    margin: { left: margin + 8, right: margin + 8 },
    theme: 'grid',
    head: [['No.', 'Item', 'Quantity', 'Rate (Rs)', 'Amount (Rs)']],
    body: tableBody,
    styles: { font: 'helvetica', fontSize: 10, cellPadding: 8, textColor: [45, 49, 56], lineColor: [210, 214, 220], lineWidth: 1 },
    headStyles: { fillColor: [255, 255, 255], textColor: [45, 49, 56], fontStyle: 'bold', lineColor: [210, 214, 220], lineWidth: 1 },
    columnStyles: {
      0: { cellWidth: 38 },
      1: { cellWidth: 240 },
      2: { cellWidth: 75 },
      3: { cellWidth: 80 },
      4: { cellWidth: 85 },
    },
  })

  const tableBottom = doc.lastAutoTable.finalY + 14
  const terms = booking?.isBoarding
    ? ['Invoice generated after pet boarding stay is completed.', 'Payment received as recorded by admin.']
    : isWalkingPack
    ? [
        'Consolidated Dog Walking Subscription Pass.',
        'Total walk credits valid up to pack expiry date.',
        'Skipped walk days automatically extend the validity date.',
        'Payment received in full upfront.'
      ]
    : isWalking
    ? ['Invoice generated for pet walking session.', 'Payment received as recorded by admin.']
    : ['Invoice is generated only after the appointment is marked completed.', 'Payment received as recorded by admin.']
  drawTextBox(doc, 'Terms and Conditions', terms, margin + 8, tableBottom, 260, 104)
  drawTextBox(doc, 'Customer Note', [booking?.notes || booking?.additionalInstructions || ''], margin + 8, tableBottom + 118, 260, 54)

  const summaryX = margin + 285
  const labelW = 150
  const valueW = contentWidth - 285 - 8 - labelW
  const rows = [
    ['Sub Total', money(booking?.originalSubtotal || amountPaid)],
    ...(booking?.couponCode ? [
      [`Discount (${booking.couponCode})`, `-${money(booking.discountAmount || 0)}`]
    ] : []),
    ...(booking?.superCoinsUsed ? [
      [`SuperCoins Redeemed (${booking.superCoinsUsed})`, `-${money(booking.superCoinsDiscount || booking.superCoinsUsed)}`]
    ] : []),
    ...(isWalkingPack && booking?.discountAmount ? [
      [`Pack Discount (${booking.discountPercent || ''}%)`, `-${money(booking.discountAmount || 0)}`]
    ] : []),
    ['GST', gstAmount > 0 ? money(gstAmount) : 'Not applicable'],
    ['Adjustment', money(0)],
    ['Total', money(total)],
  ]

  const rowHeight = 24
  const rowStep = 30

  rows.forEach(([label, value], index) => {
    const y = tableBottom + index * rowStep
    drawBox(doc, summaryX, y, labelW, rowHeight)
    drawBox(doc, summaryX + labelW + 6, y, valueW, rowHeight)
    doc.setFont('helvetica', index === rows.length - 1 ? 'bold' : 'normal')
    doc.setFontSize(10)
    doc.setTextColor(35, 38, 43)
    doc.text(label, summaryX + 10, y + 16)
    doc.text(value, summaryX + labelW + valueW - 2, y + 16, { align: 'right' })
  })

  const totalInWordsY = tableBottom + rows.length * rowStep + 8
  drawTextBox(doc, 'Total in words', [numberToWords(total)], summaryX, totalInWordsY, labelW + valueW + 6, 48)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  doc.setTextColor(35, 38, 43)
  doc.text('Authorized Signature', pageWidth - margin - 70, pageHeight - 58, { align: 'center' })

  return doc
}


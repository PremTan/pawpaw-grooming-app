// src/components/SiteFeedbackModal.jsx
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import {
  CheckCircle2,
  Globe,
  Lightbulb,
  Mail,
  MessageSquareHeart,
  Phone,
  Send,
  Star,
  UserCheck,
  X,
} from 'lucide-react'
import { db } from '../firebase'
import { useAuth } from '../context/AuthContext'

export const FEEDBACK_CATEGORIES = [
  {
    id: 'feature',
    label: 'Feature Idea',
    shortLabel: 'Feature Idea',
    icon: Lightbulb,
    heading: 'Suggest a New Feature',
    hint: 'Tell us what tool, shortcut, or feature would make booking or pet care easier for you.',
    placeholder:
      'Example: Reminders for vaccination dates, live walking route updates, or quick repeat-booking button...',
  },
  {
    id: 'feedback',
    label: 'Website Feedback',
    shortLabel: 'Feedback',
    icon: MessageSquareHeart,
    heading: 'Share Website Feedback',
    hint: 'Let us know what you like or anything that felt slow, unclear, or tricky to use.',
    placeholder:
      'Example: Love the clean layout! On mobile, it would help if pricing is visible earlier...',
  },
  {
    id: 'website_making',
    label: 'Make a Website',
    shortLabel: 'Website Inquiry',
    icon: Globe,
    heading: 'Request a Custom Website',
    hint: 'Like this website design or booking system? Share what kind of website you want built for your business.',
    placeholder:
      'Example: Looking for a modern booking & showcase website for my clinic / salon / store with WhatsApp & admin panel...',
  },
]

export default function SiteFeedbackModal({
  open,
  onClose,
  initialCategory = 'feature',
}) {
  const { user, profile } = useAuth() || {}
  const [type, setType] = useState(initialCategory || 'feature')
  const [rating, setRating] = useState(5)
  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const isLoggedIn = Boolean(user?.uid)
  const profileName = (profile?.name || user?.displayName || '').trim()
  const profilePhone = String(profile?.phone || '').trim()
  const profileEmail = (user?.email || profile?.email || '').trim()

  useEffect(() => {
    if (!open) return
    setType(initialCategory || 'feature')
    setSubmitted(false)
    setError('')
    setMessage('')
    setRating(5)
    setGuestName('')
    setGuestPhone('')
    setGuestEmail('')
  }, [open, initialCategory, isLoggedIn])

  useEffect(() => {
    if (!open) return undefined
    const handleKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKey)
    }
  }, [open, submitting, onClose])

  if (!open || typeof document === 'undefined') return null

  const activeCategory =
    FEEDBACK_CATEGORIES.find(cat => cat.id === type) || FEEDBACK_CATEGORIES[0]

  const needsMissingPhoneForInquiry =
    isLoggedIn && type === 'website_making' && !profilePhone && !profileEmail

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const cleanName = isLoggedIn ? profileName : guestName.trim()
    const cleanPhone = isLoggedIn
      ? (profilePhone || guestPhone.trim())
      : guestPhone.trim()
    const cleanEmail = isLoggedIn
      ? (profileEmail || guestEmail.trim())
      : guestEmail.trim()
    const cleanMessage = message.trim()

    if (cleanMessage.length < 6) {
      setError('Please write a few words so we can understand your request.')
      return
    }
    if (cleanMessage.length > 2000) {
      setError('Please keep your message under 2,000 characters.')
      return
    }
    if (!isLoggedIn && !cleanName && type === 'website_making') {
      setError('Please enter your name so we know how to address you.')
      return
    }
    if (type === 'website_making' && !cleanPhone && !cleanEmail) {
      setError('Please enter your phone/WhatsApp number or email so we can reach out.')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        type,
        categoryLabel: activeCategory.label,
        message: cleanMessage,
        rating: type === 'feedback' ? rating : null,
        name: cleanName || 'Website Visitor',
        phone: cleanPhone,
        email: cleanEmail,
        pagePath: typeof window !== 'undefined' ? window.location.pathname : '/',
        userId: user?.uid || '',
        userEmail: user?.email || '',
        status: 'new',
        adminNote: '',
        createdAt: serverTimestamp(),
      }

      await addDoc(collection(db, 'siteFeedback'), payload)

      try {
        await addDoc(collection(db, 'notifications'), {
          toAdmin: true,
          userId: user?.uid || 'guest',
          userEmail: user?.email || cleanEmail || '',
          title: `New ${activeCategory.label}`,
          message: `${cleanName || 'Visitor'}: ${cleanMessage.slice(0, 110)}${cleanMessage.length > 110 ? '...' : ''}`,
          type: 'site_feedback',
          actionUrl: '/admin/feedback',
          read: false,
          createdAt: serverTimestamp(),
        })
      } catch {
        // Admin notification is optional; primary feedback record already saved.
      }

      setSubmitted(true)
      setMessage('')
    } catch {
      setError('Could not submit right now. Please try again in a moment.')
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <div
      className="site-feedback-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="site-feedback-title"
      onClick={() => !submitting && onClose?.()}
    >
      <div className="site-feedback-modal" onClick={e => e.stopPropagation()}>
        <button
          type="button"
          className="site-feedback-close"
          onClick={() => !submitting && onClose?.()}
          aria-label="Close feedback dialog"
        >
          <X size={18} />
        </button>

        {submitted ? (
          <div className="site-feedback-success">
            <div className="site-feedback-success-icon">
              <CheckCircle2 size={30} />
            </div>
            <h3 id="site-feedback-title">
              {type === 'website_making'
                ? 'Website Inquiry Received!'
                : 'Thank You for Sharing!'}
            </h3>
            <p>
              {type === 'website_making'
                ? 'We have received your website making requirement and will contact you shortly.'
                : 'Your feedback & ideas help us build a smoother experience for every pet parent.'}
            </p>
            <div className="site-feedback-success-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSubmitted(false)}
              >
                Send Another
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onClose?.()}
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="site-feedback-form" autoComplete="off">
            <div className="site-feedback-head">
              <span className="site-feedback-eyebrow">Your Voice Matters</span>
              <h3 id="site-feedback-title">{activeCategory.heading}</h3>
              <p>{activeCategory.hint}</p>
            </div>

            <div className="site-feedback-tabs" role="tablist" aria-label="Submission category">
              {FEEDBACK_CATEGORIES.map(cat => {
                const Icon = cat.icon
                const active = type === cat.id
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`site-feedback-tab ${active ? 'active' : ''}`}
                    onClick={() => {
                      setType(cat.id)
                      setError('')
                    }}
                  >
                    <Icon size={15} />
                    <span>{cat.shortLabel}</span>
                  </button>
                )
              })}
            </div>

            {type === 'feedback' && (
              <div className="site-feedback-rating-row">
                <span>Website Experience</span>
                <div className="site-feedback-stars" aria-label="Rate website 1 to 5 stars">
                  {[1, 2, 3, 4, 5].map(val => (
                    <button
                      key={val}
                      type="button"
                      className={`site-feedback-star ${val <= rating ? 'filled' : ''}`}
                      onClick={() => setRating(val)}
                      aria-label={`Rate ${val} star${val > 1 ? 's' : ''}`}
                    >
                      <Star size={18} fill={val <= rating ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="site-feedback-field">
              <label htmlFor="sf-message">
                {type === 'website_making'
                  ? 'Describe the website you want *'
                  : type === 'feature'
                    ? 'What feature should we add? *'
                    : 'Your feedback *'}
              </label>
              <textarea
                id="sf-message"
                className="input"
                rows={4}
                maxLength={2000}
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder={activeCategory.placeholder}
                required
              />
            </div>

            {isLoggedIn ? (
              <>
                <div className="site-feedback-profile-card">
                  <div className="site-feedback-profile-top">
                    <UserCheck size={15} />
                    <span>
                      Submitting as <strong>{profileName || 'Logged-in User'}</strong>
                    </span>
                  </div>
                  <div className="site-feedback-profile-meta">
                    {profilePhone && (
                      <span>
                        <Phone size={12} /> {profilePhone}
                      </span>
                    )}
                    {profileEmail && (
                      <span>
                        <Mail size={12} /> {profileEmail}
                      </span>
                    )}
                  </div>
                </div>

                {needsMissingPhoneForInquiry && (
                  <div className="site-feedback-field">
                    <label htmlFor="sf-logged-phone">Phone / WhatsApp *</label>
                    <input
                      id="sf-logged-phone"
                      name="sf-logged-phone"
                      type="tel"
                      autoComplete="off"
                      className="input"
                      value={guestPhone}
                      onChange={e => setGuestPhone(e.target.value)}
                      placeholder="Enter phone number so we can reach out"
                      maxLength={30}
                    />
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="site-feedback-row">
                  <div className="site-feedback-field">
                    <label htmlFor="sf-name">
                      Your Name{type === 'website_making' ? ' *' : ''}
                    </label>
                    <input
                      id="sf-name"
                      name="sf-visitor-name"
                      type="text"
                      autoComplete="off"
                      className="input"
                      value={guestName}
                      onChange={e => setGuestName(e.target.value)}
                      placeholder="Enter your name"
                      maxLength={80}
                    />
                  </div>
                  <div className="site-feedback-field">
                    <label htmlFor="sf-phone">
                      Phone / WhatsApp{type === 'website_making' ? ' *' : ''}
                    </label>
                    <input
                      id="sf-phone"
                      name="sf-visitor-phone"
                      type="tel"
                      autoComplete="off"
                      className="input"
                      value={guestPhone}
                      onChange={e => setGuestPhone(e.target.value)}
                      placeholder="Enter mobile number"
                      maxLength={30}
                    />
                  </div>
                </div>

                <div className="site-feedback-field">
                  <label htmlFor="sf-email">
                    Email Address{type === 'website_making' && !guestPhone.trim() ? ' *' : ''}
                  </label>
                  <input
                    id="sf-email"
                    name="sf-visitor-email"
                    type="email"
                    autoComplete="off"
                    className="input"
                    value={guestEmail}
                    onChange={e => setGuestEmail(e.target.value)}
                    placeholder="Enter email (optional)"
                    maxLength={120}
                  />
                </div>
              </>
            )}

            {error && (
              <p className="site-feedback-error" role="alert">
                {error}
              </p>
            )}

            <div className="site-feedback-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => !submitting && onClose?.()}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
              >
                <Send size={15} />
                {submitting ? 'Sending...' : 'Submit'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  )
}

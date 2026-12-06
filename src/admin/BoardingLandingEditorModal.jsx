// src/admin/BoardingLandingEditorModal.jsx
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Cropper from 'react-easy-crop'
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ExternalLink,
  HelpCircle,
  Images,
  MapPin,
  PawPrint,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { db } from '../firebase'
import { uploadToCloudinary } from '../utils/cloudinary'
import { IMAGE_FILE_ACCEPT, validateImageFile } from '../utils/imageCompression'
import {
  DEFAULT_BOARDING_LANDING,
  fetchBoardingLanding,
  saveBoardingLanding,
} from '../utils/boardingLanding'
import { optimizeCloudinary } from '../utils/imageOptimizer'
import Spinner from '../components/Spinner'

const PHOTO_CATEGORIES = [
  { id: 'hostel', label: 'Hostel & Suites' },
  { id: 'dogs', label: 'Dog Care' },
  { id: 'cats', label: 'Cat Care' },
  { id: 'care', label: 'Play & Meals' },
]

const ICON_OPTIONS = [
  'Home',
  'ShieldCheck',
  'Utensils',
  'MessageCircle',
  'Sparkles',
  'HeartHandshake',
  'Camera',
  'PawPrint',
  'Clock',
]

async function cropImageToFile(imageSrc, pixelCrop, fileName = 'boarding-photo.jpg') {
  const image = new window.Image()
  image.crossOrigin = 'anonymous'
  image.src = imageSrc
  await new Promise((resolve, reject) => {
    image.onload = resolve
    image.onerror = reject
  })

  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(pixelCrop.width))
  canvas.height = Math.max(1, Math.round(pixelCrop.height))
  const ctx = canvas.getContext('2d')
  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    canvas.width,
    canvas.height
  )

  const safeName = String(fileName || 'boarding-photo').replace(/\.[^.]+$/, '')
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to crop image.'))
          return
        }
        resolve(new File([blob], `${safeName}.jpg`, { type: 'image/jpeg' }))
      },
      'image/jpeg',
      0.9
    )
  })
}

export default function BoardingLandingEditorModal({ isOpen, onClose, onSaved, liveStaysCount = 0 }) {
  const [activeTab, setActiveTab] = useState('photos')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')

  // Photo quick-add form
  const [newPhotoCat, setNewPhotoCat] = useState('hostel')
  const [newPhotoTitle, setNewPhotoTitle] = useState('')
  const [newPhotoCaption, setNewPhotoCaption] = useState('')
  const [newHeroSlideLabel, setNewHeroSlideLabel] = useState('')

  // Cropper state
  const [cropData, setCropData] = useState(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    let active = true
    setLoading(true)
    setError('')
    fetchBoardingLanding(db, true)
      .then((data) => {
        if (active) setDraft(data)
      })
      .catch(() => {
        if (active) setDraft(DEFAULT_BOARDING_LANDING)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isOpen])

  const onCropComplete = useCallback((_area, pixels) => {
    setCroppedAreaPixels(pixels)
  }, [])

  if (!isOpen) return null

  const startFileCrop = (file, targetField, label, aspect = 4 / 3, replaceIndex = null) => {
    if (!file) return
    try {
      validateImageFile(file)
    } catch (err) {
      setError(err.message)
      return
    }
    setError('')
    const reader = new FileReader()
    reader.onload = () => {
      setCrop({ x: 0, y: 0 })
      setZoom(1)
      setCroppedAreaPixels(null)
      setCropData({
        src: reader.result,
        fileName: file.name,
        targetField,
        label,
        aspect,
        replaceIndex,
      })
    }
    reader.readAsDataURL(file)
  }

  const handleConfirmCropUpload = async () => {
    if (!cropData || !croppedAreaPixels) return
    setUploading(true)
    setError('')
    try {
      const file = await cropImageToFile(cropData.src, croppedAreaPixels, cropData.fileName)
      const url = await uploadToCloudinary(file)

      if (cropData.targetField === 'galleryPhoto') {
        const entry = {
          id: `photo-${Date.now()}`,
          url,
          category: newPhotoCat,
          title: newPhotoTitle.trim(),
          caption: newPhotoCaption.trim(),
        }
        setDraft((p) => ({
          ...p,
          photos: [entry, ...(p.photos || [])],
        }))
        setNewPhotoTitle('')
        setNewPhotoCaption('')
      } else if (cropData.targetField === 'replaceGalleryPhoto' && cropData.replaceIndex !== null) {
        setDraft((p) => {
          const list = [...(p.photos || [])]
          if (list[cropData.replaceIndex]) {
            list[cropData.replaceIndex] = { ...list[cropData.replaceIndex], url }
          }
          return { ...p, photos: list }
        })
      } else if (cropData.targetField === 'heroSlidePhoto') {
        const entry = {
          id: `bhero-${Date.now()}`,
          url,
          label: newHeroSlideLabel.trim(),
        }
        setDraft((p) => ({
          ...p,
          heroPhotos: [...(p.heroPhotos || []), entry],
        }))
        setNewHeroSlideLabel('')
      } else if (cropData.targetField === 'replaceHeroPhoto' && cropData.replaceIndex !== null) {
        setDraft((p) => {
          const list = [...(p.heroPhotos || [])]
          if (list[cropData.replaceIndex]) {
            list[cropData.replaceIndex] = { ...list[cropData.replaceIndex], url }
          }
          return { ...p, heroPhotos: list }
        })
      } else {
        setDraft((p) => ({
          ...p,
          [cropData.targetField]: url,
        }))
      }
      setCropData(null)
    } catch (err) {
      setError(err.message || 'Image upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  const movePhoto = (idx, dir) => {
    setDraft((p) => {
      const list = [...(p.photos || [])]
      const target = dir === 'up' ? idx - 1 : idx + 1
      if (target < 0 || target >= list.length) return p
      ;[list[idx], list[target]] = [list[target], list[idx]]
      return { ...p, photos: list }
    })
  }

  const updatePhotoField = (idx, key, val) => {
    setDraft((p) => {
      const list = [...(p.photos || [])]
      list[idx] = { ...list[idx], [key]: val }
      return { ...p, photos: list }
    })
  }

  const removePhoto = (idx) => {
    setDraft((p) => ({
      ...p,
      photos: (p.photos || []).filter((_, i) => i !== idx),
    }))
  }

  const updateHeroPhotoLabel = (idx, val) => {
    setDraft((p) => {
      const list = [...(p.heroPhotos || [])]
      list[idx] = { ...list[idx], label: val }
      return { ...p, heroPhotos: list }
    })
  }

  const moveHeroPhoto = (idx, dir) => {
    setDraft((p) => {
      const list = [...(p.heroPhotos || [])]
      const target = dir === 'up' ? idx - 1 : idx + 1
      if (target < 0 || target >= list.length) return p
      ;[list[idx], list[target]] = [list[target], list[idx]]
      return { ...p, heroPhotos: list }
    })
  }

  const removeHeroPhoto = (idx) => {
    setDraft((p) => ({
      ...p,
      heroPhotos: (p.heroPhotos || []).filter((_, i) => i !== idx),
    }))
  }

  const handleSave = async () => {
    if (!draft) return
    setSaving(true)
    setError('')
    try {
      const payload = {
        ...draft,
        liveStaysCount: Math.max(Number(liveStaysCount || 0), Number(draft.liveStaysCount || 0)),
      }
      const saved = await saveBoardingLanding(db, payload)
      onSaved?.('Hostel landing page & photos updated successfully!', saved)
      onClose()
    } catch (err) {
      setError(err.message || 'Could not save landing page settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="boarding-settings-modal-card"
        style={{ maxWidth: '820px', width: '95vw' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bl-editor-title"
      >
        {/* Header */}
        <div className="boarding-settings-modal-header" style={{ gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
            <Images size={19} color="#C08820" />
            <h3 id="bl-editor-title" style={{ margin: 0 }}>Boarding Hostel Landing Page & Photos</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="bl-editor-tabs">
          {[
            { id: 'photos', label: 'Hostel & Care Photos', icon: Camera },
            { id: 'hero-care', label: 'Hero, Dog & Cat Care', icon: PawPrint },
            { id: 'info-faqs', label: 'Amenities, Routine & FAQs', icon: HelpCircle },
          ].map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={(e) => {
                  setActiveTab(tab.id)
                  e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
                }}
                className={`btn ${active ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '11.5px', padding: '6px 11px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        {/* Body */}
        <div className="boarding-settings-modal-body">
          {error && (
            <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#B91C1C', fontSize: '12.5px', fontWeight: 600 }}>
              {error}
            </div>
          )}

          {loading || !draft ? (
            <div style={{ padding: '40px 0' }}>
              <Spinner text="Loading landing page content..." />
            </div>
          ) : (
            <>
              {/* TAB 1: HOSTEL & CARE PHOTOS */}
              {activeTab === 'photos' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div className="boarding-settings-section">
                    <span className="boarding-settings-section-heading">Gallery Section Header</span>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <div className="boarding-settings-field">
                        <label>Gallery Title</label>
                        <input
                          className="input"
                          value={draft.galleryHeading}
                          onChange={(e) => setDraft((p) => ({ ...p, galleryHeading: e.target.value }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Gallery Subtitle</label>
                        <input
                          className="input"
                          value={draft.gallerySubheading}
                          onChange={(e) => setDraft((p) => ({ ...p, gallerySubheading: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Upload New Photo Box */}
                  <div className="boarding-settings-section">
                    <span className="boarding-settings-section-heading">Add New Hostel / Dog / Cat Care Photo</span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '12px' }}>
                      <div className="boarding-settings-field">
                        <label>Photo Category</label>
                        <select
                          className="input"
                          value={newPhotoCat}
                          onChange={(e) => setNewPhotoCat(e.target.value)}
                        >
                          {PHOTO_CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>{c.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="boarding-settings-field">
                        <label>Photo Title (Optional)</label>
                        <input
                          className="input"
                          placeholder="e.g. Cozy Dog Suite"
                          value={newPhotoTitle}
                          onChange={(e) => setNewPhotoTitle(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="boarding-settings-field" style={{ marginBottom: '12px' }}>
                      <label>Short Caption (Optional)</label>
                      <input
                        className="input"
                        placeholder="e.g. Spacious clean bedding & morning sun in Narhe"
                        value={newPhotoCaption}
                        onChange={(e) => setNewPhotoCaption(e.target.value)}
                      />
                    </div>

                    <label
                      className="btn btn-primary"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', cursor: 'pointer', fontSize: '13px', width: 'fit-content' }}
                    >
                      <Upload size={15} />
                      <span>Upload & Crop Photo</span>
                      <input
                        type="file"
                        accept={IMAGE_FILE_ACCEPT}
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            startFileCrop(e.target.files[0], 'galleryPhoto', 'Boarding Gallery Photo', 4 / 3)
                            e.target.value = ''
                          }
                        }}
                      />
                    </label>
                  </div>

                  {/* Photo List */}
                  <div className="boarding-settings-section">
                    <span className="boarding-settings-section-heading">
                      Uploaded Photos ({(draft.photos || []).length})
                    </span>
                    {(draft.photos || []).length === 0 ? (
                      <p style={{ fontSize: '12.5px', color: 'var(--muted)', margin: 0 }}>
                        No custom photos uploaded yet. Upload hostel room, dog care, or cat care photos above — they appear instantly on the landing page.
                      </p>
                    ) : (
                      <div style={{ display: 'grid', gap: '12px', minWidth: 0 }}>
                        {draft.photos.map((photo, idx) => (
                          <div key={photo.id || idx} className="bl-editor-photo-card">
                            <img
                              src={optimizeCloudinary(photo.url, 320)}
                              alt={photo.title || 'Photo'}
                              className="bl-editor-photo-thumb"
                            />
                            <div className="bl-editor-photo-fields">
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
                                <select
                                  className="input"
                                  style={{ flex: '1 1 120px', minWidth: 0, fontSize: '12px', padding: '6px 8px' }}
                                  value={photo.category}
                                  onChange={(e) => updatePhotoField(idx, 'category', e.target.value)}
                                >
                                  {PHOTO_CATEGORIES.map((c) => (
                                    <option key={c.id} value={c.id}>{c.label}</option>
                                  ))}
                                </select>
                                <input
                                  className="input"
                                  style={{ flex: '2 1 140px', minWidth: 0, fontSize: '12px', padding: '6px 8px' }}
                                  placeholder="Photo title"
                                  value={photo.title}
                                  onChange={(e) => updatePhotoField(idx, 'title', e.target.value)}
                                />
                              </div>
                              <input
                                className="input"
                                style={{ fontSize: '12px', padding: '6px 8px' }}
                                placeholder="Short caption"
                                value={photo.caption}
                                onChange={(e) => updatePhotoField(idx, 'caption', e.target.value)}
                              />
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap', alignItems: 'center' }}>
                                <label className="btn btn-secondary" style={{ padding: '4px 9px', fontSize: '11px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <Upload size={12} /> Change
                                  <input
                                    type="file"
                                    accept={IMAGE_FILE_ACCEPT}
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                      if (e.target.files?.[0]) {
                                        startFileCrop(e.target.files[0], 'replaceGalleryPhoto', 'Replace Boarding Photo', 4 / 3, idx)
                                        e.target.value = ''
                                      }
                                    }}
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  style={{ padding: '4px 8px', fontSize: '11px' }}
                                  disabled={idx === 0}
                                  onClick={() => movePhoto(idx, 'up')}
                                  title="Move up"
                                >
                                  <ArrowUp size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  style={{ padding: '4px 8px', fontSize: '11px' }}
                                  disabled={idx === draft.photos.length - 1}
                                  onClick={() => movePhoto(idx, 'down')}
                                  title="Move down"
                                >
                                  <ArrowDown size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost"
                                  style={{ padding: '4px 8px', fontSize: '11px', color: '#ef4444' }}
                                  onClick={() => removePhoto(idx)}
                                >
                                  <Trash2 size={13} /> Remove
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: HERO, DOG & CAT CARE */}
              {activeTab === 'hero-care' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Hero Content */}
                  <div className="boarding-settings-section">
                    <span className="boarding-settings-section-heading">Hero Banner & Intro</span>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <div className="boarding-settings-field">
                        <label>Top Location Badge</label>
                        <input
                          className="input"
                          value={draft.heroBadge}
                          onChange={(e) => setDraft((p) => ({ ...p, heroBadge: e.target.value }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Main Headline</label>
                        <input
                          className="input"
                          value={draft.heroTitle}
                          onChange={(e) => setDraft((p) => ({ ...p, heroTitle: e.target.value }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Intro Description</label>
                        <textarea
                          rows={3}
                          className="input"
                          value={draft.heroSubtitle}
                          onChange={(e) => setDraft((p) => ({ ...p, heroSubtitle: e.target.value }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Trust Highlights (1 per line)</label>
                        <textarea
                          rows={4}
                          className="input"
                          value={(draft.heroHighlights || []).join('\n')}
                          onChange={(e) => setDraft((p) => ({ ...p, heroHighlights: e.target.value.split('\n') }))}
                        />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '12px' }}>
                          <Upload size={14} /> {draft.heroImageUrl ? 'Replace Custom Hero Image' : 'Upload Custom Hero Image'}
                          <input
                            type="file"
                            accept={IMAGE_FILE_ACCEPT}
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              if (e.target.files?.[0]) {
                                startFileCrop(e.target.files[0], 'heroImageUrl', 'Hero Banner Photo', 4 / 3.4)
                                e.target.value = ''
                              }
                            }}
                          />
                        </label>
                        {draft.heroImageUrl && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ color: '#ef4444', fontSize: '12px' }}
                            onClick={() => setDraft((p) => ({ ...p, heroImageUrl: '' }))}
                          >
                            <Trash2 size={13} /> Use Default Banner
                          </button>
                        )}
                      </div>

                      {/* Additional Hero Slider Photos (separate from gallery below) */}
                      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px', marginTop: '4px', display: 'grid', gap: '8px' }}>
                        <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)' }}>
                          Hero Slider Photos ({(draft.heroPhotos || []).length}) — Separate from gallery below
                        </label>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                          <input
                            className="input"
                            style={{ flex: '1 1 170px', minWidth: 0, fontSize: '12px', padding: '6px 10px' }}
                            placeholder="Optional slide badge (e.g. Cozy Dog Suites)"
                            value={newHeroSlideLabel}
                            onChange={(e) => setNewHeroSlideLabel(e.target.value)}
                          />
                          <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '12px', whiteSpace: 'nowrap' }}>
                            <Upload size={13} /> Add Hero Slide
                            <input
                              type="file"
                              accept={IMAGE_FILE_ACCEPT}
                              style={{ display: 'none' }}
                              onChange={(e) => {
                                if (e.target.files?.[0]) {
                                  startFileCrop(e.target.files[0], 'heroSlidePhoto', 'Hero Slider Photo', 4 / 3.4)
                                  e.target.value = ''
                                }
                              }}
                            />
                          </label>
                        </div>

                        {(draft.heroPhotos || []).length > 0 && (
                          <div style={{ display: 'grid', gap: '8px' }}>
                            {draft.heroPhotos.map((hp, idx) => (
                              <div key={hp.id || idx} className="bl-editor-photo-card">
                                <img src={optimizeCloudinary(hp.url, 320)} alt={hp.label || `Hero slide ${idx + 1}`} className="bl-editor-photo-thumb" />
                                <div className="bl-editor-photo-fields">
                                  <input
                                    className="input"
                                    style={{ fontSize: '12px', padding: '5px 8px' }}
                                    placeholder="Slide badge label (e.g. 24/7 Supervised · Narhe)"
                                    value={hp.label || ''}
                                    onChange={(e) => updateHeroPhotoLabel(idx, e.target.value)}
                                  />
                                  <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap', alignItems: 'center' }}>
                                    <label className="btn btn-secondary" style={{ padding: '4px 9px', fontSize: '11px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                      <Upload size={12} /> Change
                                      <input
                                        type="file"
                                        accept={IMAGE_FILE_ACCEPT}
                                        style={{ display: 'none' }}
                                        onChange={(e) => {
                                          if (e.target.files?.[0]) {
                                            startFileCrop(e.target.files[0], 'replaceHeroPhoto', 'Replace Hero Slide', 4 / 3.4, idx)
                                            e.target.value = ''
                                          }
                                        }}
                                      />
                                    </label>
                                    <button type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '11px' }} disabled={idx === 0} onClick={() => moveHeroPhoto(idx, 'up')}>
                                      <ArrowUp size={13} />
                                    </button>
                                    <button type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '11px' }} disabled={idx === draft.heroPhotos.length - 1} onClick={() => moveHeroPhoto(idx, 'down')}>
                                      <ArrowDown size={13} />
                                    </button>
                                    <button type="button" className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: '11px', color: '#ef4444' }} onClick={() => removeHeroPhoto(idx)}>
                                      <Trash2 size={13} /> Remove
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Hero Corner Dog & Cat Peek Photos */}
                      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px', marginTop: '4px', display: 'grid', gap: '10px' }}>
                        <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)' }}>
                          Hero Corner Dog & Cat Peek Photos (Separate from Care Zones below)
                        </label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                          <div style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {draft.heroDogPeekUrl ? (
                              <img src={optimizeCloudinary(draft.heroDogPeekUrl, 160)} alt="Dog corner" style={{ width: '48px', height: '48px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0 }} />
                            ) : (
                              <div style={{ width: '48px', height: '48px', borderRadius: '10px', background: 'var(--accent-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', flexShrink: 0 }}>🐶</div>
                            )}
                            <div style={{ display: 'grid', gap: '5px', minWidth: 0, flex: 1 }}>
                              <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text)' }}>Dog Corner Photo</span>
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '11px', padding: '4px 9px' }}>
                                  <Upload size={11} /> {draft.heroDogPeekUrl ? 'Change' : 'Upload'}
                                  <input
                                    type="file"
                                    accept={IMAGE_FILE_ACCEPT}
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                      if (e.target.files?.[0]) {
                                        startFileCrop(e.target.files[0], 'heroDogPeekUrl', 'Hero Dog Peek Photo', 1)
                                        e.target.value = ''
                                      }
                                    }}
                                  />
                                </label>
                                {draft.heroDogPeekUrl && (
                                  <button type="button" className="btn btn-ghost" style={{ color: '#ef4444', fontSize: '11px', padding: '4px 8px' }} onClick={() => setDraft((p) => ({ ...p, heroDogPeekUrl: '' }))}>
                                    <Trash2 size={11} /> Reset
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {draft.heroCatPeekUrl ? (
                              <img src={optimizeCloudinary(draft.heroCatPeekUrl, 160)} alt="Cat corner" style={{ width: '48px', height: '48px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0 }} />
                            ) : (
                              <div style={{ width: '48px', height: '48px', borderRadius: '10px', background: 'var(--accent-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', flexShrink: 0 }}>🐱</div>
                            )}
                            <div style={{ display: 'grid', gap: '5px', minWidth: 0, flex: 1 }}>
                              <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text)' }}>Cat Corner Photo</span>
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '11px', padding: '4px 9px' }}>
                                  <Upload size={11} /> {draft.heroCatPeekUrl ? 'Change' : 'Upload'}
                                  <input
                                    type="file"
                                    accept={IMAGE_FILE_ACCEPT}
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                      if (e.target.files?.[0]) {
                                        startFileCrop(e.target.files[0], 'heroCatPeekUrl', 'Hero Cat Peek Photo', 1)
                                        e.target.value = ''
                                      }
                                    }}
                                  />
                                </label>
                                {draft.heroCatPeekUrl && (
                                  <button type="button" className="btn btn-ghost" style={{ color: '#ef4444', fontSize: '11px', padding: '4px 8px' }} onClick={() => setDraft((p) => ({ ...p, heroCatPeekUrl: '' }))}>
                                    <Trash2 size={11} /> Reset
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Dynamic Stats Strip */}
                  <div className="boarding-settings-section">
                    <span className="boarding-settings-section-heading">Dynamic Stats & Extra Count Addition</span>
                    <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '12px', lineHeight: 1.5, background: 'var(--surface)', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                      Live DB Stays: <strong>{Math.max(Number(liveStaysCount || 0), Number(draft.liveStaysCount || 0))}</strong>
                      {' + '}Extra / Dummy: <strong>{Number(draft.baseStaysCount || 0)}</strong>
                      {' = '}Shown on Page: <strong style={{ color: 'var(--accent)' }}>{Math.max(Number(liveStaysCount || 0), Number(draft.liveStaysCount || 0)) + Number(draft.baseStaysCount || 0)}</strong>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px', marginBottom: '10px' }}>
                      <div style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                        <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--muted)' }}>
                          Extra / Dummy Stays to Add (+)
                        </label>
                        <input
                          type="number"
                          min="0"
                          className="input"
                          style={{ fontSize: '13px', fontWeight: 700, padding: '6px 8px' }}
                          placeholder="0"
                          value={draft.baseStaysCount === 0 ? '' : draft.baseStaysCount}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0)
                            setDraft((p) => ({ ...p, baseStaysCount: val }))
                          }}
                        />
                        <input
                          className="input"
                          style={{ fontSize: '12px', padding: '6px 8px' }}
                          placeholder="Label (e.g. Happy Stays)"
                          value={draft.staysLabel ?? 'Happy Stays'}
                          onChange={(e) => setDraft((p) => ({ ...p, staysLabel: e.target.value }))}
                        />
                      </div>

                      <div style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                        <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--muted)' }}>
                          Rating Override (Blank = Live Reviews)
                        </label>
                        <input
                          className="input"
                          style={{ fontSize: '13px', fontWeight: 700, padding: '6px 8px' }}
                          placeholder="Auto from reviews (e.g. 4.9)"
                          value={draft.ratingOverride ?? ''}
                          onChange={(e) => setDraft((p) => ({ ...p, ratingOverride: e.target.value }))}
                        />
                        <input
                          className="input"
                          style={{ fontSize: '12px', padding: '6px 8px' }}
                          placeholder="Label (e.g. Parent Rating)"
                          value={draft.ratingLabel ?? 'Parent Rating'}
                          onChange={(e) => setDraft((p) => ({ ...p, ratingLabel: e.target.value }))}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                      {(draft.stats || []).map((st, idx) => (
                        <div key={st.id || idx} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <input
                            className="input"
                            style={{ fontSize: '12.5px', fontWeight: 700, padding: '6px 8px' }}
                            placeholder="e.g. 24/7"
                            value={st.value}
                            onChange={(e) => {
                              const list = [...draft.stats]
                              list[idx] = { ...list[idx], value: e.target.value }
                              setDraft((p) => ({ ...p, stats: list }))
                            }}
                          />
                          <input
                            className="input"
                            style={{ fontSize: '12px', padding: '6px 8px' }}
                            placeholder="Label"
                            value={st.label}
                            onChange={(e) => {
                              const list = [...draft.stats]
                              list[idx] = { ...list[idx], label: e.target.value }
                              setDraft((p) => ({ ...p, stats: list }))
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Dog Care Card */}
                  <div className="boarding-settings-section">
                    <span className="boarding-settings-section-heading">🐶 Dog Care Showcase</span>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <div className="boarding-settings-field">
                        <label>Dog Section Title</label>
                        <input
                          className="input"
                          value={draft.dogCareTitle}
                          onChange={(e) => setDraft((p) => ({ ...p, dogCareTitle: e.target.value }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Dog Section Subtitle</label>
                        <textarea
                          rows={2}
                          className="input"
                          value={draft.dogCareSubtitle}
                          onChange={(e) => setDraft((p) => ({ ...p, dogCareSubtitle: e.target.value }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Dog Care Points (1 per line)</label>
                        <textarea
                          rows={4}
                          className="input"
                          value={(draft.dogCarePoints || []).join('\n')}
                          onChange={(e) => setDraft((p) => ({ ...p, dogCarePoints: e.target.value.split('\n') }))}
                        />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '12px' }}>
                          <Upload size={14} /> {draft.dogCareImageUrl ? 'Change Dog Care Image' : 'Upload Dog Care Image'}
                          <input
                            type="file"
                            accept={IMAGE_FILE_ACCEPT}
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              if (e.target.files?.[0]) {
                                startFileCrop(e.target.files[0], 'dogCareImageUrl', 'Dog Care Photo', 16 / 10)
                                e.target.value = ''
                              }
                            }}
                          />
                        </label>
                        {draft.dogCareImageUrl && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ color: '#ef4444', fontSize: '12px' }}
                            onClick={() => setDraft((p) => ({ ...p, dogCareImageUrl: '' }))}
                          >
                            <Trash2 size={13} /> Reset
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Cat Care Card */}
                  <div className="boarding-settings-section">
                    <span className="boarding-settings-section-heading">🐱 Cat Care Showcase</span>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <div className="boarding-settings-field">
                        <label>Cat Section Title</label>
                        <input
                          className="input"
                          value={draft.catCareTitle}
                          onChange={(e) => setDraft((p) => ({ ...p, catCareTitle: e.target.value }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Cat Section Subtitle</label>
                        <textarea
                          rows={2}
                          className="input"
                          value={draft.catCareSubtitle}
                          onChange={(e) => setDraft((p) => ({ ...p, catCareSubtitle: e.target.value }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Cat Care Points (1 per line)</label>
                        <textarea
                          rows={4}
                          className="input"
                          value={(draft.catCarePoints || []).join('\n')}
                          onChange={(e) => setDraft((p) => ({ ...p, catCarePoints: e.target.value.split('\n') }))}
                        />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '12px' }}>
                          <Upload size={14} /> {draft.catCareImageUrl ? 'Change Cat Care Image' : 'Upload Cat Care Image'}
                          <input
                            type="file"
                            accept={IMAGE_FILE_ACCEPT}
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              if (e.target.files?.[0]) {
                                startFileCrop(e.target.files[0], 'catCareImageUrl', 'Cat Care Photo', 16 / 10)
                                e.target.value = ''
                              }
                            }}
                          />
                        </label>
                        {draft.catCareImageUrl && (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{ color: '#ef4444', fontSize: '12px' }}
                            onClick={() => setDraft((p) => ({ ...p, catCareImageUrl: '' }))}
                          >
                            <Trash2 size={13} /> Reset
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: AMENITIES, ROUTINE, LOCATION & FAQS */}
              {activeTab === 'info-faqs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Location Notes */}
                  <div className="boarding-settings-section">
                    <span className="boarding-settings-section-heading">
                      <MapPin size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '5px' }} />
                      Location Heading & Directions Note
                    </span>
                    <p style={{ fontSize: '11.5px', color: 'var(--muted)', marginBottom: '10px' }}>
                      The actual Narhe address and Google Maps URL are synced automatically from <strong>Rates & Settings</strong>.
                    </p>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <div className="boarding-settings-field">
                        <label>Location Section Title</label>
                        <input
                          className="input"
                          value={draft.locationHeading}
                          onChange={(e) => setDraft((p) => ({ ...p, locationHeading: e.target.value }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Arrival / Landmark Note</label>
                        <textarea
                          rows={2}
                          className="input"
                          value={draft.locationNote}
                          onChange={(e) => setDraft((p) => ({ ...p, locationNote: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Amenities */}
                  <div className="boarding-settings-section">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="boarding-settings-section-heading" style={{ margin: 0 }}>Hostel Amenities & Features</span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: '11.5px', padding: '5px 10px' }}
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            amenities: [
                              ...(p.amenities || []),
                              { id: `am-${Date.now()}`, icon: 'Sparkles', title: 'New Feature', description: '' },
                            ],
                          }))
                        }
                      >
                        <Plus size={13} /> Add Feature
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {(draft.amenities || []).map((am, idx) => (
                        <div key={am.id || idx} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <select
                              className="input"
                              style={{ flex: '0 0 130px', fontSize: '12px', padding: '6px 8px' }}
                              value={am.icon}
                              onChange={(e) => {
                                const list = [...draft.amenities]
                                list[idx] = { ...list[idx], icon: e.target.value }
                                setDraft((p) => ({ ...p, amenities: list }))
                              }}
                            >
                              {ICON_OPTIONS.map((ic) => (
                                <option key={ic} value={ic}>{ic}</option>
                              ))}
                            </select>
                            <input
                              className="input"
                              style={{ flex: '1 1 180px', fontSize: '12px', padding: '6px 8px' }}
                              placeholder="Feature title"
                              value={am.title}
                              onChange={(e) => {
                                const list = [...draft.amenities]
                                list[idx] = { ...list[idx], title: e.target.value }
                                setDraft((p) => ({ ...p, amenities: list }))
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ color: '#ef4444', padding: '4px 8px' }}
                              onClick={() => setDraft((p) => ({ ...p, amenities: p.amenities.filter((_, i) => i !== idx) }))}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <input
                            className="input"
                            style={{ fontSize: '12px', padding: '6px 8px' }}
                            placeholder="Description"
                            value={am.description}
                            onChange={(e) => {
                              const list = [...draft.amenities]
                              list[idx] = { ...list[idx], description: e.target.value }
                              setDraft((p) => ({ ...p, amenities: list }))
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Daily Routine */}
                  <div className="boarding-settings-section">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="boarding-settings-section-heading" style={{ margin: 0 }}>Daily Schedule Timeline</span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: '11.5px', padding: '5px 10px' }}
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            routine: [
                              ...(p.routine || []),
                              { id: `rt-${Date.now()}`, time: '10:00 AM', title: 'Activity Title', description: '' },
                            ],
                          }))
                        }
                      >
                        <Plus size={13} /> Add Step
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {(draft.routine || []).map((step, idx) => (
                        <div key={step.id || idx} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <input
                              className="input"
                              style={{ flex: '0 0 110px', fontSize: '12px', padding: '6px 8px' }}
                              placeholder="07:30 AM"
                              value={step.time}
                              onChange={(e) => {
                                const list = [...draft.routine]
                                list[idx] = { ...list[idx], time: e.target.value }
                                setDraft((p) => ({ ...p, routine: list }))
                              }}
                            />
                            <input
                              className="input"
                              style={{ flex: '1 1 200px', fontSize: '12px', padding: '6px 8px' }}
                              placeholder="Activity title"
                              value={step.title}
                              onChange={(e) => {
                                const list = [...draft.routine]
                                list[idx] = { ...list[idx], title: e.target.value }
                                setDraft((p) => ({ ...p, routine: list }))
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ color: '#ef4444', padding: '4px 8px' }}
                              onClick={() => setDraft((p) => ({ ...p, routine: p.routine.filter((_, i) => i !== idx) }))}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <input
                            className="input"
                            style={{ fontSize: '12px', padding: '6px 8px' }}
                            placeholder="Activity description"
                            value={step.description}
                            onChange={(e) => {
                              const list = [...draft.routine]
                              list[idx] = { ...list[idx], description: e.target.value }
                              setDraft((p) => ({ ...p, routine: list }))
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* FAQs */}
                  <div className="boarding-settings-section">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="boarding-settings-section-heading" style={{ margin: 0 }}>Frequently Asked Questions</span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: '11.5px', padding: '5px 10px' }}
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            faqs: [
                              ...(p.faqs || []),
                              { id: `faq-${Date.now()}`, question: 'New Question?', answer: '' },
                            ],
                          }))
                        }
                      >
                        <Plus size={13} /> Add FAQ
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {(draft.faqs || []).map((faq, idx) => (
                        <div key={faq.id || idx} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <input
                              className="input"
                              style={{ flex: 1, fontSize: '12px', padding: '6px 8px', fontWeight: 600 }}
                              placeholder="Question"
                              value={faq.question}
                              onChange={(e) => {
                                const list = [...draft.faqs]
                                list[idx] = { ...list[idx], question: e.target.value }
                                setDraft((p) => ({ ...p, faqs: list }))
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ color: '#ef4444', padding: '4px 8px' }}
                              onClick={() => setDraft((p) => ({ ...p, faqs: p.faqs.filter((_, i) => i !== idx) }))}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            className="input"
                            style={{ fontSize: '12px', padding: '6px 8px' }}
                            placeholder="Answer"
                            value={faq.answer}
                            onChange={(e) => {
                              const list = [...draft.faqs]
                              list[idx] = { ...list[idx], answer: e.target.value }
                              setDraft((p) => ({ ...p, faqs: list }))
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Packing Checklists (We Provide / Please Bring) */}
                  <div className="boarding-settings-section">
                    <span className="boarding-settings-section-heading">We Provide vs. Please Bring Checklists</span>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <div className="boarding-settings-field">
                        <label>What We Provide (1 per line)</label>
                        <textarea
                          rows={4}
                          className="input"
                          value={(draft.includedItems || []).join('\n')}
                          onChange={(e) => setDraft((p) => ({ ...p, includedItems: e.target.value.split('\n') }))}
                        />
                      </div>
                      <div className="boarding-settings-field">
                        <label>Please Bring at Drop-off (1 per line)</label>
                        <textarea
                          rows={4}
                          className="input"
                          value={(draft.bringItems || []).join('\n')}
                          onChange={(e) => setDraft((p) => ({ ...p, bringItems: e.target.value.split('\n') }))}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Boarding Parent Testimonials */}
                  <div className="boarding-settings-section">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="boarding-settings-section-heading" style={{ margin: 0 }}>Boarding Parent Reviews</span>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: '11.5px', padding: '5px 10px' }}
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            testimonials: [
                              ...(p.testimonials || []),
                              { id: `test-${Date.now()}`, author: 'Pet Parent', petInfo: 'Dog / Cat', rating: 5, text: '' },
                            ],
                          }))
                        }
                      >
                        <Plus size={13} /> Add Review
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {(draft.testimonials || []).map((rev, idx) => (
                        <div key={rev.id || idx} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <input
                              className="input"
                              style={{ flex: '1 1 130px', fontSize: '12px', padding: '6px 8px', fontWeight: 600 }}
                              placeholder="Parent Name"
                              value={rev.author}
                              onChange={(e) => {
                                const list = [...draft.testimonials]
                                list[idx] = { ...list[idx], author: e.target.value }
                                setDraft((p) => ({ ...p, testimonials: list }))
                              }}
                            />
                            <input
                              className="input"
                              style={{ flex: '1 1 130px', fontSize: '12px', padding: '6px 8px' }}
                              placeholder="Pet Name & Breed"
                              value={rev.petInfo}
                              onChange={(e) => {
                                const list = [...draft.testimonials]
                                list[idx] = { ...list[idx], petInfo: e.target.value }
                                setDraft((p) => ({ ...p, testimonials: list }))
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ color: '#ef4444', padding: '4px 8px' }}
                              onClick={() => setDraft((p) => ({ ...p, testimonials: p.testimonials.filter((_, i) => i !== idx) }))}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            className="input"
                            style={{ fontSize: '12px', padding: '6px 8px' }}
                            placeholder="Review quote..."
                            value={rev.text}
                            onChange={(e) => {
                              const list = [...draft.testimonials]
                              list[idx] = { ...list[idx], text: e.target.value }
                              setDraft((p) => ({ ...p, testimonials: list }))
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className="boarding-settings-modal-footer"
          style={{
            display: 'flex',
            flexDirection: 'row',
            flexWrap: 'nowrap',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '10px',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flex: '1 1 0', maxWidth: '150px', height: '42px', whiteSpace: 'nowrap', justifyContent: 'center' }}
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: '1 1 0', maxWidth: '150px', height: '42px', whiteSpace: 'nowrap', justifyContent: 'center' }}
            onClick={handleSave}
            disabled={loading || saving}
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {/* Inline Cropper Overlay */}
      {cropData && (
        <div className="modal-overlay" style={{ zIndex: 2500 }} onClick={() => !uploading && setCropData(null)}>
          <div
            className="boarding-settings-modal-card"
            style={{ maxWidth: '520px', width: '92vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="boarding-settings-modal-header">
              <h3 style={{ margin: 0, fontSize: '15px' }}>Crop {cropData.label}</h3>
              <button type="button" className="icon-btn" onClick={() => !uploading && setCropData(null)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ position: 'relative', width: '100%', height: '320px', background: '#111' }}>
              <Cropper
                image={cropData.src}
                crop={crop}
                zoom={zoom}
                aspect={cropData.aspect}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
              />
            </div>
            <div style={{ padding: '12px 18px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Zoom</span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                style={{ flex: 1 }}
              />
            </div>
            <div
              className="boarding-settings-modal-footer"
              style={{
                display: 'flex',
                flexDirection: 'row',
                flexWrap: 'nowrap',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '10px',
              }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: '1 1 0', maxWidth: '150px', height: '42px', whiteSpace: 'nowrap', justifyContent: 'center' }}
                onClick={() => setCropData(null)}
                disabled={uploading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: '1 1 0', maxWidth: '170px', height: '42px', whiteSpace: 'nowrap', justifyContent: 'center' }}
                onClick={handleConfirmCropUpload}
                disabled={uploading}
              >
                <Sparkles size={14} />
                <span>{uploading ? 'Uploading...' : 'Crop & Upload'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .bl-editor-tabs {
          display: flex;
          gap: 6px;
          padding: 10px 18px 8px;
          border-bottom: 1px solid var(--border);
          background: var(--surface);
          flex-wrap: nowrap;
          overflow-x: auto;
          overflow-y: hidden;
          -webkit-overflow-scrolling: touch;
          scroll-behavior: smooth;
          scrollbar-width: thin;
          scrollbar-color: rgba(192, 136, 32, 0.48) transparent;
          flex-shrink: 0;
        }
        .bl-editor-tabs::-webkit-scrollbar {
          height: 3px;
        }
        .bl-editor-tabs::-webkit-scrollbar-track {
          background: transparent;
        }
        .bl-editor-tabs::-webkit-scrollbar-thumb {
          background: rgba(192, 136, 32, 0.48);
          border-radius: 999px;
        }
        .bl-editor-tabs .btn {
          white-space: nowrap;
          flex-shrink: 0;
        }
        .bl-editor-photo-card {
          display: grid;
          grid-template-columns: 100px minmax(0, 1fr);
          gap: 10px;
          padding: 10px;
          border-radius: 12px;
          border: 1px solid var(--border);
          background: var(--surface);
          align-items: center;
          width: 100%;
          max-width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }
        .bl-editor-photo-thumb {
          width: 100px;
          height: 78px;
          object-fit: cover;
          border-radius: 8px;
          display: block;
        }
        .bl-editor-photo-fields {
          display: grid;
          gap: 6px;
          min-width: 0;
          width: 100%;
        }
        .bl-editor-photo-fields .input {
          width: 100%;
          min-width: 0;
          max-width: 100%;
          box-sizing: border-box;
        }
        @media (max-width: 520px) {
          .bl-editor-tabs {
            padding: 8px 14px 7px;
          }
          .bl-editor-photo-card {
            grid-template-columns: minmax(0, 1fr);
            gap: 8px;
          }
          .bl-editor-photo-thumb {
            width: 100%;
            height: 140px;
          }
        }
      `}</style>
    </div>
  )
}

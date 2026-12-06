// src/admin/WalkingLandingEditorModal.jsx
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Cropper from 'react-easy-crop'
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ExternalLink,
  Footprints,
  HelpCircle,
  Images,
  MapPin,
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
  DEFAULT_WALKING_LANDING,
  fetchWalkingLanding,
  saveWalkingLanding,
} from '../utils/walkingLanding'
import { optimizeCloudinary } from '../utils/imageOptimizer'
import Spinner from '../components/Spinner'

const PHOTO_CATEGORIES = [
  { id: 'walks', label: 'Walk Moments' },
  { id: 'dogs', label: 'Happy Dogs' },
  { id: 'gps', label: 'GPS & Reports' },
  { id: 'handlers', label: 'Walkers' },
]

const ICON_OPTIONS = [
  'ShieldCheck',
  'Navigation',
  'HeartHandshake',
  'Sparkles',
  'MessageCircle',
  'Calendar',
  'Footprints',
  'Camera',
  'Clock',
]

async function cropImageToFile(imageSrc, pixelCrop, fileName = 'walking-photo.jpg') {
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

  const safeName = String(fileName || 'walking-photo').replace(/\.[^.]+$/, '')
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

export default function WalkingLandingEditorModal({ isOpen, onClose, onSaved, liveWalksCount = 0 }) {
  const [activeTab, setActiveTab] = useState('photos')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')

  const [newPhotoCat, setNewPhotoCat] = useState('walks')
  const [newPhotoTitle, setNewPhotoTitle] = useState('')
  const [newPhotoCaption, setNewPhotoCaption] = useState('')
  const [newHeroSlideLabel, setNewHeroSlideLabel] = useState('')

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
    fetchWalkingLanding(db, true)
      .then((data) => {
        if (active) setDraft(data)
      })
      .catch(() => {
        if (active) setDraft(DEFAULT_WALKING_LANDING)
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
          id: `wphoto-${Date.now()}`,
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
          id: `whero-${Date.now()}`,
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
        liveWalksCount: Math.max(Number(liveWalksCount || 0), Number(draft.liveWalksCount || 0)),
      }
      const saved = await saveWalkingLanding(db, payload)
      onSaved?.('Walking landing page & photos updated successfully!', saved)
      onClose()
    } catch (err) {
      setError(err.message || 'Could not save walking landing settings.')
    } finally {
      setSaving(false)
    }
  }

  const dbWalks = Math.max(Number(liveWalksCount || 0), Number(draft?.liveWalksCount || 0))
  const extraWalks = Number(draft?.baseWalksCount || 0)

  return (
    <div className="wl-modal-overlay" onClick={onClose}>
      <div
        className="wl-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wl-editor-title"
      >
        {/* Header */}
        <div className="wl-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <Images size={18} color="#C08820" />
            <h3 id="wl-editor-title" style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>
              Walking Landing Page & Photos
            </h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="wl-modal-tabs">
          {[
            { id: 'photos', label: 'Walk & Dog Photos', icon: Camera },
            { id: 'hero-features', label: 'Hero, Stats & Features', icon: Footprints },
            { id: 'info-faqs', label: 'Safety, Routine & FAQs', icon: HelpCircle },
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
        <div className="wl-modal-body">
          {error && (
            <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#B91C1C', fontSize: '12.5px', fontWeight: 600 }}>
              {error}
            </div>
          )}

          {loading || !draft ? (
            <div style={{ padding: '40px 0' }}>
              <Spinner text="Loading walking landing settings..." />
            </div>
          ) : (
            <>
              {/* TAB 1: PHOTOS */}
              {activeTab === 'photos' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="wl-sec-box">
                    <span className="wl-sec-label">Gallery Section Header</span>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <div className="wl-field">
                        <label>Gallery Title</label>
                        <input
                          className="input"
                          value={draft.galleryHeading}
                          onChange={(e) => setDraft((p) => ({ ...p, galleryHeading: e.target.value }))}
                        />
                      </div>
                      <div className="wl-field">
                        <label>Gallery Subtitle</label>
                        <input
                          className="input"
                          value={draft.gallerySubheading}
                          onChange={(e) => setDraft((p) => ({ ...p, gallerySubheading: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="wl-sec-box">
                    <span className="wl-sec-label">Add New Walk / Dog Photo</span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', marginBottom: '10px' }}>
                      <div className="wl-field">
                        <label>Category</label>
                        <select className="input" value={newPhotoCat} onChange={(e) => setNewPhotoCat(e.target.value)}>
                          {PHOTO_CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>{c.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="wl-field">
                        <label>Photo Title (Optional)</label>
                        <input
                          className="input"
                          placeholder="e.g. Morning Walk at Dhayari"
                          value={newPhotoTitle}
                          onChange={(e) => setNewPhotoTitle(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="wl-field" style={{ marginBottom: '12px' }}>
                      <label>Short Caption (Optional)</label>
                      <input
                        className="input"
                        placeholder="e.g. Energetic 45-min walk & hydration break"
                        value={newPhotoCaption}
                        onChange={(e) => setNewPhotoCaption(e.target.value)}
                      />
                    </div>

                    <label className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', cursor: 'pointer', fontSize: '12.5px', width: 'fit-content' }}>
                      <Upload size={14} />
                      <span>Upload & Crop Photo</span>
                      <input
                        type="file"
                        accept={IMAGE_FILE_ACCEPT}
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            startFileCrop(e.target.files[0], 'galleryPhoto', 'Walking Photo', 4 / 3)
                            e.target.value = ''
                          }
                        }}
                      />
                    </label>
                  </div>

                  <div className="wl-sec-box">
                    <span className="wl-sec-label">Uploaded Photos ({(draft.photos || []).length})</span>
                    {(draft.photos || []).length === 0 ? (
                      <p style={{ fontSize: '12.5px', color: 'var(--muted)', margin: 0 }}>
                        No custom photos uploaded yet. Upload walk moments, happy dogs, or handler photos above.
                      </p>
                    ) : (
                      <div style={{ display: 'grid', gap: '10px', minWidth: 0 }}>
                        {draft.photos.map((photo, idx) => (
                          <div key={photo.id || idx} className="wl-photo-card">
                            <img src={optimizeCloudinary(photo.url, 320)} alt={photo.title || 'Photo'} className="wl-photo-thumb" />
                            <div className="wl-photo-fields">
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
                                <select className="input" style={{ flex: '1 1 120px', minWidth: 0, fontSize: '12px', padding: '5px 8px' }} value={photo.category} onChange={(e) => updatePhotoField(idx, 'category', e.target.value)}>
                                  {PHOTO_CATEGORIES.map((c) => (
                                    <option key={c.id} value={c.id}>{c.label}</option>
                                  ))}
                                </select>
                                <input className="input" style={{ flex: '2 1 140px', minWidth: 0, fontSize: '12px', padding: '5px 8px' }} placeholder="Title" value={photo.title} onChange={(e) => updatePhotoField(idx, 'title', e.target.value)} />
                              </div>
                              <input className="input" style={{ fontSize: '12px', padding: '5px 8px' }} placeholder="Caption" value={photo.caption} onChange={(e) => updatePhotoField(idx, 'caption', e.target.value)} />
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap', alignItems: 'center' }}>
                                <label className="btn btn-secondary" style={{ padding: '4px 9px', fontSize: '11px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <Upload size={12} /> Change
                                  <input
                                    type="file"
                                    accept={IMAGE_FILE_ACCEPT}
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                      if (e.target.files?.[0]) {
                                        startFileCrop(e.target.files[0], 'replaceGalleryPhoto', 'Replace Walking Photo', 4 / 3, idx)
                                        e.target.value = ''
                                      }
                                    }}
                                  />
                                </label>
                                <button type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '11px' }} disabled={idx === 0} onClick={() => movePhoto(idx, 'up')}>
                                  <ArrowUp size={13} />
                                </button>
                                <button type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '11px' }} disabled={idx === draft.photos.length - 1} onClick={() => movePhoto(idx, 'down')}>
                                  <ArrowDown size={13} />
                                </button>
                                <button type="button" className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: '11px', color: '#ef4444' }} onClick={() => removePhoto(idx)}>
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

              {/* TAB 2: HERO, STATS & FEATURES */}
              {activeTab === 'hero-features' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="wl-sec-box">
                    <span className="wl-sec-label">Hero Banner & Intro</span>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      <div className="wl-field">
                        <label>Top Badge</label>
                        <input className="input" value={draft.heroBadge} onChange={(e) => setDraft((p) => ({ ...p, heroBadge: e.target.value }))} />
                      </div>
                      <div className="wl-field">
                        <label>Headline</label>
                        <input className="input" value={draft.heroTitle} onChange={(e) => setDraft((p) => ({ ...p, heroTitle: e.target.value }))} />
                      </div>
                      <div className="wl-field">
                        <label>Short Intro Description</label>
                        <textarea rows={3} className="input" value={draft.heroSubtitle} onChange={(e) => setDraft((p) => ({ ...p, heroSubtitle: e.target.value }))} />
                      </div>
                      <div className="wl-field">
                        <label>Scrolling Highlights (1 per line)</label>
                        <textarea rows={4} className="input" value={(draft.heroHighlights || []).join('\n')} onChange={(e) => setDraft((p) => ({ ...p, heroHighlights: e.target.value.split('\n') }))} />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '12px' }}>
                          <Upload size={14} /> {draft.heroImageUrl ? 'Replace Hero Image' : 'Upload Hero Image'}
                          <input
                            type="file"
                            accept={IMAGE_FILE_ACCEPT}
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              if (e.target.files?.[0]) {
                                startFileCrop(e.target.files[0], 'heroImageUrl', 'Walking Hero Photo', 4 / 3.2)
                                e.target.value = ''
                              }
                            }}
                          />
                        </label>
                        {draft.heroImageUrl && (
                          <button type="button" className="btn btn-ghost" style={{ color: '#ef4444', fontSize: '12px' }} onClick={() => setDraft((p) => ({ ...p, heroImageUrl: '' }))}>
                            <Trash2 size={13} /> Reset
                          </button>
                        )}
                      </div>

                      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px', marginTop: '4px', display: 'grid', gap: '8px' }}>
                        <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)' }}>
                          Hero Slider Photos ({(draft.heroPhotos || []).length}) — Separate from gallery below
                        </label>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                          <input
                            className="input"
                            style={{ flex: '1 1 170px', minWidth: 0, fontSize: '12px', padding: '6px 10px' }}
                            placeholder="Optional slide badge (e.g. Morning Walk)"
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
                                  startFileCrop(e.target.files[0], 'heroSlidePhoto', 'Hero Slider Photo', 4 / 3.2)
                                  e.target.value = ''
                                }
                              }}
                            />
                          </label>
                        </div>

                        {(draft.heroPhotos || []).length > 0 && (
                          <div style={{ display: 'grid', gap: '8px' }}>
                            {draft.heroPhotos.map((hp, idx) => (
                              <div key={hp.id || idx} className="wl-photo-card">
                                <img src={optimizeCloudinary(hp.url, 320)} alt={hp.label || `Hero slide ${idx + 1}`} className="wl-photo-thumb" />
                                <div className="wl-photo-fields">
                                  <input
                                    className="input"
                                    style={{ fontSize: '12px', padding: '5px 8px' }}
                                    placeholder="Slide badge label (e.g. GPS-Tracked Walks)"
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
                                            startFileCrop(e.target.files[0], 'replaceHeroPhoto', 'Replace Hero Slide', 4 / 3.2, idx)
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
                    </div>
                  </div>

                  <div className="wl-sec-box">
                    <span className="wl-sec-label">Dynamic Stats & Extra Count Addition</span>
                    <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '10px', background: 'var(--surface)', padding: '8px 12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                      Live DB Walks: <strong>{dbWalks}</strong> + Extra / Dummy: <strong>{extraWalks}</strong> = Shown on Page: <strong style={{ color: 'var(--accent)' }}>{dbWalks + extraWalks}</strong>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '10px' }}>
                      <div style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                        <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--muted)' }}>Extra / Dummy Walks to Add (+)</label>
                        <input
                          type="number"
                          min="0"
                          className="input"
                          style={{ fontSize: '13px', fontWeight: 700, padding: '6px 8px' }}
                          placeholder="0"
                          value={draft.baseWalksCount === 0 ? '' : draft.baseWalksCount}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0)
                            setDraft((p) => ({ ...p, baseWalksCount: val }))
                          }}
                        />
                        <input className="input" style={{ fontSize: '12px', padding: '6px 8px' }} placeholder="Happy Walks" value={draft.walksLabel ?? 'Happy Walks'} onChange={(e) => setDraft((p) => ({ ...p, walksLabel: e.target.value }))} />
                      </div>

                      <div style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                        <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--muted)' }}>Rating Override (Blank = Live Reviews)</label>
                        <input className="input" style={{ fontSize: '13px', fontWeight: 700, padding: '6px 8px' }} placeholder="Auto from reviews" value={draft.ratingOverride ?? ''} onChange={(e) => setDraft((p) => ({ ...p, ratingOverride: e.target.value }))} />
                        <input className="input" style={{ fontSize: '12px', padding: '6px 8px' }} placeholder="Parent Rating" value={draft.ratingLabel ?? 'Parent Rating'} onChange={(e) => setDraft((p) => ({ ...p, ratingLabel: e.target.value }))} />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
                      {(draft.stats || []).map((st, idx) => (
                        <div key={st.id || idx} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <input className="input" style={{ fontSize: '12.5px', fontWeight: 700, padding: '6px 8px' }} value={st.value} onChange={(e) => {
                            const list = [...draft.stats]
                            list[idx] = { ...list[idx], value: e.target.value }
                            setDraft((p) => ({ ...p, stats: list }))
                          }} />
                          <input className="input" style={{ fontSize: '12px', padding: '6px 8px' }} value={st.label} onChange={(e) => {
                            const list = [...draft.stats]
                            list[idx] = { ...list[idx], label: e.target.value }
                            setDraft((p) => ({ ...p, stats: list }))
                          }} />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Feature Tabs */}
                  {[
                    { key: 'gpsFeature', heading: 'Tab 1: Live GPS Tracking', imgField: 'gpsFeatureImageUrl' },
                    { key: 'reportFeature', heading: 'Tab 2: Potty & Photo Reports', imgField: 'reportFeatureImageUrl' },
                    { key: 'packsFeature', heading: 'Tab 3: Skip-Day Walk Packs', imgField: 'packsFeatureImageUrl' },
                  ].map((f) => (
                    <div key={f.key} className="wl-sec-box">
                      <span className="wl-sec-label">{f.heading}</span>
                      <div style={{ display: 'grid', gap: '8px' }}>
                        <input className="input" value={draft[`${f.key}Title`]} onChange={(e) => setDraft((p) => ({ ...p, [`${f.key}Title`]: e.target.value }))} />
                        <textarea rows={2} className="input" value={draft[`${f.key}Subtitle`]} onChange={(e) => setDraft((p) => ({ ...p, [`${f.key}Subtitle`]: e.target.value }))} />
                        <textarea rows={4} className="input" value={(draft[`${f.key}Points`] || []).join('\n')} onChange={(e) => setDraft((p) => ({ ...p, [`${f.key}Points`]: e.target.value.split('\n') }))} />
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '12px' }}>
                            <Upload size={13} /> {draft[f.imgField] ? 'Change Image' : 'Upload Image'}
                            <input type="file" accept={IMAGE_FILE_ACCEPT} style={{ display: 'none' }} onChange={(e) => {
                              if (e.target.files?.[0]) {
                                startFileCrop(e.target.files[0], f.imgField, f.heading, 16 / 10.5)
                                e.target.value = ''
                              }
                            }} />
                          </label>
                          {draft[f.imgField] && (
                            <button type="button" className="btn btn-ghost" style={{ color: '#ef4444', fontSize: '12px' }} onClick={() => setDraft((p) => ({ ...p, [f.imgField]: '' }))}>
                              <Trash2 size={13} /> Reset
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 3: SAFETY, ROUTINE, AREAS, REVIEWS & FAQS */}
              {activeTab === 'info-faqs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="wl-sec-box">
                    <span className="wl-sec-label">
                      <MapPin size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '4px' }} />
                      Areas & Shift Slots Heading
                    </span>
                    <div style={{ display: 'grid', gap: '8px' }}>
                      <input className="input" value={draft.areasHeading} onChange={(e) => setDraft((p) => ({ ...p, areasHeading: e.target.value }))} />
                      <textarea rows={2} className="input" value={draft.areasNote} onChange={(e) => setDraft((p) => ({ ...p, areasNote: e.target.value }))} />
                    </div>
                  </div>

                  <div className="wl-sec-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="wl-sec-label" style={{ margin: 0 }}>Safety Standards</span>
                      <button type="button" className="btn btn-secondary" style={{ fontSize: '11.5px', padding: '4px 10px' }} onClick={() => setDraft((p) => ({ ...p, amenities: [...(p.amenities || []), { id: `wam-${Date.now()}`, icon: 'ShieldCheck', title: 'New Feature', description: '' }] }))}>
                        <Plus size={13} /> Add
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: '8px' }}>
                      {(draft.amenities || []).map((am, idx) => (
                        <div key={am.id || idx} style={{ padding: '8px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <select className="input" style={{ flex: '0 0 120px', fontSize: '12px', padding: '5px 8px' }} value={am.icon} onChange={(e) => {
                              const list = [...draft.amenities]
                              list[idx] = { ...list[idx], icon: e.target.value }
                              setDraft((p) => ({ ...p, amenities: list }))
                            }}>
                              {ICON_OPTIONS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
                            </select>
                            <input className="input" style={{ flex: 1, fontSize: '12px', padding: '5px 8px' }} value={am.title} onChange={(e) => {
                              const list = [...draft.amenities]
                              list[idx] = { ...list[idx], title: e.target.value }
                              setDraft((p) => ({ ...p, amenities: list }))
                            }} />
                            <button type="button" className="btn btn-ghost" style={{ color: '#ef4444', padding: '4px 8px' }} onClick={() => setDraft((p) => ({ ...p, amenities: p.amenities.filter((_, i) => i !== idx) }))}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <input className="input" style={{ fontSize: '12px', padding: '5px 8px' }} value={am.description} onChange={(e) => {
                            const list = [...draft.amenities]
                            list[idx] = { ...list[idx], description: e.target.value }
                            setDraft((p) => ({ ...p, amenities: list }))
                          }} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="wl-sec-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="wl-sec-label" style={{ margin: 0 }}>Walk Routine Steps</span>
                      <button type="button" className="btn btn-secondary" style={{ fontSize: '11.5px', padding: '4px 10px' }} onClick={() => setDraft((p) => ({ ...p, routine: [...(p.routine || []), { id: `wrt-${Date.now()}`, time: 'Step', title: 'New Step', description: '' }] }))}>
                        <Plus size={13} /> Add
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: '8px' }}>
                      {(draft.routine || []).map((step, idx) => (
                        <div key={step.id || idx} style={{ padding: '8px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <input className="input" style={{ flex: '0 0 95px', fontSize: '12px', padding: '5px 8px' }} value={step.time} onChange={(e) => {
                              const list = [...draft.routine]
                              list[idx] = { ...list[idx], time: e.target.value }
                              setDraft((p) => ({ ...p, routine: list }))
                            }} />
                            <input className="input" style={{ flex: 1, fontSize: '12px', padding: '5px 8px' }} value={step.title} onChange={(e) => {
                              const list = [...draft.routine]
                              list[idx] = { ...list[idx], title: e.target.value }
                              setDraft((p) => ({ ...p, routine: list }))
                            }} />
                            <button type="button" className="btn btn-ghost" style={{ color: '#ef4444', padding: '4px 8px' }} onClick={() => setDraft((p) => ({ ...p, routine: p.routine.filter((_, i) => i !== idx) }))}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <input className="input" style={{ fontSize: '12px', padding: '5px 8px' }} value={step.description} onChange={(e) => {
                            const list = [...draft.routine]
                            list[idx] = { ...list[idx], description: e.target.value }
                            setDraft((p) => ({ ...p, routine: list }))
                          }} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="wl-sec-box">
                    <span className="wl-sec-label">Walk Includes vs Parent Prep</span>
                    <div style={{ display: 'grid', gap: '8px' }}>
                      <div className="wl-field">
                        <label>Walk Includes (1 per line)</label>
                        <textarea rows={4} className="input" value={(draft.includedItems || []).join('\n')} onChange={(e) => setDraft((p) => ({ ...p, includedItems: e.target.value.split('\n') }))} />
                      </div>
                      <div className="wl-field">
                        <label>Parent Prep (1 per line)</label>
                        <textarea rows={4} className="input" value={(draft.safetyTips || []).join('\n')} onChange={(e) => setDraft((p) => ({ ...p, safetyTips: e.target.value.split('\n') }))} />
                      </div>
                    </div>
                  </div>

                  <div className="wl-sec-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="wl-sec-label" style={{ margin: 0 }}>Custom Walking Reviews (Blank = Live Reviews)</span>
                      <button type="button" className="btn btn-secondary" style={{ fontSize: '11.5px', padding: '4px 10px' }} onClick={() => setDraft((p) => ({ ...p, testimonials: [...(p.testimonials || []), { id: `wtest-${Date.now()}`, author: 'Dog Parent', petInfo: 'Breed', rating: 5, text: '' }] }))}>
                        <Plus size={13} /> Add
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: '8px' }}>
                      {(draft.testimonials || []).map((rev, idx) => (
                        <div key={rev.id || idx} style={{ padding: '8px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <input className="input" style={{ flex: 1, fontSize: '12px', padding: '5px 8px' }} placeholder="Parent Name" value={rev.author} onChange={(e) => {
                              const list = [...draft.testimonials]
                              list[idx] = { ...list[idx], author: e.target.value }
                              setDraft((p) => ({ ...p, testimonials: list }))
                            }} />
                            <input className="input" style={{ flex: 1, fontSize: '12px', padding: '5px 8px' }} placeholder="Dog & Breed" value={rev.petInfo} onChange={(e) => {
                              const list = [...draft.testimonials]
                              list[idx] = { ...list[idx], petInfo: e.target.value }
                              setDraft((p) => ({ ...p, testimonials: list }))
                            }} />
                            <button type="button" className="btn btn-ghost" style={{ color: '#ef4444', padding: '4px 8px' }} onClick={() => setDraft((p) => ({ ...p, testimonials: p.testimonials.filter((_, i) => i !== idx) }))}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <textarea rows={2} className="input" style={{ fontSize: '12px', padding: '5px 8px' }} placeholder="Review text" value={rev.text} onChange={(e) => {
                            const list = [...draft.testimonials]
                            list[idx] = { ...list[idx], text: e.target.value }
                            setDraft((p) => ({ ...p, testimonials: list }))
                          }} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="wl-sec-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="wl-sec-label" style={{ margin: 0 }}>Frequently Asked Questions</span>
                      <button type="button" className="btn btn-secondary" style={{ fontSize: '11.5px', padding: '4px 10px' }} onClick={() => setDraft((p) => ({ ...p, faqs: [...(p.faqs || []), { id: `wfaq-${Date.now()}`, question: 'New Question?', answer: '' }] }))}>
                        <Plus size={13} /> Add
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: '8px' }}>
                      {(draft.faqs || []).map((faq, idx) => (
                        <div key={faq.id || idx} style={{ padding: '8px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', display: 'grid', gap: '6px' }}>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <input className="input" style={{ flex: 1, fontSize: '12px', padding: '5px 8px', fontWeight: 600 }} value={faq.question} onChange={(e) => {
                              const list = [...draft.faqs]
                              list[idx] = { ...list[idx], question: e.target.value }
                              setDraft((p) => ({ ...p, faqs: list }))
                            }} />
                            <button type="button" className="btn btn-ghost" style={{ color: '#ef4444', padding: '4px 8px' }} onClick={() => setDraft((p) => ({ ...p, faqs: p.faqs.filter((_, i) => i !== idx) }))}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <textarea rows={2} className="input" style={{ fontSize: '12px', padding: '5px 8px' }} value={faq.answer} onChange={(e) => {
                            const list = [...draft.faqs]
                            list[idx] = { ...list[idx], answer: e.target.value }
                            setDraft((p) => ({ ...p, faqs: list }))
                          }} />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Single-Line Footer */}
        <div className="wl-modal-footer">
          <button type="button" className="btn btn-secondary wl-footer-btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary wl-footer-btn" onClick={handleSave} disabled={loading || saving}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {/* Inline Cropper Overlay */}
      {cropData && (
        <div className="wl-modal-overlay" style={{ zIndex: 2500 }} onClick={() => !uploading && setCropData(null)}>
          <div className="wl-modal-card" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <div className="wl-modal-header">
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>Crop {cropData.label}</h3>
              <button type="button" className="icon-btn" onClick={() => !uploading && setCropData(null)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ position: 'relative', width: '100%', height: '300px', background: '#111' }}>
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
              <input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} style={{ flex: 1 }} />
            </div>
            <div className="wl-modal-footer">
              <button type="button" className="btn btn-secondary wl-footer-btn" onClick={() => setCropData(null)} disabled={uploading}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary wl-footer-btn" onClick={handleConfirmCropUpload} disabled={uploading}>
                <Sparkles size={14} />
                <span>{uploading ? 'Uploading...' : 'Crop & Upload'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .wl-modal-overlay {
          position: fixed;
          inset: 0;
          z-index: 2100;
          background: rgba(10, 8, 5, 0.72);
          backdrop-filter: blur(5px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          box-sizing: border-box;
        }
        .wl-modal-card {
          width: min(95vw, 820px);
          max-height: min(92vh, 760px);
          background: var(--card);
          color: var(--text);
          border: 1.5px solid var(--border);
          border-radius: 20px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
        }
        .wl-modal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 14px 18px;
          border-bottom: 1px solid var(--border);
          flex-shrink: 0;
          flex-wrap: wrap;
        }
        .wl-modal-tabs {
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
        .wl-modal-tabs::-webkit-scrollbar {
          height: 3px;
        }
        .wl-modal-tabs::-webkit-scrollbar-track {
          background: transparent;
        }
        .wl-modal-tabs::-webkit-scrollbar-thumb {
          background: rgba(192, 136, 32, 0.48);
          border-radius: 999px;
        }
        .wl-modal-tabs .btn {
          white-space: nowrap;
          flex-shrink: 0;
        }
        .wl-modal-body {
          flex: 1 1 auto;
          overflow-y: auto;
          overflow-x: hidden;
          padding: 16px 18px;
          display: flex;
          flex-direction: column;
          gap: 14px;
          box-sizing: border-box;
        }
        .wl-sec-box {
          padding: 14px;
          border-radius: 14px;
          border: 1px solid var(--border);
          background: var(--card);
          min-width: 0;
          max-width: 100%;
          box-sizing: border-box;
          overflow: hidden;
        }
        .wl-photo-card {
          display: grid;
          grid-template-columns: 96px minmax(0, 1fr);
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
        .wl-photo-thumb {
          width: 96px;
          height: 76px;
          object-fit: cover;
          border-radius: 8px;
          display: block;
        }
        .wl-photo-fields {
          display: grid;
          gap: 6px;
          min-width: 0;
          width: 100%;
        }
        .wl-photo-fields .input {
          width: 100%;
          min-width: 0;
          max-width: 100%;
          box-sizing: border-box;
        }
        @media (max-width: 520px) {
          .wl-modal-overlay {
            padding: 10px;
          }
          .wl-modal-header {
            padding: 12px 14px;
          }
          .wl-modal-tabs {
            padding: 8px 14px;
          }
          .wl-modal-body {
            padding: 12px 14px;
          }
          .wl-sec-box {
            padding: 12px;
          }
          .wl-photo-card {
            grid-template-columns: minmax(0, 1fr);
            gap: 8px;
          }
          .wl-photo-thumb {
            width: 100%;
            height: 140px;
          }
        }
        .wl-sec-label {
          display: block;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.7px;
          text-transform: uppercase;
          color: var(--accent);
          margin-bottom: 10px;
        }
        .wl-field {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .wl-field label {
          font-size: 12px;
          font-weight: 700;
          color: var(--text);
        }
        .wl-modal-footer {
          display: flex;
          flex-direction: row;
          flex-wrap: nowrap;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
          padding: 12px 18px;
          border-top: 1px solid var(--border);
          background: var(--card);
          flex-shrink: 0;
        }
        .wl-footer-btn {
          flex: 1 1 0;
          max-width: 160px;
          height: 42px;
          justify-content: center;
          white-space: nowrap;
        }
      `}</style>
    </div>
  )
}

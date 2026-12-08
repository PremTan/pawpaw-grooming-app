// src/admin/AdminFeedback.jsx
import { useEffect, useMemo, useState } from 'react'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { format } from 'date-fns'
import {
  Globe,
  Lightbulb,
  Mail,
  MessageCircle,
  MessageSquareHeart,
  Phone,
  Save,
  Search,
  Star,
  Trash2,
} from 'lucide-react'
import { db } from '../firebase'
import Spinner from '../components/Spinner'
import ConfirmModal from '../components/ConfirmModal'
import Toast from '../components/Toast'

const CATEGORY_META = {
  feature: {
    label: 'Feature Idea',
    bg: '#fef3c7',
    color: '#92400e',
    border: '#fcd34d',
    icon: Lightbulb,
  },
  feedback: {
    label: 'Website Feedback',
    bg: '#dbeafe',
    color: '#1e40af',
    border: '#93c5fd',
    icon: MessageSquareHeart,
  },
  website_making: {
    label: 'Website Making Req',
    bg: '#dcfce7',
    color: '#166534',
    border: '#86efac',
    icon: Globe,
  },
}

const STATUS_OPTIONS = [
  { value: 'new', label: 'New', bg: '#fef2f2', color: '#b91c1c' },
  { value: 'reviewing', label: 'Reviewing', bg: '#eff6ff', color: '#1d4ed8' },
  { value: 'planned', label: 'Planned', bg: '#fef3c7', color: '#b45309' },
  { value: 'done', label: 'Done', bg: '#dcfce7', color: '#15803d' },
]

function formatTimestamp(ts) {
  if (!ts) return 'Just now'
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts)
    if (Number.isNaN(date.getTime())) return 'Recent'
    return format(date, 'dd MMM yyyy, hh:mm a')
  } catch {
    return 'Recent'
  }
}

export default function AdminFeedback() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [noteDrafts, setNoteDrafts] = useState({})
  const [savingId, setSavingId] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [toastMessage, setToastMessage] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const snap = await getDocs(
          query(collection(db, 'siteFeedback'), orderBy('createdAt', 'desc'))
        )
        if (!active) return
        const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }))
        setItems(rows)
        const drafts = {}
        rows.forEach(r => {
          drafts[r.id] = r.adminNote || ''
        })
        setNoteDrafts(drafts)
      } catch {
        if (active) setToastMessage('Could not load feedback submissions.')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!toastMessage) return undefined
    const timer = setTimeout(() => setToastMessage(''), 3000)
    return () => clearTimeout(timer)
  }, [toastMessage])

  const stats = useMemo(() => {
    return {
      total: items.length,
      unread: items.filter(i => (i.status || 'new') === 'new').length,
      features: items.filter(i => i.type === 'feature').length,
      websites: items.filter(i => i.type === 'website_making').length,
    }
  }, [items])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(item => {
      if (categoryFilter !== 'all' && item.type !== categoryFilter) return false
      const itemStatus = item.status || 'new'
      if (statusFilter !== 'all' && itemStatus !== statusFilter) return false
      if (!q) return true
      const haystack = [
        item.name,
        item.phone,
        item.email,
        item.message,
        item.adminNote,
        item.categoryLabel,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [items, categoryFilter, statusFilter, search])

  const handleStatusChange = async (id, nextStatus) => {
    setSavingId(id)
    try {
      await updateDoc(doc(db, 'siteFeedback', id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      })
      setItems(prev =>
        prev.map(item => (item.id === id ? { ...item, status: nextStatus } : item))
      )
      setToastMessage('Status updated.')
    } catch {
      setToastMessage('Failed to update status.')
    } finally {
      setSavingId('')
    }
  }

  const handleSaveNote = async (id) => {
    setSavingId(id)
    const note = (noteDrafts[id] || '').trim()
    try {
      await updateDoc(doc(db, 'siteFeedback', id), {
        adminNote: note,
        updatedAt: serverTimestamp(),
      })
      setItems(prev =>
        prev.map(item => (item.id === id ? { ...item, adminNote: note } : item))
      )
      setToastMessage('Admin note saved.')
    } catch {
      setToastMessage('Failed to save note.')
    } finally {
      setSavingId('')
    }
  }

  const handleDelete = async (id) => {
    setDeleting(true)
    try {
      await deleteDoc(doc(db, 'siteFeedback', id))
      setItems(prev => prev.filter(item => item.id !== id))
      setDeleteTarget(null)
      setToastMessage('Entry deleted.')
    } catch {
      setToastMessage('Failed to delete entry.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="admin-feedback-page">
      {toastMessage && (
        <div style={{ position: 'fixed', top: '18px', right: '18px', zIndex: 1600 }}>
          <Toast message={toastMessage} onClose={() => setToastMessage('')} />
        </div>
      )}

      <div className="admin-feedback-head">
        <h1>Feedback &amp; Ideas</h1>
        <p>Visitor feedback, feature ideas &amp; website requests.</p>
      </div>

      {/* 4 Stat Boxes in Single Row */}
      <div className="admin-feedback-stats">
        {[
          { label: 'Total', value: stats.total, accent: '#2f2419' },
          { label: 'New', value: stats.unread, accent: '#b91c1c' },
          { label: 'Features', value: stats.features, accent: '#b45309' },
          { label: 'Websites', value: stats.websites, accent: '#15803d' },
        ].map(stat => (
          <div key={stat.label} className="admin-feedback-stat">
            <span className="admin-feedback-stat-label">{stat.label}</span>
            <strong className="admin-feedback-stat-value" style={{ color: stat.accent }}>
              {stat.value}
            </strong>
          </div>
        ))}
      </div>

      {/* Single-Line Category Tabs + Status/Search Row */}
      <div className="admin-feedback-toolbar">
        <div className="admin-feedback-tabs" role="tablist" aria-label="Filter by type">
          {[
            { id: 'all', label: 'All' },
            { id: 'feature', label: 'Features' },
            { id: 'feedback', label: 'Feedback' },
            { id: 'website_making', label: 'Websites' },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={categoryFilter === tab.id}
              onClick={() => setCategoryFilter(tab.id)}
              className={`admin-rev-filter-chip admin-feedback-chip${categoryFilter === tab.id ? ' active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="admin-feedback-controls">
          <select
            className="input admin-feedback-status-select"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="all">All Status</option>
            {STATUS_OPTIONS.map(s => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <div className="admin-feedback-search">
            <Search size={14} />
            <input
              type="search"
              className="input"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name, phone, message..."
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: '60px 0', display: 'flex', justifyContent: 'center' }}>
          <Spinner />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="admin-feedback-empty">
          No feedback or requests match your current filter.
        </div>
      ) : (
        <div className="admin-feedback-list">
          {filteredItems.map(item => {
            const cat = CATEGORY_META[item.type] || CATEGORY_META.feedback
            const CatIcon = cat.icon
            const currentStatus = item.status || 'new'
            const statusMeta =
              STATUS_OPTIONS.find(s => s.value === currentStatus) || STATUS_OPTIONS[0]
            const cleanDigits = String(item.phone || '').replace(/\D/g, '')
            const waNumber =
              cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits

            return (
              <article key={item.id} className="admin-feedback-card">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        fontWeight: 700,
                        background: cat.bg,
                        color: cat.color,
                        border: `1px solid ${cat.border}`,
                      }}
                    >
                      <CatIcon size={13} />
                      {cat.label}
                    </span>

                    {typeof item.rating === 'number' && item.rating > 0 && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          fontSize: '12px',
                          fontWeight: 700,
                          color: '#b45309',
                        }}
                      >
                        <Star size={13} fill="#f59e0b" stroke="#f59e0b" />
                        {item.rating}/5
                      </span>
                    )}

                    <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      {formatTimestamp(item.createdAt)}
                      {item.pagePath ? ` · from ${item.pagePath}` : ''}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <select
                      value={currentStatus}
                      disabled={savingId === item.id}
                      onChange={e => handleStatusChange(item.id, e.target.value)}
                      aria-label="Submission status"
                      style={{
                        padding: '5px 10px',
                        borderRadius: '999px',
                        border: '1px solid var(--border)',
                        background: statusMeta.bg,
                        color: statusMeta.color,
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {STATUS_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label="Delete submission"
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '9px',
                        border: '1px solid #fecaca',
                        background: '#fff5f5',
                        color: '#dc2626',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <p
                  style={{
                    margin: 0,
                    fontSize: '14.5px',
                    lineHeight: 1.6,
                    color: 'var(--text)',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {item.message}
                </p>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '12px',
                    fontSize: '12.5px',
                    color: 'var(--muted)',
                  }}
                >
                  <strong style={{ color: 'var(--text)' }}>
                    {item.name || 'Website Visitor'}
                  </strong>
                  {item.phone && (
                    <>
                      <a
                        href={`tel:${item.phone}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          color: 'var(--gold-dark)',
                          fontWeight: 600,
                        }}
                      >
                        <Phone size={13} />
                        {item.phone}
                      </a>
                      {waNumber && (
                        <a
                          href={`https://wa.me/${waNumber}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: '#dcfce7',
                            color: '#166534',
                            fontWeight: 700,
                            fontSize: '11.5px',
                          }}
                        >
                          <MessageCircle size={12} />
                          WhatsApp
                        </a>
                      )}
                    </>
                  )}
                  {item.email && (
                    <a
                      href={`mailto:${item.email}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        color: 'var(--muted)',
                      }}
                    >
                      <Mail size={13} />
                      {item.email}
                    </a>
                  )}
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    alignItems: 'center',
                    paddingTop: '8px',
                    borderTop: '1px dashed var(--border)',
                  }}
                >
                  <input
                    type="text"
                    className="input"
                    value={noteDrafts[item.id] ?? ''}
                    onChange={e =>
                      setNoteDrafts(prev => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Internal admin note (e.g. called client, planned for next update)..."
                    style={{ flex: '1 1 260px', fontSize: '12.5px', paddingBlock: '6px' }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={savingId === item.id}
                    onClick={() => handleSaveNote(item.id)}
                    style={{ padding: '7px 12px', fontSize: '12px' }}
                  >
                    <Save size={13} />
                    Save Note
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete this submission?"
        message="This feedback or website inquiry will be permanently removed."
        confirmText="Delete"
        loading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget.id)}
      />
    </div>
  )
}

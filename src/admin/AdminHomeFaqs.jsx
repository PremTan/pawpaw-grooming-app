// src/admin/AdminHomeFaqs.jsx
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, CheckCircle2, HelpCircle, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { db } from '../firebase'
import Spinner from '../components/Spinner'
import {
  DEFAULT_HOME_FAQS_DATA,
  fetchHomeFaqs,
  saveHomeFaqs,
} from '../utils/homeFaqs'

export default function AdminHomeFaqs() {
  const [data, setData] = useState(DEFAULT_HOME_FAQS_DATA)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetchHomeFaqs(db, true)
      .then((res) => {
        if (active) setData(res)
      })
      .catch(() => {
        if (active) setError('Could not load Home FAQs.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const updateFaqField = (idx, key, val) => {
    setData((prev) => {
      const next = [...(prev.faqs || [])]
      next[idx] = { ...next[idx], [key]: val }
      return { ...prev, faqs: next }
    })
  }

  const moveFaq = (idx, dir) => {
    setData((prev) => {
      const list = [...(prev.faqs || [])]
      const target = dir === 'up' ? idx - 1 : idx + 1
      if (target < 0 || target >= list.length) return prev
      ;[list[idx], list[target]] = [list[target], list[idx]]
      return { ...prev, faqs: list }
    })
  }

  const addFaq = () => {
    setMessage('')
    setError('')
    setData((prev) => ({
      ...prev,
      faqs: [
        ...(prev.faqs || []),
        {
          id: `home-faq-${Date.now()}`,
          q: '',
          a: '',
        },
      ],
    }))
  }

  const removeFaq = (idx) => {
    setData((prev) => ({
      ...prev,
      faqs: (prev.faqs || []).filter((_, i) => i !== idx),
    }))
  }

  const resetDefaults = () => {
    setMessage('')
    setError('')
    setData({
      heading: DEFAULT_HOME_FAQS_DATA.heading,
      subheading: DEFAULT_HOME_FAQS_DATA.subheading,
      faqs: DEFAULT_HOME_FAQS_DATA.faqs.map((f) => ({ ...f })),
    })
    setMessage('Default FAQs loaded into editor. Click Save FAQs to publish.')
  }

  const handleSave = async () => {
    setError('')
    setMessage('')

    const validFaqs = (data.faqs || []).filter((f) => String(f.q || '').trim())
    if (validFaqs.some((f) => !String(f.a || '').trim())) {
      setError('Please enter an answer for every FAQ question before saving.')
      return
    }

    setSaving(true)
    try {
      const saved = await saveHomeFaqs(db, {
        ...data,
        faqs: validFaqs,
      })
      setData(saved)
      setMessage('Home page FAQs saved successfully!')
    } catch (err) {
      setError(err?.message || 'Failed to save Home FAQs.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div style={{ padding: '60px 20px', textAlign: 'center' }}>
        <Spinner text="Loading Home FAQs..." />
      </div>
    )
  }

  return (
    <div style={{ maxWidth: '880px', margin: '0 auto', padding: '8px 4px 40px' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: '22px',
              fontWeight: 900,
              color: 'var(--text)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <HelpCircle size={22} color="var(--accent)" /> Home Page FAQs
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Edit, reorder, or add quick answers shown on the customer Home screen.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={resetDefaults}
            disabled={saving}
            style={{ fontSize: '12.5px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RotateCcw size={14} /> Reset Defaults
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
            disabled={saving}
            style={{ fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Save size={15} /> {saving ? 'Saving...' : 'Save FAQs'}
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            marginBottom: '14px',
            padding: '10px 14px',
            borderRadius: '12px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#ef4444',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {message && (
        <div
          style={{
            marginBottom: '14px',
            padding: '10px 14px',
            borderRadius: '12px',
            background: 'rgba(34, 197, 94, 0.1)',
            border: '1px solid rgba(34, 197, 94, 0.3)',
            color: '#16a34a',
            fontSize: '13px',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <CheckCircle2 size={16} /> {message}
        </div>
      )}

      {/* Section Heading & Subtitle */}
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: '18px',
          padding: '16px 18px',
          marginBottom: '16px',
          display: 'grid',
          gap: '10px',
        }}
      >
        <div style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>
          Section Header
        </div>
        <div style={{ display: 'grid', gap: '5px' }}>
          <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)' }}>Heading</label>
          <input
            className="input"
            value={data.heading}
            onChange={(e) => setData((p) => ({ ...p, heading: e.target.value }))}
            placeholder="Quick Answers for Pet Parents"
          />
        </div>
        <div style={{ display: 'grid', gap: '5px' }}>
          <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)' }}>Subtitle</label>
          <input
            className="input"
            value={data.subheading}
            onChange={(e) => setData((p) => ({ ...p, subheading: e.target.value }))}
            placeholder="Everything you need to know before booking Grooming, Boarding, or Dog Walking."
          />
        </div>
      </div>

      {/* FAQ Items List */}
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: '18px',
          padding: '16px 18px',
          display: 'grid',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>
            FAQ Items ({(data.faqs || []).length})
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={addFaq}
            style={{ fontSize: '12px', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <Plus size={14} /> Add FAQ
          </button>
        </div>

        {(data.faqs || []).length === 0 ? (
          <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '6px 0' }}>
            No FAQs added yet. Click &ldquo;Add FAQ&rdquo; to create one (if 0 FAQs are saved, the FAQ section will stay hidden on the Home page).
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {data.faqs.map((faq, idx) => (
              <div
                key={faq.id || idx}
                style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '14px',
                  padding: '12px 14px',
                  display: 'grid',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--muted)' }}>
                    FAQ #{idx + 1}
                  </span>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '4px 8px', fontSize: '11px' }}
                      disabled={idx === 0}
                      onClick={() => moveFaq(idx, 'up')}
                      title="Move up"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '4px 8px', fontSize: '11px' }}
                      disabled={idx === data.faqs.length - 1}
                      onClick={() => moveFaq(idx, 'down')}
                      title="Move down"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '4px 8px', fontSize: '11px', color: '#ef4444' }}
                      onClick={() => removeFaq(idx)}
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                </div>

                <input
                  className="input"
                  value={faq.q}
                  onChange={(e) => updateFaqField(idx, 'q', e.target.value)}
                  placeholder="Enter question..."
                  style={{ fontSize: '13px', fontWeight: 700 }}
                />
                <textarea
                  rows={2}
                  className="input"
                  value={faq.a}
                  onChange={(e) => updateFaqField(idx, 'a', e.target.value)}
                  placeholder="Enter helpful answer..."
                  style={{ fontSize: '12.8px' }}
                />
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '4px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
            disabled={saving}
            style={{ fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Save size={15} /> {saving ? 'Saving...' : 'Save FAQs'}
          </button>
        </div>
      </div>
    </div>
  )
}

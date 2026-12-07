// src/components/MobileBottomNav.jsx
import { useState, useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Home, Scissors, Calendar, ClipboardList, User, Hotel, Footprints, ChevronRight, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function MobileBottomNav() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [sheetOpen, setSheetOpen] = useState(false)

  // Close booking sheet whenever route changes
  useEffect(() => {
    setSheetOpen(false)
  }, [location.pathname])

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/'
    return location.pathname.startsWith(path)
  }

  const activeIndex = sheetOpen
    ? 2
    : isActive('/')
      ? 0
      : isActive('/services')
        ? 1
        : isActive('/my-bookings')
          ? 3
          : (isActive('/profile') || isActive('/login'))
            ? 4
            : -1

  const prevIdxRef = useRef(activeIndex)
  const [flowState, setFlowState] = useState({
    key: 0,
    from: activeIndex,
    to: activeIndex,
  })

  useEffect(() => {
    const prev = prevIdxRef.current
    if (activeIndex >= 0 && prev >= 0 && prev !== activeIndex) {
      setFlowState(s => ({ key: s.key + 1, from: prev, to: activeIndex }))
    }
    prevIdxRef.current = activeIndex
  }, [activeIndex])

  const smokeStartCol = Math.min(flowState.from, flowState.to)
  const smokeSpanCols = Math.abs(flowState.to - flowState.from) + 1
  const smokeGoingRight = flowState.to >= flowState.from

  const handleSelectBooking = (path) => {
    setSheetOpen(false)
    navigate(path)
  }

  return (
    <>
      {/* Pinned Liquid Glass Floating Dock */}
      <nav className="mobile-bottom-nav" aria-label="Mobile Bottom Navigation">
        <div className="bottom-nav-track">
          {/* Drifting Mist / Smoke Trail along switch path */}
          {flowState.key > 0 && activeIndex >= 0 && (
            <span
              key={`smoke-${flowState.key}`}
              className={`bottom-nav-smoke-trail ${smokeGoingRight ? 'to-right' : 'to-left'}`}
              style={{
                left: `${smokeStartCol * 20}%`,
                width: `${smokeSpanCols * 20}%`,
              }}
              aria-hidden="true"
            />
          )}

          {/* Flowing Liquid Glass Indicator Pill */}
          <div
            className={`bottom-nav-liquid-pill ${activeIndex < 0 ? 'is-hidden' : ''}`}
            style={{
              transform: `translate3d(${Math.max(0, activeIndex) * 100}%, 0, 0)`,
            }}
            aria-hidden="true"
          >
            <span key={flowState.key} className={`bottom-nav-liquid-bubble ${flowState.key > 0 ? 'is-flowing' : ''}`} />
          </div>

          {/* 1. Home */}
          <Link to="/" className={`bottom-nav-item ${activeIndex === 0 ? 'active' : ''}`}>
            <span className="bottom-nav-icon-wrap">
              <Home size={19} strokeWidth={activeIndex === 0 ? 2.3 : 1.85} />
            </span>
            <span>Home</span>
          </Link>

          {/* 2. Services */}
          <Link to="/services" className={`bottom-nav-item ${activeIndex === 1 ? 'active' : ''}`}>
            <span className="bottom-nav-icon-wrap">
              <Scissors size={19} strokeWidth={activeIndex === 1 ? 2.3 : 1.85} />
            </span>
            <span>Services</span>
          </Link>

          {/* 3. Center Gold Book Button */}
          <button
            type="button"
            className={`bottom-nav-book-btn ${sheetOpen ? 'open' : ''}`}
            onClick={() => setSheetOpen(prev => !prev)}
            aria-label="Book an appointment or boarding"
          >
            <div className="book-btn-circle">
              <Calendar size={17} strokeWidth={2.2} />
            </div>
            <span>Book</span>
          </button>

          {/* 4. My Bookings */}
          <Link to="/my-bookings" className={`bottom-nav-item ${activeIndex === 3 ? 'active' : ''}`}>
            <span className="bottom-nav-icon-wrap">
              <ClipboardList size={19} strokeWidth={activeIndex === 3 ? 2.3 : 1.85} />
            </span>
            <span>Bookings</span>
          </Link>

          {/* 5. Profile / Sign In */}
          <Link to={user ? '/profile' : '/login'} className={`bottom-nav-item ${activeIndex === 4 ? 'active' : ''}`}>
            <span className="bottom-nav-icon-wrap">
              <User size={19} strokeWidth={activeIndex === 4 ? 2.3 : 1.85} />
            </span>
            <span>{user ? 'Profile' : 'Sign In'}</span>
          </Link>
        </div>
      </nav>

      {/* Booking Option Bottom Sheet */}
      {sheetOpen && (
        <div className="mobile-sheet-overlay" onClick={() => setSheetOpen(false)}>
          <div className="mobile-sheet-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-sheet-header">
              <div className="mobile-sheet-title-row">
                <h3>Book Service</h3>
                <button
                  type="button"
                  className="mobile-sheet-close"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Close booking menu"
                >
                  <X size={18} />
                </button>
              </div>
              <p>Choose what you'd like to book for your furry friend</p>
            </div>

            <div className="mobile-sheet-options">
              {/* Option 1: Pet Grooming */}
              <button
                type="button"
                className="mobile-sheet-card"
                onClick={() => handleSelectBooking('/book')}
              >
                <div className="sheet-card-icon grooming">
                  <Scissors size={22} />
                </div>
                <div className="sheet-card-info">
                  <strong>Pet Grooming</strong>
                  <span>Bath, hair cut, styling & spa wellness</span>
                </div>
                <ChevronRight size={18} className="sheet-arrow" />
              </button>

              {/* Option 2: Pet Boarding */}
              <button
                type="button"
                className="mobile-sheet-card"
                onClick={() => handleSelectBooking('/boarding')}
              >
                <div className="sheet-card-icon boarding">
                  <Hotel size={22} />
                </div>
                <div className="sheet-card-info">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong>Pet Boarding</strong>
                    <span className="sheet-badge-new">NEW</span>
                  </div>
                  <span>Safe, cozy overnight stay & daycare</span>
                </div>
                <ChevronRight size={18} className="sheet-arrow" />
              </button>

              {/* Option 3: Pet Walking */}
              <button
                type="button"
                className="mobile-sheet-card"
                onClick={() => handleSelectBooking('/book-walking')}
              >
                <div className="sheet-card-icon walking">
                  <Footprints size={22} />
                </div>
                <div className="sheet-card-info">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong>Pet Walking</strong>
                    <span className="sheet-badge-new">NEW</span>
                  </div>
                  <span>Daily walks, exercise & route updates</span>
                </div>
                <ChevronRight size={18} className="sheet-arrow" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}


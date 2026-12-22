// src/components/Navbar.jsx
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import SetPasswordModal from './SetPasswordModal'
import {
  Building2,
  Calendar,
  ChevronDown,
  Download,
  Footprints,
  Home,
  Image,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PawPrint,
  Phone,
  Scissors,
  Share2,
  Check,
  User,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import ThemeSwitcher from './ThemeSwitcher'
import NotificationBell from './NotificationBell'
import BrandLogo from './BrandLogo'
import FestiveBanner from './FestiveBanner'
import PWAInstallModal from './PWAInstallModal'
import ConfirmModal from './ConfirmModal'
import { usePWAInstall } from '../hooks/usePWAInstall'
import { db } from '../firebase'
import { fetchBookingSettings, getWorkingStatus, getCachedBookingSettings } from '../utils/bookingSettings'

export default function Navbar() {
  const { user, logout, isAdmin } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [dropOpen, setDropOpen] = useState(false)
  const [showPwModal, setShowPwModal] = useState(false)
  const [showLogoutModal, setShowLogoutModal] = useState(false)
  const [hoursOpen, setHoursOpen] = useState(false)
  const [workingStatus, setWorkingStatus] = useState(() => {
    const cached = getCachedBookingSettings()
    return cached ? getWorkingStatus(cached) : null
  })
  const {
    canShowInstall,
    showIOSModal,
    setShowIOSModal,
    promptInstall,
  } = usePWAInstall()
  const [copiedLink, setCopiedLink] = useState(false)

  const handleShareApp = async () => {
    const shareUrl = window.location.origin
    const shareData = {
      title: 'Paw Paw Pet Grooming Centre',
      text: '🐾 Check out Paw Paw Pet Grooming Centre — premier pet grooming, boarding & dog walking in Pune!',
      url: shareUrl,
    }

    if (navigator.share) {
      try {
        await navigator.share(shareData)
      } catch {
        // User dismissed share dialog
      }
    } else {
      try {
        await navigator.clipboard.writeText(shareUrl)
        setCopiedLink(true)
        setTimeout(() => setCopiedLink(false), 2200)
      } catch {
        window.prompt('Copy website link:', shareUrl)
      }
    }
  }

  const headerBarRef = useRef(null)
  const fullNavbarHeightRef = useRef(100)
  const [isScrolled, setIsScrolled] = useState(() => {
    if (typeof window !== 'undefined') {
      return (window.scrollY || window.pageYOffset || 0) > 5
    }
    return false
  })
  const isScrolledRef = useRef(isScrolled)

  useEffect(() => {
    isScrolledRef.current = isScrolled
    if (isScrolled) {
      setHoursOpen(false)
    }
  }, [isScrolled])

  useEffect(() => {
    let ticking = false

    const handleScroll = () => {
      if (menuOpen) return
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0
          if (scrollY > 5 && !isScrolledRef.current) {
            isScrolledRef.current = true
            setIsScrolled(true)
          } else if (scrollY <= 2 && isScrolledRef.current) {
            isScrolledRef.current = false
            setIsScrolled(false)
          }
          ticking = false
        })
        ticking = true
      }
    }

    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [menuOpen])

  useEffect(() => {
    const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0
    const scrolled = scrollY > 5
    isScrolledRef.current = scrolled
    setIsScrolled(scrolled)
  }, [location.pathname])

  const isHomePage = location.pathname === '/'
  const hasGoogleOnly = user?.providerData?.length === 1 && user.providerData[0]?.providerId === 'google.com'

  const isActive = (path) => (
    path.includes('#')
      ? `${location.pathname}${location.hash}` === path
      : location.pathname === path
  )

  const handleLogoutClick = () => {
    setDropOpen(false)
    setMenuOpen(false)
    setShowLogoutModal(true)
  }

  const handleConfirmLogout = async () => {
    setShowLogoutModal(false)
    await logout()
    navigate('/')
  }

  useEffect(() => {
    let active = true
    let latestSettings = null

    async function fetchStatus() {
      try {
        const settings = await fetchBookingSettings(db)
        latestSettings = settings
        if (active) setWorkingStatus(getWorkingStatus(settings))
      } catch (err) {
        console.warn('Using default store status:', err)
      }
    }

    fetchStatus()
    // Recompute open/closed indicator every 60s in memory without re-reading Firestore
    const timer = setInterval(() => {
      if (active && latestSettings) {
        setWorkingStatus(getWorkingStatus(latestSettings))
      }
    }, 60000)

    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const el = headerBarRef.current
    if (!el) return

    const updateHeight = () => {
      if (!isHomePage || !isScrolledRef.current) {
        const height = el.getBoundingClientRect().height
        if (height > 0) {
          fullNavbarHeightRef.current = Math.round(height)
          document.documentElement.style.setProperty('--navbar-height', `${fullNavbarHeightRef.current}px`)
        }
      }
    }

    updateHeight()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateHeight) : null
    if (ro) ro.observe(el)
    window.addEventListener('resize', updateHeight)

    return () => {
      if (ro) ro.disconnect()
      window.removeEventListener('resize', updateHeight)
    }
  }, [workingStatus, hoursOpen, isHomePage])
  useEffect(() => {
    if (!location.hash) return
    const target = document.querySelector(location.hash)
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [location.hash, location.pathname])

  const navLinks = [
    { path: '/', label: 'Home', icon: <Home size={14} /> },
    { path: '/services', label: 'Services', icon: <Scissors size={14} /> },
    { path: '/pet-boarding', label: 'Pet Boarding', icon: <Building2 size={14} /> },
    { path: '/pet-walking', label: 'Pet Walking', icon: <Footprints size={14} /> },
    { path: '/gallery', label: 'Gallery', icon: <Image size={14} /> },
    { path: '/reviews', label: 'Reviews', icon: <MessageSquare size={14} /> },
    { path: '/team', label: 'Our Team', icon: <Users size={14} /> },
    { path: '/#contact', label: 'Contact Us', icon: <Phone size={14} /> },
  ]

  const userLinks = [
    { path: '/book', label: 'Book Grooming', icon: <Calendar size={14} /> },
    { path: '/my-bookings', label: 'My Bookings', icon: <Calendar size={14} /> },
    { path: '/my-pets', label: 'My Pets', icon: <PawPrint size={14} /> },
    { path: '/profile', label: 'Profile', icon: <User size={14} /> },
  ]

  const linkStyle = (active) => ({
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '7px 10px',
    borderRadius: '9px',
    fontSize: '12px',
    fontWeight: active ? 600 : 400,
    color: active ? 'var(--accent)' : 'var(--muted)',
    background: active ? 'var(--accent-bg)' : 'transparent',
    border: `1px solid ${active ? 'var(--accent-border)' : 'transparent'}`,
    textDecoration: 'none',
    transition: 'all 0.2s ease',
    whiteSpace: 'nowrap',
  })

  const mobileLinkStyle = (active) => ({
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '11px 12px',
    borderRadius: '10px',
    fontSize: '14px',
    color: active ? 'var(--accent)' : 'var(--text)',
    background: active ? 'var(--accent-bg)' : 'transparent',
    textDecoration: 'none',
    marginBottom: '4px',
    fontWeight: active ? 600 : 400,
  })

  const statusSubtitle = workingStatus ? (
    <span
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setHoursOpen(prev => !prev)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          setHoursOpen(prev => !prev)
        }
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '3px',
        padding: '1.5px 6px',
        borderRadius: '999px',
        background: workingStatus.open ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
        border: `1px solid ${workingStatus.open ? 'rgba(34,197,94,0.22)' : 'rgba(239,68,68,0.22)'}`,
        cursor: 'pointer',
        userSelect: 'none',
        whiteSpace: 'nowrap',
        lineHeight: 1,
        color: workingStatus.open ? '#22c55e' : '#ef4444',
        fontSize: '9.5px',
        fontWeight: 700,
        verticalAlign: 'middle',
      }}
      title="Click to view store hours"
    >
      <span
        style={{
          width: '5px',
          height: '5px',
          borderRadius: '50%',
          backgroundColor: workingStatus.open ? '#22c55e' : '#ef4444',
          boxShadow: workingStatus.open
            ? '0 0 0 2px rgba(34,197,94,0.18)'
            : '0 0 0 2px rgba(239,68,68,0.18)',
          flexShrink: 0,
        }}
      />
      <span>{workingStatus.open ? 'Open' : 'Closed'}</span>
      <ChevronDown
        size={9}
        style={{
          color: workingStatus.open ? '#22c55e' : '#ef4444',
          transform: hoursOpen ? 'rotate(180deg)' : 'none',
          transition: 'transform 0.2s ease',
          marginLeft: '-1px',
        }}
      />
    </span>
  ) : null

  return (
    <>
      <nav className="navbar" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50 }}>
        <div ref={headerBarRef} style={{ position: 'relative' }}>
          {isHomePage && (
            <div
              className={`navbar-offers-banner-wrapper${isScrolled ? ' banner-hidden' : ''}`}
              aria-hidden={isScrolled}
            >
              <FestiveBanner />
            </div>
          )}
          <div className="nav-header-inner" style={{ width: '100%', maxWidth: '100%', margin: '0 auto', padding: '0 14px' }}>
            <div className="nav-header-row" style={{ display: 'flex', alignItems: 'center', height: '64px', gap: '8px' }}>
              <Link to="/" className="nav-brand-link" style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none', marginRight: '8px', flexShrink: 0 }}>
                <BrandLogo size="nav" status={statusSubtitle} />
              </Link>

              <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flex: 1, minWidth: 0 }} className="desktop-nav nav-links-scroll-container">
                {navLinks.map((link) => (
                  <Link key={link.path} to={link.path} className="nav-link-animated" style={linkStyle(isActive(link.path))}>
                    {link.icon} {link.label}
                  </Link>
                ))}
                {isAdmin && (
                  <Link to="/admin" className="nav-link-animated" style={linkStyle(location.pathname.startsWith('/admin'))}>
                    <LayoutDashboard size={14} /> Dashboard
                  </Link>
                )}
                {userLinks.map((link) => user && (
                  <Link key={link.path} to={link.path} className="nav-link-animated" style={linkStyle(isActive(link.path))}>
                    {link.icon} {link.label}
                  </Link>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }} className="desktop-nav">
                {canShowInstall && (
                  <button
                    type="button"
                    onClick={promptInstall}
                    className="nav-install-btn desktop"
                    aria-label="Install App"
                    title="Install Paw Paw App"
                  >
                    <Download size={14} className="nav-install-icon" />
                    <span>Install App</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleShareApp}
                  className="nav-share-btn desktop"
                  aria-label={copiedLink ? "Link Copied!" : "Share Paw Paw"}
                  title={copiedLink ? "Link Copied!" : "Share Paw Paw with friends"}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '5px',
                    background: copiedLink ? '#22c55e' : 'var(--accent-bg)',
                    border: `1px solid ${copiedLink ? '#22c55e' : 'var(--accent-border)'}`,
                    color: copiedLink ? '#ffffff' : 'var(--accent)',
                    borderRadius: '999px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {copiedLink ? <Check size={14} /> : <Share2 size={14} />}
                  <span>{copiedLink ? 'Copied!' : 'Share'}</span>
                </button>
                <ThemeSwitcher />
                {user && <NotificationBell />}

                {user ? (
                  <div style={{ position: 'relative' }}>
                    <button
                      onClick={() => setDropOpen(!dropOpen)}
                      style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--accent-bg)', border: '1px solid var(--accent-border)', borderRadius: '999px', padding: '5px 12px 5px 5px', cursor: 'pointer', transition: 'all 0.2s' }}
                    >
                      {user.photoURL ? (
                        <img src={user.photoURL} alt="" style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }} />
                      ) : (
                        <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'var(--gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 700, color: '#000' }}>
                          {(user.displayName || user.email || 'U')[0].toUpperCase()}
                        </div>
                      )}
                      <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text)', maxWidth: '86px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {user.displayName || user.email?.split('@')[0]}
                      </span>
                      <ChevronDown size={13} style={{ color: 'var(--muted)' }} />
                    </button>

                    {dropOpen && (
                      <>
                        <div onClick={() => setDropOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
                        <div style={{ position: 'absolute', right: 0, top: 'calc(100% + 8px)', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '6px', minWidth: '200px', boxShadow: '0 16px 48px rgba(0,0,0,0.3)', zIndex: 50 }}>
                          {hasGoogleOnly && (
                            <button
                              onClick={() => { setShowPwModal(true); setDropOpen(false) }}
                              style={{ width: '100%', textAlign: 'left', padding: '9px 12px', borderRadius: '9px', fontSize: '12px', color: 'var(--accent)', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', transition: 'background 0.15s' }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--accent-bg)' }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                            >
                              <KeyRound size={14} /> Set Backup Password
                            </button>
                          )}
                          <button
                            onClick={handleLogoutClick}
                            style={{ width: '100%', textAlign: 'left', padding: '9px 12px', borderRadius: '9px', fontSize: '12px', color: '#ef4444', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', transition: 'background 0.15s' }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.08)' }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                          >
                            <LogOut size={14} /> Logout
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <Link to="/login" className="btn btn-secondary" style={{ padding: '8px 18px', fontSize: '13px' }}>Login</Link>
                    <Link to="/book" className="btn btn-primary" style={{ padding: '8px 18px', fontSize: '13px' }}>Book Now</Link>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: 'auto', flexShrink: 0 }} className="mobile-nav">
                {canShowInstall && (
                  <button
                    type="button"
                    onClick={promptInstall}
                    className="nav-install-btn mobile"
                    aria-label="Install App"
                    title="Install Paw Paw App"
                  >
                    <Download size={15} />
                    <span className="nav-install-mobile-text">Install</span>
                  </button>
                )}
                {user && <NotificationBell />}
                {isAdmin && (
                  <Link
                    to="/admin"
                    aria-label="Dashboard"
                    title="Dashboard"
                    className="nav-admin-btn"
                    style={{ background: location.pathname.startsWith('/admin') ? 'var(--accent)' : 'var(--accent-bg)', border: '1px solid var(--accent-border)', borderRadius: '10px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: location.pathname.startsWith('/admin') ? '#000' : 'var(--accent)', textDecoration: 'none' }}
                  >
                    <LayoutDashboard size={17} />
                  </Link>
                )}
                <button
                  onClick={() => setMenuOpen(!menuOpen)}
                  className="nav-menu-btn"
                  style={{ background: 'var(--accent-bg)', border: '1px solid var(--accent-border)', borderRadius: '10px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--accent)' }}
                >
                  {menuOpen ? <X size={19} /> : <Menu size={19} />}
                </button>
              </div>
            </div>
          </div>

          {hoursOpen && workingStatus && (
            <>
              <div
                onClick={() => setHoursOpen(false)}
                style={{ position: 'fixed', inset: 0, zIndex: 60 }}
              />
              <div
                className="store-status-popover"
                style={{
                  position: 'absolute',
                  left: '14px',
                  top: 'calc(100% + 6px)',
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: '16px',
                  padding: '14px 16px',
                  minWidth: '240px',
                  maxWidth: 'calc(100vw - 28px)',
                  boxShadow: '0 16px 40px rgba(0,0,0,0.35)',
                  zIndex: 70,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                    Store Working Hours
                  </div>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: workingStatus.open ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)',
                      color: workingStatus.open ? '#22c55e' : '#ef4444',
                    }}
                  >
                    {workingStatus.open ? 'Open Now' : 'Closed'}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {workingStatus.windows.length ? (
                    workingStatus.windows.map(window => (
                      <div
                        key={window}
                        style={{
                          fontSize: '12.5px',
                          color: 'var(--text)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          background: 'var(--surface)',
                          padding: '7px 10px',
                          borderRadius: '9px',
                          border: '1px solid var(--border)',
                        }}
                      >
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: workingStatus.open ? '#22c55e' : '#ef4444' }} />
                        {window}
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: '12.5px', color: 'var(--text)' }}>{workingStatus.detail}</div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </nav>

      {/* Mobile Sidebar Backdrop + Slide-over Drawer (kept outside <nav> so backdrop-filter does not trap position:fixed) */}
      <div
        className={`mobile-drawer-backdrop ${menuOpen ? 'open' : ''}`}
        onClick={() => setMenuOpen(false)}
        aria-hidden={!menuOpen}
      />

      <aside
        className={`mobile-drawer-panel ${menuOpen ? 'open' : ''}`}
        aria-hidden={!menuOpen}
        aria-label="Mobile Navigation"
      >
        <div className="mobile-drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <span className="mobile-drawer-title">Menu</span>
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            className="mobile-drawer-close-btn"
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mobile-drawer-body">
          {/* 1. Home */}
          <Link to="/" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/'))}>
            <Home size={15} /> <span>Home</span>
          </Link>

          {/* 2. Services */}
          <Link to="/services" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/services'))}>
            <Scissors size={15} /> <span>Services</span>
          </Link>

          {/* 3. Pet Boarding */}
          <Link to="/pet-boarding" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/pet-boarding'))}>
            <Building2 size={15} /> <span>Pet Boarding</span>
          </Link>

          {/* 4. Pet Walking */}
          <Link to="/pet-walking" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/pet-walking'))}>
            <Footprints size={15} /> <span>Pet Walking</span>
          </Link>

          {/* 4. Book Grooming */}
          {user && (
            <Link to="/book" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/book'))}>
              <Calendar size={15} /> <span>Book Grooming</span>
            </Link>
          )}

          {/* 5. My Bookings */}
          {user && (
            <Link to="/my-bookings" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/my-bookings'))}>
              <Calendar size={15} /> <span>My Bookings</span>
            </Link>
          )}

          {/* 6. My Pets */}
          {user && (
            <Link to="/my-pets" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/my-pets'))}>
              <PawPrint size={15} /> <span>My Pets</span>
            </Link>
          )}

          {/* 7. Gallery */}
          <Link to="/gallery" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/gallery'))}>
            <Image size={15} /> <span>Gallery</span>
          </Link>

          {/* 8. Reviews */}
          <Link to="/reviews" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/reviews'))}>
            <MessageSquare size={15} /> <span>Reviews</span>
          </Link>

          {/* 9. Our Team */}
          <Link to="/team" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/team'))}>
            <Users size={15} /> <span>Our Team</span>
          </Link>

          {/* 10. Contact Us */}
          <Link to="/#contact" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/#contact'))}>
            <Phone size={15} /> <span>Contact Us</span>
          </Link>

          {/* 10. Profile */}
          {user && (
            <Link to="/profile" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(isActive('/profile'))}>
              <User size={15} /> <span>Profile</span>
            </Link>
          )}

          {/* 11. Dashboard (if admin, below Profile) */}
          {isAdmin && (
            <Link to="/admin" onClick={() => setMenuOpen(false)} className="mobile-drawer-link" style={mobileLinkStyle(location.pathname.startsWith('/admin'))}>
              <LayoutDashboard size={15} /> <span>Dashboard</span>
            </Link>
          )}

          <div style={{ height: '1px', background: 'var(--border)', margin: '12px 0 10px' }} />

          {/* Install Paw Paw App Card */}
          {canShowInstall && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false)
                promptInstall()
              }}
              className="mobile-drawer-install-card"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div className="mobile-drawer-install-icon">
                  <Download size={16} />
                </div>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)' }}>Install Paw Paw App</div>
                  <div style={{ fontSize: '11px', color: 'var(--muted)' }}>Fast booking & instant alerts</div>
                </div>
              </div>
              <span className="mobile-drawer-install-badge">Install</span>
            </button>
          )}

          {/* Share Website Button in Mobile Menu */}
          <button
            type="button"
            onClick={handleShareApp}
            className="mobile-drawer-share-row"
            title="Share website with friends"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div className="mobile-drawer-share-icon">
                {copiedLink ? <Check size={16} /> : <Share2 size={16} />}
              </div>
              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text)' }}>
                {copiedLink ? 'Link Copied!' : 'Share Paw Paw'}
              </span>
            </div>
            <span className={`mobile-drawer-share-badge ${copiedLink ? 'copied' : ''}`}>
              {copiedLink ? 'Copied ✓' : 'Share'}
            </span>
          </button>

          {/* Theme Switcher in Mobile Menu */}
          <div className="mobile-drawer-theme-row">
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text)' }}>Theme</span>
            <ThemeSwitcher />
          </div>

          {/* At the end: User info section or Guest buttons */}
          {user ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', marginBottom: '6px', background: 'var(--accent-bg)', borderRadius: '12px', border: '1px solid var(--accent-border)' }}>
                {user.photoURL ? (
                  <img src={user.photoURL} alt="" style={{ width: '34px', height: '34px', borderRadius: '50%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: 'var(--gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 700, color: '#000' }}>
                    {(user.displayName || user.email || 'U')[0].toUpperCase()}
                  </div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user.displayName || user.email?.split('@')[0]}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user.email}
                  </div>
                </div>
              </div>

              {hasGoogleOnly && (
                <button
                  onClick={() => { setShowPwModal(true); setMenuOpen(false) }}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: '10px', fontSize: '13px', color: 'var(--accent)', background: 'transparent', border: 'none', cursor: 'pointer', marginBottom: '2px' }}
                >
                  <KeyRound size={15} /> Set Backup Password
                </button>
              )}

              <button
                onClick={handleLogoutClick}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 12px', borderRadius: '10px', background: 'none', border: 'none', color: '#ef4444', fontSize: '13px', cursor: 'pointer' }}
              >
                <LogOut size={15} /> Logout
              </button>
            </>
          ) : (
            <div style={{ display: 'flex', gap: '10px', paddingTop: '4px' }}>
              <Link to="/login" onClick={() => setMenuOpen(false)} className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center' }}>Login</Link>
              <Link to="/book" onClick={() => setMenuOpen(false)} className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }}>Book Now</Link>
            </div>
          )}
        </div>
      </aside>

      <style>{`
        .store-status-strip { position: relative; width: 100%; background: var(--card); border-top: 1px solid var(--border); box-shadow: 0 4px 14px rgba(0,0,0,0.06); }
        .store-status-main { min-height: 34px; width: 100%; max-width: 1200px; margin: 0 auto; padding: 6px 20px; border: 0; background: transparent; color: var(--text); display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; font-size: 12px; }
        .store-status-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
        .store-status-strip.open .store-status-dot { background: #22c55e; box-shadow: 0 0 0 4px rgba(34,197,94,0.12); }
        .store-status-strip.closed .store-status-dot { background: #ef4444; box-shadow: 0 0 0 4px rgba(239,68,68,0.12); }
        .store-status-main strong { color: var(--text); white-space: nowrap; }
        .store-status-main span:not(.store-status-dot) { color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .store-status-arrow { color: var(--muted); transition: transform .2s ease; flex-shrink: 0; }
        .store-status-strip.expanded .store-status-arrow { transform: rotate(180deg); }
        .store-status-details { max-width: 1200px; margin: 0 auto; padding: 0 20px 10px; display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
        .store-status-details span { border: 1px solid var(--border); background: var(--surface); color: var(--muted); border-radius: 999px; padding: 5px 9px; font-size: 11px; }
        .nav-links-scroll-container {
          overflow-x: auto !important;
          overflow-y: hidden;
          scrollbar-width: none; /* Firefox */
          -ms-overflow-style: none; /* IE and Edge */
          padding: 4px 0;
          white-space: nowrap;
          -webkit-overflow-scrolling: touch;
        }
        .nav-links-scroll-container::-webkit-scrollbar {
          display: none; /* Chrome, Safari, Opera */
        }
        @media (max-width: 1200px) {
          .nav-links-scroll-container {
            mask-image: linear-gradient(to right, black 85%, transparent 100%);
            -webkit-mask-image: linear-gradient(to right, black 85%, transparent 100%);
          }
        }
        .desktop-nav { display: flex !important; }
        .mobile-nav  { display: none  !important; }
        .nav-link-animated:hover,
        .nav-link-animated:focus-visible,
        .nav-link-animated:active {
          color: var(--accent) !important;
          background: var(--accent-bg) !important;
          border-color: var(--accent-border) !important;
          transform: translateY(-2px);
          box-shadow: 0 10px 24px rgba(0,0,0,0.12);
        }
        .nav-link-animated svg {
          transition: transform 0.2s ease;
        }
        .nav-link-animated:hover svg,
        .nav-link-animated:focus-visible svg,
        .nav-link-animated:active svg {
          transform: translateY(-1px) scale(1.12);
        }
        .nav-install-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          background: linear-gradient(135deg, rgba(192, 136, 32, 0.12), rgba(192, 136, 32, 0.05));
          border: 1px solid var(--accent-border, rgba(192, 136, 32, 0.25));
          color: var(--accent, #c08820);
          border-radius: 999px;
          padding: 6px 14px;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
          white-space: nowrap;
          text-decoration: none;
        }
        .nav-install-btn:hover {
          background: var(--accent, #c08820);
          border-color: var(--accent, #c08820);
          color: #000;
          box-shadow: 0 4px 14px rgba(192, 136, 32, 0.28);
          transform: translateY(-1px);
        }
        .nav-install-btn.mobile {
          height: 38px;
          padding: 0 12px;
          border-radius: 10px;
          font-size: 12px;
          gap: 5px;
        }
        .mobile-drawer-install-card {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 12px;
          margin: 6px 0 10px;
          background: linear-gradient(135deg, rgba(192, 136, 32, 0.12), rgba(192, 136, 32, 0.04));
          border: 1px solid var(--accent-border, rgba(192, 136, 32, 0.25));
          border-radius: 12px;
          cursor: pointer;
          transition: all 0.15s ease;
          color: var(--text);
        }
        .mobile-drawer-install-card:hover {
          border-color: var(--accent);
          transform: translateY(-1px);
        }
        .mobile-drawer-install-icon {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: var(--card);
          border: 1px solid var(--accent-border, rgba(192, 136, 32, 0.2));
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--accent);
          flex-shrink: 0;
        }
        .mobile-drawer-install-badge {
          font-size: 11px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 999px;
          background: var(--accent, #c08820);
          color: #000;
          flex-shrink: 0;
        }
        .mobile-drawer-share-row {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 12px;
          margin-bottom: 8px;
          background: var(--accent-bg, rgba(192, 136, 32, 0.04));
          border: 1px solid var(--border);
          border-radius: 12px;
          cursor: pointer;
          transition: all 0.15s ease;
          color: var(--text);
          text-align: left;
        }
        .mobile-drawer-share-row:hover {
          border-color: var(--accent);
          background: var(--accent-bg);
          transform: translateY(-1px);
        }
        .mobile-drawer-share-icon {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          background: var(--card);
          border: 1px solid var(--accent-border, rgba(192, 136, 32, 0.2));
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--accent);
          flex-shrink: 0;
        }
        .mobile-drawer-share-badge {
          font-size: 11px;
          font-weight: 700;
          padding: 3px 10px;
          border-radius: 999px;
          background: var(--card);
          border: 1px solid var(--accent-border, rgba(192, 136, 32, 0.3));
          color: var(--accent);
          flex-shrink: 0;
          transition: all 0.2s ease;
        }
        .mobile-drawer-share-badge.copied {
          background: #22c55e;
          border-color: #22c55e;
          color: #fff;
        }
        .mobile-drawer-theme-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 12px;
          margin-bottom: 10px;
          background: var(--accent-bg, rgba(192, 136, 32, 0.04));
          border: 1px solid var(--border);
          border-radius: 12px;
        }
        .nav-menu-btn {
          transition: transform 0.18s ease, background 0.18s ease, border-color 0.18s ease;
        }
        .nav-menu-btn:active {
          transform: scale(0.92);
        }
        .mobile-drawer-backdrop {
          position: fixed;
          inset: 0;
          z-index: 140;
          background: rgba(18, 12, 8, 0.45);
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
          opacity: 0;
          visibility: hidden;
          pointer-events: none;
          transition: opacity 0.38s ease, visibility 0s linear 0.38s;
        }
        .mobile-drawer-backdrop.open {
          opacity: 1;
          visibility: visible;
          pointer-events: auto;
          transition: opacity 0.38s ease, visibility 0s linear 0s;
        }
        .mobile-drawer-panel {
          position: fixed;
          top: 0;
          right: 0;
          bottom: 0;
          z-index: 141;
          width: min(295px, 80vw);
          max-width: 100vw;
          background: var(--surface);
          border-left: 1px solid var(--border);
          border-top-left-radius: 18px;
          border-bottom-left-radius: 18px;
          box-shadow: -14px 0 42px rgba(0, 0, 0, 0.24);
          display: flex;
          flex-direction: column;
          transform: translateX(100%);
          visibility: hidden;
          pointer-events: none;
          transition: transform 0.36s cubic-bezier(0.4, 0, 0.2, 1), visibility 0s linear 0.36s;
          will-change: transform;
          overflow: hidden;
        }
        .mobile-drawer-panel.open {
          transform: translateX(0);
          visibility: visible;
          pointer-events: auto;
          transition: transform 0.44s cubic-bezier(0.16, 1, 0.3, 1), visibility 0s linear 0s;
        }
        .mobile-drawer-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px 16px;
          border-bottom: 1px solid var(--border);
          background: var(--card, var(--surface));
          flex-shrink: 0;
        }
        .mobile-drawer-title {
          font-family: 'Playfair Display', Georgia, serif;
          font-size: 17px;
          font-weight: 700;
          color: var(--text);
          letter-spacing: 0.2px;
        }
        .mobile-drawer-close-btn {
          width: 34px;
          height: 34px;
          border-radius: 10px;
          border: 1px solid var(--accent-border);
          background: var(--accent-bg);
          color: var(--accent);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: transform 0.2s ease, background 0.2s ease;
          -webkit-tap-highlight-color: transparent;
        }
        @media (hover: hover) {
          .mobile-drawer-close-btn:hover {
            transform: rotate(90deg);
            background: var(--accent);
            color: #000;
          }
        }
        .mobile-drawer-close-btn:active {
          transform: scale(0.92);
        }
        .mobile-drawer-body {
          flex: 1;
          overflow-y: auto;
          padding: 12px 14px calc(24px + env(safe-area-inset-bottom, 0px));
          overscroll-behavior: contain;
        }
        .mobile-drawer-link {
          transition: transform 0.16s ease, background 0.18s ease, color 0.18s ease;
          -webkit-tap-highlight-color: transparent;
        }
        .mobile-drawer-link:active {
          transform: scale(0.97);
        }
        .mobile-drawer-link span {
          display: inline-block;
        }
        @keyframes mobileDrawerHeaderIn {
          from {
            opacity: 0;
            transform: translateX(-18px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        @keyframes mobileDrawerOptionIn {
          0% {
            opacity: 0;
            transform: translateX(-34px) scale(0.96);
          }
          70% {
            opacity: 1;
            transform: translateX(3px) scale(1);
          }
          100% {
            opacity: 1;
            transform: translateX(0) scale(1);
          }
        }
        @keyframes mobileDrawerTextSlide {
          0% {
            opacity: 0;
            transform: translateX(-16px);
          }
          100% {
            opacity: 1;
            transform: translateX(0);
          }
        }
        .mobile-drawer-panel.open .mobile-drawer-header > * {
          animation: mobileDrawerHeaderIn 0.42s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both;
        }
        .mobile-drawer-panel.open .mobile-drawer-body > * {
          animation: mobileDrawerOptionIn 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;
          will-change: transform, opacity;
        }
        .mobile-drawer-panel.open .mobile-drawer-link span {
          animation: mobileDrawerTextSlide 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(1),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(1) span  { animation-delay: 0.12s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(2),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(2) span  { animation-delay: 0.17s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(3),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(3) span  { animation-delay: 0.22s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(4),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(4) span  { animation-delay: 0.27s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(5),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(5) span  { animation-delay: 0.32s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(6),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(6) span  { animation-delay: 0.37s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(7),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(7) span  { animation-delay: 0.42s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(8),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(8) span  { animation-delay: 0.47s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(9),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(9) span  { animation-delay: 0.52s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(10),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(10) span { animation-delay: 0.57s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(11),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(11) span { animation-delay: 0.62s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(12),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(12) span { animation-delay: 0.67s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(13),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(13) span { animation-delay: 0.72s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(14),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(14) span { animation-delay: 0.77s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(15),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(15) span { animation-delay: 0.82s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(16),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(16) span { animation-delay: 0.87s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(17),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(17) span { animation-delay: 0.92s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(18),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(18) span { animation-delay: 0.97s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(19),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(19) span { animation-delay: 1.02s; }
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(20),
        .mobile-drawer-panel.open .mobile-drawer-body > *:nth-child(20) span { animation-delay: 1.07s; }
        @media (min-width: 769px) {
          .mobile-drawer-backdrop,
          .mobile-drawer-panel {
            display: none !important;
          }
        }
        @media (max-width: 600px) {
          .nav-header-inner {
            padding: 0 8px !important;
          }
          .nav-header-row {
            gap: 4px !important;
          }
          .nav-brand-link {
            margin-right: 4px !important;
            gap: 6px !important;
          }
          .nav-brand-logo-container {
            width: 40px !important;
            height: 40px !important;
            border-radius: 11px !important;
          }
          .mobile-nav {
            gap: 4px !important;
          }
          .nav-install-btn.mobile,
          .nav-admin-btn,
          .nav-menu-btn,
          .nav-bell-btn {
            width: 32px !important;
            height: 32px !important;
            min-width: 32px !important;
            border-radius: 9px !important;
            padding: 0 !important;
            justify-content: center !important;
          }
          .nav-install-btn.mobile svg,
          .nav-admin-btn svg,
          .nav-menu-btn svg,
          .nav-bell-btn svg {
            width: 15px !important;
            height: 15px !important;
          }
          .nav-install-mobile-text {
            display: none !important;
          }
        }
        @media (max-width: 520px) {
          .store-status-main { justify-content: flex-start; padding: 6px 14px; }
          .store-status-main span:not(.store-status-dot) { max-width: 52vw; }
          .store-status-details { justify-content: flex-start; padding: 0 14px 10px; }
        }
        @media (max-width: 768px) {
          .desktop-nav { display: none  !important; }
          .mobile-nav  { display: flex  !important; }
        }
      `}</style>

      {showPwModal && <SetPasswordModal onClose={() => setShowPwModal(false)} />}
      <PWAInstallModal
        isOpen={showIOSModal}
        onClose={() => setShowIOSModal(false)}
      />
      <ConfirmModal
        open={showLogoutModal}
        title="Log Out?"
        message="Are you sure you want to log out of your account?"
        confirmText="Log Out"
        cancelText="Cancel"
        danger={true}
        onConfirm={handleConfirmLogout}
        onCancel={() => setShowLogoutModal(false)}
      />
    </>
  )
}







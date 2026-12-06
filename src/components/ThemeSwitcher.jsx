// src/components/ThemeSwitcher.jsx
import { useTheme } from '../context/ThemeContext'
import { Moon, Sun } from 'lucide-react'

export default function ThemeSwitcher() {
  const { themeId, setThemeId } = useTheme()
  const isDark = themeId === 'dark'

  const toggleTheme = () => {
    setThemeId(isDark ? 'light' : 'dark')
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
      title={isDark ? 'Night mode (click for Day mode)' : 'Day mode (click for Night mode)'}
      onClick={toggleTheme}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '64px',
        height: '34px',
        padding: '4px',
        borderRadius: '999px',
        background: 'var(--accent-bg)',
        border: '1px solid var(--accent-border)',
        cursor: 'pointer',
        flexShrink: 0,
        transition: 'background 0.25s ease, border-color 0.25s ease',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      {/* Sliding active thumb */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '3px',
          left: '3px',
          width: '26px',
          height: '26px',
          borderRadius: '50%',
          background: 'var(--gradient)',
          boxShadow: '0 2px 8px rgba(184, 134, 11, 0.35)',
          transform: isDark ? 'translateX(30px)' : 'translateX(0)',
          transition: 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
        }}
      />

      {/* Day / Light icon */}
      <span
        style={{
          position: 'relative',
          zIndex: 1,
          width: '24px',
          height: '24px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: !isDark ? '#fff' : 'var(--muted)',
          transition: 'color 0.22s ease, transform 0.25s ease',
          transform: !isDark ? 'scale(1)' : 'scale(0.88)',
        }}
      >
        <Sun size={14} strokeWidth={2.3} />
      </span>

      {/* Night / Dark icon */}
      <span
        style={{
          position: 'relative',
          zIndex: 1,
          width: '24px',
          height: '24px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: isDark ? '#111111' : 'var(--muted)',
          transition: 'color 0.22s ease, transform 0.25s ease',
          transform: isDark ? 'scale(1)' : 'scale(0.88)',
        }}
      >
        <Moon size={14} strokeWidth={2.3} />
      </span>
    </button>
  )
}

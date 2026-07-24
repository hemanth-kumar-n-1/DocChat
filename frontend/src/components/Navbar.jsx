import { NavLink } from 'react-router-dom'
import { Upload, MessageSquare, BarChart2, Zap, BookOpen, Sun, Moon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getHealth } from '../api/client'
import { soundClick } from '../hooks/useSounds'
import { useTheme } from '../hooks/useTheme'

const links = [
  { to: '/upload',    label: 'Docs',      icon: Upload },
  { to: '/chat',      label: 'Chat',      icon: MessageSquare },
  { to: '/resources', label: 'Learn',     icon: BookOpen },
  { to: '/evaluate',  label: 'Evaluate',  icon: BarChart2 },
]

export default function Navbar() {
  const [health, setHealth] = useState(null)
  const { theme, toggle }   = useTheme()

  useEffect(() => {
    const check = async () => {
      try { setHealth(await getHealth()) }
      catch { setHealth(false) }
    }
    check()
    const t = setInterval(check, 30_000)
    return () => clearInterval(t)
  }, [])

  return (
    <nav className="sticky top-0 z-50 glass-strong border-b border-[var(--border)] px-5 py-3 flex items-center gap-6">

      {/* Brand */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="w-7 h-7 rounded-lg btn-primary flex items-center justify-center shadow-md">
          <Zap size={13} className="text-white" />
        </div>
        <span className="gradient-text font-bold text-lg tracking-tight select-none">DocChat</span>
        <span
          title={health === false ? 'Backend offline' : health ? `${health.llm_backend} · ${health.indexed_chunks} chunks` : 'Connecting…'}
          className={`w-2 h-2 rounded-full cursor-help transition-all ${
            health === false ? 'bg-red-500'
            : health ? 'bg-teal-400 shadow-[0_0_8px_rgba(20,184,166,0.8)]'
            : 'bg-yellow-400 animate-pulse'
          }`}
        />
      </div>

      {/* Nav links */}
      <div className="flex gap-0.5 flex-1">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={() => soundClick()}
            className={({ isActive }) => `
              flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-150
              ${isActive
                ? 'btn-primary shadow-md text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/5'
              }
            `}
          >
            <Icon size={13} />{label}
          </NavLink>
        ))}
      </div>

      {/* Right side */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Chunks pill */}
        {health && health.indexed_chunks > 0 && (
          <div className="hidden md:flex items-center gap-1.5 glass rounded-full px-3 py-1 border border-[var(--border)]">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
            <span className="text-xs text-teal-300 font-medium">{health.indexed_chunks}</span>
            <span className="text-xs text-[var(--text-muted)]">chunks</span>
          </div>
        )}
        {/* Theme toggle */}
        <button
          onClick={() => { soundClick(); toggle() }}
          className="p-2 rounded-xl glass border border-[var(--border)] hover:border-teal-500/30
                     text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>
    </nav>
  )
}

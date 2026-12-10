import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { usePomodoro } from '../data/PomodoroProvider'
import { formatMs } from '../engine'
import { avatarEmoji } from '../data/social'

const NAV = [
  { to: '/', label: '礁', icon: '🪸', end: true },
  { to: '/tasks', label: '任務', icon: '🐠' },
  { to: '/focus', label: '專注', icon: '🫧' },
  { to: '/stats', label: '統計', icon: '📈' },
  { to: '/me', label: '我的', icon: '🐙' },
]

export function Layout({ children }: { children: ReactNode }) {
  const { unread, profile } = useData()
  const { status } = usePomodoro()
  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between bg-[#04152e]/70 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md">
        <Link to="/" className="flex items-center gap-2">
          <span className="text-xl">🪸</span>
          <span className="bg-gradient-to-r from-cyan-200 to-pink-200 bg-clip-text text-lg font-bold tracking-wide text-transparent">
            Reeflight
          </span>
        </Link>
        <div className="flex items-center gap-2">
          {status && status.phase !== 'done' && (
            <Link to="/focus" className="rounded-full bg-cyan-400/15 px-2.5 py-1 text-xs tabular-nums text-cyan-100">
              {status.phase === 'focus' ? '🫧' : '☕'} {formatMs(status.remainingMs)}
            </Link>
          )}
          <Link to="/encouragements" className="relative rounded-full p-2 text-lg" aria-label={`通知${unread ? `，${unread} 則未讀` : ''}`}>
            🔔
            {unread > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-pink-500 px-1 text-[10px] font-bold text-white">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </Link>
          <Link to="/settings" className="text-xl" aria-label="設定">
            {avatarEmoji(profile?.avatar)}
          </Link>
        </div>
      </header>

      <main className="flex-1 px-4 pb-28 pt-2">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-cyan-300/10 bg-[#030f22]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] transition ${
                  isActive ? 'text-cyan-100' : 'text-cyan-100/45'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`text-xl transition ${isActive ? 'scale-110 drop-shadow-[0_0_8px_rgba(94,231,255,0.7)]' : 'grayscale-[40%]'}`}>
                    {n.icon}
                  </span>
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}

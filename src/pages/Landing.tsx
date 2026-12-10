// 介紹頁（未登入）
import { useState } from 'react'
import { useAuth } from '../data/DataProvider'
import { Reef, type ReefCoralView } from '../components/Reef'
import { errorText } from '../components/ui'

// 介紹用的示範礁（不是真的使用者資料）
const DEMO: ReefCoralView[] = [
  { key: 'a', seed: 'demo-a', shape: 'branch', color: 'pink', segments: 26, brightness: 4, bleach: 0, petrified: false, name: '運動', currentStreak: 18, longestStreak: 21 },
  { key: 'b', seed: 'demo-b', shape: 'fan', color: 'violet', segments: 16, brightness: 3, bleach: 0, petrified: false, name: '背單字', currentStreak: 9, longestStreak: 12 },
  { key: 'c', seed: 'demo-c', shape: 'brain', color: 'amber', segments: 20, brightness: 2, bleach: 1, petrified: false, name: '喝水 8 杯', currentStreak: 0, longestStreak: 14 },
  { key: 'd', seed: 'demo-d', shape: 'tube', color: 'teal', segments: 14, brightness: 5, bleach: 0, petrified: false, name: '早睡', currentStreak: 30, longestStreak: 30 },
]

export default function Landing() {
  const { signIn } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const login = async () => {
    setBusy(true)
    setError(null)
    try {
      await signIn()
    } catch (e) {
      const code = (e as { code?: string }).code ?? ''
      if (!code.includes('popup-closed')) setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-5 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <div className="mb-2 flex items-center gap-2 text-sm text-cyan-200/70">
        <span className="text-xl">🪸</span> Reeflight · 礁光
      </div>
      <h1 className="mt-3 text-[1.7rem] font-bold leading-snug sm:text-[2rem] text-cyan-50">
        把每天的努力，
        <br />
        <span className="bg-gradient-to-r from-cyan-200 via-teal-200 to-pink-200 bg-clip-text text-transparent">
          養成一片會發光的珊瑚礁。
        </span>
      </h1>
      <p className="mt-4 text-[15px] leading-relaxed text-cyan-100/70">
        習慣、待辦和番茄鐘放在同一個地方。每次打卡，珊瑚就長一節；每完成一個任務，就多一隻魚；專注越久，海水越亮。
      </p>

      <div className="mt-7">
        <Reef corals={DEMO} fish={7} glow={4} compact />
      </div>

      <ul className="mt-7 grid gap-3 text-sm sm:grid-cols-3">
        {[
          ['🪸', '習慣 → 珊瑚', '連勝越長越亮；漏了幾天會白化，但恢復打卡就亮回來，永遠不會死掉。'],
          ['🐠', '任務 → 魚', '完成一個任務，礁邊就多一隻魚。重要日期會幫你倒數。'],
          ['🫧', '專注 → 光點', '番茄鐘可以綁定習慣或任務，本週專注越多，海裡的光點越多。'],
        ].map(([icon, title, body]) => (
          <li key={title} className="glass rounded-2xl p-4">
            <div className="text-2xl">{icon}</div>
            <div className="mt-1 font-semibold text-cyan-50">{title}</div>
            <div className="mt-1 leading-relaxed text-cyan-100/60">{body}</div>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col items-center gap-3">
        <button className="btn btn-primary w-full max-w-xs py-3 text-base" onClick={login} disabled={busy}>
          {busy ? '登入中…' : '用 Google 帳號開始'}
        </button>
        {error && <p className="text-sm text-pink-300">{error}</p>}
        <p className="text-xs text-cyan-100/40">資料存在雲端，手機和電腦都能用。習慣預設是私人的。</p>
      </div>
    </div>
  )
}

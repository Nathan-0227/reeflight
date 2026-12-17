// 全螢幕 3D 礁（報告投影用）
import { Suspense, lazy, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { reefToView } from '../components/ui'

const Reef3D = lazy(() => import('../components/Reef3D'))

export default function Reef3DPage() {
  const { reef } = useData()
  const corals = useMemo(() => reefToView(reef), [reef])
  return (
    <div className="pt-1">
      <div className="mb-2 flex items-center justify-between">
        <Link to="/" className="text-xs text-cyan-300/80">
          ‹ 回首頁
        </Link>
        <span className="text-xs text-cyan-100/50">
          整片礁連勝 {reef.reefStreak} 天 · {reef.fish} 隻魚 · 本週專注 {reef.weekFocusMinutes} 分
        </span>
      </div>
      <Suspense fallback={<div className="h-[70vh] animate-pulse rounded-3xl bg-cyan-200/5" />}>
        <Reef3D corals={corals} fish={reef.fish} glow={reef.glow} height="calc(100vh - 13rem)" />
      </Suspense>
    </div>
  )
}

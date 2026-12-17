// 礁的外層：3D／2D 切換。3D 載入失敗或瀏覽器不支援時，自動退回 2D。
import { Component, Suspense, lazy, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Reef, type ReefCoralView, type VisitorFish } from './Reef'

// three.js 很大，用到時才下載
const Reef3D = lazy(() => import('./Reef3D'))

type Mode = '3d' | '2d'
const KEY = 'reeflight.reefMode'

function loadMode(): Mode {
  try {
    return localStorage.getItem(KEY) === '2d' ? '2d' : '3d'
  } catch {
    return '3d'
  }
}

class Fallback extends Component<{ fallback: ReactNode; onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e: unknown) {
    console.warn('3D 礁發生錯誤，改用 2D', e)
    this.props.onError()
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

interface Props {
  corals: ReefCoralView[]
  fish: number
  glow: number
  visitors?: VisitorFish[]
  emptyHint?: string
  height?: number | string
  /** 顯示「全螢幕」按鈕 */
  fullscreenLink?: boolean
}

export function ReefView({ corals, fish, glow, visitors, emptyHint, height = 340, fullscreenLink }: Props) {
  const [mode, setMode] = useState<Mode>(loadMode)
  const [broken, setBroken] = useState(false)
  const choose = (m: Mode) => {
    setMode(m)
    try {
      localStorage.setItem(KEY, m)
    } catch {
      /* 忽略 */
    }
  }
  const use3d = mode === '3d' && !broken
  const flat = <Reef corals={corals} fish={fish} glow={glow} visitors={visitors} emptyHint={emptyHint} />

  return (
    <div className="relative">
      {use3d ? (
        <Fallback fallback={flat} onError={() => setBroken(true)}>
          <Suspense fallback={<div className="animate-pulse rounded-3xl bg-cyan-200/5" style={{ height }} />}>
            <Reef3D corals={corals} fish={fish} glow={glow} visitors={visitors} height={height} onError={() => setBroken(true)} />
          </Suspense>
        </Fallback>
      ) : (
        flat
      )}
      {use3d && corals.length === 0 && emptyHint && (
        <div className="pointer-events-none absolute inset-x-0 top-[40%] text-center text-sm text-cyan-100/70">{emptyHint}</div>
      )}
      <div className={`absolute top-3 flex gap-1.5 ${use3d ? 'right-3' : 'right-[5.5rem]'}`}>
        {!broken && (
          <div className="flex overflow-hidden rounded-full border border-cyan-300/25 bg-[#020b1a]/70 text-xs">
            {(['3d', '2d'] as const).map((m) => (
              <button
                key={m}
                className={`px-2.5 py-1.5 ${mode === m ? 'bg-cyan-300/25 text-white' : 'text-cyan-100/60'}`}
                onClick={() => choose(m)}
                aria-pressed={mode === m}
              >
                {m.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        {fullscreenLink && use3d && (
          <Link to="/reef3d" className="rounded-full border border-cyan-300/25 bg-[#020b1a]/70 px-2.5 py-1.5 text-xs text-cyan-100/80" aria-label="全螢幕看礁">
            ⛶ 全螢幕
          </Link>
        )}
      </div>
      {use3d && <p className="mt-1.5 text-center text-[11px] text-cyan-100/35">拖曳旋轉 · 滾輪或雙指縮放 · 點珊瑚看詳細</p>}
    </div>
  )
}

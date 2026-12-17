// 珊瑚礁畫面：SVG + CSS。只依照傳進來的礁狀態畫圖，
// 所以自己的礁、好友的礁、公開連結都共用這個元件。
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { seededRandom } from '../engine'
import { coralFill, coralGeometry, CORAL_SHAPES, type CoralPart } from './coral'

export interface ReefCoralView {
  key: string
  seed: string
  shape: string
  color: string
  segments: number
  brightness: number
  bleach: number
  petrified: boolean
  /** null 代表是看不到名稱的「神秘珊瑚」 */
  name: string | null
  currentStreak: number | null
  longestStreak: number | null
}

export interface VisitorFish {
  id: string
  label: string
  message: string
}

interface Props {
  corals: ReefCoralView[]
  fish: number
  glow: number
  visitors?: VisitorFish[]
  /** 自己的礁會顯示「點一下看詳細」 */
  emptyHint?: string
  compact?: boolean
}

const H = 300
const FLOOR = H - 34
const SLOT = 104
const GLOW_BLUR = [0, 1.4, 2.4, 3.4, 4.6, 6.2]
const MAX_FISH = 24

export function Reef({ corals, fish, glow, visitors = [], emptyHint, compact }: Props) {
  const W = Math.max(380, corals.length * SLOT + 60)
  const [zoom, setZoom] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)
  const [selectedVisitor, setSelectedVisitor] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const hasBg = useBackground()

  // 記住上一次每群珊瑚的節數，用來讓「新長出來的那一節」播放動畫
  const prevSegments = useRef<Map<string, number>>(new Map())
  const [growing, setGrowing] = useState<Map<string, number>>(new Map())
  useEffect(() => {
    const next = new Map<string, number>()
    const grow = new Map<string, number>()
    for (const c of corals) {
      const prev = prevSegments.current.get(c.key)
      if (prev !== undefined && c.segments > prev) grow.set(c.key, prev)
      next.set(c.key, c.segments)
    }
    prevSegments.current = next
    if (grow.size) {
      setGrowing(grow)
      const t = window.setTimeout(() => setGrowing(new Map()), 1600)
      return () => window.clearTimeout(t)
    }
  }, [corals])

  // 魚的數量增加時，新的魚從畫面外游進來
  const prevFish = useRef(fish)
  const [newFishFrom, setNewFishFrom] = useState<number | null>(null)
  useEffect(() => {
    if (fish > prevFish.current) {
      setNewFishFrom(prevFish.current)
      const t = window.setTimeout(() => setNewFishFrom(null), 3000)
      prevFish.current = fish
      return () => window.clearTimeout(t)
    }
    prevFish.current = fish
  }, [fish])

  const layout = useMemo(
    () =>
      corals.map((c, i) => {
        const rnd = seededRandom(c.seed)
        return {
          coral: c,
          x: 40 + SLOT * (i + 0.5) + (rnd() - 0.5) * 26,
          y: FLOOR + 4 + rnd() * 10,
          tilt: (rnd() - 0.5) * 10,
          swayDelay: rnd() * 4,
          geo: coralGeometry(c.shape, c.seed, c.segments),
        }
      }),
    [corals],
  )

  const plankton = useMemo(() => {
    const rnd = seededRandom(`plankton-${W}`)
    return Array.from({ length: glow * 9 }, (_, i) => ({
      i,
      x: rnd() * W,
      y: 20 + rnd() * (FLOOR - 40),
      r: 0.8 + rnd() * 1.8,
      dur: 5 + rnd() * 7,
      delay: rnd() * 6,
    }))
  }, [glow, W])

  const fishes = useMemo(() => {
    const shown = Math.min(fish, MAX_FISH)
    return Array.from({ length: shown }, (_, i) => {
      const rnd = seededRandom(`fish-${i}`)
      return {
        i,
        y: 40 + rnd() * (FLOOR - 120),
        dur: 18 + rnd() * 22,
        delay: -rnd() * 30,
        dir: rnd() > 0.5 ? 1 : -1,
        size: 0.8 + rnd() * 0.5,
        hue: ['#ffe28a', '#9ef0ff', '#ffb3c7', '#c7f9a8'][i % 4],
      }
    })
  }, [fish])

  const sel = corals.find((c) => c.key === selected) ?? null
  const visitor = visitors.find((v) => v.id === selectedVisitor) ?? null

  return (
    <div className="relative">
      <div
        ref={scroller}
        className="reef-scroller overflow-auto rounded-3xl border border-cyan-300/10 bg-[#020b1a]"
      >
        <svg
          // 精簡模式（介紹頁）縮放到剛好填滿寬度
          width={compact ? '100%' : W * zoom}
          height={compact ? undefined : H * zoom}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`珊瑚礁：${corals.length} 群珊瑚、${fish} 隻魚`}
          className="block select-none"
          onClick={() => {
            setSelected(null)
            setSelectedVisitor(null)
          }}
        >
          <defs>
            <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={glow >= 3 ? '#0d3557' : '#0a2742'} />
              <stop offset="0.55" stopColor="#051a31" />
              <stop offset="1" stopColor="#020b1a" />
            </linearGradient>
            <linearGradient id="ray" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#9fe8ff" stopOpacity={0.1 + glow * 0.03} />
              <stop offset="1" stopColor="#9fe8ff" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="sand" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1b2f45" />
              <stop offset="1" stopColor="#0a1626" />
            </linearGradient>
            <radialGradient id="plankton">
              <stop offset="0" stopColor="#d8fbff" />
              <stop offset="1" stopColor="#5ee7ff" stopOpacity="0" />
            </radialGradient>
            {GLOW_BLUR.map((b, i) =>
              i === 0 ? null : (
                <filter key={i} id={`glow${i}`} x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation={b} result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              ),
            )}
          </defs>

          <rect width={W} height={H} fill="url(#water)" />
          {/* 可選的 AI 海底背景圖（public/reef-bg.jpg），確定載入成功才顯示 */}
          {hasBg && (
            <>
              <image href={REEF_BG} x={0} y={0} width={W} height={H} preserveAspectRatio="xMidYMid slice" />
              <rect width={W} height={H} fill="#020b1a" opacity={0.25} />
            </>
          )}
          {Array.from({ length: Math.ceil(W / 160) }, (_, i) => (
            <polygon
              key={i}
              className="reef-ray"
              style={{ animationDelay: `${i * 1.7}s` }}
              points={`${i * 160 + 30},0 ${i * 160 + 80},0 ${i * 160 + 150},${FLOOR} ${i * 160 + 60},${FLOOR}`}
              fill="url(#ray)"
            />
          ))}

          {plankton.map((p) => (
            <circle
              key={p.i}
              className="reef-plankton"
              cx={p.x}
              cy={p.y}
              r={p.r * 2.2}
              fill="url(#plankton)"
              style={{ animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s` }}
            />
          ))}

          <path
            d={`M0 ${FLOOR} Q ${W * 0.2} ${FLOOR - 10} ${W * 0.4} ${FLOOR} T ${W * 0.8} ${FLOOR} T ${W} ${FLOOR - 4} V ${H} H 0 Z`}
            fill="url(#sand)"
          />

          {layout.length === 0 && (
            <text x={W / 2} y={H / 2 - 10} textAnchor="middle" className="fill-cyan-100/70 text-[13px]">
              {emptyHint ?? '這片海底還很安靜'}
            </text>
          )}

          {layout.map(({ coral, x, y, tilt, swayDelay, geo }) => {
            const fill = coralFill(coral.color, coral.bleach, coral.petrified)
            const lvl = coral.petrified ? 0 : coral.brightness
            const filter = lvl > 0 ? `url(#glow${lvl})` : undefined
            const opacity = coral.petrified ? 0.85 : 0.6 + lvl * 0.08
            const growFrom = growing.get(coral.key)
            const isSel = coral.key === selected
            return (
              <g
                key={coral.key}
                transform={`translate(${x} ${y}) rotate(${tilt})`}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation()
                  setSelected(coral.key)
                  setSelectedVisitor(null)
                }}
              >
                {/* 加大點擊範圍 */}
                <rect x={-38} y={-Math.max(geo.height, 30) - 8} width={76} height={Math.max(geo.height, 30) + 14} fill="transparent" />
                {isSel && <ellipse cx={0} cy={2} rx={34} ry={6} fill="#5ee7ff" opacity={0.25} />}
                <g
                  className={coral.petrified ? '' : 'coral-sway'}
                  style={{ animationDelay: `${swayDelay}s` }}
                  filter={filter}
                  opacity={opacity}
                >
                  {geo.fanPath && <path d={geo.fanPath} fill={fill} opacity={0.18} />}
                  {geo.parts.map((p, idx) => (
                    <Part key={idx} part={p} fill={fill} grow={growFrom !== undefined && idx >= growFrom} petrified={coral.petrified} />
                  ))}
                  {geo.tips.map((t, idx) => (
                    <circle key={`t${idx}`} cx={t.x} cy={t.y} r={2.4} fill={coral.petrified ? '#8a8f99' : '#fff'} opacity={0.55 + lvl * 0.08} />
                  ))}
                  {coral.segments === 0 && <circle cx={0} cy={-4} r={4} fill={fill} className="coral-bud" />}
                </g>
                {coral.petrified && (
                  <text y={14} textAnchor="middle" className="fill-slate-400 text-[9px]">
                    石化
                  </text>
                )}
              </g>
            )
          })}

          {fishes.map((f) => {
            const isNew = newFishFrom !== null && f.i >= newFishFrom
            return (
              <g key={f.i} transform={`translate(0 ${f.y})`}>
                <g
                  className={isNew ? 'fish-enter' : 'fish-swim'}
                  style={
                    {
                      '--swim': `${W + 60}px`,
                      animationDuration: isNew ? '2.5s' : `${f.dur}s`,
                      animationDelay: isNew ? '0s' : `${f.delay}s`,
                      animationDirection: f.dir > 0 ? 'normal' : 'reverse',
                    } as CSSProperties
                  }
                >
                  <g transform={`scale(${f.dir * f.size} ${f.size})`}>
                    <Fish color={f.hue} />
                  </g>
                </g>
              </g>
            )
          })}

          {visitors.map((v, i) => {
            const rnd = seededRandom(v.id)
            const y = 50 + rnd() * (FLOOR - 140)
            return (
              <g
                key={v.id}
                transform={`translate(0 ${y})`}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation()
                  setSelectedVisitor(v.id)
                  setSelected(null)
                }}
              >
                <g
                  className="fish-swim"
                  style={{ '--swim': `${W + 60}px`, animationDuration: `${26 + i * 4}s`, animationDelay: `${-rnd() * 20}s` } as CSSProperties}
                >
                  <rect x={-22} y={-14} width={44} height={28} fill="transparent" />
                  <g transform="scale(1.35)" filter="url(#glow3)">
                    <Fish color="#ffd166" heart />
                  </g>
                </g>
              </g>
            )
          })}
        </svg>
      </div>

      {!compact && (
        <div className="absolute right-3 top-3 flex gap-1.5">
          <button
            className="reef-btn"
            aria-label="縮小"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.25).toFixed(2)))}
          >
            −
          </button>
          <button
            className="reef-btn"
            aria-label="放大"
            onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
          >
            ＋
          </button>
        </div>
      )}
      {fish > MAX_FISH && (
        <div className="absolute left-3 top-3 rounded-full bg-black/40 px-2.5 py-1 text-xs text-cyan-100/80">
          🐟 共 {fish} 隻
        </div>
      )}

      {sel && (
        <div className="glass mt-3 flex items-center gap-3 rounded-2xl p-3 text-sm" role="status">
          <span
            className="h-9 w-9 shrink-0 rounded-full"
            style={{ background: coralFill(sel.color, sel.bleach, sel.petrified), boxShadow: `0 0 ${6 + sel.brightness * 4}px ${coralFill(sel.color, 0, false)}` }}
          />
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium text-cyan-50">
              {sel.name ?? '🔒 神秘珊瑚'}
              <span className="ml-2 text-xs text-cyan-200/50">{CORAL_SHAPES[sel.shape]}</span>
            </div>
            <div className="text-xs text-cyan-100/60">
              {sel.currentStreak !== null
                ? `目前連勝 ${sel.currentStreak} 天 · 最長 ${sel.longestStreak} 天 · ${sel.segments} 節`
                : `${sel.segments} 節`}
              {sel.petrified ? ' · 已封存' : sel.bleach > 0 ? ' · 有點白化了' : ''}
            </div>
          </div>
        </div>
      )}
      {visitor && (
        <div className="glass mt-3 rounded-2xl p-3 text-sm" role="status">
          <div className="text-amber-200">🐠 {visitor.label}</div>
          {visitor.message && <div className="mt-1 text-cyan-50">「{visitor.message}」</div>}
        </div>
      )}
    </div>
  )
}

const REEF_BG = '/reef-bg.jpg'
let bgState: boolean | null = null
const bgListeners = new Set<(v: boolean) => void>()

/** 檢查背景圖存不存在（只檢查一次，結果共用） */
function useBackground(): boolean {
  const [ok, setOk] = useState(bgState === true)
  useEffect(() => {
    if (bgState !== null) {
      setOk(bgState)
      return
    }
    bgListeners.add(setOk)
    if (bgListeners.size === 1) {
      const img = new Image()
      img.onload = () => {
        bgState = img.naturalWidth > 0
        bgListeners.forEach((f) => f(bgState!))
      }
      img.onerror = () => {
        bgState = false
        bgListeners.forEach((f) => f(false))
      }
      img.src = REEF_BG
    }
    return () => {
      bgListeners.delete(setOk)
    }
  }, [])
  return ok
}

function Part({ part, fill, grow, petrified }: { part: CoralPart; fill: string; grow: boolean; petrified: boolean }) {
  const cls = grow ? 'coral-grow' : undefined
  switch (part.kind) {
    case 'line':
      return <line className={cls} x1={part.x1} y1={part.y1} x2={part.x2} y2={part.y2} stroke={fill} strokeWidth={part.w} strokeLinecap="round" />
    case 'rib':
      return (
        <path
          className={cls}
          d={`M${part.x1} ${part.y1} Q${part.cx} ${part.cy} ${part.x2} ${part.y2}`}
          stroke={fill}
          strokeWidth={part.w}
          fill="none"
          strokeLinecap="round"
        />
      )
    case 'circle':
      return (
        <g className={cls}>
          <circle cx={part.cx} cy={part.cy} r={part.r} fill={fill} />
          <path
            d={`M${part.cx - part.r * 0.6} ${part.cy} q ${part.r * 0.3} ${-part.r * 0.5} ${part.r * 0.6} 0 t ${part.r * 0.6} 0`}
            stroke={petrified ? '#585c66' : 'rgba(0,20,40,0.35)'}
            strokeWidth={1.4}
            fill="none"
          />
        </g>
      )
    case 'tube':
      return (
        <g className={cls}>
          <line x1={part.x} y1={part.y1} x2={part.x} y2={part.y2} stroke={fill} strokeWidth={part.w} strokeLinecap="round" />
          <ellipse cx={part.x} cy={part.y2} rx={part.w / 2 + 0.6} ry={1.8} fill={petrified ? '#4b4f58' : '#fff'} opacity={0.75} />
        </g>
      )
  }
}

function Fish({ color, heart }: { color: string; heart?: boolean }) {
  return (
    <g>
      <path d="M-14 0 L-22 -6 L-20 0 L-22 6 Z" fill={color} opacity={0.85} />
      <ellipse cx={0} cy={0} rx={13} ry={6.5} fill={color} />
      <path d="M-2 -6 Q 2 -10 6 -5" fill={color} opacity={0.8} />
      <circle cx={7} cy={-1.5} r={1.4} fill="#04152e" />
      {heart && <path d="M-2 1 c -2 -3 -6 0 -3 3 l 3 3 l 3 -3 c 3 -3 -1 -6 -3 -3 z" fill="#ff5c8a" />}
    </g>
  )
}

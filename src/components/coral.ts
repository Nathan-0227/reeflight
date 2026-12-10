// 珊瑚的幾何形狀：依造型、種子和節數產生 SVG 圖形。
// 每一節對應一個圖形元素，而且「前 n 節」永遠不變，新的一節只會加在後面，
// 所以打卡時只有新長出來的那一節會播放動畫。
import { seededRandom } from '../engine'

export type CoralPart =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; w: number }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'tube'; x: number; y1: number; y2: number; w: number }
  | { kind: 'rib'; x1: number; y1: number; cx: number; cy: number; x2: number; y2: number; w: number }

export interface CoralGeometry {
  parts: CoralPart[]
  /** 珊瑚尖端的光點（分枝狀用） */
  tips: { x: number; y: number }[]
  /** 扇狀珊瑚的半透明扇面 */
  fanPath: string | null
  /** 大致高度，用來放名稱標籤 */
  height: number
}

/** 畫面上最多畫幾節（實際節數不受限制） */
export const MAX_VISUAL_SEGMENTS = 60

/** van der Corput 序列：新的值會落在舊值的空隙裡，所以加一根不會改變舊的位置 */
function vdc(n: number): number {
  let v = 0
  let denom = 1
  while (n > 0) {
    denom *= 2
    v += (n % 2) / denom
    n = Math.floor(n / 2)
  }
  return v
}

export function coralGeometry(shape: string, seed: string, segments: number): CoralGeometry {
  const n = Math.min(segments, MAX_VISUAL_SEGMENTS)
  const rnd = seededRandom(`${seed}:${shape}`)
  switch (shape) {
    case 'fan':
      return fan(n, rnd)
    case 'brain':
      return brain(n, rnd)
    case 'tube':
      return tube(n, rnd)
    default:
      return branch(n, rnd)
  }
}

function branch(n: number, rnd: () => number): CoralGeometry {
  type Node = { x: number; y: number; a: number; depth: number; children: number }
  const nodes: Node[] = [{ x: 0, y: 0, a: -90, depth: 0, children: 0 }]
  const parts: CoralPart[] = []
  for (let i = 0; i < n; i++) {
    // 偏好從還沒有分枝的尖端繼續長
    const weights = nodes.map((nd) => (nd.children === 0 ? 3 : nd.children === 1 ? 1 : 0.15) / (1 + nd.depth * 0.15))
    const total = weights.reduce((a, b) => a + b, 0)
    let r = rnd() * total
    let parent = nodes[0]
    for (let k = 0; k < nodes.length; k++) {
      r -= weights[k]
      if (r <= 0) {
        parent = nodes[k]
        break
      }
    }
    const spread = parent.children === 0 ? 28 : 55
    const a = parent.a + (rnd() - 0.5) * 2 * spread
    const clampedA = Math.max(-165, Math.min(-15, a))
    const len = (18 + rnd() * 10) * Math.pow(0.88, parent.depth)
    const rad = (clampedA * Math.PI) / 180
    const child: Node = {
      x: parent.x + Math.cos(rad) * len,
      y: parent.y + Math.sin(rad) * len,
      a: clampedA,
      depth: parent.depth + 1,
      children: 0,
    }
    parent.children++
    nodes.push(child)
    parts.push({ kind: 'line', x1: parent.x, y1: parent.y, x2: child.x, y2: child.y, w: Math.max(2.2, 7 - parent.depth * 0.9) })
  }
  const tips = nodes.filter((nd) => nd.children === 0 && nd.depth > 0).map(({ x, y }) => ({ x, y }))
  const height = -Math.min(0, ...nodes.map((nd) => nd.y))
  return { parts, tips, fanPath: null, height }
}

function fan(n: number, rnd: () => number): CoralGeometry {
  const parts: CoralPart[] = []
  const tipsByAngle: { a: number; x: number; y: number }[] = []
  for (let i = 0; i < n; i++) {
    const a = -160 + 140 * vdc(i + 1)
    const len = (26 + Math.min(i, 30) * 1.05) * (0.85 + rnd() * 0.3)
    const rad = (a * Math.PI) / 180
    const x2 = Math.cos(rad) * len
    const y2 = Math.sin(rad) * len
    const bend = (rnd() - 0.5) * 10
    parts.push({ kind: 'rib', x1: 0, y1: 0, cx: x2 * 0.5 + bend, cy: y2 * 0.55, x2, y2, w: 2.2 })
    tipsByAngle.push({ a, x: x2, y: y2 })
  }
  tipsByAngle.sort((p, q) => p.a - q.a)
  const fanPath =
    tipsByAngle.length >= 2
      ? `M0 0 ${tipsByAngle.map((t) => `L${t.x.toFixed(1)} ${t.y.toFixed(1)}`).join(' ')} Z`
      : null
  const height = -Math.min(0, ...tipsByAngle.map((t) => t.y))
  return { parts, tips: [], fanPath, height }
}

function brain(n: number, rnd: () => number): CoralGeometry {
  const parts: CoralPart[] = []
  const golden = Math.PI * (3 - Math.sqrt(5))
  let top = 0
  for (let i = 0; i < n; i++) {
    const r = 4.4 * Math.sqrt(i + 0.5)
    const t = i * golden
    const cx = Math.cos(t) * r * 1.35
    const cy = -Math.abs(Math.sin(t) * r) * 0.85 - 7
    const rr = 7.5 + rnd() * 2.5
    parts.push({ kind: 'circle', cx, cy, r: rr })
    top = Math.max(top, -cy + rr)
  }
  return { parts, tips: [], fanPath: null, height: top }
}

function tube(n: number, rnd: () => number): CoralGeometry {
  const parts: CoralPart[] = []
  let top = 0
  for (let i = 0; i < n; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const ring = Math.ceil(i / 2)
    const x = side * Math.sqrt(ring) * 6 + (rnd() - 0.5) * 4
    const h = 18 + rnd() * 20 + Math.min(i, 30) * 1.1 - Math.sqrt(ring) * 5
    const y2 = -Math.max(12, h)
    parts.push({ kind: 'tube', x, y1: 0, y2, w: 6 })
    top = Math.max(top, -y2 + 4)
  }
  return { parts, tips: [], fanPath: null, height: top }
}

export const CORAL_COLORS: Record<string, { hex: string; label: string }> = {
  pink: { hex: '#ff7eb6', label: '粉紅' },
  coral: { hex: '#ff8a65', label: '珊瑚橘' },
  amber: { hex: '#ffc857', label: '琥珀' },
  lime: { hex: '#b4f461', label: '萊姆' },
  teal: { hex: '#3ee6c1', label: '青綠' },
  cyan: { hex: '#5ee7ff', label: '水藍' },
  violet: { hex: '#a78bfa', label: '紫羅蘭' },
  magenta: { hex: '#f472d0', label: '洋紅' },
}

export const CORAL_SHAPES: Record<string, string> = {
  branch: '分枝狀',
  fan: '扇狀',
  brain: '腦紋狀',
  tube: '管狀',
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a)
  const [r2, g2, b2] = hexToRgb(b)
  const f = (x: number, y: number) => Math.round(x + (y - x) * t)
  return `rgb(${f(r1, r2)}, ${f(g1, g2)}, ${f(b1, b2)})`
}

/** 依白化與石化狀態決定實際顏色 */
export function coralFill(color: string, bleach: number, petrified: boolean): string {
  if (petrified) return '#6f7480'
  const base = CORAL_COLORS[color]?.hex ?? '#ff7eb6'
  const t = [0, 0.4, 0.65, 0.88][Math.min(3, bleach)]
  return t === 0 ? base : mix(base, '#e9eef3', t)
}

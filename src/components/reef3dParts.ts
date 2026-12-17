// 3D 礁的素材：程式產生的貼圖、珊瑚、魚、海底裝飾。全部用程式產生，不需要外部模型檔。
import * as THREE from 'three'
import { seededRandom } from '../engine'
import { coralFill, coralGeometry } from './coral'
import type { ReefCoralView } from './Reef'

/** 海草、海葵共用的擺動時間 */
export const swayUniform = { value: 0 }

// ───────── 程式產生的貼圖（只算一次） ─────────

const cache = new Map<string, THREE.Texture>()

function canvasTex(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void, repeat = false) {
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!, size)
  const tex = new THREE.CanvasTexture(c)
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  cache.set(key, tex)
  return tex
}

/** 細碎的雜訊：讓珊瑚表面有凹凸的質感 */
export function noiseTexture() {
  return canvasTex(
    'noise',
    128,
    (ctx, n) => {
      const img = ctx.createImageData(n, n)
      const rnd = seededRandom('noise')
      for (let i = 0; i < n * n; i++) {
        const v = 110 + rnd() * 145
        img.data.set([v, v, v, 255], i * 4)
      }
      ctx.putImageData(img, 0, 0)
    },
    true,
  )
}

/** 腦紋珊瑚的迷宮紋路：很多條彎來彎去的溝 */
export function brainTexture() {
  return canvasTex(
    'brain',
    256,
    (ctx, n) => {
      ctx.fillStyle = '#e8e8e8'
      ctx.fillRect(0, 0, n, n)
      const rnd = seededRandom('brain')
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (let k = 0; k < 70; k++) {
        let x = rnd() * n
        let y = rnd() * n
        let a = rnd() * Math.PI * 2
        ctx.strokeStyle = '#3a3a3a'
        ctx.lineWidth = 4 + rnd() * 2
        ctx.beginPath()
        ctx.moveTo(x, y)
        for (let step = 0; step < 40; step++) {
          a += (rnd() - 0.5) * 1.1
          x += Math.cos(a) * 5
          y += Math.sin(a) * 5
          ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    },
    true,
  )
}

/** 海扇的網格（白色是網、黑色是洞） */
export function latticeTexture() {
  return canvasTex('lattice', 256, (ctx, n) => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, n, n)
    ctx.strokeStyle = '#fff'
    ctx.lineCap = 'round'
    const rnd = seededRandom('lattice')
    const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      const x2 = x + Math.cos(a) * len
      const y2 = y + Math.sin(a) * len
      ctx.lineWidth = w
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x2, y2)
      ctx.stroke()
      if (depth > 0) {
        branch(x2, y2, a - 0.25 - rnd() * 0.2, len * 0.82, w * 0.75, depth - 1)
        branch(x2, y2, a + 0.25 + rnd() * 0.2, len * 0.82, w * 0.75, depth - 1)
      }
    }
    branch(n / 2, n, -Math.PI / 2, n * 0.2, 12, 7)
    // 橫向的細網
    ctx.lineWidth = 2.6
    for (let r = 18; r < n; r += 10) {
      ctx.beginPath()
      ctx.arc(n / 2, n, r, Math.PI * 1.05, Math.PI * 1.95)
      ctx.stroke()
    }
  })
}

/** 沙地上的水波光紋（Voronoi 邊緣） */
export function causticsTexture() {
  return canvasTex(
    'caustics',
    256,
    (ctx, n) => {
      const rnd = seededRandom('caustics')
      const pts = Array.from({ length: 28 }, () => [rnd() * n, rnd() * n])
      const img = ctx.createImageData(n, n)
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          let d1 = 1e9
          let d2 = 1e9
          for (const [px, py] of pts) {
            for (const ox of [-n, 0, n]) {
              for (const oy of [-n, 0, n]) {
                const d = Math.hypot(x - px - ox, y - py - oy)
                if (d < d1) {
                  d2 = d1
                  d1 = d
                } else if (d < d2) d2 = d
              }
            }
          }
          const edge = Math.max(0, 1 - (d2 - d1) / 12)
          const v = Math.pow(edge, 3) * 200
          img.data.set([v, v, v, 255], (y * n + x) * 4)
        }
      }
      ctx.putImageData(img, 0, 0)
    },
    true,
  )
}

function fishTexture(style: FishStyle) {
  const tex = canvasTex(`fish-${style}`, 128, (ctx, n) => {
    const band = (from: number, to: number, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(0, from * n, n, (to - from) * n)
    }
    // Lathe 的 v 方向是從尾巴（0）到頭（1）
    if (style === 'clown') {
      band(0, 1, '#ff7a1a')
      for (const [a, b] of [[0.18, 0.28], [0.48, 0.6], [0.78, 0.86]]) {
        band(a - 0.025, b + 0.025, '#1a1a1a')
        band(a, b, '#fdfdfd')
      }
    } else if (style === 'tang') {
      const g = ctx.createLinearGradient(0, 0, n, 0)
      g.addColorStop(0, '#0b2a8a')
      g.addColorStop(0.5, '#2f6cff')
      g.addColorStop(1, '#0b2a8a')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, n, n)
      band(0, 0.12, '#ffd21f')
    } else if (style === 'yellow') {
      band(0, 1, '#ffd84a')
      band(0, 0.08, '#fff1b0')
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, n)
      g.addColorStop(0, '#2fd4c8')
      g.addColorStop(1, '#6fb6ff')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, n, n)
    }
  })
  // 畫布的 y 由上往下，對到 Lathe 的 v（尾巴 0 → 頭 1）
  tex.flipY = false
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// ───────── 珊瑚 ─────────

export interface CoralBuild {
  group: THREE.Group
  /** 依節數順序的零件，用來播放「新長出來的一節」動畫 */
  parts: THREE.Object3D[]
}

const S = 0.14 // 2D 座標（px）換算成 3D 單位

function lift(x: number, y: number, twist: number): THREE.Vector3 {
  const z = x * 0.8 * Math.sin(twist + y * 0.04)
  return new THREE.Vector3(x * Math.cos(twist * 0.3) * S, -y * S, z * S)
}

function tubeBetween(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material) {
  const dir = new THREE.Vector3().subVectors(b, a)
  const len = dir.length()
  const geo = new THREE.CylinderGeometry(r1, r0, len, 10, 1)
  geo.translate(0, len / 2, 0)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.copy(a)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  return mesh
}

function coralMaterials(c: ReefCoralView) {
  const base = new THREE.Color(coralFill(c.color, c.bleach, c.petrified))
  const glowLevel = c.petrified ? 0 : c.brightness
  const tipColor = base.clone().lerp(new THREE.Color(0xffffff), c.petrified ? 0.1 : 0.45)
  const bump = noiseTexture()
  const body = new THREE.MeshStandardMaterial({
    color: base,
    emissive: c.petrified ? new THREE.Color(0x5a5f6a) : base,
    emissiveIntensity: c.petrified ? 0.3 : 0.06 + glowLevel * 0.18 - c.bleach * 0.04,
    roughness: c.petrified ? 1 : 0.7,
    bumpMap: bump,
    bumpScale: 0.6,
  })
  const tip = new THREE.MeshStandardMaterial({
    color: tipColor,
    emissive: c.petrified ? new THREE.Color(0x000000) : tipColor,
    emissiveIntensity: c.petrified ? 0 : 0.25 + glowLevel * 0.25,
    roughness: 0.5,
  })
  return { base, body, tip, glowLevel }
}

export function buildCoral(c: ReefCoralView, twist: number): CoralBuild {
  const { base, body, tip, glowLevel } = coralMaterials(c)
  const group = new THREE.Group()
  const parts: THREE.Object3D[] = []
  const n = Math.min(c.segments, 60)

  if (c.shape === 'brain') {
    // 腦紋珊瑚：一整顆有迷宮紋路的圓頂，節數越多越大
    const r = 1.1 + Math.sqrt(n) * 0.42
    const tex = brainTexture()
    const mat = new THREE.MeshStandardMaterial({
      color: base,
      map: tex,
      bumpMap: tex,
      bumpScale: 0.8,
      emissive: c.petrified ? new THREE.Color(0x5a5f6a) : base,
      emissiveIntensity: c.petrified ? 0.25 : 0.05 + glowLevel * 0.12,
      emissiveMap: tex,
      roughness: 0.85,
    })
    tex.repeat.set(3, 2)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat)
    dome.scale.y = 0.72
    group.add(dome)
    parts.push(dome)
    return { group, parts }
  }

  if (c.shape === 'fan') {
    // 海扇：網狀的扇面＋短短的主幹
    const R = 1.6 + Math.sqrt(n) * 0.75
    const shape = new THREE.Shape()
    shape.moveTo(0, 0)
    shape.absarc(0, 0, R, Math.PI * 0.08, Math.PI * 0.92, false)
    shape.lineTo(0, 0)
    const geo = new THREE.ShapeGeometry(shape, 32)
    // 把 UV 對到網格貼圖：底部中心是主幹
    const pos = geo.attributes.position
    const uv = geo.attributes.uv
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      uv.setXY(i, 0.5 + x / (2 * R), y / R)
      pos.setZ(i, Math.sin(x * 0.6) * 0.35 + (y / R) * (y / R) * 0.4) // 輕微彎曲
    }
    geo.computeVertexNormals()
    const lattice = latticeTexture()
    const mat = new THREE.MeshStandardMaterial({
      color: base,
      alphaMap: lattice,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      emissive: c.petrified ? new THREE.Color(0x5a5f6a) : base,
      emissiveIntensity: c.petrified ? 0.25 : 0.12 + glowLevel * 0.2,
      roughness: 0.8,
    })
    const fan = new THREE.Mesh(geo, mat)
    fan.position.y = 0.6
    group.add(tubeBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.7, 0), 0.22, 0.14, body))
    group.add(fan)
    parts.push(fan)
    return { group, parts }
  }

  const geo = coralGeometry(c.shape, c.seed, c.segments)

  if (c.shape === 'tube') {
    for (const p of geo.parts) {
      if (p.kind !== 'tube') continue
      const g = new THREE.Group()
      const a = lift(p.x, p.y1, twist)
      const b = lift(p.x, p.y2, twist)
      const r = (p.w / 2) * S
      g.add(tubeBetween(a, b, r * 1.05, r * 0.9, body))
      const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, r * 0.22, 8, 16), tip)
      lip.position.copy(b)
      lip.rotation.x = Math.PI / 2
      g.add(lip)
      const hole = new THREE.Mesh(new THREE.CircleGeometry(r * 0.75, 14), new THREE.MeshBasicMaterial({ color: 0x051018 }))
      hole.position.copy(b).add(new THREE.Vector3(0, 0.01, 0))
      hole.rotation.x = -Math.PI / 2
      g.add(hole)
      group.add(g)
      parts.push(g)
    }
    return { group, parts }
  }

  // 分枝珊瑚（鹿角珊瑚）：粗的主幹、平滑的接點、顏色較淺的圓頭
  const childCount = new Map<string, number>()
  const key = (v: THREE.Vector3) => `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`
  for (const p of geo.parts) {
    if (p.kind !== 'line') continue
    const k = key(lift(p.x1, p.y1, twist))
    childCount.set(k, (childCount.get(k) ?? 0) + 1)
  }
  for (const p of geo.parts) {
    if (p.kind !== 'line') continue
    const a = lift(p.x1, p.y1, twist)
    const b = lift(p.x2, p.y2, twist)
    const r0 = (p.w / 2) * S * 1.35
    const r1 = r0 * 0.78
    const g = new THREE.Group()
    g.add(tubeBetween(a, b, r0, r1, body))
    const joint = new THREE.Mesh(new THREE.SphereGeometry(r1, 10, 8), childCount.has(key(b)) ? body : tip)
    joint.position.copy(b)
    if (!childCount.has(key(b))) joint.scale.set(1.15, 1.4, 1.15)
    g.add(joint)
    group.add(g)
    parts.push(g)
  }
  if (n === 0) {
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), tip)
    bud.position.y = 0.4
    group.add(bud)
  }
  return { group, parts }
}

// ───────── 魚 ─────────

export type FishStyle = 'clown' | 'tang' | 'yellow' | 'damsel'
export const FISH_STYLES: FishStyle[] = ['clown', 'tang', 'yellow', 'damsel']

const FIN_COLORS: Record<FishStyle, number> = { clown: 0xff7a1a, tang: 0x0b2a8a, yellow: 0xffd84a, damsel: 0x45c6e0 }
const TAIL_COLORS: Record<FishStyle, number> = { clown: 0xff7a1a, tang: 0xffd21f, yellow: 0xffe27a, damsel: 0x6fb6ff }

let fishBodyGeo: THREE.LatheGeometry | null = null

function bodyGeometry() {
  if (fishBodyGeo) return fishBodyGeo
  // 流線型的側面輪廓（從尾到頭），繞軸轉一圈後再壓扁成側扁的魚
  const pts = [
    [0.0, -1.0], [0.12, -0.92], [0.22, -0.7], [0.36, -0.35], [0.44, 0.0], [0.42, 0.3], [0.34, 0.58], [0.2, 0.82], [0.0, 1.0],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const g = new THREE.LatheGeometry(pts, 20)
  g.rotateZ(-Math.PI / 2) // 軸改成 X：頭朝 +X
  g.scale(1, 1.15, 0.5)
  fishBodyGeo = g
  return g
}

function finShape(points: [number, number][]) {
  const s = new THREE.Shape()
  s.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i += 2) s.quadraticCurveTo(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1])
  return new THREE.ShapeGeometry(s, 8)
}

export function makeFish(style: FishStyle, scale = 1, gift = false) {
  const g = new THREE.Group()
  const bodyMat = new THREE.MeshStandardMaterial({
    map: fishTexture(style),
    roughness: 0.35,
    metalness: 0.1,
    emissive: gift ? 0xffc94d : 0x000000,
    emissiveIntensity: gift ? 0.5 : 0,
  })
  const finMat = new THREE.MeshStandardMaterial({
    color: FIN_COLORS[style],
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    roughness: 0.5,
  })
  const tailMat = new THREE.MeshStandardMaterial({ color: TAIL_COLORS[style], transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  g.add(new THREE.Mesh(bodyGeometry(), bodyMat))

  // 分岔的尾鰭（可以擺動）
  const tail = new THREE.Group()
  tail.name = 'tail'
  tail.position.x = -0.95
  const tailGeo = finShape([[0, 0], [-0.35, 0.15], [-0.6, 0.5], [-0.45, 0.05], [-0.5, 0], [-0.45, -0.05], [-0.6, -0.5], [-0.35, -0.15], [0, 0]])
  tail.add(new THREE.Mesh(tailGeo, tailMat))
  g.add(tail)

  // 背鰭、腹鰭
  const dorsal = new THREE.Mesh(finShape([[-0.6, 0.35], [-0.1, 0.85], [0.35, 0.42], [0.1, 0.4], [-0.6, 0.35]]), finMat)
  g.add(dorsal)
  const anal = new THREE.Mesh(finShape([[-0.55, -0.3], [-0.25, -0.62], [0.05, -0.38], [-0.2, -0.36], [-0.55, -0.3]]), finMat)
  g.add(anal)
  // 胸鰭（左右各一）
  for (const side of [1, -1]) {
    const pec = new THREE.Mesh(finShape([[0.25, -0.05], [0.05, -0.3], [-0.15, -0.25], [0.05, -0.12], [0.25, -0.05]]), finMat)
    pec.position.z = side * 0.24
    pec.rotation.y = side * 0.5
    pec.name = 'pec'
    g.add(pec)
  }
  // 眼睛
  for (const side of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }))
    eye.position.set(0.6, 0.1, side * 0.17)
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x0a0a12 }))
    pupil.position.set(0.63, 0.1, side * 0.21)
    g.add(eye, pupil)
  }
  g.scale.setScalar(scale)
  return g
}

// ───────── 海底裝飾 ─────────

function swayMaterial(color: number, emissive: number) {
  const mat = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.25, side: THREE.DoubleSide, roughness: 0.7 })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = swayUniform
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float h = max(position.y, 0.0);
        float bend = h * h * 0.035;
        vec4 wp = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        transformed.x += sin(uTime * 1.2 + wp.x * 0.3 + h * 0.35) * bend;
        transformed.z += cos(uTime * 0.9 + wp.z * 0.3 + h * 0.3) * bend * 0.6;`,
      )
  }
  return mat
}

export function makeSeaweed(rnd: () => number) {
  const g = new THREE.Group()
  const mat = swayMaterial(rnd() > 0.5 ? 0x2e8b57 : 0x3a9d7a, 0x0f3d2a)
  const blades = 3 + Math.floor(rnd() * 4)
  for (let i = 0; i < blades; i++) {
    const h = 3 + rnd() * 6
    const geo = new THREE.PlaneGeometry(0.35 + rnd() * 0.2, h, 1, 14)
    geo.translate(0, h / 2, 0)
    const p = geo.attributes.position
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k)
      p.setX(k, p.getX(k) * (1 - (y / h) * 0.7) + Math.sin(y * 0.8 + i) * 0.15)
    }
    geo.computeVertexNormals()
    const m = new THREE.Mesh(geo, mat)
    m.position.set((rnd() - 0.5) * 0.8, 0, (rnd() - 0.5) * 0.8)
    m.rotation.y = rnd() * Math.PI
    g.add(m)
  }
  return g
}

export function makeAnemone(rnd: () => number) {
  const g = new THREE.Group()
  const colors = [0xb46bff, 0xff8a5c, 0xff6fa8, 0x7ee0c6]
  const color = colors[Math.floor(rnd() * colors.length)]
  const mat = swayMaterial(color, color)
  ;(mat as THREE.MeshStandardMaterial).emissiveIntensity = 0.35
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.5, 14), new THREE.MeshStandardMaterial({ color: 0x5a3a52, roughness: 0.9 }))
  base.position.y = 0.25
  g.add(base)
  const tentacleGeo = new THREE.CylinderGeometry(0.03, 0.07, 1.4, 5, 6)
  tentacleGeo.translate(0, 0.7, 0)
  const count = 28
  for (let i = 0; i < count; i++) {
    const t = new THREE.Mesh(tentacleGeo, mat)
    const a = (i / count) * Math.PI * 2
    const r = 0.15 + rnd() * 0.3
    t.position.set(Math.cos(a) * r, 0.5, Math.sin(a) * r)
    t.rotation.z = Math.cos(a) * 0.6
    t.rotation.x = -Math.sin(a) * 0.6
    g.add(t)
  }
  return g
}

export function makeRock(rnd: () => number) {
  const geo = new THREE.IcosahedronGeometry(1, 2)
  const p = geo.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const k = 0.75 + Math.sin(v.x * 3.1 + v.y * 2.3) * 0.12 + Math.cos(v.z * 2.7) * 0.1
    p.setXYZ(i, v.x * k, Math.max(-0.2, v.y * k * 0.6), v.z * k)
  }
  geo.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({ color: rnd() > 0.5 ? 0x4b5a68 : 0x5c5a66, roughness: 1, bumpMap: noiseTexture(), bumpScale: 0.6, flatShading: true })
  const m = new THREE.Mesh(geo, mat)
  const s = 0.6 + rnd() * 1.6
  m.scale.set(s * (0.8 + rnd() * 0.5), s, s * (0.8 + rnd() * 0.5))
  m.rotation.y = rnd() * Math.PI
  return m
}

export function makeStarfish(rnd: () => number) {
  const s = new THREE.Shape()
  const arms = 5
  for (let i = 0; i <= arms * 2; i++) {
    const a = (i / (arms * 2)) * Math.PI * 2
    const r = i % 2 === 0 ? 0.6 : 0.24
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 })
  geo.rotateX(-Math.PI / 2)
  const colors = [0xff7f50, 0xff5c8a, 0xffb347]
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colors[Math.floor(rnd() * 3)], roughness: 0.8, bumpMap: noiseTexture(), bumpScale: 0.5 }))
  m.rotation.y = rnd() * Math.PI
  return m
}

export function makePebbles(count: number, radius: number, rnd: () => number) {
  const geo = new THREE.SphereGeometry(0.12, 6, 4)
  const mat = new THREE.MeshStandardMaterial({ color: 0xc9c2b0, roughness: 0.8 })
  const inst = new THREE.InstancedMesh(geo, mat, count)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const color = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(rnd()) * radius
    const s = 0.5 + rnd() * 1.5
    m.compose(new THREE.Vector3(Math.cos(a) * r, -0.15, Math.sin(a) * r), q, new THREE.Vector3(s, s * 0.5, s))
    inst.setMatrixAt(i, m)
    inst.setColorAt(i, color.setHSL(0.1 + rnd() * 0.05, 0.25, 0.55 + rnd() * 0.3))
  }
  return inst
}

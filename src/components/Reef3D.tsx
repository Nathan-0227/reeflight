// 3D 珊瑚礁（three.js）。和 2D 的 Reef 吃一樣的資料：珊瑚依節數長大、依亮度發光、會白化與石化。
// 瀏覽器不支援 WebGL 時呼叫 onError，由外層退回 2D 礁。
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { seededRandom } from '../engine'
import { CORAL_SHAPES, coralFill, coralGeometry } from './coral'
import type { ReefCoralView, VisitorFish } from './Reef'

interface Props {
  corals: ReefCoralView[]
  fish: number
  glow: number
  visitors?: VisitorFish[]
  height?: number | string
  onError?: () => void
}

/** 海底背景圖（可選）：放在 public/reef-bg.jpg，沒有就用深海漸層 */
export const REEF_BG_URL = '/reef-bg.jpg'

const S = 0.14 // 2D 座標（px）換算成 3D 單位
const MAX_FISH = 24
const FISH_COLORS = [0xffe28a, 0x9ef0ff, 0xffb3c7, 0xc7f9a8]

/** 把 2D 的點變成 3D：每群珊瑚有自己的扭轉角度，讓分枝往前後展開 */
function lift(x: number, y: number, twist: number): THREE.Vector3 {
  const z = x * 0.8 * Math.sin(twist + y * 0.04)
  const xx = x * Math.cos(twist * 0.3)
  return new THREE.Vector3(xx * S, -y * S, z * S)
}

function cylinderBetween(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) {
  const dir = new THREE.Vector3().subVectors(b, a)
  const len = dir.length()
  const geo = new THREE.CylinderGeometry(r * 0.75, r, len, 8, 1)
  geo.translate(0, len / 2, 0) // 從底端長出來，縮放動畫才會從根部開始
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.copy(a)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  return mesh
}

interface CoralBuild {
  group: THREE.Group
  parts: THREE.Object3D[]
  height: number
}

function buildCoral(c: ReefCoralView, twist: number): CoralBuild {
  const geo = coralGeometry(c.shape, c.seed, c.segments)
  const color = new THREE.Color(coralFill(c.color, c.bleach, c.petrified))
  const glowLevel = c.petrified ? 0 : c.brightness
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: c.petrified ? new THREE.Color(0x5a5f6a) : new THREE.Color(coralFill(c.color, c.bleach, false)),
    emissiveIntensity: c.petrified ? 0.35 : 0.08 + glowLevel * 0.22 - c.bleach * 0.05,
    roughness: c.petrified ? 1 : 0.55,
    metalness: 0,
  })
  const group = new THREE.Group()
  const parts: THREE.Object3D[] = []

  for (const p of geo.parts) {
    let obj: THREE.Object3D
    if (p.kind === 'line') {
      obj = cylinderBetween(lift(p.x1, p.y1, twist), lift(p.x2, p.y2, twist), (p.w / 2) * S, mat)
    } else if (p.kind === 'rib') {
      const curve = new THREE.QuadraticBezierCurve3(lift(p.x1, p.y1, twist), lift(p.cx, p.cy, twist), lift(p.x2, p.y2, twist))
      obj = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, (p.w / 2) * S, 6, false), mat)
    } else if (p.kind === 'circle') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(p.r * S, 16, 12), mat)
      m.position.copy(lift(p.cx, p.cy, twist))
      obj = m
    } else {
      const g = new THREE.Group()
      const base = lift(p.x, p.y1, twist)
      const top = lift(p.x, p.y2, twist)
      g.add(cylinderBetween(base, top, (p.w / 2) * S, mat))
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry((p.w / 2) * S, 0.08, 6, 14),
        new THREE.MeshStandardMaterial({ color: c.petrified ? 0x4b4f58 : 0xffffff, emissive: c.petrified ? 0 : 0xffffff, emissiveIntensity: 0.2 + glowLevel * 0.15 }),
      )
      rim.position.copy(top)
      rim.rotation.x = Math.PI / 2
      g.add(rim)
      obj = g
    }
    group.add(obj)
    parts.push(obj)
  }

  if (geo.fanPath && geo.parts.length >= 2) {
    // 扇狀珊瑚的半透明扇面
    const pts = geo.parts
      .filter((p) => p.kind === 'rib')
      .map((p) => (p.kind === 'rib' ? { a: Math.atan2(p.y2, p.x2), v: lift(p.x2, p.y2, twist) } : null))
      .filter((x): x is { a: number; v: THREE.Vector3 } => x !== null)
      .sort((a, b) => a.a - b.a)
    const positions: number[] = []
    for (let i = 0; i < pts.length - 1; i++) {
      positions.push(0, 0, 0, pts[i].v.x, pts[i].v.y, pts[i].v.z, pts[i + 1].v.x, pts[i + 1].v.y, pts[i + 1].v.z)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.computeVertexNormals()
    const fanMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.1 + glowLevel * 0.08, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    group.add(new THREE.Mesh(g, fanMat))
  }

  for (const t of geo.tips) {
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 6),
      new THREE.MeshStandardMaterial({ color: c.petrified ? 0x8a8f99 : 0xffffff, emissive: c.petrified ? 0 : 0xffffff, emissiveIntensity: 0.3 + glowLevel * 0.25 }),
    )
    tip.position.copy(lift(t.x, t.y, twist))
    group.add(tip)
  }

  if (c.segments === 0) {
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), mat)
    bud.position.y = 0.4
    group.add(bud)
  }
  return { group, parts, height: Math.max(geo.height * S, 1) }
}

function makeFish(color: number, scale = 1, heart = false) {
  const g = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.4 })
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), mat)
  body.scale.set(1.3, 0.62, 0.4)
  g.add(body)
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.6, 3), mat)
  tail.rotation.z = Math.PI / 2
  tail.position.x = -0.85
  tail.name = 'tail'
  g.add(tail)
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0x04152e }))
  eye.position.set(0.42, 0.08, 0.18)
  g.add(eye)
  if (heart) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff5c8a, emissive: 0xff5c8a, emissiveIntensity: 0.8 }))
    h.position.set(0, 0, 0.2)
    g.add(h)
  }
  g.scale.setScalar(scale)
  return g
}

export default function Reef3D({ corals, fish, glow, visitors = [], height = 340, onError }: Props) {
  const mount = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [selectedVisitor, setSelectedVisitor] = useState<string | null>(null)
  const prevSegments = useRef<Map<string, number>>(new Map())
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  // 只在資料真的變了才重建場景
  const dataKey = useMemo(
    () => JSON.stringify([corals.map((c) => [c.key, c.shape, c.color, c.segments, c.brightness, c.bleach, c.petrified]), fish, glow, visitors.map((v) => v.id)]),
    [corals, fish, glow, visitors],
  )

  useEffect(() => {
    const el = mount.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    } catch (e) {
      console.warn('WebGL 無法使用，改用 2D 礁', e)
      onErrorRef.current?.()
      return
    }
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.85
    renderer.outputColorSpace = THREE.SRGBColorSpace
    el.appendChild(renderer.domElement)
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.touchAction = 'none'

    const scene = new THREE.Scene()
    const waterColor = new THREE.Color(glow >= 3 ? 0x0b3352 : 0x072339)
    scene.background = waterColor
    scene.fog = new THREE.FogExp2(waterColor, 0.012)

    // 可選的 AI 海底背景圖
    new THREE.TextureLoader().load(
      REEF_BG_URL,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        scene.background = tex
      },
      undefined,
      () => undefined,
    )

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400)
    const spread = Math.max(9, Math.sqrt(corals.length) * 6.2)
    camera.position.set(0, spread * 0.42 + 7, spread * 1.9 + 14)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.target.set(0, 5.5, 0)
    controls.maxPolarAngle = Math.PI * 0.49
    controls.minDistance = 6
    controls.maxDistance = spread * 4 + 30
    controls.autoRotate = !reduceMotion
    controls.autoRotateSpeed = 0.5
    controls.enablePan = false

    // 光線：上方的陽光、海水的環境光
    scene.add(new THREE.HemisphereLight(0x9fe8ff, 0x0a1626, 0.55 + glow * 0.08))
    const sun = new THREE.DirectionalLight(0xcff6ff, 1.0)
    sun.position.set(8, 30, 10)
    scene.add(sun)
    const fill = new THREE.PointLight(0x5ee7ff, 1.5 + glow * 0.6, 60, 1.6)
    fill.position.set(0, 12, 0)
    scene.add(fill)

    // 礁床：圓形、有起伏，邊緣漸漸透明，讓後面的海底背景露出來
    const floorR = spread * 1.6 + 10
    const floorGeo = new THREE.CircleGeometry(floorR, 72, 0, Math.PI * 2)
    floorGeo.rotateX(-Math.PI / 2)
    const pos = floorGeo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const d = Math.hypot(x, z) / floorR
      pos.setY(i, Math.sin(x * 0.18) * 0.35 + Math.cos(z * 0.21) * 0.3 + (1 - d * d) * 0.8 - 0.8)
    }
    floorGeo.computeVertexNormals()
    const fade = document.createElement('canvas')
    fade.width = fade.height = 128
    const fctx = fade.getContext('2d')!
    const grad = fctx.createRadialGradient(64, 64, 10, 64, 64, 64)
    grad.addColorStop(0, '#fff')
    grad.addColorStop(0.55, '#fff')
    grad.addColorStop(1, '#000')
    fctx.fillStyle = grad
    fctx.fillRect(0, 0, 128, 128)
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x4a6a86,
      emissive: 0x0d2238,
      emissiveIntensity: 0.4,
      roughness: 1,
      transparent: true,
      alphaMap: new THREE.CanvasTexture(fade),
      depthWrite: false,
    })
    scene.add(new THREE.Mesh(floorGeo, floorMat))

    // 珊瑚：依種子放在礁上，彼此不要太擠
    const pickables: { obj: THREE.Object3D; key: string; kind: 'coral' | 'visitor' }[] = []
    const growing: { obj: THREE.Object3D; start: number }[] = []
    const now0 = performance.now()
    const nextPrev = new Map<string, number>()
    corals.forEach((c, i) => {
      const rnd = seededRandom(c.seed)
      const angle = i * 2.399963 + rnd() * 0.5 // 黃金角
      const radius = Math.sqrt(i + 0.6) * 6.4
      const { group, parts } = buildCoral(c, rnd() * Math.PI * 2)
      group.position.set(Math.cos(angle) * radius, -0.2, Math.sin(angle) * radius)
      group.rotation.y = rnd() * Math.PI * 2
      group.userData = { sway: rnd() * 10 }
      scene.add(group)
      pickables.push({ obj: group, key: c.key, kind: 'coral' })
      // 新長出來的節，從 0 長到原本大小
      const prev = prevSegments.current.get(c.key)
      if (prev !== undefined && c.segments > prev) {
        parts.slice(prev).forEach((p) => {
          p.scale.setScalar(0.001)
          growing.push({ obj: p, start: now0 })
        })
      }
      nextPrev.set(c.key, c.segments)
    })
    prevSegments.current = nextPrev

    // 魚
    const fishes: { g: THREE.Group; r: number; y: number; speed: number; phase: number }[] = []
    for (let i = 0; i < Math.min(fish, MAX_FISH); i++) {
      const rnd = seededRandom(`fish3d-${i}`)
      const g = makeFish(FISH_COLORS[i % 4], 0.8 + rnd() * 0.5)
      scene.add(g)
      fishes.push({ g, r: spread * 0.5 + 4 + rnd() * spread * 0.6, y: 3 + rnd() * 9, speed: (0.12 + rnd() * 0.15) * (rnd() > 0.5 ? 1 : -1), phase: rnd() * Math.PI * 2 })
    }
    visitors.forEach((v, i) => {
      const rnd = seededRandom(v.id)
      const g = makeFish(0xffd166, 1.8, true)
      scene.add(g)
      fishes.push({ g, r: spread * 0.35 + 6 + i * 1.5, y: 6 + rnd() * 5, speed: 0.1, phase: rnd() * Math.PI * 2 })
      pickables.push({ obj: g, key: v.id, kind: 'visitor' })
    })

    // 浮游光點：本週專注越多越多
    const count = 60 + glow * 70
    const pPos = new Float32Array(count * 3)
    const prnd = seededRandom('plankton3d')
    for (let i = 0; i < count; i++) {
      pPos[i * 3] = (prnd() - 0.5) * spread * 3.2
      pPos[i * 3 + 1] = prnd() * 22
      pPos[i * 3 + 2] = (prnd() - 0.5) * spread * 3.2
    }
    const pGeo = new THREE.BufferGeometry()
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
    const plankton = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0xd8fbff, size: 0.18 + glow * 0.03, transparent: true, opacity: 0.55 + glow * 0.07, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    scene.add(plankton)

    // 光暈（Bloom）：讓連勝越長的珊瑚看起來越亮
    const composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35 + glow * 0.06, 0.5, 0.72)
    composer.addPass(bloom)
    composer.addPass(new OutputPass())

    const resize = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      renderer.setSize(w, h, false)
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      composer.setSize(w, h)
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(el)

    // 點珊瑚或小魚看詳細資料（拖曳旋轉時不算點擊）
    const raycaster = new THREE.Raycaster()
    let down: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY }
      controls.autoRotate = false
    }
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return
      const rect = renderer.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const hits = raycaster.intersectObjects(pickables.map((p) => p.obj), true)
      if (!hits.length) {
        setSelected(null)
        setSelectedVisitor(null)
        return
      }
      let o: THREE.Object3D | null = hits[0].object
      while (o) {
        const found = pickables.find((p) => p.obj === o)
        if (found) {
          if (found.kind === 'coral') {
            setSelected(found.key)
            setSelectedVisitor(null)
          } else {
            setSelectedVisitor(found.key)
            setSelected(null)
          }
          return
        }
        o = o.parent
      }
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

    let raf = 0
    const t0 = performance.now()
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const t = (performance.now() - t0) / 1000
      const now = performance.now()
      if (!reduceMotion) {
        for (const p of pickables) {
          if (p.kind === 'coral') {
            const s = p.obj.userData.sway as number
            p.obj.rotation.z = Math.sin(t * 0.6 + s) * 0.025
            p.obj.rotation.x = Math.cos(t * 0.5 + s) * 0.02
          }
        }
        for (const f of fishes) {
          const a = f.phase + t * f.speed
          f.g.position.set(Math.cos(a) * f.r, f.y + Math.sin(t * 0.8 + f.phase) * 0.4, Math.sin(a) * f.r)
          f.g.rotation.y = -a + (f.speed > 0 ? -Math.PI / 2 : Math.PI / 2)
          const tail = f.g.getObjectByName('tail')
          if (tail) tail.rotation.y = Math.sin(t * 8 + f.phase) * 0.5
        }
        const arr = pGeo.attributes.position.array as Float32Array
        for (let i = 0; i < count; i++) {
          arr[i * 3 + 1] += 0.008
          if (arr[i * 3 + 1] > 22) arr[i * 3 + 1] = 0
        }
        pGeo.attributes.position.needsUpdate = true
      }
      for (const g of growing) {
        const k = Math.min(1, (now - g.start) / 1200)
        const ease = 1 - Math.pow(1 - k, 3)
        g.obj.scale.setScalar(Math.max(0.001, ease))
      }
      controls.update()
      composer.render()
    }
    tick()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      controls.dispose()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        const mat = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
        else mat?.dispose?.()
      })
      composer.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
    // dataKey 已經包含所有會影響畫面的資料
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataKey])

  const sel = corals.find((c) => c.key === selected) ?? null
  const visitor = visitors.find((v) => v.id === selectedVisitor) ?? null

  return (
    <div>
      <div className="relative">
        <div
          ref={mount}
          className="overflow-hidden rounded-3xl border border-cyan-300/10 bg-[#020b1a]"
          style={{ height }}
          role="img"
          aria-label={`3D 珊瑚礁：${corals.length} 群珊瑚、${fish} 隻魚。拖曳可以旋轉，滾輪或雙指可以縮放。`}
        />
        <p className="pointer-events-none absolute bottom-2.5 left-0 right-0 text-center text-[11px] text-cyan-50/45">
          拖曳旋轉 · 雙指縮放 · 點珊瑚看詳細
        </p>
      </div>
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
              {sel.currentStreak !== null ? `目前連勝 ${sel.currentStreak} 天 · 最長 ${sel.longestStreak} 天 · ${sel.segments} 節` : `${sel.segments} 節`}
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

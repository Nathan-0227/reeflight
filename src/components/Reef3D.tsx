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
import { CORAL_SHAPES, coralFill } from './coral'
import {
  FISH_STYLES,
  buildCoral,
  causticsTexture,
  makeAnemone,
  makeFish,
  makePebbles,
  makeRock,
  makeSeaweed,
  makeStarfish,
  swayUniform,
} from './reef3dParts'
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

const MAX_FISH = 24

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
    const caustics = causticsTexture()
    caustics.repeat.set(1.6, 1.6)
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x5b7690,
      emissive: 0x7fdcff,
      emissiveMap: caustics,
      emissiveIntensity: 0.14 + glow * 0.02,
      roughness: 1,
      transparent: true,
      alphaMap: new THREE.CanvasTexture(fade),
      depthWrite: false,
    })
    scene.add(new THREE.Mesh(floorGeo, floorMat))

    // 海底裝飾：岩石、海草、海葵、海星、小石子（避開中間珊瑚的位置）
    const drnd = seededRandom(`decor-${corals.length}`)
    const coralZone = Math.sqrt(corals.length + 0.6) * 6.4 + 2
    const ring = (min: number, max: number) => {
      const a = drnd() * Math.PI * 2
      const r = min + drnd() * (max - min)
      return new THREE.Vector3(Math.cos(a) * r, -0.3, Math.sin(a) * r)
    }
    for (let i = 0; i < 14; i++) {
      const rock = makeRock(drnd)
      rock.position.copy(ring(coralZone * 0.6, floorR * 0.8))
      scene.add(rock)
    }
    for (let i = 0; i < 26; i++) {
      const weed = makeSeaweed(drnd)
      weed.position.copy(ring(coralZone * 0.95, floorR * 0.85))
      scene.add(weed)
    }
    for (let i = 0; i < 7; i++) {
      const an = makeAnemone(drnd)
      an.position.copy(ring(coralZone * 0.4, floorR * 0.7))
      scene.add(an)
    }
    for (let i = 0; i < 5; i++) {
      const star = makeStarfish(drnd)
      star.position.copy(ring(2, floorR * 0.7)).setY(-0.05)
      scene.add(star)
    }
    scene.add(makePebbles(160, floorR * 0.8, drnd))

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

    // 魚：同一種的魚成群一起游
    type Swimmer = { g: THREE.Group; r: number; y: number; speed: number; phase: number; offset: THREE.Vector3; wob: number }
    const fishes: Swimmer[] = []
    const total = Math.min(fish, MAX_FISH)
    let made = 0
    let school = 0
    while (made < total) {
      const rnd = seededRandom(`school-${school}`)
      const size = Math.min(total - made, 2 + Math.floor(rnd() * 4))
      const style = FISH_STYLES[school % FISH_STYLES.length]
      const r = spread * 0.45 + 4 + rnd() * spread * 0.5
      const y = 3 + rnd() * 8
      const speed = (0.1 + rnd() * 0.1) * (school % 2 ? -1 : 1)
      const phase = rnd() * Math.PI * 2
      const scale = style === 'clown' ? 0.75 : 0.9 + rnd() * 0.3
      for (let k = 0; k < size; k++) {
        const g = makeFish(style, scale)
        scene.add(g)
        fishes.push({ g, r, y, speed, phase, offset: new THREE.Vector3((rnd() - 0.5) * 2.4, (rnd() - 0.5) * 1.4, (rnd() - 0.5) * 2.4), wob: rnd() * 10 })
      }
      made += size
      school++
    }
    visitors.forEach((v, i) => {
      const rnd = seededRandom(v.id)
      const g = makeFish('yellow', 1.5, true)
      scene.add(g)
      fishes.push({ g, r: spread * 0.35 + 6 + i * 1.5, y: 6 + rnd() * 5, speed: 0.09, phase: rnd() * Math.PI * 2, offset: new THREE.Vector3(), wob: rnd() * 10 })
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
          const wob = Math.sin(t * 1.3 + f.wob)
          f.g.position.set(
            Math.cos(a) * f.r + f.offset.x + wob * 0.25,
            f.y + f.offset.y + Math.sin(t * 0.8 + f.wob) * 0.35,
            Math.sin(a) * f.r + f.offset.z,
          )
          f.g.rotation.y = -a + (f.speed > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.sin(t * 4 + f.wob) * 0.06
          const tail = f.g.getObjectByName('tail')
          if (tail) tail.rotation.y = Math.sin(t * 9 + f.wob) * 0.45
        }
        swayUniform.value = t
        caustics.offset.set(t * 0.012, t * 0.008)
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

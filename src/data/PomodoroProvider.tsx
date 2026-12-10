// 番茄鐘控制器：進行中的狀態存在 localStorage，重新整理後可以繼續。
// 剩餘時間由礁引擎的狀態機計算；只有完成的那一輪會寫一筆專注紀錄。
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  formatMs,
  normalizeConfig,
  pauseRun,
  pomodoroStatus,
  resumeRun,
  toLocalDate,
  type BindType,
  type PomodoroConfig,
  type PomodoroRun,
  type PomodoroStatus,
} from '../engine'
import { addSession, setTaskDone } from './personal'

interface Stored {
  run: PomodoroRun
  bindType: BindType
  bindId: string | null
  /** 已經寫進 Firestore 的專注輪數 */
  recorded: number
}

interface PomodoroValue {
  stored: Stored | null
  status: PomodoroStatus | null
  start: (config: PomodoroConfig, bindType: BindType, bindId: string | null) => void
  pause: () => void
  resume: () => void
  abandon: () => void
  finish: () => void
  /** 綁定任務的專注結束時，要問「這個任務完成了嗎？」 */
  askTaskId: string | null
  answerTask: (done: boolean) => void
}

const Ctx = createContext<PomodoroValue | null>(null)

const keyFor = (uid: string) => `reeflight.pomodoro.v1.${uid}`

function load(uid: string): Stored | null {
  try {
    const raw = localStorage.getItem(keyFor(uid))
    return raw ? (JSON.parse(raw) as Stored) : null
  } catch {
    return null
  }
}

function save(uid: string, s: Stored | null) {
  try {
    if (s) localStorage.setItem(keyFor(uid), JSON.stringify(s))
    else localStorage.removeItem(keyFor(uid))
  } catch {
    /* 無痕模式等情況下 localStorage 可能無法使用，忽略即可 */
  }
}

// 用 Web Audio 產生提示音，不需要音效檔
let audioCtx: AudioContext | null = null
function unlockAudio() {
  try {
    audioCtx ??= new AudioContext()
    if (audioCtx.state === 'suspended') void audioCtx.resume()
  } catch {
    /* 不支援就算了 */
  }
}
function chime(kind: 'focusEnd' | 'breakEnd') {
  if (!audioCtx) return
  const notes = kind === 'focusEnd' ? [659, 784, 988] : [523, 659]
  notes.forEach((f, i) => {
    const o = audioCtx!.createOscillator()
    const g = audioCtx!.createGain()
    o.type = 'sine'
    o.frequency.value = f
    const t = audioCtx!.currentTime + i * 0.22
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
    o.connect(g).connect(audioCtx!.destination)
    o.start(t)
    o.stop(t + 0.65)
  })
}

export function PomodoroProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const [stored, setStored] = useState<Stored | null>(() => load(uid))
  const [now, setNow] = useState(() => Date.now())
  const [askTaskId, setAskTaskId] = useState<string | null>(null)
  const lastPhase = useRef<string | null>(null)
  const baseTitle = useRef(document.title)

  const update = useCallback(
    (s: Stored | null) => {
      setStored(s)
      save(uid, s)
    },
    [uid],
  )

  // 用「現在時間」重新計算，不依賴計時器的累加，所以切分頁也不會算錯
  useEffect(() => {
    if (!stored) return
    const id = window.setInterval(() => setNow(Date.now()), 500)
    const onVis = () => setNow(Date.now())
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [stored])

  const status = stored ? pomodoroStatus(stored.run, now) : null

  // 完成一輪就寫一筆紀錄；階段切換時播放提示音
  useEffect(() => {
    if (!stored || !status) {
      lastPhase.current = null
      return
    }
    const phaseKey = `${status.phase}-${status.round}`
    if (lastPhase.current && lastPhase.current !== phaseKey) {
      chime(status.phase === 'focus' ? 'breakEnd' : 'focusEnd')
    }
    lastPhase.current = phaseKey

    if (status.completedFocusRounds > stored.recorded) {
      const c = normalizeConfig(stored.run.config)
      const today = toLocalDate(new Date(now))
      for (let k = stored.recorded + 1; k <= status.completedFocusRounds; k++) {
        addSession(uid, {
          startedAt: stored.run.startedAt + (k - 1) * (c.focusMin + c.breakMin) * 60_000,
          date: today,
          minutes: c.focusMin,
          bindType: stored.bindType,
          bindId: stored.bindId,
        }).catch((e) => console.error('寫入專注紀錄失敗', e))
      }
      update({ ...stored, recorded: status.completedFocusRounds })
      if (stored.bindType === 'task' && stored.bindId) setAskTaskId(stored.bindId)
    }
  }, [stored, status?.phase, status?.round, status?.completedFocusRounds, now, uid, update]) // eslint-disable-line react-hooks/exhaustive-deps

  // 分頁標題顯示倒數
  useEffect(() => {
    if (status && status.phase !== 'done') {
      const label = status.phase === 'focus' ? '專注中' : '休息中'
      document.title = `${status.paused ? '⏸ ' : ''}${formatMs(status.remainingMs)} ${label} · Reeflight`
    } else if (status?.phase === 'done') {
      document.title = '✅ 專注完成 · Reeflight'
    } else {
      document.title = baseTitle.current
    }
  }, [status?.remainingMs, status?.phase, status?.paused]) // eslint-disable-line react-hooks/exhaustive-deps

  const value: PomodoroValue = {
    stored,
    status,
    askTaskId,
    start: (config, bindType, bindId) => {
      unlockAudio()
      lastPhase.current = null
      update({
        run: { config: normalizeConfig(config), startedAt: Date.now(), pauses: [] },
        bindType,
        bindId: bindType === 'none' ? null : bindId,
        recorded: 0,
      })
      setNow(Date.now())
    },
    pause: () => stored && update({ ...stored, run: pauseRun(stored.run, Date.now()) }),
    resume: () => {
      unlockAudio()
      if (stored) update({ ...stored, run: resumeRun(stored.run, Date.now()) })
    },
    // 放棄：目前這一輪不記錄（已經完成的輪數之前就記錄了）
    abandon: () => update(null),
    finish: () => update(null),
    answerTask: (done) => {
      if (done && askTaskId) setTaskDone(uid, askTaskId, true).catch(console.error)
      setAskTaskId(null)
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function usePomodoro() {
  const v = useContext(Ctx)
  if (!v) throw new Error('usePomodoro 必須在 PomodoroProvider 裡使用')
  return v
}

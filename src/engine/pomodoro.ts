// 番茄鐘狀態機：只依照「設定、開始時間、暫停紀錄、現在時間」計算，
// 所以切分頁、重新整理後都能算出正確的剩餘時間。

export interface PomodoroConfig {
  focusMin: number
  breakMin: number
  rounds: number
}

export interface Pause {
  start: number
  end: number | null
}

export interface PomodoroRun {
  config: PomodoroConfig
  startedAt: number
  pauses: Pause[]
}

export type Phase = 'focus' | 'break' | 'done'

export interface PomodoroStatus {
  phase: Phase
  /** 第幾輪（1 開始）；done 時為最後一輪 */
  round: number
  /** 本階段剩下的毫秒數 */
  remainingMs: number
  /** 本階段總長度 */
  phaseMs: number
  /** 已經完成的專注輪數 */
  completedFocusRounds: number
  paused: boolean
  /** 扣掉暫停後實際經過的毫秒數 */
  elapsedMs: number
}

export const PRESETS: { label: string; config: PomodoroConfig }[] = [
  { label: '25 + 5', config: { focusMin: 25, breakMin: 5, rounds: 4 } },
  { label: '50 + 10', config: { focusMin: 50, breakMin: 10, rounds: 2 } },
]

export function normalizeConfig(c: PomodoroConfig): PomodoroConfig {
  const clamp = (n: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo)))
  return {
    focusMin: clamp(c.focusMin, 1, 180),
    breakMin: clamp(c.breakMin, 0, 60),
    rounds: clamp(c.rounds, 1, 12),
  }
}

export function pausedMs(pauses: Pause[], now: number): number {
  return pauses.reduce((sum, p) => {
    const end = p.end ?? now
    return sum + Math.max(0, Math.min(end, now) - p.start)
  }, 0)
}

export function totalMs(c: PomodoroConfig): number {
  return (c.rounds * c.focusMin + (c.rounds - 1) * c.breakMin) * 60_000
}

export function pomodoroStatus(run: PomodoroRun, now: number): PomodoroStatus {
  const c = normalizeConfig(run.config)
  const focusMs = c.focusMin * 60_000
  const breakMs = c.breakMin * 60_000
  const paused = run.pauses.some((p) => p.end === null)
  // 「現在」早於開始時間（例如裝置時間被調過）時，視為剛開始
  const elapsed = Math.max(0, now - run.startedAt - pausedMs(run.pauses, now))

  let t = elapsed
  for (let round = 1; round <= c.rounds; round++) {
    if (t < focusMs) {
      return {
        phase: 'focus',
        round,
        remainingMs: focusMs - t,
        phaseMs: focusMs,
        completedFocusRounds: round - 1,
        paused,
        elapsedMs: elapsed,
      }
    }
    t -= focusMs
    if (round === c.rounds) break
    if (t < breakMs) {
      return {
        phase: 'break',
        round,
        remainingMs: breakMs - t,
        phaseMs: breakMs,
        completedFocusRounds: round,
        paused,
        elapsedMs: elapsed,
      }
    }
    t -= breakMs
  }
  return {
    phase: 'done',
    round: c.rounds,
    remainingMs: 0,
    phaseMs: 0,
    completedFocusRounds: c.rounds,
    paused: false,
    elapsedMs: elapsed,
  }
}

export function pauseRun(run: PomodoroRun, now: number): PomodoroRun {
  if (run.pauses.some((p) => p.end === null)) return run
  return { ...run, pauses: [...run.pauses, { start: now, end: null }] }
}

export function resumeRun(run: PomodoroRun, now: number): PomodoroRun {
  return {
    ...run,
    pauses: run.pauses.map((p) => (p.end === null ? { ...p, end: now } : p)),
  }
}

export function formatMs(ms: number): string {
  const total = Math.ceil(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

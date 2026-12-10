// 礁狀態：把所有原始資料算成畫礁和統計需要的結果。
import {
  addDays,
  eachDay,
  minDate,
  monthEnd,
  monthStart,
  weekStart,
} from './dates'
import {
  bleachLevel,
  brightnessLevel,
  buildCheckMap,
  currentStreak,
  isDoneOn,
  isScheduled,
  longestStreak,
  segmentCount,
  type CheckMap,
} from './habits'
import type { CheckIn, FocusSession, Habit, LocalDate, Task } from './types'

/** 本週專注分鐘數的光點門檻，等級 0–5 */
export const GLOW_THRESHOLDS = [1, 50, 150, 300, 600]

export interface CoralState {
  habitId: string
  name: string
  shape: Habit['shape']
  color: Habit['color']
  privacy: Habit['privacy']
  segments: number
  currentStreak: number
  longestStreak: number
  brightness: number
  bleach: number
  petrified: boolean
  doneToday: boolean
  scheduledToday: boolean
}

export interface ReefState {
  today: LocalDate
  corals: CoralState[]
  reefStreak: number
  reefLongestStreak: number
  fish: number
  weekFocusMinutes: number
  glow: number
}

export function glowLevel(minutes: number): number {
  let level = 0
  for (const t of GLOW_THRESHOLDS) if (minutes >= t) level++
  return level
}

/** 本週（星期一到星期日）的專注分鐘數 */
export function weekFocusMinutes(sessions: FocusSession[], today: LocalDate): number {
  const start = weekStart(today)
  const end = addDays(start, 6)
  return sessions
    .filter((s) => s.date >= start && s.date <= end)
    .reduce((sum, s) => sum + s.minutes, 0)
}

/** 某一天對整片礁來說的狀態：沒有排定 / 全部完成 / 未全部完成 */
function reefDayStatus(
  habits: Habit[],
  checks: CheckMap,
  date: LocalDate,
): 'none' | 'done' | 'missed' {
  const scheduled = habits.filter((h) => isScheduled(h, date))
  if (scheduled.length === 0) return 'none'
  return scheduled.every((h) => isDoneOn(h, checks, date)) ? 'done' : 'missed'
}

function earliestCreated(habits: Habit[]): LocalDate | null {
  if (habits.length === 0) return null
  return habits.reduce((m, h) => minDate(m, h.createdDate), habits[0].createdDate)
}

/** 整片礁的目前連勝。封存的習慣不算進來。 */
export function reefStreak(habits: Habit[], checks: CheckMap, today: LocalDate): number {
  const active = habits.filter((h) => h.status === 'active')
  const start = earliestCreated(active)
  if (!start) return 0
  let d = today
  if (reefDayStatus(active, checks, d) === 'missed') d = addDays(d, -1)
  let streak = 0
  while (d >= start) {
    const s = reefDayStatus(active, checks, d)
    if (s === 'done') streak++
    else if (s === 'missed') break
    d = addDays(d, -1)
  }
  return streak
}

export function reefLongestStreak(habits: Habit[], checks: CheckMap, today: LocalDate): number {
  const active = habits.filter((h) => h.status === 'active')
  const start = earliestCreated(active)
  if (!start) return 0
  let best = 0
  let run = 0
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const s = reefDayStatus(active, checks, d)
    if (s === 'done') {
      run++
      best = Math.max(best, run)
    } else if (s === 'missed' && d !== today) {
      run = 0
    }
  }
  return best
}

export function computeReef(input: {
  habits: Habit[]
  checkIns: CheckIn[]
  tasks: Task[]
  sessions: FocusSession[]
  today: LocalDate
}): ReefState {
  const { habits, tasks, sessions, today } = input
  const checks = buildCheckMap(input.checkIns)
  const corals: CoralState[] = habits.map((h) => {
    const cur = currentStreak(h, checks, today)
    const petrified = h.status === 'archived'
    return {
      habitId: h.id,
      name: h.name,
      shape: h.shape,
      color: h.color,
      privacy: h.privacy,
      segments: segmentCount(h, checks, today),
      currentStreak: cur,
      longestStreak: longestStreak(h, checks, today),
      brightness: petrified ? 0 : brightnessLevel(cur),
      bleach: bleachLevel(h, checks, today),
      petrified,
      doneToday: isDoneOn(h, checks, today),
      scheduledToday: !petrified && isScheduled(h, today),
    }
  })
  const minutes = weekFocusMinutes(sessions, today)
  return {
    today,
    corals,
    reefStreak: reefStreak(habits, checks, today),
    reefLongestStreak: reefLongestStreak(habits, checks, today),
    fish: tasks.filter((t) => t.done).length,
    weekFocusMinutes: minutes,
    glow: glowLevel(minutes),
  }
}

// ───────── 統計 ─────────

export interface CompletionRate {
  habitId: string
  done: number
  scheduled: number
  /** 0–1，沒有排定日時為 null */
  rate: number | null
}

/**
 * 某段期間（到今天為止）的完成率。
 * 今天如果還沒完成，不算進分母，避免一早打開就看到完成率下降。
 */
export function completionRate(
  habit: Habit,
  checks: CheckMap,
  from: LocalDate,
  to: LocalDate,
  today: LocalDate,
): CompletionRate {
  let done = 0
  let scheduled = 0
  const end = minDate(to, today)
  for (let d = from; d <= end; d = addDays(d, 1)) {
    if (!isScheduled(habit, d)) continue
    const ok = isDoneOn(habit, checks, d)
    if (d === today && !ok) continue
    scheduled++
    if (ok) done++
  }
  return { habitId: habit.id, done, scheduled, rate: scheduled ? done / scheduled : null }
}

export function weekAndMonthRates(habits: Habit[], checkIns: CheckIn[], today: LocalDate) {
  const checks = buildCheckMap(checkIns)
  const ws = weekStart(today)
  return habits.map((h) => ({
    habit: h,
    week: completionRate(h, checks, ws, addDays(ws, 6), today),
    month: completionRate(h, checks, monthStart(today), monthEnd(today), today),
  }))
}

export interface CalendarDay {
  date: LocalDate
  /** 0–4；null 表示未來或沒有排定 */
  level: number | null
  ratio: number | null
}

/** 月曆：每天依完成比例分 0–4 級 */
export function monthCalendar(
  habits: Habit[],
  checkIns: CheckIn[],
  month: LocalDate,
  today: LocalDate,
): CalendarDay[] {
  const checks = buildCheckMap(checkIns)
  return eachDay(monthStart(month), monthEnd(month)).map((date) => {
    if (date > today) return { date, level: null, ratio: null }
    const scheduled = habits.filter((h) => isScheduled(h, date))
    if (scheduled.length === 0) return { date, level: null, ratio: null }
    const done = scheduled.filter((h) => isDoneOn(h, checks, date)).length
    const ratio = done / scheduled.length
    const level = ratio === 0 ? 0 : ratio < 0.34 ? 1 : ratio < 0.67 ? 2 : ratio < 1 ? 3 : 4
    return { date, level, ratio }
  })
}

/** 最近 N 天每天的專注分鐘數 */
export function dailyFocus(sessions: FocusSession[], today: LocalDate, days = 7) {
  const from = addDays(today, -(days - 1))
  return eachDay(from, today).map((date) => ({
    date,
    minutes: sessions.filter((s) => s.date === date).reduce((a, s) => a + s.minutes, 0),
  }))
}

/** 最近 N 週每週的專注分鐘數（週一開始） */
export function weeklyFocus(sessions: FocusSession[], today: LocalDate, weeks = 4) {
  const thisWeek = weekStart(today)
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(thisWeek, -7 * (weeks - 1 - i))
    const end = addDays(start, 6)
    return {
      weekStart: start,
      minutes: sessions
        .filter((s) => s.date >= start && s.date <= end)
        .reduce((a, s) => a + s.minutes, 0),
    }
  })
}

/** 每個綁定項目累計的專注分鐘數 */
export function focusByItem(sessions: FocusSession[]) {
  const map = new Map<string, { bindType: FocusSession['bindType']; bindId: string | null; minutes: number }>()
  for (const s of sessions) {
    const key = `${s.bindType}:${s.bindId ?? ''}`
    const cur = map.get(key) ?? { bindType: s.bindType, bindId: s.bindId, minutes: 0 }
    cur.minutes += s.minutes
    map.set(key, cur)
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes)
}

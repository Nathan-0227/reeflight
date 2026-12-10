// 習慣的規則：排定日、完成、連勝、白化、亮度、補打卡範圍。
import { addDays, diffDays, minDate, weekday } from './dates'
import type { CheckIn, Habit, LocalDate } from './types'

/** 可以補打卡的天數（今天加上前 7 天） */
export const BACKFILL_DAYS = 7

/** 亮度門檻：目前連勝 ≥ 門檻 就到下一級。等級 0–5 */
export const BRIGHTNESS_THRESHOLDS = [1, 3, 7, 14, 30]

/** 習慣的最後一個「有效」日期：封存的習慣到封存日為止 */
export function habitEndDate(habit: Habit, today: LocalDate): LocalDate {
  return habit.status === 'archived' && habit.archivedDate
    ? minDate(habit.archivedDate, today)
    : today
}

/** 這個日期是不是這個習慣的排定日 */
export function isScheduled(habit: Habit, date: LocalDate): boolean {
  if (date < habit.createdDate) return false
  if (habit.status === 'archived' && habit.archivedDate && date > habit.archivedDate) return false
  if (habit.frequency.type === 'daily') return true
  return habit.frequency.days.includes(weekday(date))
}

/** 給定當天的次數，是否算完成 */
export function isCompleteCount(habit: Habit, count: number): boolean {
  if (habit.kind === 'check') return count >= 1
  return count >= Math.max(1, habit.target)
}

/** 把打卡紀錄整理成 habitId → (date → count) */
export type CheckMap = Map<string, Map<LocalDate, number>>

export function buildCheckMap(checkIns: CheckIn[]): CheckMap {
  const map: CheckMap = new Map()
  for (const c of checkIns) {
    let inner = map.get(c.habitId)
    if (!inner) {
      inner = new Map()
      map.set(c.habitId, inner)
    }
    inner.set(c.date, c.count)
  }
  return map
}

export function countOn(checks: CheckMap, habitId: string, date: LocalDate): number {
  return checks.get(habitId)?.get(date) ?? 0
}

export function isDoneOn(habit: Habit, checks: CheckMap, date: LocalDate): boolean {
  return isCompleteCount(habit, countOn(checks, habit.id, date))
}

/**
 * 目前連勝：從今天往回數連續「排定且完成」的排定日。
 * 今天排定但還沒完成，不會打斷連勝（改從昨天開始數）。
 */
export function currentStreak(habit: Habit, checks: CheckMap, today: LocalDate): number {
  const end = habitEndDate(habit, today)
  let d = end
  if (d === today && isScheduled(habit, d) && !isDoneOn(habit, checks, d)) d = addDays(d, -1)
  let streak = 0
  while (d >= habit.createdDate) {
    if (isScheduled(habit, d)) {
      if (isDoneOn(habit, checks, d)) streak++
      else break
    }
    d = addDays(d, -1)
  }
  return streak
}

/** 最長連勝（歷史上最長的一段） */
export function longestStreak(habit: Habit, checks: CheckMap, today: LocalDate): number {
  const end = habitEndDate(habit, today)
  let best = 0
  let run = 0
  for (let d = habit.createdDate; d <= end; d = addDays(d, 1)) {
    if (!isScheduled(habit, d)) continue
    if (isDoneOn(habit, checks, d)) {
      run++
      if (run > best) best = run
    } else if (d !== today) {
      run = 0
    }
  }
  return best
}

/** 珊瑚節數：「排定且完成」的日子總數 */
export function segmentCount(habit: Habit, checks: CheckMap, today: LocalDate): number {
  const end = habitEndDate(habit, today)
  let n = 0
  const inner = checks.get(habit.id)
  if (!inner) return 0
  for (const [date, count] of inner) {
    if (date > end) continue
    if (isScheduled(habit, date) && isCompleteCount(habit, count)) n++
  }
  return n
}

/**
 * 白化等級 0–3：看今天之前（不含今天）最近的排定日，
 * 連續沒完成幾天（3 天以上都算 3）。完成一次就恢復成 0。
 */
export function bleachLevel(habit: Habit, checks: CheckMap, today: LocalDate): number {
  if (habit.status === 'archived') return 0
  let missed = 0
  let d = addDays(today, -1)
  while (d >= habit.createdDate && missed < 3) {
    if (isScheduled(habit, d)) {
      if (isDoneOn(habit, checks, d)) break
      missed++
    }
    d = addDays(d, -1)
  }
  return missed
}

/** 依目前連勝算亮度等級 0–5 */
export function brightnessLevel(streak: number): number {
  let level = 0
  for (const t of BRIGHTNESS_THRESHOLDS) if (streak >= t) level++
  return level
}

/** 這個日期能不能打卡或修改：今天與前 7 天 */
export function canEditDate(today: LocalDate, date: LocalDate): boolean {
  const diff = diffDays(date, today)
  return diff >= 0 && diff <= BACKFILL_DAYS
}

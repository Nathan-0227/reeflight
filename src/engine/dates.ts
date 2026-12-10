// 本地日期字串（YYYY-MM-DD）的工具函式。
// 內部用 UTC 運算，避免夏令時間造成某天不是 24 小時的問題。
import type { LocalDate } from './types'

const DAY_MS = 86_400_000

function toUtcMs(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function fromUtcMs(ms: number): LocalDate {
  const dt = new Date(ms)
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 把一個 Date 轉成裝置本地時區的日期字串 */
export function toLocalDate(dt: Date): LocalDate {
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(date: LocalDate, n: number): LocalDate {
  return fromUtcMs(toUtcMs(date) + n * DAY_MS)
}

/** b - a 的天數 */
export function diffDays(a: LocalDate, b: LocalDate): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS)
}

/** 0 = 星期日 … 6 = 星期六 */
export function weekday(date: LocalDate): number {
  return new Date(toUtcMs(date)).getUTCDay()
}

/** 該日期所在週的星期一 */
export function weekStart(date: LocalDate): LocalDate {
  const wd = weekday(date)
  return addDays(date, wd === 0 ? -6 : 1 - wd)
}

export function monthStart(date: LocalDate): LocalDate {
  return date.slice(0, 8) + '01'
}

export function monthEnd(date: LocalDate): LocalDate {
  const [y, m] = date.split('-').map(Number)
  return fromUtcMs(Date.UTC(y, m, 0))
}

/** 從 from 到 to（含兩端）的每一天 */
export function eachDay(from: LocalDate, to: LocalDate): LocalDate[] {
  const out: LocalDate[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

export function minDate(a: LocalDate, b: LocalDate): LocalDate {
  return a < b ? a : b
}

export function maxDate(a: LocalDate, b: LocalDate): LocalDate {
  return a > b ? a : b
}

export function isValidLocalDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  return fromUtcMs(toUtcMs(s)) === s
}

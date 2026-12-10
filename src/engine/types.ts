// 礁引擎使用的資料型別。日期一律是本地日期字串 YYYY-MM-DD。

export type LocalDate = string

export type HabitKind = 'check' | 'count'
export type Privacy = 'private' | 'friends' | 'public'
export type CoralShape = 'branch' | 'fan' | 'brain' | 'tube'
export type CoralColor =
  | 'pink'
  | 'coral'
  | 'amber'
  | 'lime'
  | 'teal'
  | 'cyan'
  | 'violet'
  | 'magenta'

/** 頻率：每天，或指定星期幾（0 = 星期日 … 6 = 星期六） */
export type Frequency = { type: 'daily' } | { type: 'weekdays'; days: number[] }

export interface Habit {
  id: string
  name: string
  kind: HabitKind
  /** 次數型的目標次數；完成型固定為 1 */
  target: number
  frequency: Frequency
  shape: CoralShape
  color: CoralColor
  privacy: Privacy
  status: 'active' | 'archived'
  createdDate: LocalDate
  archivedDate: LocalDate | null
}

export interface CheckIn {
  habitId: string
  date: LocalDate
  count: number
}

export interface Task {
  id: string
  title: string
  dueDate: LocalDate | null
  tags: string[]
  note: string
  done: boolean
  doneAt: number | null
  createdAt: number
}

export interface ImportantDate {
  id: string
  name: string
  date: LocalDate
}

export type BindType = 'habit' | 'task' | 'none'

export interface FocusSession {
  id: string
  startedAt: number
  date: LocalDate
  minutes: number
  bindType: BindType
  bindId: string | null
}

import { describe, expect, it } from 'vitest'
import {
  addDays,
  bleachLevel,
  brightnessLevel,
  buildCheckMap,
  buildSnapshot,
  canEditDate,
  computeReef,
  currentStreak,
  diffDays,
  isScheduled,
  isCompleteCount,
  longestStreak,
  monthCalendar,
  normalizeFriendCode,
  pauseRun,
  pomodoroStatus,
  resumeRun,
  segmentCount,
  weekFocusMinutes,
  weekStart,
  weekAndMonthRates,
  type CheckIn,
  type FocusSession,
  type Habit,
  type Task,
} from './index'

// 2026-12-07 是星期一
const MON = '2026-12-07'

function habit(over: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    name: '運動',
    kind: 'check',
    target: 1,
    frequency: { type: 'daily' },
    shape: 'branch',
    color: 'pink',
    privacy: 'private',
    status: 'active',
    createdDate: '2026-11-01',
    archivedDate: null,
    ...over,
  }
}

const checks = (habitId: string, dates: string[], count = 1): CheckIn[] =>
  dates.map((date) => ({ habitId, date, count }))

function days(from: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(from, i))
}

describe('日期工具', () => {
  it('跨月、跨年、閏年', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(diffDays('2026-12-25', '2027-01-01')).toBe(7)
  })
  it('週一為一週的開始', () => {
    expect(weekStart('2026-12-13')).toBe(MON) // 星期日
    expect(weekStart(MON)).toBe(MON)
    expect(weekStart('2026-12-10')).toBe(MON)
  })
})

describe('排定日', () => {
  it('每天的習慣在建立日之後每天都排定', () => {
    const h = habit({ createdDate: MON })
    expect(isScheduled(h, addDays(MON, -1))).toBe(false)
    expect(isScheduled(h, MON)).toBe(true)
  })
  it('指定星期幾只有那幾天排定', () => {
    const h = habit({ frequency: { type: 'weekdays', days: [1, 3, 5] } })
    expect(isScheduled(h, MON)).toBe(true)
    expect(isScheduled(h, addDays(MON, 1))).toBe(false)
    expect(isScheduled(h, addDays(MON, 2))).toBe(true)
  })
  it('封存之後的日子不排定', () => {
    const h = habit({ status: 'archived', archivedDate: MON })
    expect(isScheduled(h, MON)).toBe(true)
    expect(isScheduled(h, addDays(MON, 1))).toBe(false)
  })
})

describe('完成判斷', () => {
  it('完成型：打卡一次就完成', () => {
    expect(isCompleteCount(habit(), 0)).toBe(false)
    expect(isCompleteCount(habit(), 1)).toBe(true)
  })
  it('次數型：剛好達標、超過、不到', () => {
    const h = habit({ kind: 'count', target: 8 })
    expect(isCompleteCount(h, 7)).toBe(false)
    expect(isCompleteCount(h, 8)).toBe(true)
    expect(isCompleteCount(h, 10)).toBe(true)
  })
})

describe('習慣連勝', () => {
  const today = '2026-12-10'
  it('今天還沒完成不會打斷連勝', () => {
    const map = buildCheckMap(checks('h1', ['2026-12-07', '2026-12-08', '2026-12-09']))
    expect(currentStreak(habit(), map, today)).toBe(3)
  })
  it('今天完成會加一', () => {
    const map = buildCheckMap(checks('h1', ['2026-12-08', '2026-12-09', today]))
    expect(currentStreak(habit(), map, today)).toBe(3)
  })
  it('昨天沒做就斷掉', () => {
    const map = buildCheckMap(checks('h1', ['2026-12-07', '2026-12-08']))
    expect(currentStreak(habit(), map, today)).toBe(0)
  })
  it('沒排定的日子直接跳過', () => {
    // 一三五：12/2(三) 12/4(五) 12/7(一) 12/9(三)；今天 12/10(四) 不排定
    const h = habit({ frequency: { type: 'weekdays', days: [1, 3, 5] } })
    const map = buildCheckMap(checks('h1', ['2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09']))
    expect(currentStreak(h, map, today)).toBe(4)
  })
  it('跨年', () => {
    const h = habit({ createdDate: '2026-12-25' })
    const map = buildCheckMap(checks('h1', days('2026-12-25', 10)))
    expect(currentStreak(h, map, '2027-01-03')).toBe(10)
  })
  it('閏年 2 月 29 日', () => {
    const h = habit({ createdDate: '2028-02-27' })
    const map = buildCheckMap(checks('h1', ['2028-02-27', '2028-02-28', '2028-02-29', '2028-03-01']))
    expect(currentStreak(h, map, '2028-03-01')).toBe(4)
  })
  it('次數型沒達標的日子會斷掉', () => {
    const h = habit({ kind: 'count', target: 3 })
    const map = buildCheckMap([
      { habitId: 'h1', date: '2026-12-08', count: 3 },
      { habitId: 'h1', date: '2026-12-09', count: 2 },
    ])
    expect(currentStreak(h, map, today)).toBe(0)
  })
  it('補登打卡後連勝與最長連勝重新計算', () => {
    const before = checks('h1', ['2026-12-05', '2026-12-06', '2026-12-08', '2026-12-09'])
    const m1 = buildCheckMap(before)
    expect(currentStreak(habit(), m1, today)).toBe(2)
    expect(longestStreak(habit(), m1, today)).toBe(2)
    const m2 = buildCheckMap([...before, ...checks('h1', ['2026-12-07'])])
    expect(currentStreak(habit(), m2, today)).toBe(5)
    expect(longestStreak(habit(), m2, today)).toBe(5)
  })
  it('最長連勝記得過去較長的一段', () => {
    const map = buildCheckMap(checks('h1', [...days('2026-11-01', 10), '2026-12-09']))
    expect(longestStreak(habit(), map, today)).toBe(10)
    expect(currentStreak(habit(), map, today)).toBe(1)
  })
})

describe('補打卡範圍', () => {
  const today = '2026-12-10'
  it('今天、第 7 天可以；第 8 天、未來不行', () => {
    expect(canEditDate(today, today)).toBe(true)
    expect(canEditDate(today, '2026-12-03')).toBe(true)
    expect(canEditDate(today, '2026-12-02')).toBe(false)
    expect(canEditDate(today, '2026-12-11')).toBe(false)
  })
})

describe('白化', () => {
  const today = '2026-12-10'
  it('連續錯過 1、2、3、4 天', () => {
    const base = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']
    const map0 = buildCheckMap(checks('h1', [...base, '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']))
    expect(bleachLevel(habit(), map0, today)).toBe(0)
    const map1 = buildCheckMap(checks('h1', [...base, '2026-12-06', '2026-12-07', '2026-12-08']))
    expect(bleachLevel(habit(), map1, today)).toBe(1)
    const map2 = buildCheckMap(checks('h1', [...base, '2026-12-06', '2026-12-07']))
    expect(bleachLevel(habit(), map2, today)).toBe(2)
    const map3 = buildCheckMap(checks('h1', [...base, '2026-12-06']))
    expect(bleachLevel(habit(), map3, today)).toBe(3)
    const map4 = buildCheckMap(checks('h1', base))
    expect(bleachLevel(habit(), map4, today)).toBe(3)
  })
  it('完成一次就恢復', () => {
    const map = buildCheckMap(checks('h1', ['2026-12-01', '2026-12-09']))
    expect(bleachLevel(habit(), map, today)).toBe(0)
  })
  it('今天還沒做不算白化', () => {
    const map = buildCheckMap(checks('h1', ['2026-12-09']))
    expect(bleachLevel(habit(), map, today)).toBe(0)
  })
  it('剛建立的習慣不會白化', () => {
    expect(bleachLevel(habit({ createdDate: today }), buildCheckMap([]), today)).toBe(0)
  })
  it('白化不會減少節數', () => {
    const map = buildCheckMap(checks('h1', ['2026-12-01', '2026-12-02']))
    expect(segmentCount(habit(), map, today)).toBe(2)
  })
})

describe('亮度', () => {
  it('依連勝分級', () => {
    expect([0, 1, 2, 3, 6, 7, 13, 14, 29, 30, 100].map(brightnessLevel)).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5,
    ])
  })
})

describe('整片礁', () => {
  const today = '2026-12-10'
  const a = habit({ id: 'a', createdDate: MON })
  const b = habit({ id: 'b', createdDate: MON, frequency: { type: 'weekdays', days: [1] } })
  const task = (id: string, done: boolean): Task => ({
    id,
    title: id,
    dueDate: null,
    tags: [],
    note: '',
    done,
    doneAt: null,
    createdAt: 0,
  })

  it('全部完成才算一天；部分完成會斷', () => {
    const reef = computeReef({
      habits: [a, b],
      checkIns: [
        ...checks('a', ['2026-12-07', '2026-12-08', '2026-12-09']),
        ...checks('b', ['2026-12-07']),
      ],
      tasks: [],
      sessions: [],
      today,
    })
    expect(reef.reefStreak).toBe(3)
    const reef2 = computeReef({
      habits: [a, b],
      checkIns: checks('a', ['2026-12-07', '2026-12-08', '2026-12-09']),
      tasks: [],
      sessions: [],
      today,
    })
    expect(reef2.reefStreak).toBe(2)
  })

  it('沒有排定任何習慣的日子直接跳過', () => {
    const weekly = habit({ id: 'w', createdDate: '2026-11-30', frequency: { type: 'weekdays', days: [1] } })
    const reef = computeReef({
      habits: [weekly],
      checkIns: checks('w', ['2026-11-30', '2026-12-07']),
      tasks: [],
      sessions: [],
      today,
    })
    expect(reef.reefStreak).toBe(2)
  })

  it('封存的習慣是石化狀態，而且不影響整片礁的連勝', () => {
    const archived = habit({ id: 'x', createdDate: MON, status: 'archived', archivedDate: '2026-12-08' })
    const reef = computeReef({
      habits: [a, archived],
      checkIns: checks('a', ['2026-12-07', '2026-12-08', '2026-12-09']),
      tasks: [],
      sessions: [],
      today,
    })
    expect(reef.reefStreak).toBe(3)
    const x = reef.corals.find((c) => c.habitId === 'x')!
    expect(x.petrified).toBe(true)
    expect(x.brightness).toBe(0)
    expect(x.bleach).toBe(0)
  })

  it('魚的數量：完成、取消完成、刪除', () => {
    const base = { habits: [], checkIns: [], sessions: [], today }
    expect(computeReef({ ...base, tasks: [task('1', true), task('2', true)] }).fish).toBe(2)
    expect(computeReef({ ...base, tasks: [task('1', true), task('2', false)] }).fish).toBe(1)
    expect(computeReef({ ...base, tasks: [task('1', true)] }).fish).toBe(1)
  })

  it('本週光點：星期一和星期日的邊界', () => {
    const s = (date: string, minutes: number): FocusSession => ({
      id: date,
      startedAt: 0,
      date,
      minutes,
      bindType: 'none',
      bindId: null,
    })
    const sessions = [s('2026-12-06', 100), s(MON, 25), s('2026-12-13', 50), s('2026-12-14', 999)]
    expect(weekFocusMinutes(sessions, '2026-12-13')).toBe(75)
    expect(weekFocusMinutes(sessions, MON)).toBe(75)
    expect(computeReef({ habits: [], checkIns: [], tasks: [], sessions, today: MON }).glow).toBe(2)
  })
})

describe('統計', () => {
  it('完成率：今天還沒完成不算進分母', () => {
    const h = habit({ createdDate: MON })
    const [r] = weekAndMonthRates([h], checks('h1', ['2026-12-07', '2026-12-09']), '2026-12-10')
    expect(r.week).toMatchObject({ done: 2, scheduled: 3 })
  })
  it('月曆：未來與沒有排定的日子是 null', () => {
    const h = habit({ createdDate: '2026-12-05' })
    const cal = monthCalendar([h], checks('h1', ['2026-12-05']), '2026-12-10', '2026-12-10')
    expect(cal).toHaveLength(31)
    expect(cal[0].level).toBeNull()
    expect(cal[4].level).toBe(4)
    expect(cal[5].level).toBe(0)
    expect(cal[20].level).toBeNull()
  })
})

describe('番茄鐘狀態機', () => {
  const config = { focusMin: 25, breakMin: 5, rounds: 2 }
  const M = 60_000
  const run = { config, startedAt: 1_000_000, pauses: [] }

  it('一般進行', () => {
    const s = pomodoroStatus(run, run.startedAt + 10 * M)
    expect(s).toMatchObject({ phase: 'focus', round: 1, remainingMs: 15 * M, completedFocusRounds: 0 })
  })
  it('進入休息、跨輪', () => {
    expect(pomodoroStatus(run, run.startedAt + 26 * M)).toMatchObject({
      phase: 'break',
      round: 1,
      remainingMs: 4 * M,
      completedFocusRounds: 1,
    })
    expect(pomodoroStatus(run, run.startedAt + 31 * M)).toMatchObject({ phase: 'focus', round: 2 })
  })
  it('全部結束（最後一輪後沒有休息）', () => {
    expect(pomodoroStatus(run, run.startedAt + 55 * M)).toMatchObject({
      phase: 'done',
      completedFocusRounds: 2,
    })
  })
  it('暫停與繼續', () => {
    let r = pauseRun(run, run.startedAt + 10 * M)
    const paused = pomodoroStatus(r, run.startedAt + 40 * M)
    expect(paused).toMatchObject({ phase: 'focus', paused: true, remainingMs: 15 * M })
    r = resumeRun(r, run.startedAt + 40 * M)
    expect(pomodoroStatus(r, run.startedAt + 45 * M)).toMatchObject({
      phase: 'focus',
      paused: false,
      remainingMs: 10 * M,
    })
  })
  it('現在時間早於開始時間時視為剛開始', () => {
    expect(pomodoroStatus(run, run.startedAt - 5 * M)).toMatchObject({
      phase: 'focus',
      round: 1,
      remainingMs: 25 * M,
    })
  })
})

describe('礁快照', () => {
  const today = '2026-12-10'
  const reef = computeReef({
    habits: [
      habit({ id: 'p', name: '看心理師', privacy: 'private' }),
      habit({ id: 'f', name: '讀書', privacy: 'friends' }),
      habit({ id: 'u', name: '運動', privacy: 'public' }),
    ],
    checkIns: [],
    tasks: [],
    sessions: [],
    today,
  })
  it('好友看得到好友可見和公開的名稱，私人的看不到', () => {
    const snap = buildSnapshot(reef, 'friends')
    expect(snap.corals.map((c) => c.name)).toEqual([null, '讀書', '運動'])
    expect(JSON.stringify(snap)).not.toContain('看心理師')
    expect(JSON.stringify(snap)).not.toContain('"p"')
  })
  it('公開連結只看得到公開的名稱', () => {
    const snap = buildSnapshot(reef, 'public')
    expect(snap.corals.map((c) => c.name)).toEqual([null, null, '運動'])
  })
})

describe('好友代碼', () => {
  it('接受前綴、小寫與空白', () => {
    expect(normalizeFriendCode('reef-7k2qx9')).toBe('7K2QX9')
    expect(normalizeFriendCode(' 7K2 QX9 ')).toBe('7K2QX9')
    expect(normalizeFriendCode('REEF-0O1')).toBeNull()
  })
})

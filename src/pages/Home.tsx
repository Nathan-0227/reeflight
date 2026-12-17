// 首頁：礁、今日清單、重要日期倒數
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { setCheckIn, setTaskDone } from '../data/personal'
import type { VisitorFish } from '../components/Reef'
import { ReefView } from '../components/ReefView'
import { Empty, Section, errorText, reefToView, useToast } from '../components/ui'
import { coralFill } from '../components/coral'
import { addDays, canEditDate, diffDays, isScheduled, BACKFILL_DAYS, type Habit, type LocalDate } from '../engine'
import { useProfiles } from '../data/useProfiles'

const WD = ['日', '一', '二', '三', '四', '五', '六']

export default function Home() {
  const { uid, today, habits, checkIns, tasks, dates, reef, ready, encouragements } = useData()
  const toast = useToast()
  const [day, setDay] = useState<LocalDate>(today)
  const viewDay = canEditDate(today, day) ? day : today

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of checkIns) if (c.date === viewDay) m.set(c.habitId, c.count)
    return m
  }, [checkIns, viewDay])

  const dayHabits = habits.filter((h) => h.status === 'active' && isScheduled(h, viewDay))
  const todayTasks = tasks
    .filter((t) => !t.done && t.dueDate && t.dueDate <= today)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
  const upcoming = dates.filter((d) => d.date >= today).slice(0, 6)

  // 7 天內、沒被檢舉的鼓勵小魚會在礁上游
  const fishSenders = useProfiles(encouragements.map((e) => e.from))
  const visitors: VisitorFish[] = encouragements
    .filter((e) => !e.reported && Date.now() - e.createdAt < 7 * 86_400_000)
    .map((e) => ({
      id: e.id,
      label: `${fishSenders.get(e.from)?.displayName ?? '好友'} 送來的鼓勵小魚`,
      message: e.message,
    }))

  const coralViews = useMemo(() => reefToView(reef), [reef])

  const doneCount = dayHabits.filter((h) => {
    const c = counts.get(h.id) ?? 0
    return h.kind === 'check' ? c >= 1 : c >= h.target
  }).length

  const change = async (h: Habit, next: number) => {
    try {
      await setCheckIn(uid, h.id, viewDay, Math.max(0, next))
    } catch (e) {
      toast(errorText(e))
    }
  }

  return (
    <div>
      <ReefView
        fullscreenLink
        corals={coralViews}
        fish={reef.fish}
        glow={reef.glow}
        visitors={visitors}
        emptyHint="建立第一個習慣，種下第一株珊瑚 🌱"
      />

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Stat label="整片礁連勝" value={`${reef.reefStreak} 天`} />
        <Stat label="礁邊的魚" value={`${reef.fish} 隻`} />
        <Stat label="本週專注" value={`${reef.weekFocusMinutes} 分`} />
      </div>

      {upcoming.length > 0 && (
        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {upcoming.map((d) => {
            const left = diffDays(today, d.date)
            return (
              <div key={d.id} className="glass min-w-[8.5rem] shrink-0 rounded-2xl px-3.5 py-2.5">
                <div className="truncate text-xs text-cyan-100/60">{d.name}</div>
                <div className="mt-0.5 text-lg font-semibold text-cyan-50">
                  {left === 0 ? '就是今天！' : (
                    <>
                      還剩 <span className="text-amber-200">{left}</span> 天
                    </>
                  )}
                </div>
                <div className="text-[11px] text-cyan-100/40">{d.date.slice(5).replace('-', '/')}</div>
              </div>
            )
          })}
        </div>
      )}

      <Section
        title={viewDay === today ? `今天 · ${doneCount}/${dayHabits.length} 完成` : `補打卡 · ${viewDay.slice(5).replace('-', '/')}`}
        action={
          <Link to="/habits" className="text-xs text-cyan-300/80">
            管理習慣 ›
          </Link>
        }
      >
        <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1">
          {Array.from({ length: BACKFILL_DAYS + 1 }, (_, i) => addDays(today, -i)).map((d) => (
            <button
              key={d}
              className="chip shrink-0 !px-2.5"
              aria-pressed={d === viewDay}
              onClick={() => setDay(d)}
              title={d}
            >
              {d === today ? '今天' : `${WD[new Date(d + 'T00:00').getDay()]} ${Number(d.slice(8))}`}
            </button>
          ))}
        </div>

        {!ready ? (
          <div className="h-24 animate-pulse rounded-2xl bg-cyan-200/5" />
        ) : habits.length === 0 ? (
          <Empty icon="🌱">
            海底還空空的。
            <br />
            <Link to="/habits?new=1" className="btn btn-primary mt-4">
              建立第一個習慣
            </Link>
          </Empty>
        ) : dayHabits.length === 0 ? (
          <Empty icon="🌊">這天沒有排定的習慣，好好休息。</Empty>
        ) : (
          <ul className="space-y-2">
            {dayHabits.map((h) => {
              const c = counts.get(h.id) ?? 0
              const done = h.kind === 'check' ? c >= 1 : c >= h.target
              const coral = reef.corals.find((x) => x.habitId === h.id)
              return (
                <li key={h.id} className={`glass flex items-center gap-3 rounded-2xl px-3.5 py-3 transition ${done ? 'border-cyan-300/30' : ''}`}>
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{
                      background: coralFill(h.color, coral?.bleach ?? 0, false),
                      boxShadow: done ? `0 0 10px ${coralFill(h.color, 0, false)}` : 'none',
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className={`truncate ${done ? 'text-cyan-50' : 'text-cyan-50/90'}`}>{h.name}</div>
                    <div className="text-xs text-cyan-100/45">
                      {h.kind === 'count' ? `${c} / ${h.target} 次` : done ? '完成了 ✨' : '還沒完成'}
                      {coral && coral.currentStreak > 0 ? ` · 連勝 ${coral.currentStreak} 天` : ''}
                    </div>
                  </div>
                  {h.kind === 'check' ? (
                    <button
                      className={`flex h-10 w-10 items-center justify-center rounded-full border text-lg transition ${
                        done ? 'border-transparent bg-gradient-to-br from-teal-300 to-cyan-300 text-[#02192b] shadow-[0_0_16px_rgba(94,231,255,0.5)]' : 'border-cyan-300/30 text-transparent'
                      }`}
                      onClick={() => change(h, done ? 0 : 1)}
                      aria-label={done ? `取消打卡：${h.name}` : `打卡：${h.name}`}
                    >
                      ✓
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button className="h-9 w-9 rounded-full border border-cyan-300/25 text-cyan-100/70" onClick={() => change(h, c - 1)} disabled={c === 0} aria-label={`${h.name} 減一`}>
                        −
                      </button>
                      <button
                        className={`h-10 w-10 rounded-full text-lg font-semibold transition ${done ? 'bg-gradient-to-br from-teal-300 to-cyan-300 text-[#02192b] shadow-[0_0_16px_rgba(94,231,255,0.5)]' : 'bg-cyan-300/15 text-cyan-50'}`}
                        onClick={() => change(h, c + 1)}
                        aria-label={`${h.name} 加一`}
                      >
                        +1
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      {viewDay === today && (
        <Section
          title="今天到期的任務"
          action={
            <Link to="/tasks" className="text-xs text-cyan-300/80">
              全部任務 ›
            </Link>
          }
        >
          {todayTasks.length === 0 ? (
            <p className="px-1 text-sm text-cyan-100/45">沒有今天到期或過期的任務。</p>
          ) : (
            <ul className="space-y-2">
              {todayTasks.map((t) => {
                const overdue = (t.dueDate ?? '') < today
                return (
                  <li key={t.id} className="glass flex items-center gap-3 rounded-2xl px-3.5 py-3">
                    <button
                      className="h-6 w-6 shrink-0 rounded-md border border-cyan-300/40"
                      onClick={() => setTaskDone(uid, t.id, true).then(() => toast('🐠 一隻魚游進了你的礁')).catch((e) => toast(errorText(e)))}
                      aria-label={`完成任務：${t.title}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{t.title}</div>
                      <div className={`text-xs ${overdue ? 'text-pink-300' : 'text-cyan-100/45'}`}>
                        {overdue ? `已過期 · ${t.dueDate}` : '今天到期'}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass rounded-2xl px-2 py-2.5">
      <div className="text-base font-semibold text-cyan-50">{value}</div>
      <div className="text-[11px] text-cyan-100/50">{label}</div>
    </div>
  )
}

// 統計：完成率、專注分鐘、月曆
import { useMemo, useState } from 'react'
import { useData } from '../data/DataProvider'
import { Empty, Section } from '../components/ui'
import { coralFill } from '../components/coral'
import {
  addDays,
  dailyFocus,
  focusByItem,
  monthCalendar,
  monthStart,
  weekAndMonthRates,
  weekday,
  weeklyFocus,
} from '../engine'

const WD = ['日', '一', '二', '三', '四', '五', '六']

export default function Stats() {
  const { habits, checkIns, sessions, tasks, today } = useData()
  const [range, setRange] = useState<'week' | 'month'>('week')
  const [month, setMonth] = useState(monthStart(today))

  const rates = useMemo(() => weekAndMonthRates(habits.filter((h) => h.status === 'active'), checkIns, today), [habits, checkIns, today])
  const daily = useMemo(() => dailyFocus(sessions, today, 7), [sessions, today])
  const weekly = useMemo(() => weeklyFocus(sessions, today, 4), [sessions, today])
  const byItem = useMemo(() => focusByItem(sessions), [sessions])
  const calendar = useMemo(() => monthCalendar(habits, checkIns, month, today), [habits, checkIns, month, today])
  const maxDaily = Math.max(25, ...daily.map((d) => d.minutes))
  const maxWeekly = Math.max(60, ...weekly.map((d) => d.minutes))

  const itemName = (t: string, id: string | null) =>
    t === 'none'
      ? '自由專注'
      : t === 'habit'
        ? `🪸 ${habits.find((h) => h.id === id)?.name ?? '已刪除的習慣'}`
        : `🐠 ${tasks.find((x) => x.id === id)?.title ?? '已刪除的任務'}`

  const shiftMonth = (n: number) => {
    const [y, m] = month.split('-').map(Number)
    const d = new Date(y, m - 1 + n, 1)
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`)
  }
  const lead = (weekday(calendar[0].date) + 6) % 7

  return (
    <div className="pt-2">
      <h1 className="text-xl font-semibold">統計</h1>

      <Section
        title="習慣完成率"
        action={
          <div className="flex gap-1">
            <button className="chip !py-0.5 text-xs" aria-pressed={range === 'week'} onClick={() => setRange('week')}>
              本週
            </button>
            <button className="chip !py-0.5 text-xs" aria-pressed={range === 'month'} onClick={() => setRange('month')}>
              本月
            </button>
          </div>
        }
      >
        {rates.length === 0 ? (
          <Empty icon="🪸">還沒有習慣。</Empty>
        ) : (
          <ul className="glass space-y-3 rounded-2xl p-4">
            {rates.map(({ habit, week, month: mo }) => {
              const r = range === 'week' ? week : mo
              const pct = r.rate === null ? null : Math.round(r.rate * 100)
              return (
                <li key={habit.id}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="truncate">{habit.name}</span>
                    <span className="shrink-0 text-cyan-100/60">{pct === null ? '—' : `${pct}%（${r.done}/${r.scheduled}）`}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-cyan-100/10">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct ?? 0}%`, background: coralFill(habit.color, 0, false), boxShadow: `0 0 8px ${coralFill(habit.color, 0, false)}` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      <Section title="每天專注分鐘（最近 7 天）">
        <div className="glass flex h-40 items-end gap-2 rounded-2xl px-4 pb-3 pt-6">
          {daily.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] text-cyan-100/60">{d.minutes || ''}</span>
              <div
                className="w-full rounded-t-md bg-gradient-to-t from-teal-400/50 to-cyan-200"
                style={{ height: `${(d.minutes / maxDaily) * 90}px`, minHeight: d.minutes ? 3 : 1, opacity: d.minutes ? 1 : 0.2 }}
              />
              <span className={`text-[10px] ${d.date === today ? 'text-cyan-100' : 'text-cyan-100/45'}`}>{d.date === today ? '今' : WD[weekday(d.date)]}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="每週專注分鐘（最近 4 週）">
        <div className="glass space-y-2 rounded-2xl p-4">
          {weekly.map((w) => (
            <div key={w.weekStart} className="flex items-center gap-3 text-xs">
              <span className="w-20 shrink-0 text-cyan-100/50">
                {w.weekStart.slice(5).replace('-', '/')}–{addDays(w.weekStart, 6).slice(5).replace('-', '/')}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-cyan-100/10">
                <div className="h-full rounded-full bg-cyan-300" style={{ width: `${(w.minutes / maxWeekly) * 100}%` }} />
              </div>
              <span className="w-14 shrink-0 text-right text-cyan-100/70">{w.minutes} 分</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="時間花在哪裡">
        {byItem.length === 0 ? (
          <Empty icon="🫧">還沒有專注紀錄。</Empty>
        ) : (
          <ul className="glass divide-y divide-cyan-100/5 rounded-2xl px-4">
            {byItem.slice(0, 12).map((x) => (
              <li key={`${x.bindType}:${x.bindId}`} className="flex justify-between py-2.5 text-sm">
                <span className="truncate">{itemName(x.bindType, x.bindId)}</span>
                <span className="shrink-0 text-cyan-100/60">{x.minutes} 分</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title={`${month.slice(0, 4)} 年 ${Number(month.slice(5, 7))} 月`}
        action={
          <div className="flex gap-1">
            <button className="chip !px-2.5 !py-0.5" onClick={() => shiftMonth(-1)} aria-label="上個月">
              ‹
            </button>
            <button className="chip !px-2.5 !py-0.5" onClick={() => shiftMonth(1)} disabled={month >= monthStart(today)} aria-label="下個月">
              ›
            </button>
          </div>
        }
      >
        <div className="glass rounded-2xl p-4">
          <div className="mb-2 grid grid-cols-7 text-center text-[11px] text-cyan-100/40">
            {['一', '二', '三', '四', '五', '六', '日'].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: lead }, (_, i) => (
              <span key={`l${i}`} />
            ))}
            {calendar.map((d) => (
              <div
                key={d.date}
                title={d.ratio === null ? d.date : `${d.date}：${Math.round(d.ratio * 100)}%`}
                className={`flex aspect-square items-center justify-center rounded-lg text-[11px] ${d.date === today ? 'ring-1 ring-cyan-200/70' : ''}`}
                style={{
                  background: d.level === null ? 'rgba(201,243,255,0.03)' : `rgba(94,231,255,${0.08 + d.level * 0.18})`,
                  boxShadow: d.level === 4 ? '0 0 10px rgba(94,231,255,0.55)' : 'none',
                  color: d.level !== null && d.level >= 3 ? '#02192b' : 'rgba(201,243,255,0.6)',
                }}
              >
                {Number(d.date.slice(8))}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-end gap-1 text-[10px] text-cyan-100/40">
            少
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className="h-3 w-3 rounded" style={{ background: `rgba(94,231,255,${0.08 + l * 0.18})` }} />
            ))}
            多
          </div>
        </div>
      </Section>
    </div>
  )
}

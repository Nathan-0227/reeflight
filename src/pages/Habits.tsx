// 習慣管理：新增、編輯、封存、恢復、刪除
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import {
  archiveHabit,
  createHabit,
  deleteHabit,
  restoreHabit,
  updateHabit,
  type HabitInput,
} from '../data/personal'
import { Confirm, Empty, Section, Sheet, errorText, useToast } from '../components/ui'
import { CORAL_COLORS, CORAL_SHAPES, coralFill, coralGeometry } from '../components/coral'
import type { CoralColor, CoralShape, Habit, Privacy } from '../engine'

const WD = ['日', '一', '二', '三', '四', '五', '六']
const PRIVACY: { id: Privacy; label: string; hint: string }[] = [
  { id: 'private', label: '🔒 私人', hint: '好友只會看到一群神秘珊瑚' },
  { id: 'friends', label: '👥 好友可見', hint: '好友看得到名稱和連勝' },
  { id: 'public', label: '🌐 公開', hint: '公開分享連結也看得到' },
]

function freqLabel(h: Habit) {
  if (h.frequency.type === 'daily') return '每天'
  return '每週' + [...h.frequency.days].sort().map((d) => WD[d]).join('、')
}

export default function Habits() {
  const { uid, today, habits, reef } = useData()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<Habit | 'new' | null>(params.get('new') ? 'new' : null)
  const [deleting, setDeleting] = useState<Habit | null>(null)

  useEffect(() => {
    if (params.get('new')) setParams({}, { replace: true })
  }, [params, setParams])

  const active = habits.filter((h) => h.status === 'active')
  const archived = habits.filter((h) => h.status === 'archived')
  const coralOf = (id: string) => reef.corals.find((c) => c.habitId === id)

  const row = (h: Habit) => {
    const c = coralOf(h.id)
    return (
      <li key={h.id} className="glass flex items-center gap-3 rounded-2xl px-3.5 py-3">
        <CoralIcon shape={h.shape} color={h.color} petrified={h.status === 'archived'} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-cyan-50">{h.name}</div>
          <div className="text-xs text-cyan-100/45">
            {freqLabel(h)} · {h.kind === 'count' ? `目標 ${h.target} 次` : '完成型'} · {PRIVACY.find((p) => p.id === h.privacy)?.label.slice(0, 2)}
            {c ? ` · 連勝 ${c.currentStreak}／最長 ${c.longestStreak}` : ''}
          </div>
        </div>
        {h.status === 'active' ? (
          <button className="btn btn-ghost !px-3 !py-1.5 text-xs" onClick={() => setEditing(h)}>
            編輯
          </button>
        ) : (
          <div className="flex gap-1.5">
            <button
              className="btn btn-ghost !px-3 !py-1.5 text-xs"
              onClick={() => restoreHabit(uid, h.id).then(() => toast('珊瑚恢復生機了')).catch((e) => toast(errorText(e)))}
            >
              恢復
            </button>
            <button className="btn btn-danger !px-3 !py-1.5 text-xs" onClick={() => setDeleting(h)}>
              刪除
            </button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between pt-2">
        <h1 className="text-xl font-semibold">習慣</h1>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          ＋ 新增習慣
        </button>
      </div>

      <Section title={`使用中（${active.length}）`}>
        {active.length === 0 ? <Empty icon="🌱">還沒有習慣，新增一個來種第一株珊瑚吧。</Empty> : <ul className="space-y-2">{active.map(row)}</ul>}
      </Section>

      {archived.length > 0 && (
        <Section title={`已封存（${archived.length}）`}>
          <p className="mb-2 px-1 text-xs text-cyan-100/45">封存的習慣會在礁上變成石化珊瑚，歷史紀錄都還在。</p>
          <ul className="space-y-2">{archived.map(row)}</ul>
        </Section>
      )}

      <HabitForm
        key={editing === 'new' ? 'new' : editing?.id ?? 'none'}
        open={editing !== null}
        habit={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSave={async (input) => {
          // 不等伺服器回應：離線時寫入會先存在本機快取，連線後自動同步
          if (editing === 'new') {
            createHabit(uid, input, today).catch((e) => toast(errorText(e)))
            toast('🌱 種下了一株新珊瑚')
          } else if (editing) {
            updateHabit(uid, editing.id, input).catch((e) => toast(errorText(e)))
            toast('已更新')
          }
          setEditing(null)
        }}
        onArchive={() => {
          if (editing && editing !== 'new') {
            archiveHabit(uid, editing.id, today).catch((e) => toast(errorText(e)))
            toast('已封存，珊瑚變成了石化珊瑚')
            setEditing(null)
          }
        }}
      />

      <Confirm
        open={deleting !== null}
        title="永久刪除習慣？"
        danger
        confirmLabel="永久刪除"
        message={
          <>
            「{deleting?.name}」和它的<strong>所有打卡紀錄</strong>都會被刪除，礁上的這群珊瑚也會消失。這個動作不能復原。
          </>
        }
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return
          try {
            await deleteHabit(uid, deleting.id)
            toast('已永久刪除')
          } catch (e) {
            toast(errorText(e))
          }
        }}
      />
    </div>
  )
}

export function CoralIcon({ shape, color, petrified, size = 36 }: { shape: string; color: string; petrified?: boolean; size?: number }) {
  const geo = coralGeometry(shape, `icon-${shape}`, 12)
  const fill = coralFill(color, 0, Boolean(petrified))
  // 依形狀的實際範圍決定 viewBox，讓每種造型都剛好填滿圖示
  const xs: number[] = [0]
  const ys: number[] = [0]
  for (const p of geo.parts) {
    if (p.kind === 'line' || p.kind === 'rib') xs.push(p.x1, p.x2), ys.push(p.y1, p.y2)
    else if (p.kind === 'circle') xs.push(p.cx - p.r, p.cx + p.r), ys.push(p.cy - p.r, p.cy + p.r)
    else xs.push(p.x - 4, p.x + 4), ys.push(p.y1, p.y2 - 3)
  }
  const pad = 5
  const minX = Math.min(...xs) - pad
  const maxX = Math.max(...xs) + pad
  const minY = Math.min(...ys) - pad
  const maxY = Math.max(...ys) + pad
  const side = Math.max(maxX - minX, maxY - minY)
  const cx = (minX + maxX) / 2
  const vb = `${cx - side / 2} ${maxY - side} ${side} ${side}`
  return (
    <svg width={size} height={size} viewBox={vb} className="shrink-0" aria-hidden>
      {geo.fanPath && <path d={geo.fanPath} fill={fill} opacity={0.25} />}
      {geo.parts.map((p, i) => {
        if (p.kind === 'line') return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={fill} strokeWidth={p.w} strokeLinecap="round" />
        if (p.kind === 'rib') return <path key={i} d={`M${p.x1} ${p.y1} Q${p.cx} ${p.cy} ${p.x2} ${p.y2}`} stroke={fill} strokeWidth={p.w + 1} fill="none" strokeLinecap="round" />
        if (p.kind === 'circle') return <circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={fill} />
        return <line key={i} x1={p.x} y1={p.y1} x2={p.x} y2={p.y2} stroke={fill} strokeWidth={p.w} strokeLinecap="round" />
      })}
    </svg>
  )
}

function HabitForm({
  open,
  habit,
  onClose,
  onSave,
  onArchive,
}: {
  open: boolean
  habit: Habit | null
  onClose: () => void
  onSave: (input: HabitInput) => Promise<void>
  onArchive: () => void
}) {
  const [name, setName] = useState(habit?.name ?? '')
  const [kind, setKind] = useState<Habit['kind']>(habit?.kind ?? 'check')
  const [target, setTarget] = useState(habit?.kind === 'count' ? habit.target : 8)
  const [daily, setDaily] = useState(habit ? habit.frequency.type === 'daily' : true)
  const [days, setDays] = useState<number[]>(habit?.frequency.type === 'weekdays' ? habit.frequency.days : [1, 3, 5])
  const [shape, setShape] = useState<CoralShape>(habit?.shape ?? 'branch')
  const [color, setColor] = useState<CoralColor>(habit?.color ?? 'pink')
  const [privacy, setPrivacy] = useState<Privacy>(habit?.privacy ?? 'private')
  const [busy, setBusy] = useState(false)

  const valid = name.trim().length > 0 && (daily || days.length > 0) && (kind === 'check' || target >= 1)

  return (
    <Sheet open={open} title={habit ? '編輯習慣' : '新增習慣'} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!valid) return
          setBusy(true)
          await onSave({
            name: name.trim().slice(0, 40),
            kind,
            target: kind === 'count' ? Math.min(99, Math.max(1, target)) : 1,
            frequency: daily ? { type: 'daily' } : { type: 'weekdays', days: [...days].sort() },
            shape,
            color,
            privacy,
          })
          setBusy(false)
        }}
      >
        <label className="block">
          <span className="mb-1.5 block text-sm text-cyan-100/70">名稱</span>
          <input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="例如：運動、喝水、背單字" autoFocus />
        </label>

        <div>
          <span className="mb-1.5 block text-sm text-cyan-100/70">類型</span>
          <div className="flex gap-2">
            <button type="button" className="chip" aria-pressed={kind === 'check'} onClick={() => setKind('check')}>
              ✓ 完成型
            </button>
            <button type="button" className="chip" aria-pressed={kind === 'count'} onClick={() => setKind('count')}>
              ＃ 次數型
            </button>
          </div>
          {kind === 'count' && (
            <label className="mt-2 flex items-center gap-2 text-sm text-cyan-100/70">
              每天目標
              <input type="number" min={1} max={99} className="field !w-20" value={target} onChange={(e) => setTarget(Number(e.target.value))} />次
            </label>
          )}
        </div>

        <div>
          <span className="mb-1.5 block text-sm text-cyan-100/70">頻率</span>
          <div className="flex gap-2">
            <button type="button" className="chip" aria-pressed={daily} onClick={() => setDaily(true)}>
              每天
            </button>
            <button type="button" className="chip" aria-pressed={!daily} onClick={() => setDaily(false)}>
              指定星期幾
            </button>
          </div>
          {!daily && (
            <div className="mt-2 flex gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <button
                  key={d}
                  type="button"
                  className="chip !px-2.5"
                  aria-pressed={days.includes(d)}
                  onClick={() => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))}
                >
                  {WD[d]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <span className="mb-1.5 block text-sm text-cyan-100/70">珊瑚造型</span>
          <div className="grid grid-cols-4 gap-2">
            {(Object.keys(CORAL_SHAPES) as CoralShape[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={shape === s}
                className="chip flex flex-col items-center gap-1 !rounded-2xl !py-2"
                onClick={() => setShape(s)}
              >
                <CoralIcon shape={s} color={color} />
                <span className="text-[11px]">{CORAL_SHAPES[s]}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm text-cyan-100/70">顏色</span>
          <div className="flex flex-wrap gap-2.5">
            {(Object.keys(CORAL_COLORS) as CoralColor[]).map((c) => (
              <button
                key={c}
                type="button"
                aria-label={CORAL_COLORS[c].label}
                aria-pressed={color === c}
                className="h-8 w-8 rounded-full ring-offset-2 ring-offset-[#061a33] transition aria-pressed:ring-2 aria-pressed:ring-cyan-100"
                style={{ background: CORAL_COLORS[c].hex, boxShadow: color === c ? `0 0 14px ${CORAL_COLORS[c].hex}` : 'none' }}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm text-cyan-100/70">誰看得到</span>
          <div className="flex flex-wrap gap-2">
            {PRIVACY.map((p) => (
              <button key={p.id} type="button" className="chip" aria-pressed={privacy === p.id} onClick={() => setPrivacy(p.id)}>
                {p.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-cyan-100/45">{PRIVACY.find((p) => p.id === privacy)?.hint}</p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          {habit ? (
            <button type="button" className="btn btn-ghost" onClick={onArchive}>
              封存
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className="btn btn-primary" disabled={!valid || busy}>
            {habit ? '儲存' : '種下珊瑚'}
          </button>
        </div>
      </form>
    </Sheet>
  )
}

// 番茄鐘
import { useMemo, useState, type ReactNode } from 'react'
import { useData } from '../data/DataProvider'
import { usePomodoro } from '../data/PomodoroProvider'
import { Confirm, Sheet } from '../components/ui'
import { PRESETS, formatMs, normalizeConfig, type BindType, type PomodoroConfig } from '../engine'

export default function Focus() {
  const { habits, tasks, sessions, today } = useData()
  const pomo = usePomodoro()
  const [config, setConfig] = useState<PomodoroConfig>(PRESETS[0].config)
  const [custom, setCustom] = useState(false)
  const [bind, setBind] = useState('none:')
  const [confirmAbandon, setConfirmAbandon] = useState(false)

  const todayMinutes = sessions.filter((s) => s.date === today).reduce((a, s) => a + s.minutes, 0)
  const activeHabits = habits.filter((h) => h.status === 'active')
  const openTasks = tasks.filter((t) => !t.done)
  const askTask = tasks.find((t) => t.id === pomo.askTaskId)

  const { stored, status } = pomo
  const bindLabel = (() => {
    if (!stored || stored.bindType === 'none') return '自由專注'
    if (stored.bindType === 'habit') return `習慣：${habits.find((h) => h.id === stored.bindId)?.name ?? '（已刪除）'}`
    return `任務：${tasks.find((t) => t.id === stored.bindId)?.title ?? '（已刪除）'}`
  })()

  if (stored && status) {
    const progress = status.phase === 'done' ? 1 : 1 - status.remainingMs / Math.max(1, status.phaseMs)
    const c = normalizeConfig(stored.run.config)
    return (
      <div className="pt-2">
        <FocusTank progress={progress} phase={status.phase} paused={status.paused}>
          <div className="text-sm text-cyan-100/70">
            {status.phase === 'done' ? '全部完成 🎉' : status.phase === 'focus' ? `專注 · 第 ${status.round}/${c.rounds} 輪` : `休息一下 · 第 ${status.round}/${c.rounds} 輪後`}
          </div>
          <div className="my-1 text-6xl font-light tabular-nums tracking-wider text-white drop-shadow-[0_0_18px_rgba(94,231,255,0.6)]">
            {status.phase === 'done' ? `${c.focusMin * c.rounds}′` : formatMs(status.remainingMs)}
          </div>
          <div className="max-w-[16rem] truncate text-xs text-cyan-100/60">{bindLabel}</div>
          {status.paused && <div className="mt-2 rounded-full bg-black/30 px-3 py-1 text-xs text-amber-200">已暫停</div>}
        </FocusTank>

        <div className="mt-6 flex justify-center gap-3">
          {status.phase === 'done' ? (
            <button className="btn btn-primary px-8" onClick={pomo.finish}>
              好的
            </button>
          ) : (
            <>
              {status.paused ? (
                <button className="btn btn-primary px-8" onClick={pomo.resume}>
                  ▶ 繼續
                </button>
              ) : (
                <button className="btn btn-ghost px-8" onClick={pomo.pause}>
                  ⏸ 暫停
                </button>
              )}
              <button className="btn btn-danger" onClick={() => setConfirmAbandon(true)}>
                放棄
              </button>
            </>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-cyan-100/40">
          已完成 {status.completedFocusRounds} 輪 · 切到其他分頁或重新整理，時間都會繼續算
        </p>

        <Confirm
          open={confirmAbandon}
          title="放棄這一輪？"
          message="目前這一輪不會被記錄（之前完成的輪數已經存好了）。"
          confirmLabel="放棄"
          danger
          onClose={() => setConfirmAbandon(false)}
          onConfirm={pomo.abandon}
        />
        <AskTask title={askTask?.title} open={Boolean(pomo.askTaskId)} onAnswer={pomo.answerTask} />
      </div>
    )
  }

  const [bindType, bindId] = bind.split(':') as [BindType, string]
  return (
    <div className="pt-2">
      <h1 className="text-xl font-semibold">專注</h1>
      <p className="mt-1 text-sm text-cyan-100/55">今天已經專注 {todayMinutes} 分鐘</p>

      <div className="glass mt-5 space-y-5 rounded-3xl p-5">
        <div>
          <div className="mb-2 text-sm text-cyan-100/70">專注循環</div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                className="chip !px-4 !py-1.5 !text-sm"
                aria-pressed={!custom && config.focusMin === p.config.focusMin && config.breakMin === p.config.breakMin}
                onClick={() => {
                  setCustom(false)
                  setConfig(p.config)
                }}
              >
                {p.label}
              </button>
            ))}
            <button className="chip !px-4 !py-1.5 !text-sm" aria-pressed={custom} onClick={() => setCustom(true)}>
              自訂
            </button>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-cyan-100/60">
            {(
              [
                ['focusMin', '專注（分）', 1, 180],
                ['breakMin', '休息（分）', 0, 60],
                ['rounds', '輪數', 1, 12],
              ] as const
            ).map(([k, label, min, max]) => (
              <label key={k}>
                {label}
                <input
                  type="number"
                  min={min}
                  max={max}
                  className="field mt-1 text-center text-base"
                  value={config[k]}
                  onChange={(e) => {
                    setCustom(true)
                    setConfig({ ...config, [k]: Number(e.target.value) })
                  }}
                />
              </label>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="mb-2 block text-sm text-cyan-100/70">綁定（選填）</span>
          <select className="field" value={bind} onChange={(e) => setBind(e.target.value)}>
            <option value="none:">不綁定，自由專注</option>
            {activeHabits.length > 0 && (
              <optgroup label="習慣">
                {activeHabits.map((h) => (
                  <option key={h.id} value={`habit:${h.id}`}>
                    🪸 {h.name}
                  </option>
                ))}
              </optgroup>
            )}
            {openTasks.length > 0 && (
              <optgroup label="任務">
                {openTasks.map((t) => (
                  <option key={t.id} value={`task:${t.id}`}>
                    🐠 {t.title}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        <button className="btn btn-primary w-full py-3 text-base" onClick={() => pomo.start(config, bindType, bindId || null)}>
          開始專注 🫧
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-cyan-100/40">只有完成的那一輪會被記錄；時間到會播放提示音。</p>
      <AskTask title={askTask?.title} open={Boolean(pomo.askTaskId)} onAnswer={pomo.answerTask} />
    </div>
  )
}

function AskTask({ open, title, onAnswer }: { open: boolean; title?: string; onAnswer: (done: boolean) => void }) {
  return (
    <Sheet open={open} title="這個任務完成了嗎？" onClose={() => onAnswer(false)}>
      <p className="mb-5 text-sm text-cyan-100/80">「{title ?? '任務'}」</p>
      <div className="flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={() => onAnswer(false)}>
          還沒
        </button>
        <button className="btn btn-primary" onClick={() => onAnswer(true)}>
          完成了 🐠
        </button>
      </div>
    </Sheet>
  )
}

/** 進行中畫面：氣泡往上漂，水面隨進度一點一點變亮 */
function FocusTank({
  progress,
  phase,
  paused,
  children,
}: {
  progress: number
  phase: string
  paused: boolean
  children: ReactNode
}) {
  const bubbles = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        i,
        left: (i * 37) % 100,
        size: 6 + ((i * 13) % 14),
        dur: 6 + ((i * 7) % 8),
        delay: -((i * 1.3) % 9),
      })),
    [],
  )
  const light = phase === 'break' ? 0.35 : 0.15 + progress * 0.75
  return (
    <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-[2.5rem] border border-cyan-300/15">
      <div className="absolute inset-0 bg-gradient-to-b from-[#0a2742] to-[#020b1a]" />
      <div
        className="absolute inset-x-0 bottom-0 transition-[height] duration-1000"
        style={{
          height: `${Math.max(4, progress * 100)}%`,
          background: `linear-gradient(180deg, rgba(94,231,255,${light * 0.55}) 0%, rgba(62,230,193,${light * 0.25}) 40%, rgba(2,11,26,0) 100%)`,
          boxShadow: `0 -6px 40px rgba(94,231,255,${light * 0.6})`,
        }}
      />
      {!paused &&
        phase !== 'done' &&
        bubbles.map((b) => (
          <span
            key={b.i}
            className="bubble"
            style={{ left: `${b.left}%`, width: b.size, height: b.size, animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s` }}
          />
        ))}
      <div className="relative flex h-full flex-col items-center justify-center p-6 text-center">{children}</div>
    </div>
  )
}

// 共用的小元件：底部彈出視窗、確認對話框、空狀態、提示訊息。
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { ReefState } from '../engine'
import type { ReefCoralView } from './Reef'

export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="pop-in max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-cyan-300/15 bg-[#061a33] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-cyan-50">{title}</h2>
          <button className="text-2xl leading-none text-cyan-100/50" onClick={onClose} aria-label="關閉">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Confirm({
  open,
  title,
  message,
  confirmLabel = '確定',
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void | Promise<void>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <div className="mb-5 text-sm leading-relaxed text-cyan-100/80">{message}</div>
      <div className="flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>
          取消
        </button>
        <button
          className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await onConfirm()
              onClose()
            } finally {
              setBusy(false)
            }
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}

export function Empty({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <div className="glass rounded-2xl px-4 py-8 text-center text-sm text-cyan-100/60">
      <div className="mb-2 text-3xl">{icon}</div>
      {children}
    </div>
  )
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-6">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-cyan-200/80">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

// ───────── 提示訊息 ─────────

const ToastContext = createContext<(msg: string) => void>(() => undefined)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null)
  const show = useCallback((m: string) => setMsg(m), [])
  useEffect(() => {
    if (!msg) return
    const t = window.setTimeout(() => setMsg(null), 2600)
    return () => window.clearTimeout(t)
  }, [msg])
  return (
    <ToastContext.Provider value={show}>
      {children}
      {msg && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4">
          <div className="pop-in rounded-full border border-cyan-300/20 bg-[#0a2742]/95 px-4 py-2 text-sm text-cyan-50 shadow-lg">
            {msg}
          </div>
        </div>
      )}
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)

/** 把錯誤轉成看得懂的訊息 */
export function errorText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  if (code.includes('permission-denied')) return '沒有權限執行這個動作'
  if (code.includes('unavailable')) return '目前離線，連上網路後會自動同步'
  if (e instanceof Error && e.message && !e.message.startsWith('Firebase')) return e.message
  return '發生錯誤，請稍後再試'
}

/** 把自己的礁狀態轉成畫面要的格式 */
export function reefToView(reef: ReefState): ReefCoralView[] {
  return reef.corals.map((c) => ({
    key: c.habitId,
    seed: c.habitId,
    shape: c.shape,
    color: c.color,
    segments: c.segments,
    brightness: c.brightness,
    bleach: c.bleach,
    petrified: c.petrified,
    name: c.name,
    currentStreak: c.currentStreak,
    longestStreak: c.longestStreak,
  }))
}

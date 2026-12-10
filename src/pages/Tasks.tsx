// 任務與重要日期
import { useMemo, useState } from 'react'
import { useData } from '../data/DataProvider'
import {
  createImportantDate,
  createTask,
  deleteImportantDate,
  deleteTask,
  setTaskDone,
  updateImportantDate,
  updateTask,
} from '../data/personal'
import { Confirm, Empty, Section, Sheet, errorText, useToast } from '../components/ui'
import { diffDays, type ImportantDate, type Task } from '../engine'

export default function Tasks() {
  const [tab, setTab] = useState<'tasks' | 'dates'>('tasks')
  return (
    <div>
      <div className="flex items-center gap-2 pt-2">
        <button className="chip !px-4 !py-1.5 !text-sm" aria-pressed={tab === 'tasks'} onClick={() => setTab('tasks')}>
          🐠 任務
        </button>
        <button className="chip !px-4 !py-1.5 !text-sm" aria-pressed={tab === 'dates'} onClick={() => setTab('dates')}>
          📅 重要日期
        </button>
      </div>
      {tab === 'tasks' ? <TaskList /> : <DateList />}
    </div>
  )
}

function TaskList() {
  const { uid, today, tasks } = useData()
  const toast = useToast()
  const [tag, setTag] = useState<string | null>(null)
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Task | null>(null)

  const tags = useMemo(() => [...new Set(tasks.flatMap((t) => t.tags))].sort(), [tasks])
  const filtered = tasks.filter((t) => !tag || t.tags.includes(tag))
  const open = filtered
    .filter((t) => !t.done)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.createdAt - b.createdAt)
  const done = filtered.filter((t) => t.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))

  const toggle = (t: Task) => {
    setTaskDone(uid, t.id, !t.done).catch((e) => toast(errorText(e)))
    toast(t.done ? '已取消完成，那隻魚游走了' : '🐠 一隻魚游進了你的礁')
  }

  const row = (t: Task) => {
    const overdue = !t.done && t.dueDate && t.dueDate < today
    return (
      <li key={t.id} className="glass flex items-start gap-3 rounded-2xl px-3.5 py-3">
        <button
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-sm ${
            t.done ? 'border-transparent bg-cyan-300 text-[#02192b]' : 'border-cyan-300/40'
          }`}
          onClick={() => toggle(t)}
          aria-label={t.done ? `取消完成：${t.title}` : `完成任務：${t.title}`}
        >
          {t.done ? '✓' : ''}
        </button>
        <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(t)}>
          <div className={`truncate ${t.done ? 'text-cyan-100/40 line-through' : ''}`}>{t.title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
            {t.dueDate && (
              <span className={overdue ? 'font-medium text-pink-300' : 'text-cyan-100/45'}>
                {overdue ? '已過期 · ' : ''}
                {t.dueDate === today ? '今天' : t.dueDate}
              </span>
            )}
            {t.tags.map((g) => (
              <span key={g} className="rounded-full bg-cyan-300/10 px-2 py-0.5 text-cyan-100/70">
                #{g}
              </span>
            ))}
          </div>
          {t.note && <div className="mt-1 line-clamp-2 text-xs text-cyan-100/40">{t.note}</div>}
        </button>
      </li>
    )
  }

  return (
    <>
      <div className="mt-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">任務</h1>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          ＋ 新增任務
        </button>
      </div>
      {tags.length > 0 && (
        <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1">
          <button className="chip shrink-0" aria-pressed={tag === null} onClick={() => setTag(null)}>
            全部
          </button>
          {tags.map((g) => (
            <button key={g} className="chip shrink-0" aria-pressed={tag === g} onClick={() => setTag(g === tag ? null : g)}>
              #{g}
            </button>
          ))}
        </div>
      )}
      <Section title={`待辦（${open.length}）`}>
        {open.length === 0 ? <Empty icon="🐚">沒有待辦的任務。</Empty> : <ul className="space-y-2">{open.map(row)}</ul>}
      </Section>
      {done.length > 0 && (
        <Section title={`已完成（${done.length}）`}>
          <ul className="space-y-2">{done.map(row)}</ul>
        </Section>
      )}

      <TaskForm
        key={editing === 'new' ? 'new' : editing?.id ?? 'none'}
        open={editing !== null}
        task={editing === 'new' ? null : editing}
        knownTags={tags}
        onClose={() => setEditing(null)}
        onDelete={() => {
          if (editing && editing !== 'new') setDeleting(editing)
          setEditing(null)
        }}
        onSave={(input) => {
          const p = editing === 'new' ? createTask(uid, input) : editing ? updateTask(uid, editing.id, input) : null
          p?.catch((e) => toast(errorText(e)))
          setEditing(null)
        }}
      />
      <Confirm
        open={deleting !== null}
        title="刪除任務？"
        danger
        confirmLabel="刪除"
        message={`「${deleting?.title}」會被刪除${deleting?.done ? '，礁邊的那隻魚也會游走' : ''}。`}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) deleteTask(uid, deleting.id).catch((e) => toast(errorText(e)))
        }}
      />
    </>
  )
}

function TaskForm({
  open,
  task,
  knownTags,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean
  task: Task | null
  knownTags: string[]
  onClose: () => void
  onSave: (input: { title: string; dueDate: string | null; tags: string[]; note: string }) => void
  onDelete: () => void
}) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '')
  const [tagText, setTagText] = useState(task?.tags.join(' ') ?? '')
  const [note, setNote] = useState(task?.note ?? '')
  const tags = [...new Set(tagText.split(/[\s,，#]+/).map((s) => s.trim()).filter(Boolean))].slice(0, 5)

  return (
    <Sheet open={open} title={task ? '編輯任務' : '新增任務'} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          onSave({ title: title.trim().slice(0, 80), dueDate: dueDate || null, tags: tags.map((t) => t.slice(0, 12)), note: note.slice(0, 500) })
        }}
      >
        <label className="block">
          <span className="mb-1.5 block text-sm text-cyan-100/70">標題</span>
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="要做什麼？" autoFocus />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-cyan-100/70">截止日（選填）</span>
          <input type="date" className="field" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-cyan-100/70">分類標籤（選填，用空白分隔）</span>
          <input className="field" value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="例如：物理 作業" />
          {knownTags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {knownTags.map((g) => (
                <button
                  key={g}
                  type="button"
                  className="chip !py-0.5 text-xs"
                  aria-pressed={tags.includes(g)}
                  onClick={() => setTagText((cur) => (tags.includes(g) ? tags.filter((x) => x !== g) : [...tags, g]).join(' ') + (cur.endsWith(' ') ? ' ' : ''))}
                >
                  #{g}
                </button>
              ))}
            </div>
          )}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm text-cyan-100/70">備註（選填）</span>
          <textarea className="field min-h-20" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </label>
        <div className="flex justify-between pt-1">
          {task ? (
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              刪除
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            儲存
          </button>
        </div>
      </form>
    </Sheet>
  )
}

function DateList() {
  const { uid, today, dates } = useData()
  const toast = useToast()
  const [editing, setEditing] = useState<ImportantDate | 'new' | null>(null)
  const [name, setName] = useState('')
  const [date, setDate] = useState('')

  const upcoming = dates.filter((d) => d.date >= today)
  const past = dates.filter((d) => d.date < today).reverse()

  const openForm = (d: ImportantDate | 'new') => {
    setEditing(d)
    setName(d === 'new' ? '' : d.name)
    setDate(d === 'new' ? '' : d.date)
  }

  const row = (d: ImportantDate) => {
    const left = diffDays(today, d.date)
    return (
      <li key={d.id}>
        <button className="glass flex w-full items-center justify-between rounded-2xl px-3.5 py-3 text-left" onClick={() => openForm(d)}>
          <div>
            <div>{d.name}</div>
            <div className="text-xs text-cyan-100/45">{d.date}</div>
          </div>
          <div className={`text-sm ${left < 0 ? 'text-cyan-100/35' : 'text-amber-200'}`}>
            {left === 0 ? '今天' : left > 0 ? `還剩 ${left} 天` : `${-left} 天前`}
          </div>
        </button>
      </li>
    )
  }

  return (
    <>
      <div className="mt-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">重要日期</h1>
        <button className="btn btn-primary" onClick={() => openForm('new')}>
          ＋ 新增日期
        </button>
      </div>
      <Section title="即將到來">
        {upcoming.length === 0 ? <Empty icon="📅">新增考試、報告、生日等大日子，首頁會幫你倒數。</Empty> : <ul className="space-y-2">{upcoming.map(row)}</ul>}
      </Section>
      {past.length > 0 && (
        <Section title="已經過去">
          <ul className="space-y-2">{past.map(row)}</ul>
        </Section>
      )}
      <Sheet open={editing !== null} title={editing === 'new' ? '新增重要日期' : '編輯重要日期'} onClose={() => setEditing(null)}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!name.trim() || !date) return
            const p = editing === 'new' ? createImportantDate(uid, name.trim().slice(0, 40), date) : editing ? updateImportantDate(uid, editing.id, name.trim().slice(0, 40), date) : null
            p?.catch((err) => toast(errorText(err)))
            setEditing(null)
          }}
        >
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：期末考" maxLength={40} autoFocus />
          <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="flex justify-between">
            {editing && editing !== 'new' ? (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  deleteImportantDate(uid, editing.id).catch((err) => toast(errorText(err)))
                  setEditing(null)
                }}
              >
                刪除
              </button>
            ) : (
              <span />
            )}
            <button className="btn btn-primary" disabled={!name.trim() || !date}>
              儲存
            </button>
          </div>
        </form>
      </Sheet>
    </>
  )
}

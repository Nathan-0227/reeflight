// 資料存取層（個人資料）：包裝 Firestore 讀寫，把文件轉成礁引擎的型別。
// 這裡只做轉接，不放商業規則（規則在礁引擎與 Firestore 安全規則）。
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type {
  CheckIn,
  FocusSession,
  Habit,
  ImportantDate,
  LocalDate,
  Task,
} from '../engine'

export const userDoc = (uid: string) => doc(db, 'users', uid)
export const habitsCol = (uid: string) => collection(db, 'users', uid, 'habits')
export const checkinsCol = (uid: string) => collection(db, 'users', uid, 'checkins')
export const tasksCol = (uid: string) => collection(db, 'users', uid, 'tasks')
export const datesCol = (uid: string) => collection(db, 'users', uid, 'dates')
export const sessionsCol = (uid: string) => collection(db, 'users', uid, 'sessions')

type Snap = QueryDocumentSnapshot<DocumentData>

const millis = (v: unknown): number =>
  v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis(): number }).toMillis() : Number(v ?? 0)

export function toHabit(s: Snap): Habit {
  const d = s.data()
  return {
    id: s.id,
    name: d.name ?? '',
    kind: d.kind === 'count' ? 'count' : 'check',
    target: Number(d.target ?? 1),
    frequency:
      d.frequency?.type === 'weekdays'
        ? { type: 'weekdays', days: (d.frequency.days ?? []).map(Number) }
        : { type: 'daily' },
    shape: d.shape ?? 'branch',
    color: d.color ?? 'pink',
    privacy: d.privacy ?? 'private',
    status: d.status === 'archived' ? 'archived' : 'active',
    createdDate: d.createdDate,
    archivedDate: d.archivedDate ?? null,
  }
}

export const toCheckIn = (s: Snap): CheckIn => {
  const d = s.data()
  return { habitId: d.habitId, date: d.date, count: Number(d.count ?? 0) }
}

export const toTask = (s: Snap): Task => {
  const d = s.data()
  return {
    id: s.id,
    title: d.title ?? '',
    dueDate: d.dueDate ?? null,
    tags: d.tags ?? [],
    note: d.note ?? '',
    done: Boolean(d.done),
    doneAt: d.doneAt ? millis(d.doneAt) : null,
    createdAt: millis(d.createdAt),
  }
}

export const toDate = (s: Snap): ImportantDate => {
  const d = s.data()
  return { id: s.id, name: d.name ?? '', date: d.date }
}

export const toSession = (s: Snap): FocusSession => {
  const d = s.data()
  return {
    id: s.id,
    startedAt: millis(d.startedAt),
    date: d.date,
    minutes: Number(d.minutes ?? 0),
    bindType: d.bindType ?? 'none',
    bindId: d.bindId ?? null,
  }
}

// ───────── 習慣 ─────────

export type HabitInput = Omit<Habit, 'id' | 'status' | 'archivedDate' | 'createdDate'>

export function createHabit(uid: string, input: HabitInput, today: LocalDate) {
  return addDoc(habitsCol(uid), {
    ...input,
    target: input.kind === 'check' ? 1 : input.target,
    status: 'active',
    createdDate: today,
    archivedDate: null,
    createdAt: serverTimestamp(),
  })
}

export function updateHabit(uid: string, id: string, input: Partial<HabitInput>) {
  const patch: Record<string, unknown> = { ...input }
  if (input.kind === 'check') patch.target = 1
  return updateDoc(doc(habitsCol(uid), id), patch)
}

export function archiveHabit(uid: string, id: string, today: LocalDate) {
  return updateDoc(doc(habitsCol(uid), id), { status: 'archived', archivedDate: today })
}

export function restoreHabit(uid: string, id: string) {
  return updateDoc(doc(habitsCol(uid), id), { status: 'active', archivedDate: null })
}

/** 永久刪除：先刪習慣本身，再分批刪掉它的打卡與專注紀錄 */
export async function deleteHabit(uid: string, id: string) {
  await deleteDoc(doc(habitsCol(uid), id))
  const [checks, sessions] = await Promise.all([
    getDocs(query(checkinsCol(uid), where('habitId', '==', id))),
    getDocs(query(sessionsCol(uid), where('bindId', '==', id))),
  ])
  const refs = [...checks.docs, ...sessions.docs].map((d) => d.ref)
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db)
    refs.slice(i, i + 400).forEach((r) => batch.delete(r))
    await batch.commit()
  }
}

// ───────── 打卡 ─────────

/** 打卡文件 ID 為「習慣 ID_日期」，保證每個習慣每天只有一筆；次數 0 時刪除 */
export function setCheckIn(uid: string, habitId: string, date: LocalDate, count: number) {
  const ref = doc(checkinsCol(uid), `${habitId}_${date}`)
  if (count <= 0) return deleteDoc(ref)
  return setDoc(ref, { habitId, date, count, updatedAt: serverTimestamp() })
}

// ───────── 任務 ─────────

export type TaskInput = Pick<Task, 'title' | 'dueDate' | 'tags' | 'note'>

export function createTask(uid: string, input: TaskInput) {
  return addDoc(tasksCol(uid), {
    ...input,
    done: false,
    doneAt: null,
    createdAt: serverTimestamp(),
  })
}

export function updateTask(uid: string, id: string, input: Partial<TaskInput>) {
  return updateDoc(doc(tasksCol(uid), id), input)
}

export function setTaskDone(uid: string, id: string, done: boolean) {
  return updateDoc(doc(tasksCol(uid), id), { done, doneAt: done ? serverTimestamp() : null })
}

export function deleteTask(uid: string, id: string) {
  return deleteDoc(doc(tasksCol(uid), id))
}

// ───────── 重要日期 ─────────

export function createImportantDate(uid: string, name: string, date: LocalDate) {
  return addDoc(datesCol(uid), { name, date })
}

export function updateImportantDate(uid: string, id: string, name: string, date: LocalDate) {
  return updateDoc(doc(datesCol(uid), id), { name, date })
}

export function deleteImportantDate(uid: string, id: string) {
  return deleteDoc(doc(datesCol(uid), id))
}

// ───────── 專注紀錄 ─────────

export function addSession(uid: string, s: Omit<FocusSession, 'id'>) {
  return addDoc(sessionsCol(uid), s)
}

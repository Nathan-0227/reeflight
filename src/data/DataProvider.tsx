// 登入狀態與所有個人資料的即時訂閱，集中在一個 Context 裡供各頁面使用。
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { onSnapshot, query, where, orderBy } from 'firebase/firestore'
import { auth, googleProvider } from '../lib/firebase'
import {
  buildSnapshot,
  computeReef,
  toLocalDate,
  type CheckIn,
  type FocusSession,
  type Habit,
  type ImportantDate,
  type LocalDate,
  type ReefState,
  type Task,
} from '../engine'
import {
  checkinsCol,
  datesCol,
  habitsCol,
  sessionsCol,
  tasksCol,
  toCheckIn,
  toDate,
  toHabit,
  toSession,
  toTask,
} from './personal'
import {
  blocksCol,
  encouragementsCol,
  ensureUser,
  friendsCol,
  privateUserDoc,
  profileDoc,
  requestsCol,
  writePublicReef,
  writeSnapshot,
  type Encouragement,
  type FriendRequest,
  type PrivateUser,
  type Profile,
} from './social'

/** 目前的本地日期，跨過午夜或切回分頁時自動更新 */
export function useToday(): LocalDate {
  const [today, setToday] = useState(() => toLocalDate(new Date()))
  useEffect(() => {
    const tick = () => setToday(toLocalDate(new Date()))
    const id = window.setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return today
}

interface AuthValue {
  user: User | null
  loading: boolean
  signIn: () => Promise<void>
  logOut: () => Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(
    () =>
      onAuthStateChanged(auth, async (u) => {
        if (u) {
          try {
            await ensureUser(u.uid, u.displayName)
          } catch (e) {
            console.error('建立使用者資料失敗', e)
          }
        }
        setUser(u)
        setLoading(false)
      }),
    [],
  )
  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      signIn: async () => {
        await signInWithPopup(auth, googleProvider)
      },
      logOut: () => signOut(auth),
    }),
    [user, loading],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const v = useContext(AuthContext)
  if (!v) throw new Error('useAuth 必須在 AuthProvider 裡使用')
  return v
}

export interface DataValue {
  uid: string
  today: LocalDate
  ready: boolean
  habits: Habit[]
  checkIns: CheckIn[]
  tasks: Task[]
  dates: ImportantDate[]
  sessions: FocusSession[]
  reef: ReefState
  profile: Profile | null
  privateUser: PrivateUser | null
  friends: string[]
  blocks: string[]
  incoming: FriendRequest[]
  outgoing: FriendRequest[]
  encouragements: Encouragement[]
  /** 鈴鐺紅點數量：等待中的邀請＋未讀的鼓勵 */
  unread: number
}

export const DataContext = createContext<DataValue | null>(null)

function useSub<T>(
  subscribe: ((set: (v: T) => void) => () => void) | null,
  initial: T,
  deps: unknown[],
): [T, boolean] {
  const [value, setValue] = useState<T>(initial)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (!subscribe) return
    setLoaded(false)
    return subscribe((v) => {
      setValue(v)
      setLoaded(true)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return [value, loaded]
}

const millis = (v: unknown): number =>
  v && typeof v === 'object' && 'toMillis' in v ? (v as { toMillis(): number }).toMillis() : Date.now()

const logErr = (what: string) => (e: Error) => console.error(`訂閱 ${what} 失敗`, e)

export function DataProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const today = useToday()

  const [habits, h1] = useSub<Habit[]>(
    (set) =>
      onSnapshot(
        query(habitsCol(uid), orderBy('createdAt')),
        (s) => set(s.docs.map(toHabit).filter((h) => h.createdDate)),
        logErr('習慣'),
      ),
    [],
    [uid],
  )
  const [checkIns, h2] = useSub<CheckIn[]>(
    (set) => onSnapshot(checkinsCol(uid), (s) => set(s.docs.map(toCheckIn)), logErr('打卡')),
    [],
    [uid],
  )
  const [tasks, h3] = useSub<Task[]>(
    (set) => onSnapshot(tasksCol(uid), (s) => set(s.docs.map(toTask)), logErr('任務')),
    [],
    [uid],
  )
  const [dates] = useSub<ImportantDate[]>(
    (set) =>
      onSnapshot(datesCol(uid), (s) => set(s.docs.map(toDate).sort((a, b) => a.date.localeCompare(b.date))), logErr('重要日期')),
    [],
    [uid],
  )
  const [sessions] = useSub<FocusSession[]>(
    (set) => onSnapshot(sessionsCol(uid), (s) => set(s.docs.map(toSession)), logErr('專注紀錄')),
    [],
    [uid],
  )
  const [profile] = useSub<Profile | null>(
    (set) =>
      onSnapshot(
        profileDoc(uid),
        (s) => {
          const d = s.data()
          set(d ? { uid, displayName: d.displayName, avatar: d.avatar, friendCount: d.friendCount ?? 0 } : null)
        },
        logErr('個人資料'),
      ),
    null,
    [uid],
  )
  const [privateUser] = useSub<PrivateUser | null>(
    (set) =>
      onSnapshot(
        privateUserDoc(uid),
        (s) => {
          const d = s.data()
          set(d ? { friendCode: d.friendCode, shareEnabled: Boolean(d.shareEnabled), shareId: d.shareId ?? null } : null)
        },
        logErr('使用者設定'),
      ),
    null,
    [uid],
  )
  const [friends] = useSub<string[]>(
    (set) => onSnapshot(friendsCol(uid), (s) => set(s.docs.map((d) => d.id)), logErr('好友')),
    [],
    [uid],
  )
  const [blocks] = useSub<string[]>(
    (set) => onSnapshot(blocksCol(uid), (s) => set(s.docs.map((d) => d.id)), logErr('封鎖名單')),
    [],
    [uid],
  )
  const toReq = (d: { id: string; data: () => Record<string, unknown> }): FriendRequest => {
    const x = d.data()
    return {
      id: d.id,
      from: x.from as string,
      to: x.to as string,
      status: x.status as FriendRequest['status'],
      createdAt: millis(x.createdAt),
    }
  }
  const [incoming] = useSub<FriendRequest[]>(
    (set) =>
      onSnapshot(
        query(requestsCol, where('to', '==', uid), where('status', '==', 'pending')),
        (s) => set(s.docs.map(toReq)),
        logErr('收到的邀請'),
      ),
    [],
    [uid],
  )
  const [outgoing] = useSub<FriendRequest[]>(
    (set) =>
      onSnapshot(
        query(requestsCol, where('from', '==', uid), where('status', '==', 'pending')),
        (s) => set(s.docs.map(toReq)),
        logErr('送出的邀請'),
      ),
    [],
    [uid],
  )
  const [encouragements] = useSub<Encouragement[]>(
    (set) =>
      onSnapshot(
        encouragementsCol(uid),
        (s) =>
          set(
            s.docs
              .map((d) => {
                const x = d.data()
                return {
                  id: d.id,
                  from: x.from,
                  message: x.message ?? '',
                  date: x.date,
                  createdAt: millis(x.createdAt),
                  read: Boolean(x.read),
                  reported: Boolean(x.reported),
                }
              })
              .sort((a, b) => b.createdAt - a.createdAt),
          ),
        logErr('鼓勵小魚'),
      ),
    [],
    [uid],
  )

  const reef = useMemo(
    () => computeReef({ habits, checkIns, tasks, sessions, today }),
    [habits, checkIns, tasks, sessions, today],
  )
  const ready = h1 && h2 && h3

  // 資料變動時，用礁引擎重新產生快照並寫入（好友參觀、公開連結用）
  const lastSnap = useRef('')
  useEffect(() => {
    if (!ready || !profile || !privateUser) return
    const friendsSnap = buildSnapshot(reef, 'friends')
    const publicSnap = buildSnapshot(reef, 'public')
    const key = JSON.stringify([friendsSnap, privateUser.shareEnabled && privateUser.shareId, publicSnap, profile.displayName, profile.avatar])
    if (key === lastSnap.current) return
    const timer = window.setTimeout(() => {
      lastSnap.current = key
      writeSnapshot(uid, friendsSnap).catch((e) => console.error('寫入礁快照失敗', e))
      if (privateUser.shareEnabled && privateUser.shareId) {
        writePublicReef(uid, privateUser.shareId, publicSnap, {
          displayName: profile.displayName,
          avatar: profile.avatar,
        }).catch((e) => console.error('寫入公開礁失敗', e))
      }
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [ready, reef, uid, profile, privateUser])

  const visibleIncoming = incoming.filter((r) => !blocks.includes(r.from))
  const unread = visibleIncoming.length + encouragements.filter((e) => !e.read).length

  const value: DataValue = {
    uid,
    today,
    ready,
    habits,
    checkIns,
    tasks,
    dates,
    sessions,
    reef,
    profile,
    privateUser,
    friends,
    blocks,
    incoming: visibleIncoming,
    outgoing,
    encouragements,
    unread,
  }
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const v = useContext(DataContext)
  if (!v) throw new Error('useData 必須在 DataProvider 裡使用')
  return v
}

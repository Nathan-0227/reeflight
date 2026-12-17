// 報告 Demo 用：替指定帳號寫入「已經持續一段時間」的示範資料。
// App 的安全規則只允許補打卡 7 天，所以這支程式用 Firebase Admin SDK（管理員權限）直接寫入。
//
// 用法（在專案資料夾執行）：
//   node scripts/seed-demo.mjs 你的Gmail          寫入示範資料
//   node scripts/seed-demo.mjs 你的Gmail --clear  只刪除示範資料
//
// 需要：專案資料夾裡的 serviceAccountKey.json（Firebase 主控台 → 專案設定 → 服務帳戶 → 產生新的私密金鑰）
// 這個金鑰權限很大：用完就刪掉，絕對不要上傳到 GitHub（.gitignore 已經排除它）。
import { readFileSync, existsSync } from 'node:fs'
import { initializeApp, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'

const KEY = 'serviceAccountKey.json'
const email = process.argv[2]
const clearOnly = process.argv.includes('--clear')

if (!email || !email.includes('@')) {
  console.error('請輸入要寫入的 Google 帳號，例如：node scripts/seed-demo.mjs you@gmail.com')
  process.exit(1)
}
if (!existsSync(KEY)) {
  console.error(`找不到 ${KEY}。請到 Firebase 主控台 → 專案設定 → 服務帳戶 → 產生新的私密金鑰，存成 ${KEY} 放在專案資料夾。`)
  process.exit(1)
}

initializeApp({ credential: cert(JSON.parse(readFileSync(KEY, 'utf8'))) })
const db = getFirestore()

// ───────── 日期工具（用這台電腦的本地時區） ─────────
const pad = (n) => String(n).padStart(2, '0')
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const daysAgo = (n) => {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - n)
  return d
}

// 固定種子的亂數，讓每次產生的資料都一樣
let seed = 20261217
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

// ───────── 示範習慣 ─────────
// done(n) 回傳 n 天前完成的次數（0 = 沒做）；今天（n = 0）一律留空，Demo 時現場打卡
const HABITS = [
  {
    id: 'demo-run', name: '運動 30 分鐘', kind: 'check', target: 1, shape: 'branch', color: 'pink',
    privacy: 'friends', days: 75, freq: { type: 'daily' },
    done: (n) => (n <= 32 ? 1 : rand() < 0.8 ? 1 : 0), // 最近連續 32 天
  },
  {
    id: 'demo-sleep', name: '12 點前睡覺', kind: 'check', target: 1, shape: 'tube', color: 'teal',
    privacy: 'public', days: 60, freq: { type: 'daily' },
    done: () => 1, // 從第一天到昨天都沒斷
  },
  {
    id: 'demo-words', name: '背 20 個英文單字', kind: 'check', target: 1, shape: 'fan', color: 'violet',
    privacy: 'friends', days: 50, freq: { type: 'daily' },
    done: (n) => (n <= 9 ? 1 : rand() < 0.75 ? 1 : 0),
  },
  {
    id: 'demo-water', name: '喝水', kind: 'count', target: 8, shape: 'brain', color: 'amber',
    privacy: 'private', days: 45, freq: { type: 'daily' },
    // 最近兩天沒喝夠 → 珊瑚有點白化，Demo 時可以示範「恢復打卡就亮回來」
    done: (n) => (n <= 2 ? 5 : rand() < 0.85 ? 8 : 6),
  },
  {
    id: 'demo-read', name: '讀物理', kind: 'check', target: 1, shape: 'branch', color: 'cyan',
    privacy: 'friends', days: 40, freq: { type: 'weekdays', days: [1, 3, 5] },
    done: () => (rand() < 0.9 ? 1 : 0),
  },
  {
    id: 'demo-therapy', name: '看心理師', kind: 'check', target: 1, shape: 'fan', color: 'magenta',
    privacy: 'private', days: 56, freq: { type: 'weekdays', days: [6] },
    done: () => 1,
  },
  {
    id: 'demo-guitar', name: '彈吉他', kind: 'check', target: 1, shape: 'fan', color: 'coral',
    privacy: 'private', days: 70, freq: { type: 'daily' }, archivedDaysAgo: 20,
    done: (n) => (rand() < 0.7 ? 1 : 0),
  },
]

const TASKS_DONE = [
  '交微積分作業 1', '交微積分作業 2', '整理物理筆記', '報名英檢', '買實驗課材料', '回覆組員訊息',
  '借圖書館的書', '寫實驗報告', '準備英文口說', '繳社團費', '交通識課心得', '複習期中考',
]
const TASKS_OPEN = [
  { title: '物理作業第三章', due: 0, tags: ['物理', '作業'] },
  { title: '準備期末報告簡報', due: 1, tags: ['報告'] },
  { title: '英文單字小考', due: 3, tags: ['英文'] },
]
const DATES = [
  { name: '期末考', in: 14 },
  { name: '寒假開始', in: 30 },
]

async function commitAll(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch()
    ops.slice(i, i + 400).forEach((op) => op(batch))
    await batch.commit()
  }
}

async function clearDemo(uid) {
  const user = db.collection('users').doc(uid)
  const cols = ['habits', 'checkins', 'tasks', 'dates', 'sessions']
  let n = 0
  for (const c of cols) {
    const snap = await user.collection(c).where('demo', '==', true).get()
    await commitAll(snap.docs.map((d) => (b) => b.delete(d.ref)))
    n += snap.size
  }
  return n
}

async function main() {
  const user = await getAuth().getUserByEmail(email).catch(() => null)
  if (!user) {
    console.error(`找不到 ${email}。請先用這個帳號登入網站一次，再執行這個程式。`)
    process.exit(1)
  }
  const uid = user.uid
  const removed = await clearDemo(uid)
  if (removed) console.log(`已刪除舊的示範資料 ${removed} 筆`)
  if (clearOnly) return

  const userRef = db.collection('users').doc(uid)
  const ops = []

  for (const h of HABITS) {
    const created = daysAgo(h.days)
    const archived = h.archivedDaysAgo ? fmt(daysAgo(h.archivedDaysAgo)) : null
    ops.push((b) =>
      b.set(userRef.collection('habits').doc(h.id), {
        name: h.name,
        kind: h.kind,
        target: h.target,
        frequency: h.freq,
        shape: h.shape,
        color: h.color,
        privacy: h.privacy,
        status: archived ? 'archived' : 'active',
        createdDate: fmt(created),
        archivedDate: archived,
        createdAt: Timestamp.fromDate(created),
        demo: true,
      }),
    )
    const lastDay = h.archivedDaysAgo ?? 1
    for (let n = h.days; n >= lastDay; n--) {
      const d = daysAgo(n)
      if (h.freq.type === 'weekdays' && !h.freq.days.includes(d.getDay())) continue
      const count = h.done(n)
      if (!count) continue
      const date = fmt(d)
      ops.push((b) =>
        b.set(userRef.collection('checkins').doc(`${h.id}_${date}`), {
          habitId: h.id, date, count, updatedAt: Timestamp.fromDate(d), demo: true,
        }),
      )
    }
  }

  TASKS_DONE.forEach((title, i) => {
    const d = daysAgo(40 - i * 3)
    ops.push((b) =>
      b.set(userRef.collection('tasks').doc(`demo-done-${i}`), {
        title, dueDate: null, tags: [], note: '', done: true,
        doneAt: Timestamp.fromDate(d), createdAt: Timestamp.fromDate(d), demo: true,
      }),
    )
  })
  TASKS_OPEN.forEach((t, i) => {
    ops.push((b) =>
      b.set(userRef.collection('tasks').doc(`demo-open-${i}`), {
        title: t.title, dueDate: fmt(daysAgo(-t.due)), tags: t.tags, note: '', done: false,
        doneAt: null, createdAt: Timestamp.now(), demo: true,
      }),
    )
  })
  DATES.forEach((x, i) => {
    ops.push((b) =>
      b.set(userRef.collection('dates').doc(`demo-date-${i}`), { name: x.name, date: fmt(daysAgo(-x.in)), demo: true }),
    )
  })

  // 最近 28 天的專注紀錄（每天 0～4 輪 25 分鐘）
  const binds = [['habit', 'demo-words'], ['habit', 'demo-read'], ['task', 'demo-open-0'], ['none', null]]
  for (let n = 27; n >= 1; n--) {
    const rounds = Math.floor(rand() * 5)
    for (let r = 0; r < rounds; r++) {
      const d = daysAgo(n)
      const [bindType, bindId] = binds[Math.floor(rand() * binds.length)]
      ops.push((b) =>
        b.set(userRef.collection('sessions').doc(`demo-s-${n}-${r}`), {
          startedAt: d.getTime() + r * 1_800_000, date: fmt(d), minutes: 25, bindType, bindId, demo: true,
        }),
      )
    }
  }

  await commitAll(ops)
  console.log(`完成！寫入 ${ops.length} 筆示範資料到 ${email}。重新整理網站就看得到。`)
  console.log('提醒：用完請刪除 serviceAccountKey.json。')
}

main().catch((e) => {
  console.error('執行失敗：', e.message)
  process.exit(1)
})

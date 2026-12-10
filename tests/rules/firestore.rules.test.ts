// Firestore 安全規則測試：用 Firebase Emulator 執行（npm run test:rules）
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  collection,
  increment,
  setDoc,
  updateDoc,
  writeBatch,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore'

let env: RulesTestEnvironment

/** 本地日期字串（UTC），測試用 */
function dayOffset(n: number) {
  const d = new Date(Date.now() + n * 86_400_000)
  return d.toISOString().slice(0, 10)
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-reeflight',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  // 預先建立 alice、bob、carol 的資料（略過規則）
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore
    for (const uid of ['alice', 'bob', 'carol']) {
      await setDoc(doc(db, 'users', uid), { friendCode: uid.toUpperCase().slice(0, 6), shareEnabled: false, shareId: null })
      await setDoc(doc(db, 'profiles', uid), { displayName: uid, avatar: 'octopus', friendCount: 0, friendRef: null })
    }
    await setDoc(doc(db, 'friendCodes', 'ALICE2'), { uid: 'alice' })
    await setDoc(doc(db, 'users', 'alice', 'habits', 'h1'), { name: '看心理師', kind: 'check', privacy: 'private', status: 'active', createdDate: '2026-01-01' })
  })
})

const as = (uid: string): Firestore => env.authenticatedContext(uid).firestore() as unknown as Firestore
const anon = (): Firestore => env.unauthenticatedContext().firestore() as unknown as Firestore

/** 讓 alice 和 bob 成為好友（略過規則） */
async function makeFriends(a: string, b: string) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore
    await setDoc(doc(db, 'users', a, 'friends', b), { since: 1 })
    await setDoc(doc(db, 'users', b, 'friends', a), { since: 1 })
    await updateDoc(doc(db, 'profiles', a), { friendCount: increment(1) })
    await updateDoc(doc(db, 'profiles', b), { friendCount: increment(1) })
  })
}

async function acceptBatch(db: Firestore, from: string, me: string) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'friendRequests', `${from}_${me}`), { status: 'accepted' })
  batch.set(doc(db, 'users', me, 'friends', from), { since: serverTimestamp() })
  batch.set(doc(db, 'users', from, 'friends', me), { since: serverTimestamp() })
  batch.update(doc(db, 'profiles', me), { friendCount: increment(1), friendRef: from })
  batch.update(doc(db, 'profiles', from), { friendCount: increment(1), friendRef: me })
  return batch.commit()
}

describe('私人資料', () => {
  it('使用者 A 不能讀寫使用者 B 的私人資料', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users/alice/habits/h1')))
    await assertFails(getDoc(doc(as('bob'), 'users/alice/habits/h1')))
    await assertFails(getDocs(collection(as('bob'), 'users/alice/habits')))
    await assertFails(setDoc(doc(as('bob'), 'users/alice/tasks/t1'), { title: 'x', done: false }))
    await assertFails(getDoc(doc(anon(), 'users/alice/habits/h1')))
    await assertFails(getDoc(doc(as('bob'), 'users/alice')))
  })
})

describe('打卡紀錄', () => {
  const write = (db: Firestore, date: string) =>
    setDoc(doc(db, 'users/alice/checkins', `h1_${date}`), { habitId: 'h1', date, count: 1 })
  it('今天和 7 天內可以打卡', async () => {
    await assertSucceeds(write(as('alice'), dayOffset(0)))
    await assertSucceeds(write(as('alice'), dayOffset(-7)))
  })
  it('超出補登範圍的打卡會被拒絕', async () => {
    await assertFails(write(as('alice'), dayOffset(-12)))
    await assertFails(write(as('alice'), dayOffset(5)))
  })
  it('文件 ID 必須是「習慣 ID_日期」', async () => {
    await assertFails(setDoc(doc(as('alice'), 'users/alice/checkins/whatever'), { habitId: 'h1', date: dayOffset(0), count: 1 }))
  })
})

describe('礁快照', () => {
  beforeEach(async () => {
    await setDoc(doc(as('alice'), 'users/alice/shared/reef'), { owner: 'alice', corals: [], fish: 0, glow: 0, reefStreak: 0 })
  })
  it('好友能讀礁快照，非好友和未登入的人不能', async () => {
    await makeFriends('alice', 'bob')
    await assertSucceeds(getDoc(doc(as('bob'), 'users/alice/shared/reef')))
    await assertFails(getDoc(doc(as('carol'), 'users/alice/shared/reef')))
    await assertFails(getDoc(doc(anon(), 'users/alice/shared/reef')))
  })
  it('只有本人能寫礁快照', async () => {
    await makeFriends('alice', 'bob')
    await assertFails(setDoc(doc(as('bob'), 'users/alice/shared/reef'), { owner: 'bob' }))
  })
})

describe('公開礁', () => {
  beforeEach(async () => {
    await updateDoc(doc(as('alice'), 'users/alice'), { shareEnabled: true, shareId: 'share123' })
    await setDoc(doc(as('alice'), 'publicReefs/share123'), { owner: 'alice', corals: [] })
  })
  it('未登入的訪客能讀，不能寫', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'publicReefs/share123')))
    await assertFails(setDoc(doc(anon(), 'publicReefs/share123'), { owner: 'x' }))
  })
  it('別人不能修改我的公開礁', async () => {
    await assertFails(setDoc(doc(as('bob'), 'publicReefs/share123'), { owner: 'bob' }))
    await assertFails(deleteDoc(doc(as('bob'), 'publicReefs/share123')))
  })
  it('關閉分享後不能再建立公開礁', async () => {
    await updateDoc(doc(as('alice'), 'users/alice'), { shareEnabled: false, shareId: null })
    await deleteDoc(doc(as('alice'), 'publicReefs/share123'))
    await assertFails(setDoc(doc(as('alice'), 'publicReefs/share123'), { owner: 'alice', corals: [] }))
  })
})

describe('好友代碼', () => {
  it('只能查單一文件，不能列出全部', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'friendCodes/ALICE2')))
    await assertFails(getDocs(collection(as('bob'), 'friendCodes')))
    await assertFails(getDoc(doc(anon(), 'friendCodes/ALICE2')))
  })
  it('不能搶別人的代碼', async () => {
    await assertFails(setDoc(doc(as('bob'), 'friendCodes/ZZZZZZ'), { uid: 'alice' }))
    await assertFails(deleteDoc(doc(as('bob'), 'friendCodes/ALICE2')))
  })
})

describe('好友邀請', () => {
  const req = (from: string, to: string) => ({ from, to, status: 'pending', createdAt: serverTimestamp() })

  it('可以用自己的身分寄出', async () => {
    await assertSucceeds(setDoc(doc(as('bob'), 'friendRequests/bob_alice'), req('bob', 'alice')))
  })
  it('不能用別人的身分寄', async () => {
    await assertFails(setDoc(doc(as('bob'), 'friendRequests/carol_alice'), req('carol', 'alice')))
  })
  it('不能寄給自己', async () => {
    await assertFails(setDoc(doc(as('bob'), 'friendRequests/bob_bob'), req('bob', 'bob')))
  })
  it('被封鎖時不能寄', async () => {
    await setDoc(doc(as('alice'), 'users/alice/blocks/bob'), { since: 1 })
    await assertFails(setDoc(doc(as('bob'), 'friendRequests/bob_alice'), req('bob', 'alice')))
  })
  it('只有收件人能接受', async () => {
    await setDoc(doc(as('bob'), 'friendRequests/bob_alice'), req('bob', 'alice'))
    await assertFails(acceptBatch(as('carol'), 'bob', 'alice'))
    await assertFails(acceptBatch(as('bob'), 'bob', 'alice'))
    await assertSucceeds(acceptBatch(as('alice'), 'bob', 'alice'))
    const p = await getDoc(doc(as('alice'), 'profiles/alice'))
    if (p.data()?.friendCount !== 1) throw new Error('好友數量應該是 1')
  })
  it('沒有邀請時不能直接建立好友', async () => {
    await assertFails(setDoc(doc(as('bob'), 'users/alice/friends/bob'), { since: 1 }))
    await assertFails(setDoc(doc(as('bob'), 'users/bob/friends/alice'), { since: 1 }))
  })
  it('只有寄件人能取消', async () => {
    await setDoc(doc(as('bob'), 'friendRequests/bob_alice'), req('bob', 'alice'))
    await assertFails(updateDoc(doc(as('alice'), 'friendRequests/bob_alice'), { status: 'cancelled' }))
    await assertSucceeds(updateDoc(doc(as('bob'), 'friendRequests/bob_alice'), { status: 'cancelled' }))
  })
  it('接受邀請時，超過 50 位好友會被拒絕', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore() as unknown as Firestore, 'profiles/alice'), { friendCount: 50 })
    })
    await setDoc(doc(as('bob'), 'friendRequests/bob_alice'), req('bob', 'alice'))
    await assertFails(acceptBatch(as('alice'), 'bob', 'alice'))
  })
  it('不能自己亂改好友數量', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'profiles/alice'), { friendCount: 0, friendRef: 'bob' }))
    await assertSucceeds(updateDoc(doc(as('alice'), 'profiles/alice'), { displayName: '愛麗絲' }))
  })
  it('刪除好友是雙向的，好友數量一起減少', async () => {
    await makeFriends('alice', 'bob')
    const db = as('alice')
    const batch = writeBatch(db)
    batch.delete(doc(db, 'users/alice/friends/bob'))
    batch.delete(doc(db, 'users/bob/friends/alice'))
    batch.update(doc(db, 'profiles/alice'), { friendCount: increment(-1), friendRef: 'bob' })
    batch.update(doc(db, 'profiles/bob'), { friendCount: increment(-1), friendRef: 'alice' })
    await assertSucceeds(batch.commit())
  })
})

describe('鼓勵小魚', () => {
  const fish = (from: string, date = dayOffset(0), message = '加油！') => ({
    from,
    message,
    date,
    createdAt: serverTimestamp(),
    read: false,
    reported: false,
  })
  const ref = (db: Firestore, from: string, date = dayOffset(0)) => doc(db, 'users/alice/encouragements', `${from}_${date}`)

  it('非好友不能送', async () => {
    await assertFails(setDoc(ref(as('carol'), 'carol'), fish('carol')))
  })
  it('好友可以送一隻；同一天第二隻會被拒絕', async () => {
    await makeFriends('alice', 'bob')
    await assertSucceeds(setDoc(ref(as('bob'), 'bob'), fish('bob')))
    await assertFails(setDoc(ref(as('bob'), 'bob'), fish('bob', dayOffset(0), '再一隻')))
  })
  it('不能用假的日期多送幾隻', async () => {
    await makeFriends('alice', 'bob')
    await assertFails(setDoc(ref(as('bob'), 'bob', dayOffset(-10)), fish('bob', dayOffset(-10))))
  })
  it('超過 50 字會被拒絕', async () => {
    await makeFriends('alice', 'bob')
    await assertFails(setDoc(ref(as('bob'), 'bob'), fish('bob', dayOffset(0), '加'.repeat(51))))
  })
  it('寄件人欄位不能冒用', async () => {
    await makeFriends('alice', 'bob')
    await makeFriends('alice', 'carol')
    await assertFails(setDoc(ref(as('bob'), 'carol'), fish('carol')))
  })
  it('只有收件人能刪除', async () => {
    await makeFriends('alice', 'bob')
    await setDoc(ref(as('bob'), 'bob'), fish('bob'))
    await assertFails(deleteDoc(ref(as('bob'), 'bob')))
    await assertSucceeds(updateDoc(ref(as('alice'), 'bob'), { reported: true }))
    await assertSucceeds(deleteDoc(ref(as('alice'), 'bob')))
  })
})

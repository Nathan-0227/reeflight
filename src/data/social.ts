// 資料存取層（社交功能）：個人資料、好友代碼、好友邀請、封鎖、鼓勵小魚、礁快照、公開分享。
import {
  collection,
  doc,
  getDoc,
  increment,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import {
  ENCOURAGE_MAX_LEN,
  FRIEND_LIMIT,
  makeFriendCode,
  makeShareId,
  type LocalDate,
  type ReefSnapshot,
} from '../engine'

export const profileDoc = (uid: string) => doc(db, 'profiles', uid)
export const privateUserDoc = (uid: string) => doc(db, 'users', uid)
export const friendsCol = (uid: string) => collection(db, 'users', uid, 'friends')
export const blocksCol = (uid: string) => collection(db, 'users', uid, 'blocks')
export const encouragementsCol = (uid: string) => collection(db, 'users', uid, 'encouragements')
export const snapshotDoc = (uid: string) => doc(db, 'users', uid, 'shared', 'reef')
export const requestsCol = collection(db, 'friendRequests')
export const requestDoc = (from: string, to: string) => doc(db, 'friendRequests', `${from}_${to}`)
export const friendCodeDoc = (code: string) => doc(db, 'friendCodes', code)
export const publicReefDoc = (shareId: string) => doc(db, 'publicReefs', shareId)

export const AVATARS = [
  { id: 'octopus', emoji: '🐙', label: '章魚' },
  { id: 'turtle', emoji: '🐢', label: '海龜' },
  { id: 'ray', emoji: '🪼', label: '水母' },
  { id: 'puffer', emoji: '🐡', label: '河豚' },
  { id: 'whale', emoji: '🐋', label: '鯨魚' },
  { id: 'shrimp', emoji: '🦐', label: '蝦子' },
  { id: 'crab', emoji: '🦀', label: '螃蟹' },
  { id: 'seal', emoji: '🦭', label: '海豹' },
  { id: 'dolphin', emoji: '🐬', label: '海豚' },
  { id: 'squid', emoji: '🦑', label: '魷魚' },
] as const

export function avatarEmoji(id: string | undefined): string {
  return AVATARS.find((a) => a.id === id)?.emoji ?? '🐠'
}

export interface Profile {
  uid: string
  displayName: string
  avatar: string
  friendCount: number
}

export interface PrivateUser {
  friendCode: string
  shareEnabled: boolean
  shareId: string | null
}

export interface FriendRequest {
  id: string
  from: string
  to: string
  status: 'pending' | 'accepted' | 'declined' | 'cancelled'
  createdAt: number
}

export interface Encouragement {
  id: string
  from: string
  message: string
  date: LocalDate
  createdAt: number
  read: boolean
  reported: boolean
}

/**
 * 第一次登入時建立個人資料與好友代碼。
 * 用交易確保好友代碼不重複。
 */
export async function ensureUser(uid: string, googleName: string | null) {
  const userRef = privateUserDoc(uid)
  const existing = await getDoc(userRef)
  if (existing.exists()) return
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeFriendCode()
    const ok = await runTransaction(db, async (tx) => {
      const codeSnap = await tx.get(friendCodeDoc(code))
      const userSnap = await tx.get(userRef)
      if (userSnap.exists()) return true
      if (codeSnap.exists()) return false
      tx.set(userRef, {
        friendCode: code,
        shareEnabled: false,
        shareId: null,
        createdAt: serverTimestamp(),
      })
      tx.set(profileDoc(uid), {
        displayName: (googleName ?? '潛水員').slice(0, 20),
        avatar: 'octopus',
        friendCount: 0,
        friendRef: null,
      })
      tx.set(friendCodeDoc(code), { uid })
      return true
    })
    if (ok) return
  }
  throw new Error('無法產生好友代碼，請稍後再試')
}

export function updateProfile(uid: string, patch: { displayName?: string; avatar?: string }) {
  return updateDoc(profileDoc(uid), patch)
}

/** 重新產生好友代碼：同一個交易裡刪除舊的、建立新的 */
export async function regenerateFriendCode(uid: string, oldCode: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeFriendCode()
    const ok = await runTransaction(db, async (tx) => {
      const snap = await tx.get(friendCodeDoc(code))
      if (snap.exists()) return false
      tx.delete(friendCodeDoc(oldCode))
      tx.set(friendCodeDoc(code), { uid })
      tx.update(privateUserDoc(uid), { friendCode: code })
      return true
    })
    if (ok) return code
  }
  throw new Error('無法產生好友代碼，請稍後再試')
}

export async function lookupFriendCode(code: string): Promise<string | null> {
  const snap = await getDoc(friendCodeDoc(code))
  return snap.exists() ? (snap.data().uid as string) : null
}

export async function getProfile(uid: string): Promise<Profile | null> {
  const snap = await getDoc(profileDoc(uid))
  if (!snap.exists()) return null
  const d = snap.data()
  return { uid, displayName: d.displayName, avatar: d.avatar, friendCount: d.friendCount ?? 0 }
}

// ───────── 好友邀請 ─────────

export async function sendFriendRequest(me: string, to: string) {
  await setDoc(requestDoc(me, to), {
    from: me,
    to,
    status: 'pending',
    createdAt: serverTimestamp(),
  })
}

export function cancelFriendRequest(me: string, to: string) {
  return updateDoc(requestDoc(me, to), { status: 'cancelled' })
}

export function declineFriendRequest(from: string, me: string) {
  return updateDoc(requestDoc(from, me), { status: 'declined' })
}

/**
 * 接受邀請：一個批次同時建立雙方的好友文件、更新雙方好友數量和邀請狀態。
 * 安全規則會確認確實有等待中的邀請，而且雙方都不超過 50 位好友。
 */
export async function acceptFriendRequest(from: string, me: string) {
  const [a, b] = await Promise.all([getProfile(from), getProfile(me)])
  if ((a?.friendCount ?? 0) >= FRIEND_LIMIT) throw new Error('對方的好友已達 50 人上限')
  if ((b?.friendCount ?? 0) >= FRIEND_LIMIT) throw new Error('你的好友已達 50 人上限')
  const batch = writeBatch(db)
  batch.update(requestDoc(from, me), { status: 'accepted' })
  batch.set(doc(friendsCol(me), from), { since: serverTimestamp() })
  batch.set(doc(friendsCol(from), me), { since: serverTimestamp() })
  batch.update(profileDoc(me), { friendCount: increment(1), friendRef: from })
  batch.update(profileDoc(from), { friendCount: increment(1), friendRef: me })
  await batch.commit()
}

/** 刪除好友：雙方都移除 */
export async function removeFriend(me: string, friend: string) {
  const batch = writeBatch(db)
  batch.delete(doc(friendsCol(me), friend))
  batch.delete(doc(friendsCol(friend), me))
  batch.update(profileDoc(me), { friendCount: increment(-1), friendRef: friend })
  batch.update(profileDoc(friend), { friendCount: increment(-1), friendRef: me })
  await batch.commit()
}

/** 封鎖：如果是好友就先刪除，再加入封鎖名單 */
export async function blockUser(me: string, other: string, isFriend: boolean) {
  if (isFriend) await removeFriend(me, other)
  await setDoc(doc(blocksCol(me), other), { since: serverTimestamp() })
  // 對方送來、還在等待的邀請順便拒絕
  const incoming = await getDoc(requestDoc(other, me)).catch(() => null)
  if (incoming?.exists() && incoming.data().status === 'pending') {
    await declineFriendRequest(other, me)
  }
}

export function unblockUser(me: string, other: string) {
  return deleteDoc(doc(blocksCol(me), other))
}

// ───────── 鼓勵小魚 ─────────

export function encouragementId(from: string, date: LocalDate) {
  return `${from}_${date}`
}

export async function hasSentToday(me: string, to: string, today: LocalDate) {
  const snap = await getDoc(doc(encouragementsCol(to), encouragementId(me, today)))
  return snap.exists()
}

export async function sendEncouragement(me: string, to: string, today: LocalDate, message: string) {
  const text = message.trim().slice(0, ENCOURAGE_MAX_LEN)
  const ref = doc(encouragementsCol(to), encouragementId(me, today))
  await setDoc(ref, {
    from: me,
    message: text,
    date: today,
    createdAt: serverTimestamp(),
    read: false,
    reported: false,
  })
}

export function markEncouragementRead(me: string, id: string) {
  return updateDoc(doc(encouragementsCol(me), id), { read: true })
}

export function reportEncouragement(me: string, id: string) {
  return updateDoc(doc(encouragementsCol(me), id), { reported: true, read: true })
}

export function deleteEncouragement(me: string, id: string) {
  return deleteDoc(doc(encouragementsCol(me), id))
}

// ───────── 礁快照與公開分享 ─────────

export function writeSnapshot(uid: string, snap: ReefSnapshot) {
  return setDoc(snapshotDoc(uid), { ...snap, owner: uid })
}

export function writePublicReef(
  uid: string,
  shareId: string,
  snap: ReefSnapshot,
  profile: { displayName: string; avatar: string },
) {
  return setDoc(publicReefDoc(shareId), { ...snap, owner: uid, ...profile })
}

export async function enableSharing(uid: string) {
  const shareId = makeShareId()
  await updateDoc(privateUserDoc(uid), { shareEnabled: true, shareId })
  return shareId
}

// 先改設定、再刪舊文件：這樣安全規則就不會讓舊代號的文件被重新建立
export async function disableSharing(uid: string, shareId: string | null) {
  await updateDoc(privateUserDoc(uid), { shareEnabled: false, shareId: null })
  if (shareId) await deleteDoc(publicReefDoc(shareId)).catch(() => undefined)
}

export async function regenerateShareId(uid: string, oldId: string | null) {
  const shareId = makeShareId()
  await updateDoc(privateUserDoc(uid), { shareEnabled: true, shareId })
  if (oldId) await deleteDoc(publicReefDoc(oldId)).catch(() => undefined)
  return shareId
}

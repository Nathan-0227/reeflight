// 參觀好友的礁，並放一隻鼓勵小魚
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { onSnapshot } from 'firebase/firestore'
import { useData } from '../data/DataProvider'
import { avatarEmoji, blockUser, hasSentToday, sendEncouragement, snapshotDoc } from '../data/social'
import { useProfiles } from '../data/useProfiles'
import { Reef } from '../components/Reef'
import { snapshotToView } from '../components/snapshotView'
import { Confirm, Empty, Section, errorText, useToast } from '../components/ui'
import { ENCOURAGE_MAX_LEN, type ReefSnapshot } from '../engine'

export default function FriendReef() {
  const { uid: friendUid = '' } = useParams()
  const { uid, friends, today } = useData()
  const toast = useToast()
  const isFriend = friends.includes(friendUid)
  const profile = useProfiles([friendUid]).get(friendUid)
  const [snap, setSnap] = useState<ReefSnapshot | null | undefined>(undefined)
  const [sent, setSent] = useState<boolean | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmBlock, setConfirmBlock] = useState(false)

  useEffect(() => {
    if (!isFriend) return
    return onSnapshot(
      snapshotDoc(friendUid),
      (s) => setSnap(s.exists() ? (s.data() as ReefSnapshot) : null),
      () => setSnap(null),
    )
  }, [friendUid, isFriend])

  useEffect(() => {
    if (!isFriend) return
    hasSentToday(uid, friendUid, today)
      .then(setSent)
      .catch(() => setSent(false))
  }, [uid, friendUid, today, isFriend])

  const corals = useMemo(() => (snap ? snapshotToView(snap) : []), [snap])

  if (!isFriend) {
    return (
      <div className="pt-6">
        <Empty icon="🔒">你們還不是好友，看不到這片礁。</Empty>
        <Link to="/friends" className="btn btn-ghost mt-4 w-full">
          回好友列表
        </Link>
      </div>
    )
  }

  const visible = snap?.corals.filter((c) => c.name) ?? []
  const mystery = (snap?.corals.length ?? 0) - visible.length

  return (
    <div className="pt-2">
      <Link to="/friends" className="text-xs text-cyan-300/80">
        ‹ 好友
      </Link>
      <div className="mb-3 mt-2 flex items-center gap-3">
        <span className="text-3xl">{avatarEmoji(profile?.avatar)}</span>
        <div>
          <h1 className="text-lg font-semibold">{profile?.displayName ?? '…'} 的礁</h1>
          {snap && (
            <div className="text-xs text-cyan-100/55">
              整片礁連勝 {snap.reefStreak} 天 · {snap.fish} 隻魚 · 更新於 {snap.updatedDate}
            </div>
          )}
        </div>
      </div>

      {snap === undefined ? (
        <div className="h-[300px] animate-pulse rounded-3xl bg-cyan-200/5" />
      ) : snap === null ? (
        <Empty icon="🌊">這片礁還在形成中，等好友打開 App 之後就看得到了。</Empty>
      ) : (
        <Reef corals={corals} fish={snap.fish} glow={snap.glow} emptyHint="好友還沒有種下珊瑚" />
      )}

      {snap && (
        <Section title="他在努力的事">
          {visible.length === 0 ? (
            <p className="px-1 text-sm text-cyan-100/45">好友的習慣都設成私人的。</p>
          ) : (
            <ul className="space-y-2">
              {visible.map((c) => (
                <li key={c.seed} className="glass flex justify-between rounded-2xl px-3.5 py-2.5 text-sm">
                  <span className="truncate">{c.name}</span>
                  <span className="shrink-0 text-cyan-100/55">
                    連勝 {c.currentStreak} 天 · 最長 {c.longestStreak}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {mystery > 0 && <p className="mt-2 px-1 text-xs text-cyan-100/40">還有 {mystery} 群神秘珊瑚 🔒</p>}
        </Section>
      )}

      <Section title="放一隻鼓勵小魚">
        <div className="glass rounded-2xl p-4">
          {sent ? (
            <p className="text-sm text-cyan-100/70">今天已經送過小魚給他了，明天再來吧 🐠</p>
          ) : (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault()
                setBusy(true)
                try {
                  await sendEncouragement(uid, friendUid, today, message)
                  setSent(true)
                  setMessage('')
                  toast('小魚游過去了！牠會在好友的礁上游 7 天')
                } catch (err) {
                  toast(errorText(err))
                } finally {
                  setBusy(false)
                }
              }}
            >
              <textarea
                className="field min-h-16"
                value={message}
                maxLength={ENCOURAGE_MAX_LEN}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="寫一句打氣的話（可以不寫）"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-cyan-100/40">
                  {message.length}/{ENCOURAGE_MAX_LEN} · 每天對同一人 1 隻
                </span>
                <button className="btn btn-primary" disabled={busy || sent === null}>
                  送出小魚 🐠
                </button>
              </div>
            </form>
          )}
        </div>
      </Section>

      <button className="mt-8 w-full text-center text-xs text-cyan-100/35" onClick={() => setConfirmBlock(true)}>
        封鎖這個人
      </button>
      <Confirm
        open={confirmBlock}
        title="封鎖這個人？"
        danger
        confirmLabel="封鎖"
        message="你們會解除好友關係，對方也無法再送邀請給你。"
        onClose={() => setConfirmBlock(false)}
        onConfirm={async () => {
          try {
            await blockUser(uid, friendUid, true)
            toast('已封鎖')
          } catch (e) {
            toast(errorText(e))
          }
        }}
      />
    </div>
  )
}

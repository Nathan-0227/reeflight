// 好友：加好友、邀請、好友名單、封鎖名單
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import {
  acceptFriendRequest,
  avatarEmoji,
  blockUser,
  cancelFriendRequest,
  declineFriendRequest,
  lookupFriendCode,
  removeFriend,
  sendFriendRequest,
  unblockUser,
} from '../data/social'
import { invalidateProfile, useProfiles } from '../data/useProfiles'
import { Confirm, Empty, Section, errorText, useToast } from '../components/ui'
import { FRIEND_LIMIT, normalizeFriendCode } from '../engine'

export default function Friends() {
  const { uid, friends, blocks, incoming, outgoing, profile } = useData()
  const toast = useToast()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<{ kind: 'remove' | 'block'; uid: string } | null>(null)
  const profiles = useProfiles([...friends, ...blocks, ...incoming.map((r) => r.from), ...outgoing.map((r) => r.to)])
  const nameOf = (id: string) => profiles.get(id)?.displayName ?? '…'
  const full = (profile?.friendCount ?? friends.length) >= FRIEND_LIMIT

  const send = async () => {
    const c = normalizeFriendCode(code)
    if (!c) return toast('代碼格式不對，應該像 REEF-7K2QX9')
    setBusy(true)
    try {
      const target = await lookupFriendCode(c)
      if (!target) return toast('找不到這個代碼')
      if (target === uid) return toast('這是你自己的代碼喔')
      if (friends.includes(target)) return toast('你們已經是好友了')
      if (blocks.includes(target)) return toast('你封鎖了這個人，請先解除封鎖')
      if (incoming.some((r) => r.from === target)) return toast('對方已經邀請你了，往下看「收到的邀請」')
      if (full) return toast(`好友已達 ${FRIEND_LIMIT} 人上限`)
      await sendFriendRequest(uid, target)
      invalidateProfile(target)
      setCode('')
      toast('已送出好友邀請')
    } catch (e) {
      // 被對方封鎖時，安全規則會拒絕；不透露是被封鎖
      toast((e as { code?: string }).code?.includes('permission') ? '無法送出邀請' : errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const row = (id: string, actions: ReactNode, sub?: string) => (
    <li key={id} className="glass flex items-center gap-3 rounded-2xl px-3.5 py-3">
      <span className="text-2xl">{avatarEmoji(profiles.get(id)?.avatar)}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate">{nameOf(id)}</div>
        {sub && <div className="text-xs text-cyan-100/45">{sub}</div>}
      </div>
      <div className="flex shrink-0 gap-1.5">{actions}</div>
    </li>
  )

  return (
    <div className="pt-2">
      <h1 className="text-xl font-semibold">好友</h1>

      <div className="glass mt-4 rounded-2xl p-4">
        <div className="mb-2 text-sm text-cyan-100/70">用好友代碼加好友</div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <input className="field font-mono uppercase" value={code} onChange={(e) => setCode(e.target.value)} placeholder="REEF-XXXXXX" maxLength={14} />
          <button className="btn btn-primary shrink-0" disabled={busy || !code.trim()}>
            送出邀請
          </button>
        </form>
        <p className="mt-2 text-xs text-cyan-100/45">
          {friends.length} / {FRIEND_LIMIT} 位好友{full ? ' · 已達上限，無法再加' : ''} · 你的代碼在「設定」裡
        </p>
      </div>

      {incoming.length > 0 && (
        <Section title={`收到的邀請（${incoming.length}）`}>
          <ul className="space-y-2">
            {incoming.map((r) =>
              row(
                r.from,
                <>
                  <button
                    className="btn btn-primary !px-3 !py-1.5 text-xs"
                    onClick={() =>
                      acceptFriendRequest(r.from, uid)
                        .then(() => toast('你們成為好友了 🐠'))
                        .catch((e) => toast(errorText(e)))
                    }
                  >
                    接受
                  </button>
                  <button className="btn btn-ghost !px-3 !py-1.5 text-xs" onClick={() => declineFriendRequest(r.from, uid).catch((e) => toast(errorText(e)))}>
                    拒絕
                  </button>
                  <button className="btn btn-ghost !px-2 !py-1.5 text-xs" onClick={() => setConfirm({ kind: 'block', uid: r.from })} aria-label="封鎖">
                    🚫
                  </button>
                </>,
                '想加你為好友',
              ),
            )}
          </ul>
        </Section>
      )}

      {outgoing.length > 0 && (
        <Section title="等待回覆">
          <ul className="space-y-2">
            {outgoing.map((r) =>
              row(
                r.to,
                <button className="btn btn-ghost !px-3 !py-1.5 text-xs" onClick={() => cancelFriendRequest(uid, r.to).catch((e) => toast(errorText(e)))}>
                  取消
                </button>,
                '已送出邀請',
              ),
            )}
          </ul>
        </Section>
      )}

      <Section title={`我的好友（${friends.length}）`}>
        {friends.length === 0 ? (
          <Empty icon="👥">還沒有好友。把你的好友代碼給朋友，或輸入對方的代碼。</Empty>
        ) : (
          <ul className="space-y-2">
            {friends.map((f) =>
              row(
                f,
                <>
                  <Link to={`/friends/${f}`} className="btn btn-primary !px-3 !py-1.5 text-xs">
                    參觀礁
                  </Link>
                  <button className="btn btn-ghost !px-3 !py-1.5 text-xs" onClick={() => setConfirm({ kind: 'remove', uid: f })}>
                    刪除
                  </button>
                </>,
              ),
            )}
          </ul>
        )}
      </Section>

      {blocks.length > 0 && (
        <Section title="封鎖名單">
          <ul className="space-y-2">
            {blocks.map((b) =>
              row(
                b,
                <button className="btn btn-ghost !px-3 !py-1.5 text-xs" onClick={() => unblockUser(uid, b).then(() => toast('已解除封鎖')).catch((e) => toast(errorText(e)))}>
                  解除封鎖
                </button>,
                '對方無法送邀請給你',
              ),
            )}
          </ul>
        </Section>
      )}

      {friends.length > 0 && (
        <p className="mt-6 text-center text-xs text-cyan-100/40">想封鎖好友？先在下面刪除，或從他的礁頁面封鎖。</p>
      )}

      <Confirm
        open={confirm !== null}
        title={confirm?.kind === 'block' ? '封鎖這個人？' : '刪除好友？'}
        danger
        confirmLabel={confirm?.kind === 'block' ? '封鎖' : '刪除'}
        message={
          confirm?.kind === 'block'
            ? `「${confirm ? nameOf(confirm.uid) : ''}」將無法再送邀請給你；如果是好友，也會一起刪除。`
            : `你和「${confirm ? nameOf(confirm.uid) : ''}」都會從彼此的好友名單移除。`
        }
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!confirm) return
          try {
            if (confirm.kind === 'remove') await removeFriend(uid, confirm.uid)
            else await blockUser(uid, confirm.uid, friends.includes(confirm.uid))
            toast(confirm.kind === 'remove' ? '已刪除好友' : '已封鎖')
          } catch (e) {
            toast(errorText(e))
          }
        }}
      />
    </div>
  )
}

// 設定：個人資料、頭像、好友代碼、公開分享、登出
import { useEffect, useState } from 'react'
import { useAuth, useData } from '../data/DataProvider'
import {
  AVATARS,
  disableSharing,
  enableSharing,
  regenerateFriendCode,
  regenerateShareId,
  updateProfile,
} from '../data/social'
import { Confirm, Section, errorText, useToast } from '../components/ui'
import { displayFriendCode } from '../engine'

export default function Settings() {
  const { uid, profile, privateUser } = useData()
  const { logOut, user } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(profile?.displayName ?? '')
  const [confirmCode, setConfirmCode] = useState(false)
  const [confirmLink, setConfirmLink] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (profile) setName(profile.displayName)
  }, [profile?.displayName]) // eslint-disable-line react-hooks/exhaustive-deps

  const shareUrl = privateUser?.shareId ? `${window.location.origin}/r/${privateUser.shareId}` : null

  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(msg)
    } catch {
      toast('無法自動複製，請手動選取')
    }
  }

  const toggleShare = async () => {
    if (!privateUser) return
    setBusy(true)
    try {
      if (privateUser.shareEnabled) {
        await disableSharing(uid, privateUser.shareId)
        toast('已關閉公開分享，舊連結立刻失效')
      } else {
        await enableSharing(uid)
        toast('已開啟公開分享')
      }
    } catch (e) {
      toast(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pt-2">
      <h1 className="text-xl font-semibold">設定</h1>

      <Section title="個人資料">
        <div className="glass space-y-4 rounded-2xl p-4">
          <label className="block">
            <span className="mb-1.5 block text-sm text-cyan-100/70">顯示名稱（好友看到的名字）</span>
            <div className="flex gap-2">
              <input className="field" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
              <button
                className="btn btn-primary shrink-0"
                disabled={!name.trim() || name.trim() === profile?.displayName}
                onClick={() => {
                  updateProfile(uid, { displayName: name.trim().slice(0, 20) }).catch((e) => toast(errorText(e)))
                  toast('已更新名稱')
                }}
              >
                儲存
              </button>
            </div>
          </label>
          <div>
            <span className="mb-1.5 block text-sm text-cyan-100/70">頭像（用海洋生物，不用真實照片）</span>
            <div className="grid grid-cols-5 gap-2">
              {AVATARS.map((a) => (
                <button
                  key={a.id}
                  className="chip flex flex-col items-center !rounded-2xl !py-2 text-2xl"
                  aria-pressed={profile?.avatar === a.id}
                  aria-label={a.label}
                  onClick={() => updateProfile(uid, { avatar: a.id }).catch((e) => toast(errorText(e)))}
                >
                  {a.emoji}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-cyan-100/40">登入帳號：{user?.email}</p>
        </div>
      </Section>

      <Section title="好友代碼">
        <div className="glass rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="font-mono text-2xl tracking-widest text-cyan-50">{privateUser ? displayFriendCode(privateUser.friendCode) : '…'}</div>
            {privateUser && (
              <button className="btn btn-ghost !py-1.5 text-xs" onClick={() => copy(displayFriendCode(privateUser.friendCode), '已複製好友代碼')}>
                複製
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-cyan-100/45">把代碼給朋友，他就能送好友邀請給你，不需要公開 Email。</p>
          <button className="mt-3 text-xs text-cyan-300/80 underline-offset-2 hover:underline" onClick={() => setConfirmCode(true)}>
            重新產生代碼
          </button>
        </div>
      </Section>

      <Section title="公開分享我的礁">
        <div className="glass rounded-2xl p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div>公開分享</div>
              <div className="text-xs text-cyan-100/45">訪客不用登入就能看到你的礁，但只看得到設成「🌐 公開」的習慣名稱。</div>
            </div>
            <button
              role="switch"
              aria-checked={Boolean(privateUser?.shareEnabled)}
              aria-label="公開分享我的礁"
              disabled={busy}
              onClick={toggleShare}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${privateUser?.shareEnabled ? 'bg-cyan-400' : 'bg-cyan-100/15'}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${privateUser?.shareEnabled ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
          {privateUser?.shareEnabled && shareUrl && (
            <div className="mt-4 space-y-2">
              <div className="break-all rounded-xl bg-black/30 px-3 py-2 font-mono text-xs text-cyan-100/80">{shareUrl}</div>
              <div className="flex gap-2">
                <button className="btn btn-ghost !py-1.5 text-xs" onClick={() => copy(shareUrl, '已複製分享連結')}>
                  複製連結
                </button>
                <a className="btn btn-ghost !py-1.5 text-xs" href={shareUrl} target="_blank" rel="noreferrer">
                  預覽
                </a>
                <button className="btn btn-ghost !py-1.5 text-xs" onClick={() => setConfirmLink(true)}>
                  重新產生
                </button>
              </div>
            </div>
          )}
        </div>
      </Section>

      <button className="btn btn-ghost mt-8 w-full" onClick={() => logOut()}>
        登出
      </button>

      <Confirm
        open={confirmCode}
        title="重新產生好友代碼？"
        message="舊的代碼會立刻失效，已經是好友的人不受影響。"
        onClose={() => setConfirmCode(false)}
        onConfirm={async () => {
          if (!privateUser) return
          try {
            const code = await regenerateFriendCode(uid, privateUser.friendCode)
            toast(`新的代碼：${displayFriendCode(code)}`)
          } catch (e) {
            toast(errorText(e))
          }
        }}
      />
      <Confirm
        open={confirmLink}
        title="重新產生分享連結？"
        message="舊的連結會立刻失效，之前分享出去的人就看不到了。"
        onClose={() => setConfirmLink(false)}
        onConfirm={async () => {
          try {
            await regenerateShareId(uid, privateUser?.shareId ?? null)
            toast('已產生新的分享連結')
          } catch (e) {
            toast(errorText(e))
          }
        }}
      />
    </div>
  )
}

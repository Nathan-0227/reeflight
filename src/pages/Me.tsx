// 「我的」：個人頁的入口
import { Link } from 'react-router-dom'
import { useAuth, useData } from '../data/DataProvider'
import { avatarEmoji } from '../data/social'
import { displayFriendCode } from '../engine'

export default function Me() {
  const { profile, privateUser, reef, habits, friends, incoming, encouragements } = useData()
  const { logOut } = useAuth()
  const unreadFish = encouragements.filter((e) => !e.read).length
  const links = [
    { to: '/habits', icon: '🪸', label: '習慣管理', hint: `${habits.filter((h) => h.status === 'active').length} 個使用中` },
    { to: '/friends', icon: '👥', label: '好友', hint: incoming.length ? `${incoming.length} 個新邀請` : `${friends.length} 位好友`, dot: incoming.length > 0 },
    { to: '/encouragements', icon: '🐠', label: '收到的鼓勵', hint: unreadFish ? `${unreadFish} 隻新的小魚` : `共 ${encouragements.length} 隻`, dot: unreadFish > 0 },
    { to: '/settings', icon: '⚙️', label: '設定', hint: '個人資料、好友代碼、公開分享' },
  ]
  return (
    <div className="pt-2">
      <div className="glass flex items-center gap-4 rounded-3xl p-5">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-cyan-300/10 text-4xl">{avatarEmoji(profile?.avatar)}</div>
        <div className="min-w-0">
          <div className="truncate text-lg font-semibold">{profile?.displayName ?? '潛水員'}</div>
          <div className="text-xs text-cyan-100/50">{privateUser ? displayFriendCode(privateUser.friendCode) : ''}</div>
          <div className="mt-1 text-xs text-cyan-100/60">
            整片礁連勝 {reef.reefStreak} 天 · 最長 {reef.reefLongestStreak} 天
          </div>
        </div>
      </div>
      <ul className="mt-5 space-y-2">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="glass flex items-center gap-3 rounded-2xl px-4 py-3.5">
              <span className="text-xl">{l.icon}</span>
              <div className="flex-1">
                <div>{l.label}</div>
                <div className="text-xs text-cyan-100/45">{l.hint}</div>
              </div>
              {l.dot && <span className="h-2 w-2 rounded-full bg-pink-500" />}
              <span className="text-cyan-100/30">›</span>
            </Link>
          </li>
        ))}
      </ul>
      <button className="btn btn-ghost mt-6 w-full" onClick={() => logOut()}>
        登出
      </button>
    </div>
  )
}

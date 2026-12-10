// 收到的鼓勵（也是小鈴鐺的通知頁）
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../data/DataProvider'
import { avatarEmoji, deleteEncouragement, markEncouragementRead, reportEncouragement } from '../data/social'
import { useProfiles } from '../data/useProfiles'
import { Empty, Section, errorText, useToast } from '../components/ui'

export default function Encouragements() {
  const { uid, encouragements, incoming } = useData()
  const toast = useToast()
  const profiles = useProfiles([...encouragements.map((e) => e.from), ...incoming.map((r) => r.from)])

  // 打開這一頁就把小魚標成已讀
  useEffect(() => {
    encouragements.filter((e) => !e.read).forEach((e) => markEncouragementRead(uid, e.id).catch(() => undefined))
  }, [encouragements, uid])

  return (
    <div className="pt-2">
      <h1 className="text-xl font-semibold">通知</h1>

      {incoming.length > 0 && (
        <Link to="/friends" className="glass mt-4 flex items-center gap-3 rounded-2xl px-4 py-3">
          <span className="text-xl">👥</span>
          <span className="flex-1 text-sm">
            {incoming.map((r) => profiles.get(r.from)?.displayName ?? '有人').join('、')} 想加你為好友
          </span>
          <span className="text-cyan-100/40">›</span>
        </Link>
      )}

      <Section title={`收到的鼓勵小魚（${encouragements.length}）`}>
        {encouragements.length === 0 ? (
          <Empty icon="🐠">還沒有收到小魚。好友參觀你的礁時可以送你一隻。</Empty>
        ) : (
          <ul className="space-y-2">
            {encouragements.map((e) => {
              const p = profiles.get(e.from)
              const swimming = Date.now() - e.createdAt < 7 * 86_400_000
              return (
                <li key={e.id} className={`glass rounded-2xl px-4 py-3 ${e.reported ? 'opacity-50' : ''}`}>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-xl">{avatarEmoji(p?.avatar)}</span>
                    <span className="flex-1 truncate">{p?.displayName ?? '好友'}</span>
                    <span className="text-xs text-cyan-100/40">{e.date}</span>
                  </div>
                  {e.message && <p className="mt-2 text-cyan-50">「{e.message}」</p>}
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="text-cyan-100/45">{e.reported ? '已檢舉，已從礁上移除' : swimming ? '🐠 正在你的礁上游' : '已經游回大海了'}</span>
                    <div className="flex gap-3">
                      {!e.reported && e.message && (
                        <button className="text-cyan-100/50" onClick={() => reportEncouragement(uid, e.id).then(() => toast('已檢舉，這隻小魚不會再出現')).catch((err) => toast(errorText(err)))}>
                          檢舉
                        </button>
                      )}
                      <button className="text-pink-300/80" onClick={() => deleteEncouragement(uid, e.id).catch((err) => toast(errorText(err)))}>
                        刪除
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Section>
    </div>
  )
}

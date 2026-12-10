// 公開礁頁面：不用登入就能看
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getDoc } from 'firebase/firestore'
import { avatarEmoji, publicReefDoc } from '../data/social'
import { Reef } from '../components/Reef'
import { snapshotToView } from '../components/snapshotView'
import type { ReefSnapshot } from '../engine'

type PublicReefData = ReefSnapshot & { displayName: string; avatar: string }

export default function PublicReef() {
  const { shareId = '' } = useParams()
  const [data, setData] = useState<PublicReefData | null | undefined>(undefined)

  useEffect(() => {
    getDoc(publicReefDoc(shareId))
      .then((s) => setData(s.exists() ? (s.data() as PublicReefData) : null))
      .catch(() => setData(null))
  }, [shareId])

  const corals = useMemo(() => (data ? snapshotToView(data) : []), [data])

  return (
    <div className="mx-auto min-h-screen max-w-2xl px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="mb-4 flex items-center gap-2 text-sm text-cyan-200/70">
        <span className="text-lg">🪸</span> Reeflight
      </div>
      {data === undefined ? (
        <div className="h-[300px] animate-pulse rounded-3xl bg-cyan-200/5" />
      ) : data === null ? (
        <div className="glass rounded-3xl p-8 text-center">
          <div className="text-4xl">🌊</div>
          <h1 className="mt-3 text-lg font-semibold">這個分享連結已經失效</h1>
          <p className="mt-1 text-sm text-cyan-100/55">主人可能關閉了公開分享，或換了新的連結。</p>
        </div>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-3">
            <span className="text-4xl">{avatarEmoji(data.avatar)}</span>
            <div>
              <h1 className="text-xl font-semibold">{data.displayName} 的珊瑚礁</h1>
              <p className="text-sm text-cyan-100/60">
                整片礁連勝 <span className="text-amber-200">{data.reefStreak}</span> 天 · {data.fish} 隻魚
              </p>
            </div>
          </div>
          <Reef corals={corals} fish={data.fish} glow={data.glow} emptyHint="這片礁還在形成中" />
          {data.corals.some((c) => c.name) && (
            <ul className="mt-4 space-y-2">
              {data.corals
                .filter((c) => c.name)
                .map((c) => (
                  <li key={c.seed} className="glass flex justify-between rounded-2xl px-4 py-2.5 text-sm">
                    <span>{c.name}</span>
                    <span className="text-cyan-100/60">
                      連勝 {c.currentStreak} 天 · 最長 {c.longestStreak} 天
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </>
      )}
      <div className="mt-8 text-center">
        <Link to="/" className="btn btn-ghost">
          我也想養一片礁 🪸
        </Link>
      </div>
    </div>
  )
}

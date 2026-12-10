// 礁快照：給好友或公開連結看的去識別化資料。
// Firestore 規則沒辦法隱藏文件中的某些欄位，所以另外產生只含可公開資訊的文件。
import type { ReefState } from './reef'
import type { Privacy } from './types'

export interface SnapshotCoral {
  /** 在快照中只用穩定的種子決定位置，不暴露真實的習慣 ID */
  seed: string
  shape: string
  color: string
  segments: number
  brightness: number
  bleach: number
  petrified: boolean
  privacy: Privacy
  /** 只有可見的習慣才有名稱和連勝 */
  name: string | null
  currentStreak: number | null
  longestStreak: number | null
}

export interface ReefSnapshot {
  corals: SnapshotCoral[]
  fish: number
  glow: number
  reefStreak: number
  updatedDate: string
}

/** 簡單的字串雜湊（FNV-1a），讓快照裡的種子穩定但看不出原本的 ID */
export function hashSeed(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

/**
 * audience = 'friends'：好友可見＋公開的習慣附名稱
 * audience = 'public'：只有公開的習慣附名稱
 */
export function buildSnapshot(reef: ReefState, audience: 'friends' | 'public'): ReefSnapshot {
  const visible = (p: Privacy) => (audience === 'friends' ? p !== 'private' : p === 'public')
  return {
    corals: reef.corals.map((c) => {
      const show = visible(c.privacy)
      return {
        seed: hashSeed(c.habitId),
        shape: c.shape,
        color: c.color,
        segments: c.segments,
        brightness: c.brightness,
        bleach: c.bleach,
        petrified: c.petrified,
        privacy: c.privacy,
        name: show ? c.name : null,
        currentStreak: show ? c.currentStreak : null,
        longestStreak: show ? c.longestStreak : null,
      }
    }),
    fish: reef.fish,
    glow: reef.glow,
    reefStreak: reef.reefStreak,
    updatedDate: reef.today,
  }
}

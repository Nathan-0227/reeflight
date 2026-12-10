import type { ReefSnapshot } from '../engine'
import type { ReefCoralView } from './Reef'

/** 把快照（好友或公開）轉成礁畫面的格式 */
export function snapshotToView(snap: ReefSnapshot): ReefCoralView[] {
  return (snap.corals ?? []).map((c, i) => ({
    key: `${c.seed}-${i}`,
    seed: c.seed,
    shape: c.shape,
    color: c.color,
    segments: c.segments,
    brightness: c.brightness,
    bleach: c.bleach,
    petrified: c.petrified,
    name: c.name,
    currentStreak: c.currentStreak,
    longestStreak: c.longestStreak,
  }))
}

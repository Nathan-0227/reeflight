// 讀取多位使用者的公開個人資料（顯示名稱、頭像），有簡單的記憶體快取。
import { useEffect, useState } from 'react'
import { getProfile, type Profile } from './social'

const cache = new Map<string, Profile | null>()
const pending = new Map<string, Promise<Profile | null>>()

function fetchProfile(uid: string) {
  if (cache.has(uid)) return Promise.resolve(cache.get(uid)!)
  let p = pending.get(uid)
  if (!p) {
    p = getProfile(uid)
      .catch(() => null)
      .then((r) => {
        cache.set(uid, r)
        pending.delete(uid)
        return r
      })
    pending.set(uid, p)
  }
  return p
}

export function invalidateProfile(uid: string) {
  cache.delete(uid)
}

export function useProfiles(uids: string[]): Map<string, Profile | null> {
  const key = [...new Set(uids)].sort().join(',')
  const [map, setMap] = useState<Map<string, Profile | null>>(() => new Map())
  useEffect(() => {
    let alive = true
    const ids = key ? key.split(',') : []
    Promise.all(ids.map((id) => fetchProfile(id).then((p) => [id, p] as const))).then((entries) => {
      if (alive) setMap(new Map(entries))
    })
    return () => {
      alive = false
    }
  }, [key])
  return map
}

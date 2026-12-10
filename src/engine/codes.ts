// 好友代碼與分享代號。

// 去掉容易看錯的 0/O、1/I/L
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

/** 產生 6 碼好友代碼，例如 7K2QX9；顯示時加上 REEF- 前綴 */
export function makeFriendCode(random: () => number = Math.random): string {
  let s = ''
  for (let i = 0; i < 6; i++) s += ALPHABET[Math.floor(random() * ALPHABET.length)]
  return s
}

/** 把使用者輸入的代碼（可能有前綴、小寫、空白）整理成 6 碼 */
export function normalizeFriendCode(input: string): string | null {
  const s = input.toUpperCase().replace(/\s|-/g, '').replace(/^REEF/, '')
  return /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/.test(s) ? s : null
}

export function displayFriendCode(code: string): string {
  return `REEF-${code}`
}

/** 公開分享代號：較長，避免被猜到 */
export function makeShareId(random: () => number = Math.random): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789'
  let s = ''
  for (let i = 0; i < 16; i++) s += chars[Math.floor(random() * chars.length)]
  return s
}

export const ENCOURAGE_MAX_LEN = 50
export const ENCOURAGE_DAYS = 7
export const FRIEND_LIMIT = 50

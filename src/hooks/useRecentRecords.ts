import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/** The records opened last, newest first, for Jump to: "order:015/KMA/26",
 *  "client:7". Kept in this browser, per account. */
const MAX = 12
const KIND: Record<string, string> = { orders: 'order', invoice: 'invoice', clients: 'client', delivery: 'delivery', quotations: 'quotation' }
const storageKey = (userId: number | string) => `kma-recent:${userId}`

/** The record an address is about ("/orders/015%2FKMA%2F26/spk" is the order
 *  too), or null for a list. */
export function recordAt(pathname: string): string | null {
  const [, area, id] = pathname.split('/')
  if (!KIND[area] || !id) return null
  try { return `${KIND[area]}:${decodeURIComponent(id)}` } catch { return null }
}

export function recentRecords(userId: number | string | undefined): string[] {
  if (userId == null) return []
  try {
    const v = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '[]')
    return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []
  } catch { return [] }
}

/** Notes each record's page as it's opened. */
export function useNoteRecent(userId: number | string | undefined) {
  const { pathname } = useLocation()
  useEffect(() => {
    const at = recordAt(pathname)
    if (!at || userId == null) return
    try {
      localStorage.setItem(storageKey(userId), JSON.stringify([at, ...recentRecords(userId).filter(x => x !== at)].slice(0, MAX)))
    } catch { /* storage blocked or full: nothing to jump back to */ }
  }, [pathname, userId])
}

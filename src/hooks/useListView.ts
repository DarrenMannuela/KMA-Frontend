import { useEffect, useState } from 'react'
import { useNavigationType, useSearchParams } from 'react-router-dom'
import type { ListView } from '@/components/orders/StageBar'
import { todayISODate } from '@/utils/MonthUtils'

type ListPath = '/orders' | '/delivery'
const keyOf = (path: ListPath) => `kma-view:${path}`

// The day picked on the calendar, for coming back to it. Today isn't kept:
// tomorrow it would be yesterday.
const DAY_KEY = 'kma-calendar-day'
// The month it was turned to, where that isn't the picked day's.
const MONTH_KEY = 'kma-calendar-month'
export function keptDay(): string | null {
  try {
    const day = sessionStorage.getItem(DAY_KEY)
    return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null
  } catch { return null /* storage blocked */ }
}
export function keepDay(day: string | null) {
  try {
    if (day && day !== todayISODate()) sessionStorage.setItem(DAY_KEY, day)
    else sessionStorage.removeItem(DAY_KEY)
  } catch { /* it opens on today */ }
}
export function keptMonth(): string | null {
  try {
    const month = sessionStorage.getItem(MONTH_KEY)
    return month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null
  } catch { return null }
}
export function keepMonth(month: string | null) {
  try {
    if (month) sessionStorage.setItem(MONTH_KEY, month)
    else sessionStorage.removeItem(MONTH_KEY)
  } catch { /* it opens on the picked day's */ }
}

/** How a list is shown: as a list, which is how it always opens, or as the
 *  board or calendar while its address says so (/orders?view=calendar).
 *  Being in the address, it's still there after a refresh or the browser's
 *  Back, and a link can ask for it. The calendar opens on today, except on the
 *  way back to it. */
export function useListView(path: ListPath, views: ListView[]) {
  const [params, setParams] = useSearchParams()
  const how = useNavigationType()
  const asked = params.get('view') as ListView | null
  const view = asked && views.includes(asked) ? asked : 'list'
  // Before the calendar is drawn, which reads the day and month kept. A
  // refresh or the browser's Back (POP) leaves them as they were.
  useState(() => { if (view === 'calendar' && how !== 'POP') { keepDay(params.get('day')); keepMonth(params.get('month')) } })
  const setView = (v: ListView) => setParams(p => {
    p.delete('day'); p.delete('month')
    if (v === 'list') p.delete('view')
    else p.set('view', v)
    return p
  }, { replace: true })
  // For the back arrow of what's opened from it (see backToList).
  useEffect(() => {
    try { sessionStorage.setItem(keyOf(path), view) } catch { /* it goes back to the list */ }
    if (view !== 'calendar') { keepDay(null); keepMonth(null) }
  }, [path, view])
  return [view, setView] as const
}

/** The list as it was left in this tab: an order opened from the calendar goes
 *  back to the calendar, on the day and month it was on. */
export function backToList(path: ListPath) {
  try {
    const view = sessionStorage.getItem(keyOf(path))
    const day = view === 'calendar' && keptDay(), month = view === 'calendar' && keptMonth()
    if (view && view !== 'list') return `${path}?view=${view}${day ? `&day=${day}` : ''}${month ? `&month=${month}` : ''}`
  } catch { /* storage blocked */ }
  return path
}

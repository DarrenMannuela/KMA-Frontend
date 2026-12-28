import { useState } from 'react'
import { CALENDAR_KINDS, type CalendarKind } from '@/utils/shopCalendar'

const HIDE_KEY = 'kma-calendar-hidden'

/** Which kinds the calendar shows, remembered in this browser. */
export function useCalendarKinds() {
  const [hidden, setHidden] = useState<CalendarKind[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(HIDE_KEY) ?? '[]')
      return Array.isArray(v) ? CALENDAR_KINDS.filter(k => v.includes(k)) : []
    } catch { return [] }
  })
  const toggle = (k: CalendarKind) => {
    const next = hidden.includes(k) ? hidden.filter(x => x !== k) : [...hidden, k]
    setHidden(next)
    try { localStorage.setItem(HIDE_KEY, JSON.stringify(next)) } catch { /* it just won't persist */ }
  }
  return { kinds: CALENDAR_KINDS.filter(k => !hidden.includes(k)), toggle }
}

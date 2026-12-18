import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/** Router state a link passes to land straight in a page's "add" form
 *  (the dashboard's "New order", "Add production"…) rather than its list. */
export const CREATE_STATE = { create: true } as const

/** The same, for a given order: the order page's next step opens a new DO
 *  or Kas Bon with that order already filled in. */
export const createForOrder = (order: string) => ({ create: true, order }) as const

export interface CreateArrival { create: true; order?: string }

/** Calls `open` once when the page was reached with CREATE_STATE (or
 *  createForOrder), then drops that state so Back or a refresh doesn't reopen
 *  the form. */
export function useCreateOnArrival(open: (arrival: CreateArrival) => void) {
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as Partial<CreateArrival> | null
  const wanted = state?.create === true
  useEffect(() => {
    if (!wanted) return
    const arrival: CreateArrival = { create: true, ...(typeof state?.order === 'string' ? { order: state.order } : {}) }
    navigate(location.pathname + location.search, { replace: true, state: null })
    open(arrival)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted])
}

/** The order a page was opened for, read before useCreateOnArrival drops the
 *  state (a component's first render comes before its effects). */
export function arrivalOrder(state: unknown): string | null {
  const s = state as Partial<CreateArrival> | null
  return s?.create === true && typeof s.order === 'string' ? s.order : null
}

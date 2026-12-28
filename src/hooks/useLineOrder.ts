import { useState } from 'react'

/** The order of a printed list whose lines can be moved: the document's own
 *  lines (`fixed`, in their usual order) with any typed in for this copy.
 *  The own lines' order is kept on this computer for the next one printed;
 *  typed lines last as long as the page does. */
export function useLineOrder(storageKey: string, fixed: readonly string[]) {
  const [order, setOrder] = useState<string[]>(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (Array.isArray(v) && v.length === fixed.length && fixed.every(k => v.includes(k))) return v as string[]
    } catch { /* storage blocked, or not a list: the usual order */ }
    return [...fixed]
  })
  const own = (keys: string[]) => keys.filter(k => fixed.includes(k))
  const change = (next: string[]) => {
    setOrder(next)
    try {
      if (own(next).join() === fixed.join()) localStorage.removeItem(storageKey)
      else localStorage.setItem(storageKey, JSON.stringify(own(next)))
    } catch { /* it just won't be there next time */ }
  }
  return {
    order,
    /** Moves a line to a place among the ones shown. One not shown on this
     *  copy keeps its own place. */
    move: (key: string, to: number, shown: string[]) => {
      const list = shown.filter(k => k !== key)
      list.splice(to, 0, key)
      change(order.map(k => (shown.includes(k) ? list.shift()! : k)))
    },
    add: (key: string) => setOrder(o => [...o, key]),
    remove: (key: string) => setOrder(o => o.filter(k => k !== key)),
    moved: order.join() !== [...fixed, ...order.filter(k => !fixed.includes(k))].join(),
    reset: () => change([...fixed, ...order.filter(k => !fixed.includes(k))]),
  }
}

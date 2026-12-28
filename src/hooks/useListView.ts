import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { ListView } from '@/components/orders/StageBar'

/** How a list is shown (table, board, calendar), remembered in this browser
 *  under `key`; `first` is what someone who has never picked gets. A link can
 *  ask for one (/orders?view=calendar), which doesn't change what's
 *  remembered. */
export function useListView(key: string, views: ListView[], first: ListView) {
  const [params, setParams] = useSearchParams()
  const known = (v: string | null): v is ListView => views.includes(v as ListView)
  const asked = params.get('view')
  const [view, setState] = useState<ListView>(() => {
    if (known(asked)) return asked
    try {
      const saved = localStorage.getItem(key)
      if (known(saved)) return saved
    } catch { /* storage blocked */ }
    return first
  })
  const setView = (v: ListView) => {
    setState(v)
    try { localStorage.setItem(key, v) } catch { /* it just won't persist */ }
  }
  useEffect(() => {
    if (!asked) return
    if (known(asked)) setState(asked)
    setParams(p => { p.delete('view'); return p }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked])
  return [view, setView] as const
}

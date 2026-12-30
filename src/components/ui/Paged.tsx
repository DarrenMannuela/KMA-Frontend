import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useRoomBelow } from '@/hooks/useRoomBelow'

/** What the pager under the rows takes. */
const PAGER = 48
/** Fewer than this isn't a list: a very small phone scrolls a little instead. */
const LEAST = 3

/** A phone's list a screenful at a time: as many rows as fit over the bottom
 *  bar, and ‹ 1–6 dari 13 › for the rest, so nothing is scrolled for. All of
 *  them, without a pager, where they fit. `keep`: what's under the list
 *  besides the pager. */
export function Paged<T>({ items, row, keep = 32, children }: {
  items: T[]
  /** A row's height. */
  row: number
  keep?: number
  children: (shown: T[], from: number) => React.ReactNode
}) {
  const { t } = useTranslation()
  const [ref, room] = useRoomBelow(keep)
  const [at, setAt] = useState(0)
  const size = items.length * row <= room ? items.length : Math.max(LEAST, Math.floor((room - PAGER) / row))
  const pages = Math.max(1, Math.ceil(items.length / size))
  const page = Math.min(at, pages - 1), from = page * size
  const to = Math.min(items.length, from + size)
  const button = 'grid h-11 w-11 place-items-center rounded-full text-navy-900 outline-none active:bg-slate-100 focus-visible:ring-2 focus-visible:ring-navy-400 disabled:text-slate-300 dark:text-white dark:active:bg-white/10 dark:disabled:text-white/25'
  return (
    <>
      {/* The last page, shorter, keeps the pager where it was. */}
      <div ref={ref} style={pages > 1 ? { minHeight: size * row } : undefined}>{children(items.slice(from, to), from)}</div>
      {pages > 1 && (
        <div data-pager className="flex items-center justify-between pt-1">
          <button type="button" className={`${button} -ml-2`} disabled={page === 0} onClick={() => setAt(page - 1)} aria-label={t('pager.previous')}><ChevronLeft size={22} aria-hidden /></button>
          <span aria-live="polite" className="text-sm text-slate-600 dark:text-slate-300">{t('pager.shown', { from: from + 1, to, total: items.length })}</span>
          <button type="button" className={`${button} -mr-2`} disabled={page === pages - 1} onClick={() => setAt(page + 1)} aria-label={t('pager.next')}><ChevronRight size={22} aria-hidden /></button>
        </div>
      )}
    </>
  )
}

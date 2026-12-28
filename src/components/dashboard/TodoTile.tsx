import type { LucideIcon } from 'lucide-react'
import { TILE_LOOK, TILE_SHAPE as SHAPE, type TileLook } from '@/components/ui/tileLook'

/** One kind of waiting work: how many, and what. `wide` is a single line
 *  across both columns, for the first of an odd number. */
export function TodoTile({ look, icon: Icon, count, label, wide = false, selected, ...button }: {
  look: TileLook
  icon: LucideIcon
  count: number
  label: string
  wide?: boolean
  /** Its orders are open under the tiles. */
  selected?: boolean
} & Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'title' | 'aria-haspopup' | 'aria-expanded' | 'aria-controls'>) {
  const c = TILE_LOOK[look]
  const icon = <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${c.icon}`}><Icon size={18} aria-hidden /></span>
  const number = <span className="font-mono text-2xl font-bold leading-none">{count}</span>
  const ring = selected ? 'ring-2 ring-navy-900 ring-offset-2 dark:ring-slate-100 dark:ring-offset-navy-950' : ''
  return wide ? (
    <button type="button" {...button} className={`col-span-2 flex w-full items-center gap-3 text-left ${SHAPE} ${c.tile} ${ring}`}>
      {icon}<span className="min-w-0 flex-1 text-base font-semibold leading-tight">{label}</span>{number}
    </button>
  ) : (
    <button type="button" {...button} className={`flex w-full flex-col justify-between gap-3 text-left ${SHAPE} ${c.tile} ${ring}`}>
      <span className="flex w-full items-center justify-between">{icon}{number}</span>
      <span className="text-sm font-semibold leading-tight">{label}</span>
    </button>
  )
}

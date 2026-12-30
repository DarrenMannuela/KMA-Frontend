import type { LucideIcon } from 'lucide-react'
import { TILE_LOOK, TILE_SHAPE as SHAPE, type TileLook } from '@/components/ui/tileLook'

/** One kind of waiting work: how many, and what. `line`: all on one line, as
 *  on a phone, where the whole dashboard is a screen. */
export function TodoTile({ look, icon: Icon, count, label, line = false, selected, ...button }: {
  look: TileLook
  icon: LucideIcon
  count: number
  label: string
  line?: boolean
  /** Its orders are open under the tiles. */
  selected?: boolean
} & Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'title' | 'aria-haspopup' | 'aria-expanded' | 'aria-controls'>) {
  const c = TILE_LOOK[look]
  const icon = <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${c.icon}`}><Icon size={18} aria-hidden /></span>
  const number = <span className="font-mono text-2xl font-bold leading-none">{count}</span>
  const ring = selected ? 'ring-2 ring-navy-900 ring-offset-2 dark:ring-slate-100 dark:ring-offset-navy-950' : ''
  const small = <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${c.icon}`}><Icon size={16} aria-hidden /></span>
  return line ? (
    <button type="button" {...button} className={`flex min-h-[3.25rem] w-full items-center gap-2 text-left ${SHAPE.replace('p-4', 'px-2 py-1.5')} ${c.tile} ${ring}`}>
      {small}<span className="min-w-0 flex-1 text-[0.875rem] font-semibold leading-[1.125rem]">{label}</span><span className="pr-1 font-mono text-xl font-bold leading-none">{count}</span>
    </button>
  ) : (
    <button type="button" {...button} className={`flex w-full flex-col justify-between gap-3 text-left ${SHAPE} ${c.tile} ${ring}`}>
      <span className="flex w-full items-center justify-between">{icon}{number}</span>
      <span className="text-sm font-semibold leading-tight">{label}</span>
    </button>
  )
}

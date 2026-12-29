import { useEffect, useRef } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ScrollX } from '@/components/ui/ScrollX'
import { TILE_LOOK, type TileLook } from '@/components/ui/tileLook'
import { useIsMobile } from '@/hooks/useIsMobile'

export interface FilterChip<V extends string> {
  value: V
  label: string
  count: number
  title?: string
  urgent?: boolean
  /** Its colour, and the sign its rows carry. */
  look?: TileLook
  icon?: LucideIcon
}

/** A list's kinds with how many there are of each; picking one narrows the
 *  list to it, picking it again shows everything (`all`). A line of solid
 *  pills, each in its colour with the sign its rows carry, so the line is also
 *  the key to them. On a phone it's under the search and slides sideways; on a
 *  computer it wraps. */
export function FilterChips<V extends string>({ label, chips, value, all, onChange }: {
  label: string
  chips: FilterChip<V>[]
  value: V
  all: V
  onChange: (v: V) => void
}) {
  const isMobile = useIsMobile()
  const strip = useRef<HTMLDivElement>(null)
  // The one it's on is brought into view (coming back to the list, say).
  useEffect(() => {
    const box = strip.current
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (box && on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2
  }, [value])
  const pills = chips.map(c => {
    const on = value === c.value
    const look = c.look ? TILE_LOOK[c.look] : null
    return (
      <button key={c.value} type="button" aria-pressed={on} title={c.title} onClick={() => onChange(on ? all : c.value)}
        className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-500 dock:h-10 dark:focus-visible:ring-gold-400 ${c.icon ? 'pl-2 pr-3.5' : 'px-4'} ${
          on ? 'bg-navy-900 text-white dark:bg-slate-100 dark:text-navy-950' : look ? `${look.tile} dock:hover:brightness-95 dark:dock:hover:brightness-125` : 'bg-white text-navy-900 shadow-soft active:bg-slate-50 dock:hover:bg-[#f8f9fd] dark:bg-white/10 dark:text-slate-100 dark:shadow-none'}`}>
        {c.icon && <span className={`grid h-7 w-7 place-items-center rounded-full ${look?.icon ?? ''}`}><c.icon size={14} strokeWidth={2.25} aria-hidden /></span>}
        <span className="inline-block first-letter:uppercase">{c.label}</span><span className={`tabular-nums ${on ? 'opacity-80' : 'opacity-75'}`}>{c.count}</span>
      </button>
    )
  })
  if (!isMobile) return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{pills}</div>
  return (
    <ScrollX ref={strip} className="relative order-last -mx-4 -mb-2 basis-[calc(100%+2rem)] px-4 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div role="group" aria-label={label} className="flex w-max gap-2">{pills}</div>
    </ScrollX>
  )
}

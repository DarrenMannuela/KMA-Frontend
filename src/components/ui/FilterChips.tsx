import { ScrollX } from '@/components/ui/ScrollX'
import { PhoneSelect } from '@/components/ui/PhoneSelect'
import { useIsMobile } from '@/hooks/useIsMobile'

export interface FilterChip<V extends string> { value: V; label: string; count: number; title?: string; urgent?: boolean }

/** A list's kinds with how many there are of each; picking one narrows the
 *  list to it, picking it again shows everything (`all`). On a phone they're
 *  one dropdown beside the search, naming the one it's on: a row of outlined
 *  pills was another line above every list. */
export function FilterChips<V extends string>({ label, chips, value, all, onChange }: {
  label: string
  chips: FilterChip<V>[]
  value: V
  all: V
  onChange: (v: V) => void
}) {
  const isMobile = useIsMobile()
  if (isMobile) return <PhoneSelect label={label} value={value} options={chips.map(c => ({ value: c.value, label: c.label, count: c.count }))} onChange={onChange} />
  return (
    <ScrollX className="-mx-4 px-4 dock:mx-0 dock:px-0">
      <div role="group" aria-label={label} className="flex w-max gap-1.5 dock:w-auto dock:flex-wrap">
        {chips.map(c => {
          const on = value === c.value
          return (
            <button key={c.value} type="button" aria-pressed={on} title={c.title} onClick={() => onChange(on ? all : c.value)}
              className={`tap inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-500 dark:focus-visible:outline-gold-400 ${
                on ? 'border-navy-900 bg-navy-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-navy-950'
                  : c.urgent ? 'border-red-200 text-red-700 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-navy-900 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-300 dark:hover:border-navy-600 dark:hover:text-slate-50'
              }`}>
              {c.label}
              <span className={`tabular-nums ${on ? 'opacity-75' : c.urgent ? '' : 'text-slate-500 dark:text-slate-400'}`}>{c.count}</span>
            </button>
          )
        })}
      </div>
    </ScrollX>
  )
}

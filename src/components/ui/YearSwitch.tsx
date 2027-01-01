import { CalendarRange, ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ListYears, YearPick } from '@/hooks/useListYear'

/** The year a list shows, over the browser's own picker. Gold while it isn't
 *  the running year, so nobody takes last year's list for today's. */
export function YearSwitch<T>({ years }: { years: ListYears<T> }) {
  const { t } = useTranslation()
  const name = (y: YearPick) => (y === 'all' ? t('years.all') : String(y))
  const now = years.year === years.thisYear
  return (
    <span className={`relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold tabular-nums focus-within:ring-2 focus-within:ring-navy-400 dock:h-10 ${now ? 'bg-white text-navy-900 shadow-soft dark:bg-white/10 dark:text-slate-100 dark:shadow-none' : 'bg-gold-500 text-navy-950'}`}>
      <CalendarRange size={16} aria-hidden className="shrink-0" />
      <span aria-hidden className="whitespace-nowrap">{name(years.year)}</span>
      <ChevronDown size={16} aria-hidden className="shrink-0 opacity-70" />
      <select aria-label={t('years.pick')} value={String(years.year)} onChange={e => years.setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
        {[...years.options, 'all' as const].map(y => <option key={y} value={y}>{name(y)}</option>)}
      </select>
    </span>
  )
}

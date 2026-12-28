import { format } from 'date-fns'
import { useDateLocale } from '@/i18n/dateLocale'

/** The days a date usually becomes, one tap each, under a date field. */
export function QuickDays({ days, value, onPick }: {
  days: { label: string; day: string }[]
  value: string
  onPick: (day: string) => void
}) {
  const locale = useDateLocale()
  return (
    <div className="grid grid-cols-3 gap-2">
      {days.map(({ label, day }) => {
        const on = value === day
        return (
          <button key={label} type="button" aria-pressed={on} onClick={() => onPick(day)}
            className={`min-h-[2.75rem] rounded-lg border px-2 py-1.5 text-center text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-500 dark:focus-visible:outline-gold-400 ${on
              ? 'border-navy-600 bg-navy-50 text-navy-900 dark:border-navy-300 dark:bg-white/10 dark:text-slate-50'
              : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-navy-700 dark:text-slate-200 dark:hover:bg-white/5'}`}>
            {label}
            <span className="block font-normal text-slate-600 dark:text-slate-300">{format(new Date(`${day}T00:00`), 'EEE, d MMM', { locale })}</span>
          </button>
        )
      })}
    </div>
  )
}

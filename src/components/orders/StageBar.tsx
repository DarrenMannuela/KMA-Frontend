import { CalendarClock, CalendarDays, Columns3, Rows3 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FilterChips } from '@/components/ui/FilterChips'
import { STAGE_LOOK } from '@/components/orders/stageLook'
import { STAGE_FILTERS, type StageFilter } from '@/utils/orderJourney'

/** The stages with how many orders are at each; picking one narrows the list
 *  to it. */
export function StageBar({ counts, value, onChange }: {
  counts: Record<StageFilter, number>
  value: StageFilter
  onChange: (v: StageFilter) => void
}) {
  const { t } = useTranslation()
  // "Past deadline" and "Cancelled" only when there are any.
  const shown = STAGE_FILTERS.filter(f => (f !== 'late' && f !== 'cancelled') || counts[f] > 0 || value === f)
  return (
    <FilterChips label={t('orderStage.filter')} value={value} all="all" onChange={onChange}
      chips={shown.map(f => ({
        value: f, count: counts[f], urgent: f === 'late',
        ...(f === 'all' ? {} : f === 'late' ? { look: 'red' as const, icon: CalendarClock } : STAGE_LOOK[f]),
        label: f === 'all' ? t('orderStage.all') : f === 'late' ? t('orderStage.late') : t(`orderStage.stages.${f}`),
        title: f === 'all' || f === 'late' ? undefined : t(`orderStage.hints.${f}`),
      }))} />
  )
}

export type ListView = 'list' | 'board' | 'calendar'

const VIEWS = { list: Rows3, board: Columns3, calendar: CalendarDays } as const

/** The same records as a table, a column per stage, or a month. On a phone
 *  (`compact`) it's one button in the top bar, showing the other view: there
 *  are only two. */
export function ViewSwitch({ views, value, onChange, compact = false }: {
  views: ListView[]
  value: ListView
  onChange: (v: ListView) => void
  compact?: boolean
}) {
  const { t } = useTranslation()
  const nameOf = (v: ListView) => (v === 'calendar' ? t('calendar.view') : t(`orderStage.${v}`))
  if (compact) {
    const other = views.find(v => v !== value) ?? value
    const Icon = VIEWS[other]
    return (
      <button type="button" data-view={other} className="bar-btn" onClick={() => onChange(other)} aria-label={t('orderStage.showAs', { view: nameOf(other) })} title={t('orderStage.showAs', { view: nameOf(other) })}>
        <Icon size={21} strokeWidth={1.75} aria-hidden />
      </button>
    )
  }
  return (
    <div role="group" aria-label={t('orderStage.view')} className="inline-flex shrink-0 seg">
      {views.map(v => {
        const Icon = VIEWS[v]
        return (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-500 dark:focus-visible:outline-gold-400 px-3 py-1.5 ${
              value === v ? 'bg-white text-navy-900 shadow-sm dark:bg-navy-900 dark:text-slate-50' : 'text-slate-600 hover:text-navy-700 dark:text-slate-300 dark:hover:text-white'
            }`}>
            <Icon size={14} aria-hidden /> {nameOf(v)}
          </button>
        )
      })}
    </div>
  )
}

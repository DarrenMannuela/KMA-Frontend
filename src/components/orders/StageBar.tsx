import { Columns3, Rows3 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FilterChips } from '@/components/ui/FilterChips'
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
        label: f === 'all' ? t('orderStage.all') : f === 'late' ? t('orderStage.late') : t(`orderStage.stages.${f}`),
        title: f === 'all' || f === 'late' ? undefined : t(`orderStage.hints.${f}`),
      }))} />
  )
}

export type OrdersView = 'list' | 'board'

/** List or board: the same orders, as a table or as a column per stage. */
export function ViewSwitch({ value, onChange }: { value: OrdersView; onChange: (v: OrdersView) => void }) {
  const { t } = useTranslation()
  return (
    <div role="group" aria-label={t('orderStage.view')} className="inline-flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/10">
      {([['list', Rows3], ['board', Columns3]] as const).map(([v, Icon]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-500 dark:focus-visible:outline-gold-400 ${
            value === v ? 'bg-white text-navy-900 shadow-sm dark:bg-navy-900 dark:text-slate-50' : 'text-slate-600 hover:text-navy-700 dark:text-slate-300 dark:hover:text-white'
          }`}>
          <Icon size={14} aria-hidden /> {t(`orderStage.${v}`)}
        </button>
      ))}
    </div>
  )
}

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PhoneSelect } from '@/components/ui/PhoneSelect'
import { useIsMobile } from '@/hooks/useIsMobile'
import type { Period, PeriodMode } from './ledgerModel'
import { periodLabel } from './period'

const MODE_KEYS: { mode: PeriodMode; labelKey: string }[] = [
  { mode: 'month', labelKey: 'finance.periodPicker.month' },
  { mode: 'year', labelKey: 'finance.periodPicker.year' },
  { mode: 'all', labelKey: 'finance.periodPicker.all' },
  { mode: 'range', labelKey: 'finance.periodPicker.dates' },
]

export function PeriodPicker({ value, onChange, modes = ['month', 'year', 'all', 'range'] }: {
  value: Period
  onChange: (p: Period) => void
  modes?: PeriodMode[]
}) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const step = (delta: number) => {
    if (value.mode === 'month') {
      const d = new Date(value.year, value.month + delta, 1)
      onChange({ ...value, year: d.getFullYear(), month: d.getMonth() })
    } else if (value.mode === 'year') {
      onChange({ ...value, year: value.year + delta })
    }
  }
  const dates = (
    <div className="flex items-center gap-1.5 w-full sm:w-auto">
      <input type="date" className="field !py-1 flex-1 sm:flex-initial sm:!w-auto text-xs" value={value.from} onChange={e => onChange({ ...value, from: e.target.value })} aria-label={t('finance.periodPicker.from')} />
      <span className="text-slate-500 text-xs shrink-0 dark:text-slate-400">{t('finance.periodPicker.to')}</span>
      <input type="date" className="field !py-1 flex-1 sm:flex-initial sm:!w-auto text-xs" value={value.to} onChange={e => onChange({ ...value, to: e.target.value })} aria-label={t('finance.periodPicker.toDate')} />
    </div>
  )
  // On a phone, one line: the kind as a word that opens the phone's own list,
  // then ‹ 2026 ›. As four buttons with the stepper under them it took two, on
  // every Finance page, above what the page is for.
  if (isMobile) {
    const kinds = MODE_KEYS.filter(m => modes.includes(m.mode))
    return (
      <div className="flex min-h-[2.75rem] w-full flex-wrap items-center justify-between gap-x-3">
        {kinds.length > 1 && (
          <PhoneSelect className="-ml-2 !text-base" label={t('finance.periodPicker.periodLabel')} value={value.mode} onChange={mode => onChange({ ...value, mode })}
            options={kinds.map(m => ({ value: m.mode, label: t(m.labelKey) }))} />
        )}
        {(value.mode === 'month' || value.mode === 'year') && (
          <div className={`flex items-center ${kinds.length > 1 ? '-mr-2.5' : '-mx-2.5 min-w-0 flex-1 justify-between'}`}>
            <button type="button" onClick={() => step(-1)} className="bar-btn" aria-label={t('finance.periodPicker.previous')}><ChevronLeft size={20} aria-hidden /></button>
            <span aria-live="polite" className="min-w-[3.5rem] whitespace-nowrap text-center text-base font-medium text-navy-900 dark:text-slate-100">{periodLabel(value)}</span>
            <button type="button" onClick={() => step(1)} className="bar-btn" aria-label={t('finance.periodPicker.next')}><ChevronRight size={20} aria-hidden /></button>
          </div>
        )}
        {value.mode === 'range' && dates}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Full-width with evenly split tabs below `sm:` — auto-width,
         left-hugging tabs left a ragged strip of empty space to their
         right once the search bar above forced this onto its own line on
         a phone; back to the original compact/auto-sized version from
         `sm:` up, where it sits inline next to other filter controls. */}
      {/* A single mode (Budgets: months only) has nothing to switch between:
          its lone "Month" tab read as a control that did nothing. */}
      {modes.length > 1 && <div className="flex w-full sm:w-auto sm:inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-white/10" role="tablist" aria-label={t('finance.periodPicker.periodLabel')}>
        {MODE_KEYS.filter(m => modes.includes(m.mode)).map(m => (
          <button
            key={m.mode}
            role="tab"
            aria-selected={value.mode === m.mode}
            onClick={() => onChange({ ...value, mode: m.mode })}
            className={`flex-1 sm:flex-initial px-2.5 py-2.5 text-sm dock:py-1 dock:text-xs font-medium rounded-md text-center transition-colors ${value.mode === m.mode ? 'bg-white text-navy-900 shadow-sm dark:bg-navy-900 dark:text-slate-50' : 'text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}
          >
            {t(m.labelKey)}
          </button>
        ))}
      </div>}
      {(value.mode === 'month' || value.mode === 'year') && (
        <div className="flex items-center justify-center w-full sm:w-auto sm:justify-start">
          <button onClick={() => step(-1)} className="w-11 h-11 dock:w-auto dock:h-auto dock:p-1.5 flex items-center justify-center rounded-md hover:bg-slate-100 text-slate-500 dark:hover:bg-white/10 dark:text-slate-400" aria-label={t('finance.periodPicker.previous')}>
            <ChevronLeft size={18} />
          </button>
          <span className="text-sm font-semibold text-slate-700 min-w-[7.5rem] text-center tabular-nums dark:text-slate-300">{periodLabel(value)}</span>
          <button onClick={() => step(1)} className="w-11 h-11 dock:w-auto dock:h-auto dock:p-1.5 flex items-center justify-center rounded-md hover:bg-slate-100 text-slate-500 dark:hover:bg-white/10 dark:text-slate-400" aria-label={t('finance.periodPicker.next')}>
            <ChevronRight size={18} />
          </button>
        </div>
      )}
      {value.mode === 'range' && dates}
    </div>
  )
}

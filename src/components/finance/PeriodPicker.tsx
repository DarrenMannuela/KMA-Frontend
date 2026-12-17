import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { monthLabel } from '@/utils/MonthUtils'
import i18n from '@/i18n/config'
import type { Period, PeriodMode } from './ledgerModel'

const MODE_KEYS: { mode: PeriodMode; labelKey: string }[] = [
  { mode: 'month', labelKey: 'finance.periodPicker.month' },
  { mode: 'year', labelKey: 'finance.periodPicker.year' },
  { mode: 'all', labelKey: 'finance.periodPicker.all' },
  { mode: 'range', labelKey: 'finance.periodPicker.dates' },
]

// Not a component — called from render bodies and from export helpers
// (Excel/print filenames) alike, so it reads the i18next singleton directly
// rather than taking a locale param. See monthLabel's comment in
// MonthUtils.ts for why that's safe here too.
export function periodLabel(p: Period): string {
  switch (p.mode) {
    case 'month': return monthLabel(p.year, p.month)
    case 'year': return String(p.year)
    case 'range': return `${p.from || '…'} – ${p.to || '…'}`
    default: return i18n.t('finance.periodPicker.allTime')
  }
}

/** A short file-name-safe name for the period: "2026-10", "2026", "all". */
export function periodSlug(p: Period): string {
  switch (p.mode) {
    case 'month': return `${p.year}-${String(p.month + 1).padStart(2, '0')}`
    case 'year': return String(p.year)
    case 'range': return `${p.from || 'start'}_${p.to || 'now'}`
    default: return 'all'
  }
}

export function currentPeriod(mode: PeriodMode = 'month'): Period {
  const now = new Date()
  return { mode, year: now.getFullYear(), month: now.getMonth(), from: '', to: '' }
}

export function PeriodPicker({ value, onChange, modes = ['month', 'year', 'all', 'range'] }: {
  value: Period
  onChange: (p: Period) => void
  modes?: PeriodMode[]
}) {
  const { t } = useTranslation()
  const step = (delta: number) => {
    if (value.mode === 'month') {
      const d = new Date(value.year, value.month + delta, 1)
      onChange({ ...value, year: d.getFullYear(), month: d.getMonth() })
    } else if (value.mode === 'year') {
      onChange({ ...value, year: value.year + delta })
    }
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
      {value.mode === 'range' && (
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <input type="date" className="field !py-1 flex-1 sm:flex-initial sm:!w-auto text-xs" value={value.from} onChange={e => onChange({ ...value, from: e.target.value })} aria-label={t('finance.periodPicker.from')} />
          <span className="text-slate-500 text-xs shrink-0 dark:text-slate-400">{t('finance.periodPicker.to')}</span>
          <input type="date" className="field !py-1 flex-1 sm:flex-initial sm:!w-auto text-xs" value={value.to} onChange={e => onChange({ ...value, to: e.target.value })} aria-label={t('finance.periodPicker.toDate')} />
        </div>
      )}
    </div>
  )
}

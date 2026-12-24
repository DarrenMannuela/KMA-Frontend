import { monthLabel } from '@/utils/MonthUtils'
import i18n from '@/i18n/config'
import { format, parseISO, isValid } from 'date-fns'
import { currentDateLocale } from '@/i18n/dateLocale'
import type { Period, PeriodMode } from './ledgerModel'

// Not a component — called from render bodies and from export helpers
// (Excel/print filenames) alike, so it reads the i18next singleton directly
// rather than taking a locale param. See monthLabel's comment in
// MonthUtils.ts for why that's safe here too.
const rangeDay = (d: string) => { const x = parseISO(d); return isValid(x) ? format(x, 'd MMM yyyy', { locale: currentDateLocale() }) : d }

export function periodLabel(p: Period): string {
  switch (p.mode) {
    case 'month': return monthLabel(p.year, p.month)
    case 'year': return String(p.year)
    // "1 Des 2026 – 23 Des 2026", not the raw "2026-12-01 – 2026-12-23".
    case 'range': return `${p.from ? rangeDay(p.from) : '…'} – ${p.to ? rangeDay(p.to) : '…'}`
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

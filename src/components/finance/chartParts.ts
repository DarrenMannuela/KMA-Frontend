import type { TFunction } from 'i18next'
import i18n from '@/i18n/config'

/* What the Finance charts (FinanceCharts.tsx) share with the pages that use
 * them: their colours, short Rupiah, and the legends' entries. */

export const COLORS = { invoiced: 'var(--chart-invoiced)', cost: '#f59e0b', profit: '#16a34a', loss: '#dc2626', lastYear: '#94a3b8', cashIn: '#16a34a', cashOut: '#ef4444', balance: 'var(--chart-balance)' }

/** Rupiah in a few characters, the way it's said: 450 rb, 12,5 jt, 1,2 M
 *  in Indonesian; 450K, 12.5M, 1.2B in English, where "4,2 M" read as 4.2
 *  million for what was 4.2 billion. */
export function shortRp(v: number): string {
  const a = Math.abs(v)
  const sign = v < 0 ? '−' : ''
  const en = i18n.language?.startsWith('en')
  const fmt = (n: number) => n.toLocaleString(en ? 'en-US' : 'id-ID', { maximumFractionDigits: n < 10 ? 1 : 0 })
  const [t, b, m, k] = en ? ['T', 'B', 'M', 'K'] : [' T', ' M', ' jt', ' rb']
  // Triliun past a thousand miliar: "1.000.000 M" was cut to "0.000 M" at the axis.
  if (a >= 1e12) return `${sign}${fmt(a / 1e12)}${t}`
  if (a >= 1e9) return `${sign}${fmt(a / 1e9)}${b}`
  if (a >= 1e6) return `${sign}${fmt(a / 1e6)}${m}`
  if (a >= 1e3) return `${sign}${fmt(a / 1e3)}${k}`
  return `${sign}${a}`
}

export const trendLegend = (t: TFunction) => [
  { label: t('financeCharts.invoiced'), color: COLORS.invoiced },
  { label: t('financeCharts.spent'), color: COLORS.cost },
  { label: t('common.profit'), color: COLORS.profit, line: true },
  { label: t('financeCharts.profitLastYear'), color: COLORS.lastYear, dashed: true },
]

export const cashLegend = (t: TFunction) => [
  { label: t('financeCharts.paidIn'), color: COLORS.cashIn },
  { label: t('financeCharts.spent'), color: COLORS.cashOut },
  { label: t('financeCharts.runningBalance'), color: COLORS.balance, line: true },
]

import type { TFunction } from 'i18next'

/* What the Finance charts (FinanceCharts.tsx) share with the pages that use
 * them: their colours, short Rupiah, and the legends' entries. */

export const COLORS = { invoiced: 'var(--chart-invoiced)', cost: '#f59e0b', profit: '#16a34a', loss: '#dc2626', lastYear: '#94a3b8', cashIn: '#16a34a', cashOut: '#ef4444', balance: 'var(--chart-balance)' }

/** Rupiah in a few characters, the way it's said: 450 rb, 12,5 jt, 1,2 M. */
export function shortRp(v: number): string {
  const a = Math.abs(v)
  const sign = v < 0 ? '−' : ''
  const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: n < 10 ? 1 : 0 })
  if (a >= 1e9) return `${sign}${fmt(a / 1e9)} M`
  if (a >= 1e6) return `${sign}${fmt(a / 1e6)} jt`
  if (a >= 1e3) return `${sign}${fmt(a / 1e3)} rb`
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

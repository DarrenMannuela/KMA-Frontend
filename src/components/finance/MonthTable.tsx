import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import type { Supplier } from '@/types'
import { localDay, monthLabel, shortMonthLabel } from '@/utils/MonthUtils'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import type { LedgerRow } from './ledgerModel'
import type { MonthStat } from './financeStats'
import { sheetParams } from './ledgerParams'

interface Part { id: string; label: string; value: number }
type Sheet = 'production' | 'operations'

const monthParam = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, '0')}`
const sheetLink = (sheet: Sheet, period: string, group?: string) => `/${sheet}?${new URLSearchParams(sheetParams({ group, period })).toString()}`
const plain = (v: number) => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('id-ID')
const marginText = (profit: number, invoiced: number) => (invoiced ? `${plain(Math.round((profit / invoiced) * 100))}%` : '—')

/** A figure; nothing at all reads as a quiet dash, not as a column of zeros.
 *  With `to`, it opens the lines it's the sum of. */
function Figure({ v, to, open, tone = '' }: { v: number; to?: string; open?: string; tone?: string }) {
  if (!v) return <span className="text-slate-500 dark:text-slate-400">—</span>
  const color = v < 0 ? 'text-red-600 dark:text-red-400' : tone
  return to
    ? <Link to={to} title={open} className={`tap justify-end underline decoration-slate-300 underline-offset-2 hover:decoration-navy-600 dark:decoration-navy-600 dark:hover:decoration-slate-200 ${color}`}>{plain(v)}</Link>
    : <span className={color}>{plain(v)}</span>
}

/** The year as figures: a row per month, to the rupiah, with what each
 *  month's Bahan and operating costs were made of behind its name. The chart
 *  beside it shows the shape; this is for reading a number off. */
export function MonthTable({ year, months, lastYear, costs, suppliers, selected }: {
  year: number
  months: MonthStat[]
  lastYear: MonthStat[]
  costs: LedgerRow[]
  suppliers: Supplier[]
  /** The month the page is showing, if it's one month. */
  selected: number | null
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<Set<number>>(new Set())
  // A phone, or an upright tablet: three figures fit beside the month; the
  // others are in its details.
  const narrow = useMediaQuery('(max-width: 1023px)')

  // Month → its suppliers and its cost categories, the biggest first.
  const parts = useMemo(() => {
    const out = Array.from({ length: 12 }, () => ({ production: new Map<string, Part>(), operation: new Map<string, Part>() }))
    for (const c of costs) {
      const d = localDay(c.date)
      if (d.slice(0, 4) !== String(year)) continue
      const id = c.kind === 'production' ? String(c.supplier_id) : c.category
      const label = c.kind === 'production'
        ? suppliers.find(s => s.id === c.supplier_id)?.supplier_name ?? t('financeOverview.noSupplier')
        : c.category || t('financeOverview.uncategorized')
      const map = out[Number(d.slice(5, 7)) - 1]?.[c.kind]
      if (!map) continue
      const cur = map.get(id)
      if (cur) cur.value += c.total
      else map.set(id, { id, label, value: c.total })
    }
    const list = (m: Map<string, Part>) => [...m.values()].sort((a, b) => b.value - a.value)
    return out.map(m => ({ production: list(m.production), operation: list(m.operation) }))
  }, [costs, suppliers, year, t])

  const sum = (rows: MonthStat[]) => rows.reduce((n, m) => ({
    ...n, invoiced: n.invoiced + m.invoiced, production: n.production + m.production, operation: n.operation + m.operation,
    cost: n.cost + m.cost, profit: n.profit + m.profit, cashIn: n.cashIn + m.cashIn,
  }), { month: -1, invoiced: 0, production: 0, operation: 0, cost: 0, profit: 0, cashIn: 0 })
  const total = sum(months)
  const before = sum(lastYear)

  const toggle = (m: number) => setOpen(s => { const n = new Set(s); if (n.has(m)) n.delete(m); else n.add(m); return n })
  // A phone's three amounts fit beside the month, a hundred million each.
  const pad = narrow ? 'pl-1 pr-1.5 md:px-3' : 'px-3'
  const head = `py-2 ${pad} text-right font-semibold whitespace-nowrap`
  const cell = `py-2 ${pad} text-right font-mono tabular-nums whitespace-nowrap text-xs md:text-sm [@media(max-width:389px)]:text-xs`
  const strong = 'text-navy-900 font-semibold dark:text-slate-50'

  const figures = (m: MonthStat, links?: { period: string; label: string }) => {
    const link = (sheet: Sheet) => links && {
      to: sheetLink(sheet, links.period),
      open: t('monthTable.openSheet', { sheet: sheet === 'production' ? 'Bahan' : t('common.operations'), month: links.label }),
    }
    if (narrow) return <>
      <td className={cell}><Figure v={m.invoiced} /></td>
      <td className={cell}><Figure v={m.cost} /></td>
      <td className={cell}><Figure v={m.profit} tone={strong} /></td>
    </>
    return <>
      <td className={cell}><Figure v={m.invoiced} /></td>
      <td className={cell}><Figure v={m.production} {...link('production')} /></td>
      <td className={cell}><Figure v={m.operation} {...link('operations')} /></td>
      <td className={cell}><Figure v={m.profit} tone={strong} /></td>
      <td className={`${cell} text-slate-600 dark:text-slate-400`}>{m.invoiced ? marginText(m.profit, m.invoiced) : <Figure v={0} />}</td>
      <td className={cell}><Figure v={m.cashIn} /></td>
      <td className={cell}><Figure v={m.cashIn - m.cost} /></td>
    </>
  }

  /** What an opened month is made of. On a computer each amount sits in its
   *  own column (Bahan or Operasional); on a phone it's a list. */
  const details = (m: MonthStat) => {
    const period = monthParam(year, m.month)
    const month = monthLabel(year, m.month)
    const line = (key: string, label: ReactNode, value: ReactNode, sheet: Sheet | null, indent = true) => (
      <tr key={key} className="bg-slate-50 text-slate-600 dark:bg-white/5 dark:text-slate-300">
        <td colSpan={narrow ? 3 : sheet === 'operations' ? 3 : 2} className={`h-11 dock:h-auto py-0 dock:py-1.5 pr-3 text-xs break-words ${indent ? 'pl-10' : 'pl-7 font-medium'}`}>{label}</td>
        <td className={`${cell} !py-0 dock:!py-1.5 !text-xs`}>{value}</td>
        {!narrow && <td colSpan={sheet === 'operations' ? 4 : 5} />}
      </tr>
    )
    const list = (sheet: Sheet, items: Part[]) => items.map(p => line(`${m.month}-${sheet}-${p.id}`, p.label,
      <Figure v={p.value} to={sheetLink(sheet, period, p.id)} open={t('monthTable.openSheet', { sheet: p.label, month })} />, sheet))
    const { production, operation } = parts[m.month]
    if (!narrow) return <>{list('production', production)}{list('operations', operation)}</>
    return <>
      {production.length > 0 && line(`${m.month}-bahan`, 'Bahan', <Figure v={m.production} to={sheetLink('production', period)} open={t('monthTable.openSheet', { sheet: 'Bahan', month })} />, 'production', false)}
      {list('production', production)}
      {operation.length > 0 && line(`${m.month}-ops`, t('common.operations'), <Figure v={m.operation} to={sheetLink('operations', period)} open={t('monthTable.openSheet', { sheet: t('common.operations'), month })} />, 'operations', false)}
      {list('operations', operation)}
      {m.invoiced > 0 && line(`${m.month}-margin`, t('monthTable.margin'), marginText(m.profit, m.invoiced), null, false)}
      {line(`${m.month}-cash`, t('financeCharts.paidIn'), <Figure v={m.cashIn} />, null, false)}
    </>
  }

  return (
    <div className="-mx-4 -mb-4 overflow-x-auto dock:-mx-5 dock:-mb-5 rounded-b-xl" role="region" aria-label={t('financeOverview.monthByMonth', { year })} tabIndex={0}>
      <table className="w-full text-sm">
        <thead className="text-xs text-slate-600 border-slate-200 dock:border-b dark:text-slate-300 dark:border-navy-700">
          <tr>
            <th className="py-2 pl-5 pr-1 md:pr-3 text-left font-semibold">{t('reports.month')}</th>
            <th className={head}>{t('financeCharts.invoiced')}</th>
            {narrow
              ? <th className={head}>{t('financeCharts.spent')}</th>
              : <><th className={head}>Bahan</th><th className={head}>{t('common.operations')}</th></>}
            <th className={`${head} ${narrow ? '!pr-4 md:!pr-5' : ''}`}>{t('common.profit')}</th>
            {!narrow && <><th className={head}>{t('monthTable.margin')}</th><th className={head}>{t('financeCharts.paidIn')}</th><th className={`${head} !pr-5`}>{t('monthTable.cashLeft')}</th></>}
          </tr>
        </thead>
        <tbody className="divide-slate-100 text-slate-700 dock:divide-y dark:divide-navy-800 dark:text-slate-300 [&_td:last-child]:!pr-4 md:[&_td:last-child]:!pr-5">
          {months.map(m => {
            const empty = !m.invoiced && !m.cost && !m.cashIn
            const isOpen = open.has(m.month)
            const name = monthLabel(year, m.month)
            return (
              <Fragment key={m.month}>
                <tr className={selected === m.month ? 'bg-navy-50 dark:bg-navy-800' : ''}>
                  <td className="py-1 pl-2 pr-0 md:pr-1 whitespace-nowrap">
                    {empty
                      ? <span className="block py-1 pl-7 text-slate-500 dark:text-slate-400">{shortMonthLabel(m.month)}</span>
                      : (
                        <button type="button" aria-expanded={isOpen} title={t('monthTable.details', { month: name })} onClick={() => toggle(m.month)}
                          className="flex min-h-[2.75rem] dock:min-h-0 w-full items-center gap-1.5 rounded-md py-1 pl-1.5 pr-1 md:pr-2 text-left font-medium text-navy-900 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/5">
                          <ChevronRight size={14} aria-hidden className={`shrink-0 text-slate-500 transition-transform dark:text-slate-400 ${isOpen ? 'rotate-90' : ''}`} />
                          {shortMonthLabel(m.month)}
                        </button>
                      )}
                  </td>
                  {figures(m, { period: monthParam(year, m.month), label: name })}
                </tr>
                {isOpen && !empty && details(m)}
              </Fragment>
            )
          })}
        </tbody>
        <tfoot className="border-slate-300 bg-slate-100 dark:border-navy-600 dark:bg-white/5 dock:border-t-2 dock:bg-transparent dark:dock:bg-transparent [&_td:last-child]:!pr-4 md:[&_td:last-child]:!pr-5">
          <tr className={`${strong} bg-slate-50 dark:bg-navy-950`}>
            <td className="py-2.5 pl-5 pr-3">{t('reports.total')}</td>
            {figures(total, { period: String(year), label: String(year) })}
          </tr>
          {(before.invoiced > 0 || before.cost > 0) && (
            <tr className="text-slate-500 dark:text-slate-400">
              <td className="py-2 pl-5 pr-3 text-xs">{year - 1}</td>
              {figures(before, { period: String(year - 1), label: String(year - 1) })}
            </tr>
          )}
        </tfoot>
      </table>
    </div>
  )
}

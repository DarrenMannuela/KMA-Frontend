import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDownUp, ChartPie, ShoppingBag, TrendingDown, TrendingUp, Users, type LucideIcon } from 'lucide-react'
import { PhoneList, PhoneRow } from '@/components/ui/phone'
import { TILE_LOOK, TILE_SHAPE, type TileLook } from '@/components/ui/tileLook'
import { formatRp } from '@/utils/money'
import { MoneyChart, type MoneyMonth } from './MoneyChart'
import { POCKETS, type FinanceView, type Pocket } from './pockets'
import { PocketHead } from './PocketHead'

const focus = 'outline-none focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-2 dark:focus-visible:ring-gold-400 dark:focus-visible:ring-offset-navy-950'
const heading = 'text-lg font-bold tracking-[-0.01em] text-navy-900 dark:text-white'

/** A figure's size in a tile half the screen wide: `max`, or smaller on a small
 *  phone when it's in the billions, so it's never cut. */
const fits = (text: string, max: string) => `min(${max}, calc((50vw - 54px) / ${(text.length * 0.5).toFixed(1)}))`

/** Something to do about the money, under the pockets. */
export interface FinanceNote {
  key: string
  to: string
  icon: LucideIcon
  look: TileLook
  name: string
  amount: React.ReactNode
  meta: string
}

/** Finance on a phone: what was made, then a pocket for each part of the money
 *  (their pages are behind them), then the year and the reports. Solid
 *  panels in colour, as on the dashboard; no outlines or lines. */
export function PhoneFinanceHome({ period, periodName, invoiced, spent, margin, pockets, notes, year, months, cash, clients, orders }: {
  /** The PeriodPicker. */
  period: React.ReactNode
  periodName: string
  invoiced: number
  spent: number
  /** Per cent, or null with nothing invoiced. */
  margin: number | null
  pockets: Record<keyof typeof POCKETS, { value: string; flag?: string; to?: string }>
  notes: FinanceNote[]
  year: number
  months: MoneyMonth[]
  cash: number
  clients: number
  orders: number
}) {
  const { t } = useTranslation()
  const profit = invoiced - spent
  const Trend = profit < 0 ? TrendingDown : TrendingUp
  const reports: { view: FinanceView; icon: LucideIcon; label: string; note?: string }[] = [
    { view: 'where', icon: ChartPie, label: t('financeOverview.whereMoneyGoes'), note: formatRp(spent) },
    { view: 'cash', icon: ArrowDownUp, label: t('financePhone.cash'), note: formatRp(cash) },
    { view: 'clients', icon: Users, label: t('financePhone.byClient'), note: t('financePhone.clients', { count: clients }) },
    { view: 'orders', icon: ShoppingBag, label: t('financePhone.byOrder'), note: t('financePhone.orders', { count: orders }) },
  ]
  return (
    <>
      {period}
      <section className="mt-1 rounded-3xl bg-navy-900 px-5 pb-4 pt-[1.125rem] text-white shadow-soft dark:bg-navy-800 dark:shadow-none">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gold-500 text-navy-950"><Trend size={22} aria-hidden /></span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold leading-5">{t(profit < 0 ? 'common.loss' : 'common.profit')}</h2>
            <p className="truncate text-sm text-navy-200">{[periodName, margin != null && t('financeOverview.marginSub', { percent: margin })].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <p className={`mt-3.5 font-mono font-bold leading-none tracking-[-0.02em] ${formatRp(Math.abs(profit)).length > 17 ? 'text-xl' : 'text-[1.75rem]'} ${profit < 0 ? 'text-red-300' : ''}`}>{formatRp(Math.abs(profit))}</p>
        <dl className="mt-4 space-y-1.5 rounded-2xl bg-white/10 px-4 py-3 text-sm">
          {([['financeCharts.invoiced', invoiced], ['financeCharts.spent', spent]] as const).map(([label, v]) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <dt className="text-navy-100">{t(label)}</dt>
              <dd className="whitespace-nowrap font-mono font-semibold">{formatRp(v)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav aria-label={t('sidebar.financeGroup')} data-pockets className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {(Object.entries(POCKETS) as [keyof typeof POCKETS, Pocket][]).map(([key, p]) => <PocketTile key={key} pocket={p} {...pockets[key]} />)}
      </nav>

      {notes.length > 0 && (
        <section aria-labelledby="notes-title" className="mt-7">
          <h2 id="notes-title" className={`px-1 ${heading}`}>{t('financePhone.attention')}</h2>
          <div className="soft-card mt-2.5 overflow-hidden px-4 py-1.5">
            <PhoneList>
              {notes.map(n => (
                <PhoneRow key={n.key} to={n.to} name={n.name} amount={n.amount} meta={n.meta}
                  lead={<span className={`grid h-10 w-10 place-items-center rounded-full ${TILE_LOOK[n.look].icon}`}><n.icon size={18} aria-hidden /></span>} />
              ))}
            </PhoneList>
          </div>
        </section>
      )}

      <section aria-labelledby="year-title" className="soft-card mt-6 px-4 pb-4 pt-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id="year-title" className={heading}>{t('financeOverview.monthByMonth', { year })}</h2>
          <Link to="/finance?view=months" className="gold-link">{t('financePhone.details')}</Link>
        </div>
        <MoneyChart key={year} data={months} height={176} />
      </section>

      <section aria-labelledby="reports-title" className="mt-7">
        <h2 id="reports-title" className={`px-1 ${heading}`}>{t('financePhone.reports')}</h2>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {reports.map(r => (
            <Link key={r.view} to={`/finance?view=${r.view}`} className={`soft-card flex min-w-0 flex-col p-4 text-navy-900 active:bg-slate-50 dark:text-white dark:active:bg-navy-800 ${focus}`}>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-[#dbe1f6] text-navy-700 dark:bg-white/10 dark:text-white"><r.icon size={18} aria-hidden /></span>
              <span className="mt-3 text-sm font-semibold leading-tight">{r.label}</span>
              {r.note && <span className="mt-1 whitespace-nowrap leading-5 text-slate-600 dark:text-slate-300" style={{ fontSize: fits(r.note, '0.875rem') }}>{r.note}</span>}
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}

/** One part of the money: its name and what it comes to, in its own colour;
 *  `flag` is what's wrong with it, at its corner. */
function PocketTile({ pocket, value, flag, to }: { pocket: Pocket; value: string; flag?: string; to?: string }) {
  const { t } = useTranslation()
  const look = TILE_LOOK[pocket.look]
  return (
    <Link to={to ?? pocket.to} className={`flex min-w-0 flex-col ${TILE_SHAPE} ${look.tile}`}>
      <span className="flex items-center justify-between gap-2">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${look.icon}`}><pocket.icon size={18} aria-hidden /></span>
        {flag && <span className="rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold leading-none text-white">{flag}</span>}
      </span>
      <span className="mt-3 text-sm font-medium leading-5">{t(pocket.labelKey)}</span>
      <span className="whitespace-nowrap font-mono font-bold leading-6 tracking-[-0.01em]" style={{ fontSize: fits(value, '1rem') }}>{value}</span>
    </Link>
  )
}

/** One of the reports, on a page of its own under the overview's address. */
export function PhoneFinanceView({ children, ...head }: React.ComponentProps<typeof PocketHead>) {
  return <><PocketHead {...head} /><div className="mt-4 space-y-3">{children}</div></>
}

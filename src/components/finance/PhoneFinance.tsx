import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDownUp, BellRing, CalendarDays, Calculator, ChartPie, ChevronRight, ShoppingBag, Users, type LucideIcon } from 'lucide-react'
import { useBoxWidth } from '@/components/dashboard/trend'
import { Modal } from '@/components/ui/Modal'
import { PhoneList, PhoneRow } from '@/components/ui/phone'
import { TILE_LOOK, type TileLook } from '@/components/ui/tileLook'
import { useRoomBelow } from '@/hooks/useRoomBelow'
import { formatRp } from '@/utils/money'
import { shortRp, usePick } from './chartParts'
import { ClientShare } from './ClientShare'
import { lastBusy, runningOf, type ProfitBucket } from './financeStats'
import { Nothing, PlotBox } from './Plot'
import { POCKETS, type FinanceView, type Pocket } from './pockets'
import { PocketHead } from './PocketHead'
import { RunningPlot } from './ProfitCharts'

const focus = 'outline-none focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-2 dark:focus-visible:ring-gold-400 dark:focus-visible:ring-offset-navy-950'

/** A figure's size in a tile a third of the screen wide: `max`, or smaller on
 *  a small phone or for a long one, so it's never cut. */
const fits = (text: string, max: string) => `min(${max}, calc((33.3vw - 36px) / ${(text.length * 0.54).toFixed(1)}))`

/** Something to do about the money, behind the overview's own button. */
export interface FinanceNote {
  key: string
  to: string
  icon: LucideIcon
  look: TileLook
  name: string
  amount: React.ReactNode
  meta: string
}

/** Finance on a phone, on one screen: whether the period is ahead or behind,
 *  with its line; a pocket for each part of the money (their pages are behind
 *  them); and a button each for what needs doing and the reports. The line
 *  takes the height that's left, so a small phone doesn't scroll and a large
 *  one has no hole. Solid panels in colour; no outlines or lines. */
export function PhoneFinanceHome({ period, periodName, invoiced, spent, margin, pockets, notes, reports, flow, last, before }: {
  /** The PeriodPicker. */
  period: React.ReactNode
  periodName: string
  invoiced: number
  spent: number
  /** Per cent, or null with nothing invoiced. */
  margin: number | null
  pockets: Record<keyof typeof POCKETS, { value: string; flag?: string; to?: string }>
  notes: FinanceNote[]
  /** What each report comes to. */
  reports: Record<Exclude<FinanceView, 'owed'>, string>
  /** The period week by week or month by month, as far as `last`. */
  flow: ProfitBucket[]
  last: number
  before?: React.ComponentProps<typeof RunningPlot>['before']
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<'notes' | 'reports' | null>(null)
  const list: { view: keyof typeof reports; icon: LucideIcon; label: string }[] = [
    { view: 'months', icon: CalendarDays, label: t('financePhone.byMonth') },
    { view: 'steps', icon: Calculator, label: t('financePhone.steps') },
    { view: 'where', icon: ChartPie, label: t('financeOverview.whereMoneyGoes') },
    { view: 'cash', icon: ArrowDownUp, label: t('financePhone.cash') },
    { view: 'clients', icon: Users, label: t('financePhone.topClients') },
    { view: 'orders', icon: ShoppingBag, label: t('financePhone.byOrder') },
  ]
  return (
    <div className="phone-page gap-2.5 px-4 pb-3">
      <div className="-mb-2.5">{period}</div>
      <ProfitPanel key={periodName} {...{ periodName, invoiced, spent, margin, flow, last, before }} />

      <nav aria-label={t('sidebar.financeGroup')} data-pockets className="grid grid-cols-3 gap-2.5">
        {(Object.entries(POCKETS) as [keyof typeof POCKETS, Pocket][]).map(([key, p]) => <PocketTile key={key} pocket={p} {...pockets[key]} />)}
      </nav>

      <div className="flex gap-2.5">
        {notes.length > 0 && <SheetButton icon={BellRing} look="gold" onClick={() => setOpen('notes')}>{t('financePhone.attentionCount', { count: notes.length })}</SheetButton>}
        <SheetButton icon={ChartPie} look="navy" onClick={() => setOpen('reports')}>{t('financePhone.reports')}</SheetButton>
      </div>

      {open === 'notes' && (
        <Modal title={t('financePhone.attention')} onClose={() => setOpen(null)} guard={false}>
          <PhoneList className="!-mx-5 [&>li]:px-5">
            {notes.map(n => <PhoneRow key={n.key} to={n.to} name={n.name} amount={n.amount} meta={n.meta} lead={<Lead icon={n.icon} look={n.look} />} />)}
          </PhoneList>
        </Modal>
      )}
      {open === 'reports' && (
        <Modal title={t('financePhone.reports')} onClose={() => setOpen(null)} guard={false}>
          <PhoneList className="!-mx-5 [&>li]:px-5">
            {list.map(r => <PhoneRow key={r.view} to={`/finance?view=${r.view}`} name={r.label} meta={reports[r.view]} lead={<Lead icon={r.icon} look="navy" />} />)}
          </PhoneList>
        </Modal>
      )}
    </div>
  )
}

const Lead = ({ icon: Icon, look }: { icon: LucideIcon; look: TileLook }) => <span className={`grid h-10 w-10 place-items-center rounded-full ${TILE_LOOK[look].icon}`}><Icon size={18} aria-hidden /></span>

/** Opens a sheet: what's in it, on a white pill. */
function SheetButton({ icon: Icon, look, onClick, children }: { icon: LucideIcon; look: TileLook; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={onClick}
      className={`flex min-h-[2.75rem] min-w-0 flex-1 items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-2.5 text-left text-sm font-semibold leading-tight text-navy-900 shadow-soft active:bg-slate-50 dark:bg-navy-800 dark:text-white dark:shadow-none dark:active:bg-navy-700 ${focus}`}>
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${TILE_LOOK[look].icon}`}><Icon size={16} aria-hidden /></span>
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRight size={16} aria-hidden className="shrink-0 text-slate-400" />
    </button>
  )
}

/** Profit so far on the dark panel, its line under it. A finger on the line
 *  reads any month: the amount becomes what it came to by then. */
function ProfitPanel({ periodName, invoiced, spent, margin, flow, last, before }: Pick<React.ComponentProps<typeof PhoneFinanceHome>, 'periodName' | 'invoiced' | 'spent' | 'margin' | 'flow' | 'last' | 'before'>) {
  const { t } = useTranslation()
  const [box, width] = useBoxWidth<HTMLDivElement>()
  // It starts at the last one with anything in it: the period as it stands.
  const now = Math.max(0, lastBusy(flow)), pick = usePick(last + 1, null, now)
  const b = last >= 0 && pick.active !== now ? flow[pick.active] : null
  const profit = b ? runningOf(flow)[pick.active] : invoiced - spent
  const word = (v: number) => t(v < 0 ? 'common.loss' : 'common.profit')
  const amount = formatRp(Math.abs(profit))
  return (
    // The dark mode of everything in it, whichever the page is in.
    <section className="dark flex flex-1 flex-col rounded-3xl bg-navy-900 px-4 pb-3 pt-2 text-white shadow-soft dark:bg-navy-800 dark:shadow-none">
      <div className="-my-0.5 flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-base font-semibold">{word(profit)} <span className="font-normal text-navy-200">· {b ? t('financeCharts.until', { when: b.until }).toLowerCase() : periodName}</span></h2>
        <Link to="/finance?view=months" className="gold-link">{t('financePhone.byMonth')}</Link>
      </div>
      <div aria-live="polite" className="flex items-baseline justify-between gap-3">
        <p className={`whitespace-nowrap font-mono font-bold leading-7 tracking-[-0.02em] ${amount.length > 15 ? 'text-xl' : 'text-[1.75rem]'} ${profit < 0 ? 'text-red-300' : ''}`}>{amount}</p>
        {/* What the margin is, or what the month picked added or took. */}
        <p className="min-w-0 truncate text-sm text-navy-200">
          {b ? <>{b.label} <span className={`font-mono font-semibold ${b.profit < 0 ? 'text-red-300' : 'text-white'}`}>{b.profit > 0 ? '+' : ''}{shortRp(b.profit)}</span></>
            : margin != null && t('financeOverview.marginSub', { percent: margin })}
        </p>
      </div>
      <div ref={box} className="mt-2.5 flex flex-1 flex-col">
        {last < 0 ? <div className="my-auto"><Nothing /></div> : <PlotBox height="fill" min={92}>{h => width > 0 && <RunningPlot data={flow} last={last} before={before} pick={pick} width={width} height={h} />}</PlotBox>}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 text-sm">
        {([['financeCharts.invoiced', invoiced], ['financeCharts.spent', spent]] as const).map(([label, v]) => (
          <div key={label}>
            <dt className="text-xs text-navy-200">{t(label)}</dt>
            <dd className={`whitespace-nowrap font-mono font-semibold ${formatRp(v).length > 16 ? 'text-xs' : 'text-base leading-6'}`}>{formatRp(v)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** One part of the money: its name and what it comes to, in its own colour;
 *  `flag` is what's wrong with it, at its corner. */
function PocketTile({ pocket, value, flag, to }: { pocket: Pocket; value: string; flag?: string; to?: string }) {
  const { t } = useTranslation()
  const look = TILE_LOOK[pocket.look]
  return (
    <Link to={to ?? pocket.to} className={`relative flex min-w-0 flex-col rounded-[1.25rem] px-2.5 py-2 transition-colors ${focus} ${look.tile}`}>
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${look.icon}`}><pocket.icon size={15} aria-hidden /></span>
      {flag && <span className="absolute right-2 top-2.5 rounded-full bg-red-600 px-1.5 py-1 text-xs font-semibold leading-none text-white">{flag}</span>}
      <span className="mt-1 truncate font-medium leading-5" style={{ fontSize: fits(t(pocket.labelKey), '0.9375rem') }}>{t(pocket.labelKey)}</span>
      <span className="whitespace-nowrap font-mono font-bold leading-5 tracking-[-0.01em]" style={{ fontSize: fits(value, '1.0625rem') }}>{value}</span>
    </Link>
  )
}

/** One of the reports, on a page of its own under the overview's address: a
 *  screen of it, its chart as high as there's room for. */
export function PhoneFinanceView({ children, ...head }: React.ComponentProps<typeof PocketHead>) {
  return <><PocketHead compact {...head} /><div className="mt-3 flex flex-1 flex-col gap-3">{children}</div></>
}

/** The client shares with as many rows as the screen has room for. */
export function PhoneClientShare({ clients }: { clients: React.ComponentProps<typeof ClientShare>['clients'] }) {
  // Under its two lines on top and the scale; with a card's padding below.
  const [ref, room] = useRoomBelow(114)
  return <div ref={ref}><ClientShare clients={clients} rows={Math.max(4, Math.floor(room / 44))} /></div>
}

/** Each week or month's cash in, out and the difference, one line each: the
 *  whole year on a screen. To the rupiah, up to the billions. */
export function PhoneCashTable({ rows }: { rows: { key: string; label: string; cashIn: number; cashOut: number }[] }) {
  const { t } = useTranslation()
  const short = rows.some(r => Math.max(r.cashIn, r.cashOut, Math.abs(r.cashIn - r.cashOut)) >= 1e9)
  const fmt = (v: number) => (!v ? '—' : short ? shortRp(v) : `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('id-ID')}`)
  const cell = 'text-right font-mono tabular-nums whitespace-nowrap'
  return (
    <table className="h-full w-full flex-1 text-sm [@media(max-width:374px)]:text-xs">
      <thead className="text-xs text-slate-600 dark:text-slate-300">
        <tr className="h-7"><th className="text-left font-semibold"><span className="sr-only">{t('common.date')}</span></th>{['financeCharts.in', 'financeCharts.out', 'financeCharts.difference'].map(k => <th key={k} className="text-right font-semibold">{t(k)}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.key} data-row className="h-[1.625rem]">
            <th scope="row" className="text-left font-medium text-navy-900 dark:text-slate-50">{r.label}</th>
            <td className={`${cell} text-slate-700 dark:text-slate-300`}>{fmt(r.cashIn)}</td>
            <td className={`${cell} text-slate-700 dark:text-slate-300`}>{fmt(r.cashOut)}</td>
            <td className={`${cell} font-semibold ${r.cashIn < r.cashOut ? 'text-red-600 dark:text-red-400' : 'text-navy-900 dark:text-white'}`}>{fmt(r.cashIn - r.cashOut)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

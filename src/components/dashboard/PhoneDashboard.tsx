import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { ChevronRight, HandCoins, ShoppingBag, Truck } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { PhoneList, PhoneRow } from '@/components/ui/phone'
import { ReminderCard } from '@/components/dashboard/ReminderCard'
import { TodoCard } from '@/components/dashboard/TodoCard'
import { MiniTrend } from '@/components/dashboard/MiniTrend'
import { TONE_TEXT, useBoxSize, useMonthReadout, type Delta } from '@/components/dashboard/trend'
import { CREATE_STATE } from '@/hooks/useCreateOnArrival'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Invoice, Order } from '@/types'
import { formatRp } from '@/utils/money'
import { niceName } from '@/utils/niceName'

export interface MonthRow {
  key: string
  label: string
  value: string
  /** Its last six months, this one last. */
  trend: number[]
  format: (n: number) => string
  delta: Delta
  /** What it's made of, under its chart. */
  note?: string
}

interface Owed {
  total: number
  overdue: number
  /** How many are late. */
  late: number
  /** Unpaid, the longest overdue first. */
  invoices: Invoice[]
  amount: (inv: Invoice) => number
  due: (inv: Invoice) => React.ReactNode
  /** A WhatsApp button for one that's late, or null. */
  reminder: (inv: Invoice) => React.ReactNode
}

/** Past this, the invoice list (with its search) is the better place. */
const OWED_SHOWN = 20

const focus = 'outline-none focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-2 dark:focus-visible:ring-gold-400 dark:focus-visible:ring-offset-navy-950'

/** The dashboard on a phone, on one screen: what's owed, the two things
 *  started from here, what's waiting, what someone wrote down to follow up,
 *  and in what height is left, how the month is going. Solid panels in
 *  colour, no outlines or lines. Everything opens in a sheet; the tables and
 *  big charts are the computer's dashboard and Finance. */
export function PhoneDashboard({ orders, owed, months, rows, profit }: {
  orders: Order[]
  owed: Owed
  months: Date[]
  rows: MonthRow[]
  profit: number
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const [showOwed, setShowOwed] = useState(false)
  return (
    <div className="phone-page gap-2 px-4 pb-3 pt-1">
      <div className="space-y-2.5">
        <OwedCard owed={owed} onOpen={() => setShowOwed(true)} />
        <div className="grid grid-cols-2 gap-2.5">
          {([['/orders', 'dashboard.newOrder', ShoppingBag], ['/delivery', 'dashboard.newDelivery', Truck]] as const).map(([to, label, Icon]) => (
            <Link key={to} to={to} state={CREATE_STATE}
              className={`flex min-h-[3rem] items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-2 text-sm font-semibold leading-tight text-navy-900 shadow-soft active:bg-slate-50 dark:bg-navy-800 dark:text-white dark:shadow-none dark:active:bg-navy-700 ${focus}`}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold-500 text-navy-950"><Icon size={18} aria-hidden /></span>
              <span className="min-w-0">{t(label)}</span>
            </Link>
          ))}
        </div>
      </div>

      <TodoCard orders={orders} phone />

      <ReminderCard orders={orders} phone />

      <MonthCard title={t('dashboard.soFar', { month: format(months[months.length - 1], 'MMMM', { locale }) })} rows={rows} months={months} profit={profit} />

      {showOwed && <OwedSheet owed={owed} onClose={() => setShowOwed(false)} />}
    </div>
  )
}

/** The money still to come in, and how much of it is late. */
function OwedCard({ owed, onOpen }: { owed: Owed; onOpen: () => void }) {
  const { t } = useTranslation()
  const card = 'block w-full rounded-3xl bg-navy-900 px-4 pb-3 pt-3.5 text-left text-white shadow-soft dark:bg-navy-800 dark:shadow-none'
  const top = (
    <span className="flex items-center gap-3 px-1">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gold-500 text-navy-950"><HandCoins size={22} aria-hidden /></span>
      <span className="min-w-0">
        <span className="block truncate text-sm text-navy-200"><span className="font-semibold text-white">{t('dashboard.arReceivable')}</span> · {owed.invoices.length ? t('dashboardKpi.unpaidInvoices', { count: owed.invoices.length }) : t('dashboard.everythingPaidUp')}</span>
        <span className={`block whitespace-nowrap font-mono font-bold leading-8 tracking-[-0.02em] ${formatRp(owed.total).length > 17 ? 'text-xl' : 'text-[1.75rem]'}`}>{formatRp(owed.total)}</span>
      </span>
    </span>
  )
  if (!owed.invoices.length) return <div className={card}>{top}</div>
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" className={`${card} ${focus} active:bg-navy-800 dark:active:bg-navy-700`}>
      {top}
      <span className="mt-2.5 flex items-center justify-between gap-2 rounded-2xl bg-white/10 py-2 pl-3.5 pr-2.5 text-sm">
        {owed.late > 0 ? (
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-semibold">{t('phoneHome.overdue', { count: owed.late })}</span>
            <span className="font-mono font-semibold text-red-300">{formatRp(owed.overdue)}</span>
          </span>
        ) : <span className="font-medium">{t('phoneHome.notLate')}</span>}
        <ChevronRight size={18} aria-hidden className="shrink-0 text-navy-200" />
      </span>
    </button>
  )
}

/** What's under the month's name when there's this much height for it: its four
 *  figures, and with more than that the picked one's six months too, whose
 *  bars take what's left (BARS is all the rest, NOTE the line under some). */
const FIGURES = 164, BARS = 224, NOTE = 22, CHART = BARS + 64

/** How the month is going, in the height that's left on the screen: on a small
 *  phone its name and profit, on a larger one its figures and their chart. A
 *  tap opens whatever isn't there in a sheet. */
function MonthCard({ title, rows, months, profit }: { title: string; rows: MonthRow[]; months: Date[]; profit: number }) {
  const { t } = useTranslation()
  const [box, width, height] = useBoxSize<HTMLElement>()
  const [open, setOpen] = useState<string | null>(null)
  const [picked, setPicked] = useState(rows[0].key)
  const amount = formatRp(Math.abs(profit))
  // A profit too long to stand beside the month's name goes under it, and that
  // line isn't there for the rest.
  const under = title.length * 9 + (amount.length + 7) * 7.8 + 12 > width - 32
  const room = height - (under ? 24 : 0)
  const whole = room >= CHART
  const shown = rows.find(r => r.key === picked) ?? rows[0]
  const result = (
    <span className="whitespace-nowrap text-sm text-slate-600 dark:text-slate-300">
      {profit >= 0 ? t('common.profit') : t('common.loss')}{' '}
      <span className={`font-mono text-base font-bold ${profit < 0 ? 'text-red-600 dark:text-red-400' : 'text-navy-900 dark:text-white'}`}>{amount}</span>
    </span>
  )
  return (
    <section ref={box} aria-labelledby="month-title" className="relative mt-1 min-h-[3.25rem] flex-1">
      {height > 0 && (
        <div className={`soft-card absolute inset-x-0 top-0 ${room >= FIGURES ? 'p-3' : 'overflow-hidden'}`}>
          {room >= FIGURES ? (
            <>
              <div className={`px-1 ${under ? '' : 'flex items-baseline justify-between gap-x-3'}`}><h2 id="month-title" className="phone-heading">{title}</h2>{result}</div>
              <MonthFigures rows={rows} picked={whole ? picked : null} onPick={whole ? setPicked : setOpen} />
              {whole && <MonthTrend row={shown} months={months} height={Math.min(150, room - BARS - (shown.note ? NOTE : 0))} />}
            </>
          ) : (
            <button type="button" aria-haspopup="dialog" onClick={() => setOpen(rows[0].key)} className={`flex min-h-[3.25rem] w-full flex-wrap items-center justify-between gap-x-3 px-4 text-left active:bg-slate-50 dark:active:bg-white/5 ${focus}`}>
              <h2 id="month-title" className="text-base font-bold text-navy-900 dark:text-white">{title}</h2>
              <span className="ml-auto flex items-center gap-1.5">{result}<ChevronRight size={18} aria-hidden className="-mr-1 text-slate-400" /></span>
            </button>
          )}
        </div>
      )}
      {open && (
        <Modal title={title} onClose={() => setOpen(null)} guard={false}>
          <p className="-mt-1">{result}</p>
          <MonthFigures rows={rows} picked={open} onPick={setOpen} />
          <MonthTrend row={rows.find(r => r.key === open) ?? rows[0]} months={months} />
        </Modal>
      )}
    </section>
  )
}

/** The month's four figures. `picked` has its months charted; with none, a tap
 *  opens them. */
function MonthFigures({ rows, picked, onPick }: { rows: MonthRow[]; picked: string | null; onPick: (key: string) => void }) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      {rows.map(x => {
        const on = x.key === picked
        return (
          <button key={x.key} type="button" aria-pressed={picked == null ? undefined : on} aria-haspopup={picked == null ? 'dialog' : undefined} onClick={() => onPick(x.key)}
            className={`min-w-0 rounded-2xl px-3 py-1.5 text-left transition-colors ${focus} ${on ? 'bg-[#fde7ad] text-navy-900 dark:bg-gold-500/20 dark:text-white' : 'bg-slate-100 text-navy-900 active:bg-slate-200 dark:bg-white/5 dark:text-white dark:active:bg-white/10'}`}>
            <span className={`block text-sm leading-5 ${on ? '' : 'text-slate-600 dark:text-slate-300'}`}>{x.label}</span>
            {/* A figure in the billions is a touch smaller, not cut. */}
            <span className={`block whitespace-nowrap font-mono font-bold leading-6 ${x.value.length > 14 ? 'text-xs tracking-tight' : 'text-base'}`}>{x.value}</span>
          </button>
        )
      })}
    </div>
  )
}

/** One figure's last six months, and how it compares. */
function MonthTrend({ row: r, months, height = 92 }: { row: MonthRow; months: Date[]; height?: number }) {
  const { active, setActive, readout } = useMonthReadout(months, r.trend, r.format)
  // Another figure starts at its own comparison again.
  const [of, setOf] = useState(r.key)
  if (of !== r.key) { setOf(r.key); setActive(null) }
  return (
    <div className="mt-3 px-1 text-navy-600 dark:text-navy-300">
      <MiniTrend values={r.trend} months={months} kind="bars" format={r.format} label={r.label} width="fill" height={height} active={active} onActive={setActive} />
      <p aria-live="polite" className={`mt-1.5 text-sm ${readout ? 'text-slate-600 dark:text-slate-300' : TONE_TEXT[r.delta.tone]}`}>
        {readout ? <>{readout.month}: <span className="font-mono font-semibold text-navy-900 dark:text-slate-50">{readout.value}</span></> : r.delta.text}
      </p>
      {r.note && <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">{r.note}</p>}
    </div>
  )
}

/** Who owes what, the longest overdue first, with the WhatsApp reminder. */
function OwedSheet({ owed, onClose }: { owed: Owed; onClose: () => void }) {
  const { t } = useTranslation()
  const shown = owed.invoices.slice(0, OWED_SHOWN)
  return (
    <Modal title={t('dashboard.unpaidTitle')} onClose={onClose} guard={false}>
      <PhoneList className="!-mx-5 [&>li]:px-5">
        {shown.map(inv => (
          <PhoneRow key={inv.id} to={`/invoice/${encodeURIComponent(inv.id)}`} name={niceName(inv.kepada_yth)} amount={formatRp(owed.amount(inv))}
            meta={inv.id}
            badge={<span className="relative z-[1] -my-3 inline-flex items-center gap-1">{owed.due(inv)}{owed.reminder(inv)}</span>} />
        ))}
      </PhoneList>
      <Link to="/invoice" className="btn-secondary mt-4 w-full justify-center">{t('phoneHome.allInvoices')}</Link>
    </Modal>
  )
}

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
import { TONE_TEXT, useMonthReadout, type Delta } from '@/components/dashboard/trend'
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

/** The dashboard on a phone, on about one screen: what's owed, the two things
 *  started from here, what's waiting, what someone wrote down to follow up,
 *  how the month is going. Solid panels in
 *  colour, no outlines or lines. Everything opens in place or in a sheet; the
 *  tables and big charts are the computer's dashboard and Finance. */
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
    <div className="space-y-4 px-4 pb-6 pt-2">
      <div className="space-y-3">
        <OwedCard owed={owed} onOpen={() => setShowOwed(true)} />
        <div className="grid grid-cols-2 gap-2.5">
          {([['/orders', 'dashboard.newOrder', ShoppingBag], ['/delivery', 'dashboard.newDelivery', Truck]] as const).map(([to, label, Icon]) => (
            <Link key={to} to={to} state={CREATE_STATE}
              className={`flex min-h-[3.25rem] items-center gap-2 rounded-full bg-white py-2 pl-2 pr-2 text-sm font-semibold leading-tight text-navy-900 shadow-soft active:bg-slate-50 dark:bg-navy-800 dark:text-white dark:shadow-none dark:active:bg-navy-700 ${focus}`}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold-500 text-navy-950"><Icon size={18} aria-hidden /></span>
              <span className="min-w-0">{t(label)}</span>
            </Link>
          ))}
        </div>
      </div>

      <TodoCard orders={orders} phone />

      <ReminderCard orders={orders} phone />

      <section aria-labelledby="month-title" className="!mt-6">
        <MonthCard title={t('dashboard.soFar', { month: format(months[months.length - 1], 'MMMM', { locale }) })} rows={rows} months={months} profit={profit} />
      </section>

      {showOwed && <OwedSheet owed={owed} onClose={() => setShowOwed(false)} />}
    </div>
  )
}

/** The money still to come in, and how much of it is late. */
function OwedCard({ owed, onOpen }: { owed: Owed; onOpen: () => void }) {
  const { t } = useTranslation()
  const card = 'block w-full rounded-3xl bg-navy-900 px-5 pb-4 pt-[1.125rem] text-left text-white shadow-soft dark:bg-navy-800 dark:shadow-none'
  const top = (
    <span className="flex items-center gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gold-500 text-navy-950"><HandCoins size={22} aria-hidden /></span>
      <span className="min-w-0">
        <span className="block text-base font-semibold leading-5">{t('dashboard.arReceivable')}</span>
        <span className="block truncate text-sm text-navy-200">{owed.invoices.length ? t('dashboardKpi.unpaidInvoices', { count: owed.invoices.length }) : t('dashboard.everythingPaidUp')}</span>
      </span>
    </span>
  )
  const amount = <span className="mt-3.5 block font-mono text-[1.75rem] font-bold leading-none tracking-[-0.02em]">{formatRp(owed.total)}</span>
  if (!owed.invoices.length) return <div className={card}>{top}{amount}</div>
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" className={`${card} ${focus} active:bg-navy-800 dark:active:bg-navy-700`}>
      {top}
      {amount}
      <span className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm">
        {owed.late > 0 ? (
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
            <span className="font-semibold">{t('phoneHome.overdue', { count: owed.late })}</span>
            <span className="font-mono font-semibold text-red-300">{formatRp(owed.overdue)}</span>
          </span>
        ) : <span className="font-medium">{t('phoneHome.notLate')}</span>}
        <ChevronRight size={18} aria-hidden className="shrink-0 text-navy-200" />
      </span>
    </button>
  )
}

/** The month's figures; the one picked has its last six months over them. */
function MonthCard({ title, rows, months, profit }: { title: string; rows: MonthRow[]; months: Date[]; profit: number }) {
  const { t } = useTranslation()
  const [picked, setPicked] = useState(rows[0].key)
  const r = rows.find(x => x.key === picked) ?? rows[0]
  const { active, setActive, readout } = useMonthReadout(months, r.trend, r.format)
  return (
    <div className="soft-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-1">
        <h2 id="month-title" className="text-lg font-bold tracking-[-0.01em] text-navy-900 dark:text-white">{title}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {profit >= 0 ? t('common.profit') : t('common.loss')}{' '}
          <span className={`font-mono text-base font-bold ${profit < 0 ? 'text-red-600 dark:text-red-400' : 'text-navy-900 dark:text-white'}`}>{formatRp(Math.abs(profit))}</span>
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {rows.map(x => {
          const on = x.key === r.key
          return (
            <button key={x.key} type="button" aria-pressed={on} onClick={() => { setPicked(x.key); setActive(null) }}
              className={`min-w-0 rounded-2xl px-3 py-2 text-left transition-colors ${focus} ${on ? 'bg-[#fde7ad] text-navy-900 dark:bg-gold-500/20 dark:text-white' : 'bg-slate-100 text-navy-900 active:bg-slate-200 dark:bg-white/5 dark:text-white dark:active:bg-white/10'}`}>
              <span className={`block text-sm leading-5 ${on ? '' : 'text-slate-600 dark:text-slate-300'}`}>{x.label}</span>
              {/* A figure in the billions is a touch smaller, not cut. */}
              <span className={`block whitespace-nowrap font-mono font-bold leading-6 ${x.value.length > 14 ? 'text-xs tracking-tight' : 'text-base'}`}>{x.value}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-3.5 px-1 text-navy-600 dark:text-navy-300">
        <MiniTrend values={r.trend} months={months} kind="bars" format={r.format} label={r.label} width="fill" height={92} active={active} onActive={setActive} />
        <p aria-live="polite" className={`mt-2 text-sm ${readout ? 'text-slate-600 dark:text-slate-300' : TONE_TEXT[r.delta.tone]}`}>
          {readout ? <>{readout.month}: <span className="font-mono font-semibold text-navy-900 dark:text-slate-50">{readout.value}</span></> : r.delta.text}
        </p>
        {r.note && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{r.note}</p>}
      </div>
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

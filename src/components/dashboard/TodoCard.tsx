import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { differenceInCalendarDays, format } from 'date-fns'
import { AlertCircle, CalendarClock, CheckCircle2, ChevronRight, ClipboardList, Factory, FileText, ListPlus, PackageCheck, Repeat, Scissors, Truck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useOrderStandings, useRecurringCosts } from '@/hooks'
import { useDateLocale } from '@/i18n/dateLocale'
import { monthKey } from '@/components/finance/financeStats'
import { DeadlineText } from '@/components/orders/OrderStage'
import type { Order } from '@/types'
import { daysFromToday } from '@/utils/MonthUtils'
import { Modal } from '@/components/ui/Modal'
import { PhoneList, PhoneRow } from '@/components/ui/phone'
import { TodoTile } from '@/components/dashboard/TodoTile'
import { TILE_LOOK, type TileLook } from '@/components/ui/tileLook'
import { niceName } from '@/utils/niceName'

type GroupKey = 'late' | 'dueSoon' | 'chase' | 'makeInvoice' | 'makePelunasan' | 'markDelivered' | 'shipRest' | 'inProduction' | 'recordProduction' | 'addItems'

// Most pressing first: goods that are late or nearly due, money that's late,
// money not asked for yet, then the work itself, back to front.
const GROUPS: { key: GroupKey; icon: LucideIcon; look: TileLook }[] = [
  { key: 'late', icon: CalendarClock, look: 'red' },
  { key: 'dueSoon', icon: Truck, look: 'gold' },
  { key: 'chase', icon: AlertCircle, look: 'rose' },
  { key: 'makeInvoice', icon: FileText, look: 'sky' },
  { key: 'makePelunasan', icon: FileText, look: 'sky' },
  { key: 'markDelivered', icon: PackageCheck, look: 'sage' },
  { key: 'shipRest', icon: Truck, look: 'sage' },
  { key: 'inProduction', icon: Scissors, look: 'navy' },
  { key: 'recordProduction', icon: Factory, look: 'violet' },
  { key: 'addItems', icon: ListPlus, look: 'sage' },
]
const SHOWN = 8
/** How many kinds a phone shows before "Show all". */
const PHONE_KINDS = 5
/** A deadline this near counts as due soon. */
const DUE_WITHIN_DAYS = 7

/** `detail` names the order beside its number; `note` is only what's particular
 *  about it, for a phone's row, where the name has a line of its own. */
interface Waiting { order: Order; detail: React.ReactNode; note?: React.ReactNode }

/** What's waiting on someone, from every live order's next step (the same
 *  rules as the order page's journey, so the two always agree), plus this
 *  month's recurring costs not added yet. An order with its deadline past or
 *  near is listed for that as well as for its step. A coloured tile per kind;
 *  picking one lists its orders, each opening the order page, where the step's
 *  button does it. `beside` stands at the tiles' right on a wide screen, under
 *  them on a narrower one. On a phone (`phone`) they open in a sheet: under the tiles
 *  they opened off the bottom of the screen; and late payments are left out,
 *  as the card above says them, with who and how much. */
export function TodoCard({ orders, phone = false, beside }: { orders: Order[]; phone?: boolean; beside?: React.ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const dateLocale = useDateLocale()
  const { standings, ready } = useOrderStandings()
  const { data: recurring = [] } = useRecurringCosts()
  const [open, setOpen] = useState<GroupKey | null>(null)
  const [allKinds, setAllKinds] = useState(false)

  const groups = useMemo(() => {
    const out = new Map<GroupKey, Waiting[]>()
    const add = (key: GroupKey, order: Order, detail: React.ReactNode = order.company ?? '', note?: React.ReactNode) => out.set(key, [...(out.get(key) ?? []), { order, detail, note }])

    for (const order of orders) {
      const s = standings.get(order.id)
      if (!s?.step) continue
      if (s.daysLeft != null && s.daysLeft <= DUE_WITHIN_DAYS) {
        add(s.daysLeft < 0 ? 'late' : 'dueSoon', order, <>{order.company} · <DeadlineText deadline={order.deadline} daysLeft={s.daysLeft} compact /></>, <DeadlineText deadline={order.deadline} daysLeft={s.daysLeft} compact />)
      }
      const { step, chase } = s
      // Late money is chased whatever step the work is at.
      if (chase?.invoice?.due_date) {
        const late = t('orderJourney.overdue', { count: differenceInCalendarDays(new Date(), new Date(chase.invoice.due_date)) })
        add('chase', order, `${chase.invoice.id} · ${late}`, <span className="font-medium text-red-600 dark:text-red-400">{late}</span>)
      }
      if (step.key === 'order') add('addItems', order)
      else if (step.key === 'production') add(s.kasBonLines ? 'inProduction' : 'recordProduction', order)
      else if (step.key === 'delivery') {
        const partial = t('orderJourney.partial', { shipped: s.shipped, ordered: s.ordered })
        if (step.partial) add('shipRest', order, partial, partial)
        // Before the day on its DO there's nothing to say yet; from that day
        // on, it either arrived or the date needs moving.
        else if (!s.shipDay || daysFromToday(s.shipDay) <= 0) {
          const day = s.shipDay ? `DO ${format(new Date(`${s.shipDay}T00:00`), 'd MMM', { locale: dateLocale })}` : null
          add('markDelivered', order, day ? `${order.company} · ${day}` : undefined, day)
        }
      } else if (step.phase === 'make') add(step.key === 'pelunasan' ? 'makePelunasan' : 'makeInvoice', order)
      // Waiting for money that isn't late yet isn't a to-do.
    }
    // Oldest first: they've waited longest.
    // (By deadline: the soonest, or the longest past, first.)
    for (const [key, list] of out) {
      const by = (w: Waiting) => (key === 'late' || key === 'dueSoon' ? w.order.deadline : w.order.date) ?? ''
      list.sort((x, y) => by(x).localeCompare(by(y)))
    }
    return out
  }, [orders, standings, t, dateLocale])

  const now = new Date()
  const key = monthKey(now.getFullYear(), now.getMonth())
  const recurringDue = recurring.filter(c => c.active && (!c.last_posted || c.last_posted < key)).length

  const heading = (
    <div className="flex min-h-[2.75rem] flex-wrap items-center justify-between gap-x-3">
      <h2 id="todo-title" className="text-lg font-bold tracking-[-0.01em] text-navy-900 dark:text-white">{t('todo.title')}</h2>
      {!beside && <Link to="/orders?view=calendar" className="gold-link">{t('calendar.open')}</Link>}
    </div>
  )
  // The page's own width shared out: two columns on a phone; on a computer one
  // row or two that fill it, whatever their number.
  const grid = phone ? 'grid grid-cols-2 gap-2' : 'grid flex-1 auto-rows-fr gap-3 [grid-template-columns:repeat(var(--cols),minmax(0,1fr))]'
  const columns = (n: number) => ({ '--cols': n <= 3 ? n : Math.ceil(n / 2) }) as React.CSSProperties
  const layout = (tiles: React.ReactNode) => phone || !beside ? tiles : (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_27rem]">
      <div className="flex min-w-0 flex-col">{tiles}</div>
      {beside}
    </div>
  )

  // While its data loads: empty tiles where they'll be, so what's under them
  // doesn't jump down when they fill in.
  if (!ready) {
    return (
      <section aria-labelledby="todo-title" aria-busy="true">
        {layout(<>
          {heading}
          <ul aria-hidden className={grid} style={columns(4)}>
            {[0, 1, 2, 3].map(i => <li key={i} className={`${phone ? 'min-h-[3.25rem]' : 'min-h-[6.5rem]'} rounded-3xl bg-slate-200/60 motion-safe:animate-pulse dark:bg-white/5`} />)}
          </ul>
        </>)}
      </section>
    )
  }
  const tiles = GROUPS.filter(g => groups.get(g.key)?.length && !(phone && g.key === 'chase'))
  const shown = open ? groups.get(open) ?? [] : []

  // Nothing waiting: one line that says so.
  if (!tiles.length && !recurringDue) {
    return layout(
      <p className={`flex items-center gap-2.5 text-base font-medium text-navy-900 dark:text-slate-100 ${phone ? 'soft-card px-4 py-4' : `flex-1 rounded-3xl px-6 py-5 ${TILE_LOOK.sage.tile}`}`}>
        <CheckCircle2 size={phone ? 20 : 24} className="shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
        {t('todo.allClear')}
      </p>,
    )
  }
  const kinds = [
    ...tiles.map(g => ({ key: g.key as string, icon: g.icon, look: g.look, count: groups.get(g.key)!.length, run: () => setOpen(open === g.key ? null : g.key) })),
    ...(recurringDue ? [{ key: 'recurring', icon: Repeat, look: 'navy' as TileLook, count: recurringDue, run: () => navigate('/finance/budgets') }] : []),
  ]

  const orderRow = ({ order, detail }: Waiting) => (
    <li key={order.id}>
      <button type="button" onClick={() => navigate(`/orders/${encodeURIComponent(order.id)}`)}
        className="w-full min-h-[2.75rem] flex items-center gap-3 py-2 text-left text-sm hover:bg-slate-50 -mx-2 px-2 rounded-lg dark:hover:bg-white/5">
        <span className="font-mono text-xs whitespace-nowrap text-navy-700 dark:text-navy-200">{order.id}</span>
        <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-300">{detail}</span>
        {order.date && <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap dark:text-slate-400">{format(new Date(order.date), 'dd MMM', { locale: dateLocale })}</span>}
        <ChevronRight size={15} aria-hidden className="text-slate-400 shrink-0" />
      </button>
    </li>
  )
  if (phone) {
    // One over the limit is shown rather than a button saying there's one more.
    const cut = !allKinds && kinds.length > PHONE_KINDS + 1
    const list = cut ? kinds.slice(0, PHONE_KINDS) : kinds
    return (
      <section aria-labelledby="todo-title">
        {heading}
        <ul className={grid}>
          {list.map((k, i) => {
            // An odd one out is the first, and most pressing, across both.
            const wide = i === 0 && list.length % 2 === 1
            return (
              <li key={k.key} className={`flex ${wide ? 'col-span-2' : ''}`}>
                <TodoTile look={k.look} icon={k.icon} count={k.count} label={t(`todo.short.${k.key}`)} line onClick={k.run} aria-haspopup={k.key === 'recurring' ? undefined : 'dialog'} />
              </li>
            )
          })}
        </ul>
        {cut && <button type="button" onClick={() => setAllKinds(true)} className="gold-link mt-1">{t('todo.showAll', { count: kinds.length - PHONE_KINDS })}</button>}
        {open && (
          <Modal title={t(`todo.short.${open}`)} onClose={() => setOpen(null)} guard={false}>
            <PhoneList className="!-mx-5 [&>li]:px-5">
              {shown.map(({ order, note }) => (
                <PhoneRow key={order.id} to={`/orders/${encodeURIComponent(order.id)}`} name={niceName(order.company) || '—'} meta={order.id} badge={note} />
              ))}
            </PhoneList>
          </Modal>
        )}
      </section>
    )
  }

  return (
    <section aria-labelledby="todo-title" className="fade-up">
      {layout(<>
      {heading}
      <ul className={grid} style={columns(kinds.length)}>
        {kinds.map((k, i) => {
          const opens = k.key !== 'recurring'
          return (
            <li key={k.key} className={`flex ${i === 0 && kinds.length > 3 && kinds.length % 2 ? 'col-span-2' : ''}`}>
              <TodoTile look={k.look} icon={k.icon} count={k.count} label={t(`todo.short.${k.key}`)} title={`${k.count} ${t(`todo.groups.${k.key}`, { count: k.count })}`}
                selected={open === k.key} onClick={k.run} aria-expanded={opens ? open === k.key : undefined} aria-controls={opens ? 'todo-orders' : undefined} />
            </li>
          )
        })}
      </ul>
      </>)}

      {open && (
        <div id="todo-orders" className="soft-card fade-in mt-3 px-5 py-3">
          <p className="mb-1 flex items-center gap-2 pt-1 text-sm text-slate-600 dark:text-slate-300"><ClipboardList size={15} aria-hidden className="shrink-0" /> {t('todo.openHint')}</p>
          <ul>
            {shown.slice(0, SHOWN).map(orderRow)}
          </ul>
          {shown.length > SHOWN && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('todo.more', { count: shown.length - SHOWN })}</p>
          )}
        </div>
      )}
    </section>
  )
}

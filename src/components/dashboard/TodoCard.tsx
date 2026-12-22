import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { differenceInCalendarDays, format } from 'date-fns'
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, Factory, FileText, ListPlus, Repeat, Truck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { itemHooks, deliveryItemHooks, useRecurringCosts } from '@/hooks'
import { useDateLocale } from '@/i18n/dateLocale'
import { journeySteps, shippedByOrder } from '@/utils/orderJourney'
import { monthKey } from '@/components/finance/financeStats'
import type { Delivery, Invoice, Order } from '@/types'

type GroupKey = 'chase' | 'makeInvoice' | 'makePelunasan' | 'shipRest' | 'inProduction' | 'recordProduction' | 'addItems'

// Most pressing first: money that's late, money not asked for yet, then the
// work itself, back to front.
const GROUPS: { key: GroupKey; icon: LucideIcon; urgent?: boolean }[] = [
  { key: 'chase', icon: AlertCircle, urgent: true },
  { key: 'makeInvoice', icon: FileText },
  { key: 'makePelunasan', icon: FileText },
  { key: 'shipRest', icon: Truck },
  { key: 'inProduction', icon: Truck },
  { key: 'recordProduction', icon: Factory },
  { key: 'addItems', icon: ListPlus },
]
const SHOWN = 8

interface Waiting { order: Order; detail: string }

/** What's waiting on someone, from every live order's next step (the same
 *  rules as the order page's journey, so the two always agree), plus this
 *  month's recurring costs not added yet. A row per kind of step; picking
 *  one lists its orders, each opening the order page, where the step's
 *  button does it. */
export function TodoCard({ orders, invoices, deliveries, kasBonOrders }: {
  orders: Order[]
  /** Every invoice, cancelled ones included (as the order page sees them). */
  invoices: Invoice[]
  deliveries: Delivery[]
  /** order_id of each Kas Bon line (production and operations). */
  kasBonOrders: (string | null | undefined)[]
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const dateLocale = useDateLocale()
  const items = itemHooks.useList()
  const deliveryItems = deliveryItemHooks.useList()
  const { data: recurring = [] } = useRecurringCosts()
  const [open, setOpen] = useState<GroupKey | null>(null)

  const groups = useMemo(() => {
    const out = new Map<GroupKey, Waiting[]>()
    if (!items.data || !deliveryItems.data) return out
    const deliveryOrder = new Map(deliveries.map(d => [d.id, d.order_id ?? null]))
    const amounts = shippedByOrder(items.data, deliveryOrder, deliveryItems.data)
    const deliveryCount = new Map<string, number>()
    for (const d of deliveries) if (d.order_id) deliveryCount.set(d.order_id, (deliveryCount.get(d.order_id) ?? 0) + 1)
    const kasBon = new Map<string, number>()
    for (const o of kasBonOrders) if (o) kasBon.set(o, (kasBon.get(o) ?? 0) + 1)
    const add = (key: GroupKey, w: Waiting) => out.set(key, [...(out.get(key) ?? []), w])

    for (const order of orders) {
      if (order.cancelled_at) continue
      const mine = invoices.filter(i => i.order_id === order.id)
      const a = amounts.get(order.id) ?? { items: 0, ordered: 0, shipped: 0 }
      const { steps, current } = journeySteps({
        itemCount: a.items, ordered: a.ordered, shipped: a.shipped,
        dpInvoice: mine.find(i => i.type === 'dp') ?? null,
        pelunasanInvoice: mine.find(i => i.type === 'pelunasan') ?? null,
        deliveryCount: deliveryCount.get(order.id) ?? 0,
        kasBonLines: kasBon.get(order.id) ?? 0,
        cancelled: false,
      })
      const step = steps[current]
      if (!step) continue
      const company = order.company ?? ''
      if (step.key === 'order') add('addItems', { order, detail: company })
      else if (step.key === 'production') add(kasBon.get(order.id) ? 'inProduction' : 'recordProduction', { order, detail: company })
      else if (step.key === 'delivery') add('shipRest', { order, detail: t('orderJourney.partial', { shipped: a.shipped, ordered: a.ordered }) })
      else if (step.phase === 'chase' && step.invoice?.due_date) {
        add('chase', { order, detail: `${step.invoice.id} · ${t('orderJourney.overdue', { count: differenceInCalendarDays(new Date(), new Date(step.invoice.due_date)) })}` })
      } else if (step.phase === 'make') add(step.key === 'pelunasan' ? 'makePelunasan' : 'makeInvoice', { order, detail: company })
      // Waiting for money that isn't late yet isn't a to-do.
    }
    // Oldest first: they've waited longest.
    for (const list of out.values()) list.sort((x, y) => (x.order.date ?? '').localeCompare(y.order.date ?? ''))
    return out
  }, [orders, invoices, deliveries, kasBonOrders, items.data, deliveryItems.data, t])

  const now = new Date()
  const key = monthKey(now.getFullYear(), now.getMonth())
  const recurringDue = recurring.filter(c => c.active && (!c.last_posted || c.last_posted < key)).length

  // While its data loads: the card's frame with placeholder rows, so the
  // KPIs and lists under it don't jump down when it fills in (they did, the
  // dashboard's one big layout shift).
  if (!items.data || !deliveryItems.data) {
    return (
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-4 sm:p-5 dark:bg-navy-900 dark:border-navy-800" aria-labelledby="todo-title" aria-busy="true">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 mb-2">
          <h2 id="todo-title" className="font-semibold text-navy-900 text-sm dark:text-slate-50">{t('todo.title')}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('todo.subtitle')}</p>
        </div>
        <ul aria-hidden className="grid gap-x-6 grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
          {[0, 1, 2, 3].map(i => (
            <li key={i} className="border-b border-slate-100 dark:border-navy-800 py-2 min-h-[2.75rem] flex items-center">
              <span className="h-3.5 w-3/4 rounded bg-slate-100 motion-safe:animate-pulse dark:bg-white/5" />
            </li>
          ))}
        </ul>
      </section>
    )
  }
  const tiles = GROUPS.filter(g => groups.get(g.key)?.length)
  const shown = open ? groups.get(open) ?? [] : []

  // Nothing waiting: one quiet line, not an empty card.
  if (!tiles.length && !recurringDue) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400 shrink-0" aria-hidden />
        {t('todo.allClear')}
      </p>
    )
  }

  // Rows, not tiles: a box per step inside the card was boxes in a box.
  // Columns as fit at 16rem each; a hairline under each row.
  const row = 'w-full text-left flex items-center gap-3 px-2 -mx-2 py-2 min-h-[2.75rem] rounded-lg transition-colors'
  const idle = 'hover:bg-slate-50 dark:hover:bg-white/5'
  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-4 sm:p-5 fade-up dark:bg-navy-900 dark:border-navy-800" aria-labelledby="todo-title">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 mb-2">
        <h2 id="todo-title" className="font-semibold text-navy-900 text-sm dark:text-slate-50">{t('todo.title')}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('todo.subtitle')}</p>
      </div>
      <ul className="grid gap-x-6 grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
        {tiles.map(g => {
          const count = groups.get(g.key)!.length
          const selected = open === g.key
          return (
            <li key={g.key} className="border-b border-slate-100 dark:border-navy-800">
              <button type="button" aria-expanded={selected} aria-controls="todo-orders"
                onClick={() => setOpen(selected ? null : g.key)}
                className={`${row} ${selected ? 'bg-navy-50 dark:bg-white/10' : idle}`}>
                <g.icon size={16} aria-hidden className={g.urgent ? 'text-red-600 dark:text-red-400 shrink-0' : 'text-navy-500 dark:text-navy-300 shrink-0'} />
                <span className={`min-w-[1.5rem] text-base font-semibold tabular-nums ${g.urgent ? 'text-red-600 dark:text-red-400' : 'text-navy-900 dark:text-slate-50'}`}>{count}</span>
                <span className="min-w-0 flex-1 text-sm text-slate-600 leading-snug dark:text-slate-300">{t(`todo.groups.${g.key}`, { count })}</span>
                <ChevronDown size={15} aria-hidden className={`shrink-0 text-slate-400 transition-transform ${selected ? 'rotate-180' : ''}`} />
              </button>
            </li>
          )
        })}
        {recurringDue > 0 && (
          <li className="border-b border-slate-100 dark:border-navy-800">
            <button type="button" onClick={() => navigate('/finance/budgets')} className={`${row} ${idle}`}>
              <Repeat size={16} aria-hidden className="text-navy-500 dark:text-navy-300 shrink-0" />
              <span className="min-w-[1.5rem] text-base font-semibold tabular-nums text-navy-900 dark:text-slate-50">{recurringDue}</span>
              <span className="min-w-0 flex-1 text-sm text-slate-600 leading-snug dark:text-slate-300">{t('todo.groups.recurring', { count: recurringDue })}</span>
              <ChevronRight size={15} aria-hidden className="text-slate-400 shrink-0" />
            </button>
          </li>
        )}
      </ul>

      {open && (
        <div id="todo-orders" className="mt-3">
          <p className="text-xs text-slate-500 mb-1 dark:text-slate-400">{t('todo.openHint')}</p>
          <ul className="divide-y divide-slate-100 dark:divide-navy-800">
            {shown.slice(0, SHOWN).map(({ order, detail }) => (
              <li key={order.id}>
                <button type="button" onClick={() => navigate(`/orders/${encodeURIComponent(order.id)}`)}
                  className="w-full min-h-[2.75rem] flex items-center gap-3 py-2 text-left text-sm hover:bg-slate-50 -mx-2 px-2 rounded-lg dark:hover:bg-white/5">
                  <span className="font-mono text-xs whitespace-nowrap text-navy-700 dark:text-navy-200">{order.id}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-300">{detail}</span>
                  {order.date && <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap dark:text-slate-400">{format(new Date(order.date), 'dd MMM', { locale: dateLocale })}</span>}
                  <ChevronRight size={15} aria-hidden className="text-slate-400 shrink-0" />
                </button>
              </li>
            ))}
          </ul>
          {shown.length > SHOWN && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('todo.more', { count: shown.length - SHOWN })}</p>
          )}
        </div>
      )}
    </section>
  )
}

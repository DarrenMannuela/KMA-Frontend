import { addDays, addMonths, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from 'date-fns'
import type { Delivery, Invoice, Order } from '@/types'
import { localDay, todayISODate } from '@/utils/MonthUtils'
import type { OrderStanding } from '@/utils/orderJourney'
import { isPastDue } from '@/utils/orderStatus'

/** What the calendar shows: the day an order has to be delivered by, the day
 *  on a DO or Surat Jalan, and the day an unpaid invoice is due. */
export type CalendarKind = 'deadline' | 'delivery' | 'due'
export const CALENDAR_KINDS: CalendarKind[] = ['deadline', 'delivery', 'due']

/** How it reads: `late` needs someone now, `close` soon, `done` has been
 *  delivered, `past` has gone by with nothing left to say about it. */
export type CalendarTone = 'normal' | 'close' | 'late' | 'done' | 'past'

export interface CalendarEntry {
  key: string
  kind: CalendarKind
  /** yyyy-mm-dd */
  day: string
  title: string
  tone: CalendarTone
  order: Order | null
  /** An order's papers for the same trip, its DO first. */
  deliveries: Delivery[]
  invoice: Invoice | null
}

/** A deadline this near is in amber, as on the Orders list. */
const CLOSE_DAYS = 3

/** Everything with a day, by day. Cancelled orders are left out, and so are
 *  paid invoices: their due date has done its job. */
export function calendarEntries({ orders, deliveries, invoices, standings }: {
  orders: Order[]
  deliveries: Delivery[]
  invoices: Invoice[]
  standings: Map<string, OrderStanding>
}): Map<string, CalendarEntry[]> {
  const byId = new Map(orders.map(o => [o.id, o]))
  const today = todayISODate()
  const out = new Map<string, CalendarEntry[]>()
  const add = (e: CalendarEntry) => { const own = out.get(e.day); if (own) own.push(e); else out.set(e.day, [e]) }

  for (const order of orders) {
    if (!order.deadline || order.cancelled_at) continue
    const left = standings.get(order.id)?.daysLeft
    add({
      key: `deadline:${order.id}`, kind: 'deadline', day: localDay(order.deadline), title: order.company || order.id,
      tone: order.delivered_at ? 'done' : left == null ? 'past' : left < 0 ? 'late' : left <= CLOSE_DAYS ? 'close' : 'normal',
      order, deliveries: [], invoice: null,
    })
  }

  // A DO and the Surat Jalan that rides along are one trip, so one entry.
  const trips = new Map<string, Delivery[]>()
  for (const d of deliveries) {
    if (!d.date) continue
    const trip = d.order_id ? `${d.order_id}|${localDay(d.date)}` : d.id
    const own = trips.get(trip)
    if (own) own.push(d)
    else trips.set(trip, [d])
  }
  for (const papers of trips.values()) {
    papers.sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id))
    const [first] = papers
    const order = first.order_id ? byId.get(first.order_id) ?? null : null
    if (order?.cancelled_at) continue
    const day = localDay(first.date)
    const s = order ? standings.get(order.id) : undefined
    // Its day has gone by and nobody has said it arrived: the same rule as
    // the delivery list's "Lewat tanggal".
    const waiting = day < today && first.type === 'DO' && s?.stage === 'delivering' && s.shipped >= s.ordered && s.ordered > 0 && s.shipDay === day
    add({
      key: `delivery:${first.id}`, kind: 'delivery', day, title: first.company || order?.company || first.id,
      tone: order?.delivered_at && first.type === 'DO' ? 'done' : waiting ? 'close' : day < today ? 'past' : 'normal',
      order, deliveries: papers, invoice: null,
    })
  }

  for (const invoice of invoices) {
    if (invoice.status !== 'unpaid' || !invoice.due_date) continue
    add({
      key: `due:${invoice.id}`, kind: 'due', day: localDay(invoice.due_date), title: invoice.kepada_yth || invoice.id,
      tone: isPastDue(invoice) ? 'late' : 'normal',
      order: byId.get(invoice.order_id) ?? null, deliveries: [], invoice,
    })
  }

  // In a day: what has to go out, what is going out, then the money; what
  // still needs someone before what's finished.
  const settled = (e: CalendarEntry) => (e.tone === 'done' || e.tone === 'past' ? 1 : 0)
  for (const list of out.values()) {
    list.sort((a, b) => settled(a) - settled(b) || CALENDAR_KINDS.indexOf(a.kind) - CALENDAR_KINDS.indexOf(b.kind) || a.title.localeCompare(b.title))
  }
  return out
}

/** Running orders nobody has given a day yet, longest waiting first. One on a
 *  DO has that DO's day, so it isn't missing from the calendar. */
export function undatedOrders(orders: Order[], standings: Map<string, OrderStanding>): Order[] {
  return orders
    .filter(o => !o.deadline && ['new', 'production'].includes(standings.get(o.id)?.stage ?? ''))
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.id.localeCompare(b.id))
}

/** Where an entry leads. */
export const entryHref = ({ kind, order, deliveries, invoice }: CalendarEntry) =>
  kind === 'deadline' ? `/orders/${encodeURIComponent(order!.id)}` : kind === 'delivery' ? `/delivery/${encodeURIComponent(deliveries[0].id)}` : `/invoice/${encodeURIComponent(invoice!.id)}`

/** What's next: anything late first, then the days to come, soonest first.
 *  Invoices are left out (the dashboard has the money owed), and so is
 *  `except`, a day that's shown already. */
export function comingUp(entries: Map<string, CalendarEntry[]>, kinds: CalendarKind[], today: string, except?: string): CalendarEntry[] {
  const all = [...entries.keys()].filter(d => d !== except).sort().flatMap(d => entries.get(d)!).filter(e => e.kind !== 'due' && kinds.includes(e.kind))
  const overdue = all.filter(e => e.day < today && (e.tone === 'late' || (e.kind === 'delivery' && e.tone === 'close')))
  return [...overdue.slice(-3).reverse(), ...all.filter(e => e.day >= today && e.tone !== 'done')]
}

const iso = (d: Date) => format(d, 'yyyy-MM-dd')
/** A plain day as a local Date. */
export const dayDate = (day: string) => new Date(`${day}T00:00`)
export const shiftDay = (day: string, by: number) => iso(addDays(dayDate(day), by))
export const shiftMonth = (day: string, by: number) => iso(addMonths(dayDate(day), by))
export const monthStart = (day: string) => iso(startOfMonth(dayDate(day)))

/** The weeks a month's page shows, Monday first, filled out with the days
 *  around it. */
export function monthWeeks(day: string): string[][] {
  const first = startOfWeek(startOfMonth(dayDate(day)), { weekStartsOn: 1 })
  const last = iso(endOfWeek(endOfMonth(dayDate(day)), { weekStartsOn: 1 }))
  const weeks: string[][] = []
  for (let d = iso(first); d <= last; d = shiftDay(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => shiftDay(d, i)))
  return weeks
}

import { isPastDue } from '@/utils/orderStatus'
import { daysFromToday, localDay } from '@/utils/MonthUtils'
import type { Delivery, DeliveryItem, Invoice, Item, Order } from '@/types'

/** Where an order stands, start to finish: ordered → DP → production →
 *  delivered → Pelunasan (or one Payment step when it's billed in one go, or
 *  not invoiced yet). The rules behind the order page's journey and the
 *  dashboard's to-do list, so the two always agree. */
export type StepKey = 'order' | 'dp' | 'production' | 'delivery' | 'payment' | 'pelunasan'
export type StepState = 'done' | 'now' | 'late' | 'todo'
/** For an invoice step: make it, wait for the money, or chase it (late). */
export type InvoicePhase = 'make' | 'wait' | 'chase' | 'cancelled' | 'paid'

export interface JourneyFacts {
  itemCount: number
  dpInvoice: Invoice | null
  pelunasanInvoice: Invoice | null
  /** Its Delivery Orders. (A Surat Jalan can carry only documents, so by
   *  itself it says nothing about the goods.) */
  doCount: number
  /** Marked delivered, by hand. */
  delivered: boolean
  /** Pieces ordered, and how many of them are in a DO / SJ box. */
  ordered: number
  shipped: number
  /** Kas Bon lines (production or operations) linked to the order. */
  kasBonLines: number
  cancelled: boolean
}

export interface JourneyStep {
  key: StepKey
  state: StepState
  /** The step's invoice (DP, Payment, Pelunasan), when it is one. */
  invoice?: Invoice | null
  phase?: InvoicePhase
  /** The delivery step: goods are on a DO, delivered or not. */
  onDo?: boolean
  /** Some of the pieces are on a DO, some not. */
  partial?: boolean
}

const invoiceStep = (key: StepKey, inv: Invoice | null): JourneyStep => {
  if (!inv) return { key, state: 'todo', invoice: null, phase: 'make' }
  if (inv.status === 'cancelled') return { key, state: 'todo', invoice: inv, phase: 'cancelled' }
  if (inv.status === 'paid') return { key, state: 'done', invoice: inv, phase: 'paid' }
  if (isPastDue(inv)) return { key, state: 'late', invoice: inv, phase: 'chase' }
  return { key, state: 'now', invoice: inv, phase: 'wait' }
}

export function journeySteps(f: JourneyFacts): { steps: JourneyStep[]; current: number } {
  const fullInvoice = !!f.dpInvoice && (f.dpInvoice.down_payment ?? 0) === 0
  const hasDp = !!f.dpInvoice && !fullInvoice
  // A DO puts the delivery in hand. It's done when staff mark it delivered:
  // the paper is made before anything leaves.
  const { delivered } = f
  const onDo = f.doCount > 0 || f.shipped > 0
  const partial = !delivered && f.shipped > 0 && f.shipped < f.ordered
  const steps: JourneyStep[] = [
    // An order with nothing on it yet isn't finished being entered.
    { key: 'order', state: f.itemCount ? 'done' : 'now' },
    // A DP step only once the order has a DP invoice: before any invoice it
    // isn't known whether it'll be DP or paid in one go (COD), and an order
    // billed with a Pelunasan alone never had one.
    ...(hasDp ? [invoiceStep('dp', f.dpInvoice)] : []),
    // Goods on a DO were made, whether or not their Kas Bon lines are linked.
    { key: 'production', state: delivered || onDo ? 'done' : f.kasBonLines ? 'now' : 'todo' },
    { key: 'delivery', state: delivered ? 'done' : onDo ? 'now' : 'todo', partial, onDo },
    fullInvoice || (!f.dpInvoice && !f.pelunasanInvoice)
      ? invoiceStep('payment', f.dpInvoice)
      : invoiceStep('pelunasan', f.pelunasanInvoice),
  ]
  // A cancelled order stopped where it was: nothing is in hand any more.
  if (f.cancelled) {
    for (const s of steps) if (s.state !== 'done') s.state = 'todo'
    return { steps, current: -1 }
  }
  // The first step not done yet is the one in hand.
  const current = steps.findIndex(s => s.state !== 'done')
  if (current >= 0 && steps[current].state === 'todo') steps[current].state = 'now'
  // Waiting on a DP doesn't hold production up (it often starts as soon as
  // the order is in): it stays in hand beside the DP, rather than going back
  // to "not started" the moment a DP invoice is made.
  const production = steps.find(s => s.key === 'production')
  if (steps[current]?.key === 'dp' && production?.state === 'todo') production.state = 'now'
  return { steps, current }
}

/** Pieces ordered and shipped per order, matching an order's items to its
 *  DO / SJ lines by name and size (a line can't count for more than was
 *  ordered of that item). */
export function shippedByOrder(items: Item[], deliveryOrder: Map<string, string | null>, deliveryItems: DeliveryItem[]) {
  const sent = new Map<string, number>()
  for (const di of deliveryItems) {
    const order = deliveryOrder.get(di.delivery_id)
    if (!order) continue
    const key = `${order}|${di.item_name}|${di.size ?? ''}`
    sent.set(key, (sent.get(key) ?? 0) + di.amount)
  }
  const out = new Map<string, { items: number; ordered: number; shipped: number }>()
  for (const it of items) {
    const o = out.get(it.order_id) ?? { items: 0, ordered: 0, shipped: 0 }
    o.items += 1
    o.ordered += it.amount
    o.shipped += Math.min(it.amount, sent.get(`${it.order_id}|${it.item_name}|${it.size ?? ''}`) ?? 0)
    out.set(it.order_id, o)
  }
  return out
}

/** Where the work on an order is, for the Orders list and board: by what has
 *  physically happened, so an order in production whose DP hasn't come in is
 *  "production", not "waiting for DP" (a DP never holds the work up), and one
 *  on a DO is "delivering" until it's marked delivered. */
export type OrderStage = 'new' | 'production' | 'delivering' | 'billing' | 'done' | 'cancelled'
/** The stages an order moves through, in order. */
export const STAGES = ['new', 'production', 'delivering', 'billing', 'done'] as const

/** What the Orders list can be narrowed to: one stage, the orders past their
 *  deadline, or everything. */
export type StageFilter = 'all' | 'late' | OrderStage
export const STAGE_FILTERS: StageFilter[] = ['all', 'late', ...STAGES, 'cancelled']
export const isStageFilter = (v: unknown): v is StageFilter => STAGE_FILTERS.includes(v as StageFilter)

export interface OrderStanding {
  stage: OrderStage
  /** The step in hand (null: all done, or cancelled). */
  step: JourneyStep | null
  /** An invoice past its due date, whichever step is in hand: money that's
   *  late doesn't wait for the delivery to be marked. */
  chase: JourneyStep | null
  ordered: number
  shipped: number
  kasBonLines: number
  /** Days until the deadline, negative once it's past. Null without one,
   *  and once it's marked delivered (or cancelled): there's nothing left to
   *  be late with. */
  daysLeft: number | null
  /** The day on its latest DO (yyyy-mm-dd), null without one: before it,
   *  there's nothing to mark delivered yet. */
  shipDay: string | null
}

function stageOf(steps: JourneyStep[], kasBonLines: number, cancelled: boolean): OrderStage {
  if (cancelled) return 'cancelled'
  const delivery = steps.find(s => s.key === 'delivery')!
  if (delivery.state !== 'done' && delivery.onDo) return 'delivering'
  if (delivery.state === 'done') {
    const paid = steps.every(s => s.state === 'done' || s.key === 'order')
    return paid ? 'done' : 'billing'
  }
  return kasBonLines ? 'production' : 'new'
}

/** Every order's standing, worked out once for the lists that show it. */
export function orderStandings({ orders, items, invoices, deliveries, deliveryItems, kasBonOrders }: {
  orders: Order[]
  items: Item[]
  /** Every invoice, cancelled ones included (as the order page sees them). */
  invoices: Invoice[]
  deliveries: Delivery[]
  deliveryItems: DeliveryItem[]
  /** order_id of each Kas Bon line (production and operations). */
  kasBonOrders: (string | null | undefined)[]
}): Map<string, OrderStanding> {
  const amounts = shippedByOrder(items, new Map(deliveries.map(d => [d.id, d.order_id ?? null])), deliveryItems)
  const tally = (ids: (string | null | undefined)[]) => {
    const m = new Map<string, number>()
    for (const id of ids) if (id) m.set(id, (m.get(id) ?? 0) + 1)
    return m
  }
  const dos = deliveries.filter(d => d.type === 'DO')
  const doCount = tally(dos.map(d => d.order_id))
  const shipDay = new Map<string, string>()
  for (const d of dos) {
    const day = localDay(d.date)
    if (d.order_id && day > (shipDay.get(d.order_id) ?? '')) shipDay.set(d.order_id, day)
  }
  const kasBon = tally(kasBonOrders)
  const dp = new Map<string, Invoice>()
  const pelunasan = new Map<string, Invoice>()
  for (const i of invoices) {
    const into = i.type === 'dp' ? dp : i.type === 'pelunasan' ? pelunasan : null
    if (into && !into.has(i.order_id)) into.set(i.order_id, i)
  }
  const out = new Map<string, OrderStanding>()
  for (const order of orders) {
    const a = amounts.get(order.id) ?? { items: 0, ordered: 0, shipped: 0 }
    const kasBonLines = kasBon.get(order.id) ?? 0
    const cancelled = !!order.cancelled_at
    const { steps, current } = journeySteps({
      itemCount: a.items, ordered: a.ordered, shipped: a.shipped,
      dpInvoice: dp.get(order.id) ?? null, pelunasanInvoice: pelunasan.get(order.id) ?? null,
      doCount: doCount.get(order.id) ?? 0, delivered: !!order.delivered_at, kasBonLines, cancelled,
    })
    const stage = stageOf(steps, kasBonLines, cancelled)
    const waiting = stage === 'new' || stage === 'production' || stage === 'delivering'
    out.set(order.id, {
      stage, step: steps[current] ?? null,
      chase: cancelled ? null : steps.find(s => s.phase === 'chase') ?? null,
      ordered: a.ordered, shipped: a.shipped, kasBonLines,
      daysLeft: order.deadline && waiting ? daysFromToday(order.deadline) : null,
      shipDay: shipDay.get(order.id) ?? null,
    })
  }
  return out
}

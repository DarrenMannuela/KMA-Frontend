import { format } from 'date-fns'
import type { Budget, BuktiKasRow, Client, Invoice, Item, Order } from '@/types'
import { invoiceAmount } from '@/utils/invoiceAmount'
import { paidByLines, stillOwed } from '@/utils/paidInParts'
import { currentDateLocale } from '@/i18n/dateLocale'
import { monthLabel, shortMonthLabel, localDay } from '@/utils/MonthUtils'
import { inPeriod, type LedgerRow, type Period } from './ledgerModel'

// The numbers on the Finance page. Money earned is what's invoiced (see
// invoiceAmount), counted in the
// month it's dated; money spent is every Kas Bon line, on its Kas Bon's date.
// Cash in is every Bukti Kas line (on its Bukti Kas's date), whether it pays
// an invoice or not, plus an invoice marked paid by hand (on the day it was
// paid): what's received counts once, as received. An invoice paid in
// instalments counts each instalment on its own day; a line paying more than
// its invoice counts all of it (it used to count the invoice's amount
// instead, on the first line's date, and lose the rest). `buktiKas` defaults to [] rather than being required:
// every caller below already passes it, but keeping it optional means a
// future caller that doesn't have Bukti Kas data to hand yet degrades to
// "just invoices" instead of a hard type error.

// The local calendar day (see localDay): older records' first ten characters
// read a day early, and the 1st of a month fell in the month before.
const day = (s: string | null | undefined) => localDay(s)
const paidOn = (inv: Invoice) => day(inv.paid_date) || day(inv.tanggal)
// An invoice with no due date is never overdue (as the invoice form says,
// and as the invoice list, dashboard and order page always had it): the bell
// and Finance used to count it late from its invoice date.
export const dueOn = (inv: Invoice) => day(inv.due_date)
const isPaid = (inv: Invoice) => inv.status === 'paid'

export interface MonthStat {
  month: number
  invoiced: number
  /** The part of it on invoices not yet paid. */
  unpaid: number
  production: number
  operation: number
  cost: number
  profit: number
  cashIn: number
}

/** What a paid invoice adds to cash in on its paid day, beyond the Bukti Kas
 *  lines that paid it (those count themselves): all of it when it was marked
 *  paid by hand, nothing when its lines covered it. */
const handPaid = (inv: Invoice, invoices: Invoice[], byLines: Map<string, number>) =>
  isPaid(inv) ? Math.max(0, invoiceAmount(inv, invoices) - (byLines.get(inv.id) ?? 0)) : 0

export function monthly(year: number, invoices: Invoice[], costs: LedgerRow[], buktiKas: BuktiKasRow[] = []): MonthStat[] {
  const rows: MonthStat[] = Array.from({ length: 12 }, (_, month) => ({ month, invoiced: 0, unpaid: 0, production: 0, operation: 0, cost: 0, profit: 0, cashIn: 0 }))
  const monthOf = (d: string) => (d.slice(0, 4) === String(year) ? Number(d.slice(5, 7)) - 1 : -1)
  const byLines = paidByLines(buktiKas)
  for (const inv of invoices) {
    const m = monthOf(day(inv.tanggal))
    if (m >= 0) {
      const amount = invoiceAmount(inv, invoices)
      rows[m].invoiced += amount
      if (!isPaid(inv)) rows[m].unpaid += amount
    }
    const p = isPaid(inv) ? monthOf(paidOn(inv)) : -1
    if (p >= 0) rows[p].cashIn += handPaid(inv, invoices, byLines)
  }
  for (const b of buktiKas) {
    const m = monthOf(day(b.date))
    if (m >= 0) rows[m].cashIn += b.price
  }
  for (const c of costs) {
    const m = monthOf(day(c.date))
    if (m < 0) continue
    rows[m][c.kind] += c.total
  }
  for (const r of rows) {
    r.cost = r.production + r.operation
    r.profit = r.invoiced - r.cost
  }
  return rows
}

/** `otherCash` is the part of `cashIn` from Bukti Kas lines that pay no
 *  invoice: said apart, so "98% of invoiced" isn't read as invoices 98%
 *  collected when most of it was other cash. */
export interface Totals { invoiced: number; cost: number; production: number; operation: number; cashIn: number; otherCash: number; profit: number }

export function totals(period: Period, invoices: Invoice[], costs: LedgerRow[], buktiKas: BuktiKasRow[] = []): Totals {
  const t: Totals = { invoiced: 0, cost: 0, production: 0, operation: 0, cashIn: 0, otherCash: 0, profit: 0 }
  const byLines = paidByLines(buktiKas)
  for (const inv of invoices) {
    if (inPeriod(day(inv.tanggal), period)) t.invoiced += invoiceAmount(inv, invoices)
    if (isPaid(inv) && inPeriod(paidOn(inv), period)) t.cashIn += handPaid(inv, invoices, byLines)
  }
  for (const b of buktiKas) {
    if (!inPeriod(day(b.date), period)) continue
    t.cashIn += b.price
    if (!b.invoice_id) t.otherCash += b.price
  }
  for (const c of costs) if (inPeriod(c.date, period)) t[c.kind] += c.total
  t.cost = t.production + t.operation
  t.profit = t.invoiced - t.cost
  return t
}

// ── Week by week or month by month ─────────────────────────────────────────

/** A week or a month of a period. */
export interface Bucket {
  key: string
  /** Under its bar, "Okt" or "7/12"; and in full, "Oktober 2026" or "7–13 Des 2026". */
  label: string
  name: string
  /** Its end, "Oktober 2026" or "13 Des 2026". */
  until: string
  start: string
}
export interface FlowBucket extends Bucket { cashIn: number; cashOut: number }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Buckets covering the period: weeks (from Monday) for a month or a short
 *  range, months otherwise. `find` gives the one a day falls in. */
function bucketsOf<T extends Bucket>(period: Period, allDates: string[], empty: () => Omit<T, keyof Bucket>) {
  let from: Date, to: Date
  if (period.mode === 'month') { from = new Date(period.year, period.month, 1); to = new Date(period.year, period.month + 1, 0) }
  else if (period.mode === 'year') { from = new Date(period.year, 0, 1); to = new Date(period.year, 11, 31) }
  else {
    const sorted = allDates.filter(Boolean).sort()
    from = new Date((period.mode === 'range' && period.from) || sorted[0] || iso(new Date()))
    to = new Date((period.mode === 'range' && period.to) || sorted[sorted.length - 1] || iso(new Date()))
  }
  const weekly = (to.getTime() - from.getTime()) / 86400000 <= 93
  const buckets: T[] = []
  const add = (b: Bucket) => buckets.push({ ...b, ...empty() } as T)
  if (weekly) {
    const d = new Date(from)
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)) // back to Monday
    while (d <= to) {
      // Named by its days that are in the period: a month's first week can
      // start in the month before.
      const first = d < from ? from : d
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6)
      const last = end > to ? to : end
      const locale = { locale: currentDateLocale() }
      const name = format(last, 'd MMM yyyy', locale)
      add({
        key: iso(d), start: iso(d), label: `${first.getDate()}/${first.getMonth() + 1}`, until: name,
        name: iso(first) === iso(last) ? name : `${format(first, first.getMonth() === last.getMonth() ? 'd' : 'd MMM', locale)}–${name}`,
      })
      d.setDate(d.getDate() + 7)
    }
  } else {
    const d = new Date(from.getFullYear(), from.getMonth(), 1)
    while (d <= to) {
      const name = monthLabel(d.getFullYear(), d.getMonth())
      add({ key: iso(d), start: iso(d), label: shortMonthLabel(d.getMonth()) + (from.getFullYear() !== to.getFullYear() ? ` ${String(d.getFullYear()).slice(2)}` : ''), name, until: name })
      d.setMonth(d.getMonth() + 1)
    }
  }
  const find = (date: string) => {
    if (!date || !inPeriod(date, period)) return null
    let hit: T | null = null
    for (const b of buckets) if (b.start <= date) hit = b
    return hit
  }
  return { buckets, find }
}

export function cashFlow(period: Period, invoices: Invoice[], costs: LedgerRow[], allDates: string[], buktiKas: BuktiKasRow[] = []): FlowBucket[] {
  const { buckets, find } = bucketsOf<FlowBucket>(period, allDates, () => ({ cashIn: 0, cashOut: 0 }))
  const byLines = paidByLines(buktiKas)
  for (const inv of invoices) if (isPaid(inv)) { const b = find(paidOn(inv)); if (b) b.cashIn += handPaid(inv, invoices, byLines) }
  for (const bk of buktiKas) { const b = find(day(bk.date)); if (b) b.cashIn += bk.price }
  for (const c of costs) { const b = find(day(c.date)); if (b) b.cashOut += c.total }
  return buckets
}

export interface ProfitBucket extends Bucket { invoiced: number; production: number; operation: number; profit: number }

/** What was invoiced and spent in each week or month of the period: the same
 *  sums as `totals`, spread over it. */
export function profitFlow(period: Period, invoices: Invoice[], costs: LedgerRow[], allDates: string[]): ProfitBucket[] {
  const { buckets, find } = bucketsOf<ProfitBucket>(period, allDates, () => ({ invoiced: 0, production: 0, operation: 0, profit: 0 }))
  for (const inv of invoices) { const b = find(day(inv.tanggal)); if (b) b.invoiced += invoiceAmount(inv, invoices) }
  for (const c of costs) { const b = find(day(c.date)); if (b) b[c.kind] += c.total }
  for (const b of buckets) b.profit = b.invoiced - b.production - b.operation
  return buckets
}

/** The last one with anything in it, or -1. */
export const lastBusy = (data: ProfitBucket[]) => data.reduce((at, b, i) => (b.invoiced || b.production || b.operation ? i : at), -1)

/** The profit so far after each of them. */
export function runningOf(data: ProfitBucket[]) {
  let sum = 0
  return data.map(b => (sum += b.profit))
}

/** What the running profit's chart shows of a period: its weeks or months, the
 *  last one there's a line for (today's, or the last with anything in it, so
 *  its end is always the period's profit), and last year's, for a year. */
export function runningProfit(period: Period, invoices: Invoice[], costs: LedgerRow[], allDates: string[] = []) {
  const data = profitFlow(period, invoices, costs, allDates)
  const lastYear = period.mode === 'year' ? profitFlow({ ...period, year: period.year - 1 }, invoices, costs, []) : []
  const before = lastBusy(lastYear) >= 0 ? { name: String(period.year - 1), values: runningOf(lastYear) } : undefined
  const today = iso(new Date())
  // In a year that has only just begun, there's last year's to look at.
  return { data, before, last: lastBusy(data) >= 0 || before ? Math.max(data.filter(b => b.start <= today).length - 1, lastBusy(data)) : -1 }
}

// ── Receivables ──────────────────────────────────────────────────────────────

export const AGING = [
  { key: 'current', label: 'Not due yet', max: 0, color: '#94a3b8' },
  { key: '1-30', label: '1–30 days late', max: 30, color: '#fbbf24' },
  { key: '31-60', label: '31–60 days', max: 60, color: '#f97316' },
  { key: '61-90', label: '61–90 days', max: 90, color: '#ef4444' },
  { key: '90+', label: 'Over 90 days', max: Infinity, color: '#991b1b' },
] as const

export interface Receivable { invoice: Invoice; amount: number; daysLate: number; bucket: typeof AGING[number]['key']; client: string }

/** Unpaid invoices and what's still owed on each: less any instalments its
 *  Bukti Kas lines have paid (`buktiKas`). */
export function receivables(invoices: Invoice[], orders: Order[], clients: Client[], today = new Date(), buktiKas: BuktiKasRow[] = []): Receivable[] {
  const now = iso(today)
  const byLines = paidByLines(buktiKas)
  return invoices.filter(i => !isPaid(i) && stillOwed(i, invoices, byLines) > 0).map(invoice => {
    const due = dueOn(invoice)
    const daysLate = due && due < now ? Math.round((new Date(now).getTime() - new Date(due).getTime()) / 86400000) : 0
    const bucket = AGING.find(b => daysLate <= b.max)!.key
    return { invoice, amount: stillOwed(invoice, invoices, byLines), daysLate, bucket, client: clientOfInvoice(invoice, orders, clients) }
  }).sort((a, b) => b.daysLate - a.daysLate || b.amount - a.amount)
}

function clientOfInvoice(inv: Invoice, orders: Order[], clients: Client[]): string {
  const order = orders.find(o => o.id === inv.order_id)
  const client = order?.client_id != null ? clients.find(c => c.id === order.client_id) : undefined
  return client?.client_name ?? order?.company ?? inv.kepada_yth ?? 'Unknown'
}

// ── Orders and clients ───────────────────────────────────────────────────────

export interface OrderStat {
  order: Order
  client: string
  clientId: number | null
  value: number      // what the order's items are worth (a cancelled one: only what was paid on it)
  invoiced: number
  paid: number
  costs: number      // Kas Bon lines linked to it
  profit: number     // value - costs
}

export function orderStats(orders: Order[], items: Item[], invoices: Invoice[], costs: LedgerRow[], clients: Client[], buktiKas: BuktiKasRow[] = []): Map<string, OrderStat> {
  const byLines = paidByLines(buktiKas)
  const out = new Map<string, OrderStat>()
  for (const o of orders) {
    const client = o.client_id != null ? clients.find(c => c.id === o.client_id) : undefined
    out.set(o.id, { order: o, client: client?.client_name ?? o.company ?? 'No client', clientId: o.client_id ?? null, value: 0, invoiced: 0, paid: 0, costs: 0, profit: 0 })
  }
  for (const it of items) { const s = out.get(it.order_id); if (s) s.value += it.sub_total }
  for (const inv of invoices) {
    const s = out.get(inv.order_id)
    if (!s) continue
    s.invoiced += invoiceAmount(inv, invoices)
    // Paid, or the instalments paid on it so far.
    s.paid += isPaid(inv) ? invoiceAmount(inv, invoices) : Math.min(invoiceAmount(inv, invoices), byLines.get(inv.id) ?? 0)
  }
  for (const c of costs) { if (c.order_id) { const s = out.get(c.order_id); if (s) s.costs += c.total } }
  for (const s of out.values()) {
    // Cancelled: its items won't be sold. What was paid on it before stays (it
    // was received), and so does what was spent.
    if (s.order.cancelled_at) s.value = s.invoiced
    s.profit = s.value - s.costs
  }
  return out
}

/** Whether an order belongs in the lists per order and per client: a cancelled
 *  one only while money was paid or spent on it. */
export const countsInFinance = (s: OrderStat) => !s.order.cancelled_at || s.value > 0 || s.costs > 0

export interface ClientStat { key: string; clientId: number | null; name: string; orders: number; value: number; invoiced: number; costs: number; profit: number; outstanding: number }

export function clientStats(stats: OrderStat[], open: Receivable[], orders: Order[]): ClientStat[] {
  const by = new Map<string, ClientStat>()
  const get = (key: string, name: string, clientId: number | null) => {
    if (!by.has(key)) by.set(key, { key, clientId, name, orders: 0, value: 0, invoiced: 0, costs: 0, profit: 0, outstanding: 0 })
    return by.get(key)!
  }
  for (const s of stats) {
    const c = get(s.clientId != null ? `c${s.clientId}` : `n${s.client}`, s.client, s.clientId)
    if (!s.order.cancelled_at) c.orders += 1
    c.value += s.value
    c.invoiced += s.invoiced
    c.costs += s.costs
    c.profit += s.profit
  }
  for (const r of open) {
    const order = orders.find(o => o.id === r.invoice.order_id)
    const c = get(order?.client_id != null ? `c${order.client_id}` : `n${r.client}`, r.client, order?.client_id ?? null)
    c.outstanding += r.amount
  }
  return [...by.values()].sort((a, b) => b.value - a.value)
}

// ── Budgets ──────────────────────────────────────────────────────────────────

export interface BudgetUse { budget: Budget; label: string; spent: number; share: number }

/** Each budget against what was spent in the month `key` ("2026-10"). */
export function budgetUsage(budgets: Budget[], costs: LedgerRow[], key: string): BudgetUse[] {
  const spent = { production: 0, operation: 0, byCategory: new Map<string, number>() }
  for (const c of costs) {
    if (localDay(c.date).slice(0, 7) !== key) continue
    spent[c.kind] += c.total
    if (c.kind === 'operation') spent.byCategory.set(c.category, (spent.byCategory.get(c.category) ?? 0) + c.total)
  }
  return budgets.map(b => {
    const s = b.category ? spent.byCategory.get(b.category) ?? 0 : spent[b.scope]
    return { budget: b, label: b.category || (b.scope === 'production' ? 'All production' : 'All operations'), spent: s, share: b.amount ? s / b.amount : 0 }
  }).sort((a, b) => Number(!!a.budget.category) - Number(!!b.budget.category) || b.share - a.share)
}

/** The month's budgets as one figure. A budget on the whole of production or
 *  operations already covers its categories, so those aren't added again. */
export function budgetTotal(uses: BudgetUse[]): { spent: number; budget: number } {
  const out = { spent: 0, budget: 0 }
  for (const scope of ['production', 'operation'] as const) {
    const mine = uses.filter(u => u.budget.scope === scope)
    const whole = mine.filter(u => !u.budget.category)
    for (const u of whole.length ? whole : mine) { out.spent += u.spent; out.budget += u.budget.amount }
  }
  return out
}

/** A budget's name: its category, or "All production / operations" in the
 *  app's language for a budget on the whole scope (budgetUsage's own label
 *  is English, for code that has no translations). */
export function budgetLabel(b: { scope: string; category: string }, t: (k: string) => string): string {
  return b.category || t(b.scope === 'production' ? 'finance.budgets.allProduction' : 'finance.budgets.allOperations')
}

export const monthKey = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, '0')}`

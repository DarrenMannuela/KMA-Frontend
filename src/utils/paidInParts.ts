import type { Invoice } from '@/types'
import { invoiceAmount } from '@/utils/invoiceAmount'

/** What Bukti Kas lines have paid towards each invoice so far. An invoice can
 *  be paid in instalments, a line for each: it stays unpaid until they add
 *  up to its amount (the server marks it paid then, dated by the last one),
 *  and meanwhile what's owed is the rest. */
export function paidByLines(lines: { invoice_id: string | null; price: number }[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const l of lines) if (l.invoice_id) out.set(l.invoice_id, (out.get(l.invoice_id) ?? 0) + l.price)
  return out
}

/** What's still to be paid on an invoice: its amount less what its Bukti Kas
 *  lines have paid so far (nothing once it's paid). */
export function stillOwed(inv: Invoice, invoices: Invoice[], byLines: Map<string, number>): number {
  if (inv.status === 'paid') return 0
  return Math.max(0, invoiceAmount(inv, invoices) - (byLines.get(inv.id) ?? 0))
}

/** What Bukti Kas lines paid past an invoice's amount: money the client has
 *  with KMA (a credit), to put towards another of their invoices. */
export function overpaid(inv: Invoice, invoices: Invoice[], byLines: Map<string, number>): number {
  if (inv.status === 'cancelled') return 0
  return Math.max(0, (byLines.get(inv.id) ?? 0) - invoiceAmount(inv, invoices))
}

export interface Credit { invoice: Invoice; amount: number }

/** Every invoice paid past its amount (of these orders, when given). */
export function creditsOf(invoices: Invoice[], byLines: Map<string, number>, orderIds?: Set<string>): Credit[] {
  const out: Credit[] = []
  for (const inv of invoices) {
    if (!byLines.has(inv.id) || (orderIds && !orderIds.has(inv.order_id))) continue
    const amount = overpaid(inv, invoices, byLines)
    if (amount > 0) out.push({ invoice: inv, amount })
  }
  return out
}

/** Puts part of what was paid past one invoice towards another: the Bukti
 *  Kas lines paying the first give up that much, newest first (a whole line
 *  moves; one bigger than what's left is split, the rest a new line on the
 *  same Bukti Kas), so the money keeps the date it came in and is counted
 *  once. The first stays paid (what's moved is never more than the extra). */
export function moveCreditBatch(lines: { id: number; header_id: string; date: string; price: number; invoice_id: string | null }[],
  from: Invoice, to: Invoice, amount: number, description: string) {
  const own = lines.filter(l => l.invoice_id === from.id).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  const item_update: { id: number; fields: Record<string, unknown> }[] = []
  const item_create: { header_id: string; description: string; price: number; order_id: string; invoice_id: string }[] = []
  let left = amount
  for (const l of own) {
    if (left <= 0) break
    if (l.price <= left) {
      item_update.push({ id: l.id, fields: { invoice_id: to.id, order_id: to.order_id } })
      left -= l.price
    } else {
      item_update.push({ id: l.id, fields: { price: l.price - left } })
      item_create.push({ header_id: l.header_id, description, price: left, order_id: to.order_id, invoice_id: to.id })
      left = 0
    }
  }
  return { item_update, item_create }
}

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

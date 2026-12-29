import { differenceInCalendarDays, format } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import type { ClientContact, Quotation } from '@/types'
import { groupDigits } from '@/utils/NumberFormat'
import { formatRp } from '@/utils/money'

/** Where a price offer stands: it became an order, the client said no, or
 *  it's still waiting, with its prices valid or past their date. */
export type QuotationState = 'ordered' | 'declined' | 'waiting' | 'expired'

export const quotationTotal = (q: Pick<Quotation, 'items'>) => q.items.reduce((n, l) => n + l.amount * l.price, 0)

/** Days until its prices stop being valid (negative: past), for one still
 *  waiting that has such a date. */
export function quotationDaysLeft(q: Quotation, now = new Date()): number | null {
  if (q.order_id || q.declined_at || !q.valid_until) return null
  return differenceInCalendarDays(new Date(q.valid_until), now)
}

export function quotationState(q: Quotation, now = new Date()): QuotationState {
  if (q.order_id) return 'ordered'
  if (q.declined_at) return 'declined'
  return (quotationDaysLeft(q, now) ?? 0) < 0 ? 'expired' : 'waiting'
}

/** Still something to follow up: waiting for the client's answer. */
export const isOpenQuotation = (q: Quotation) => !q.order_id && !q.declined_at

/** Quotations are "NNN/KMA/SPH/YY", numbered from 001 each year. */
export function suggestNextQuotationId(quotations: { id: string }[]): string {
  const yy = new Date().getFullYear().toString().slice(-2)
  const re = new RegExp(`^(\\d+)/KMA/SPH/${yy}$`)
  const last = Math.max(0, ...quotations.map(q => Number(q.id.match(re)?.[1] ?? 0)))
  return `${String(last + 1).padStart(3, '0')}/KMA/SPH/${yy}`
}

/** Newest first: by date, then number. */
export const newestQuotations = (list: Quotation[]) =>
  [...list].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.id.localeCompare(a.id, undefined, { numeric: true }))

/** Dates on the paper and in the message are Indonesian, whatever the app's
 *  language: it's written to the client. */
export const paperDate = (d: string) => format(new Date(d), 'd MMMM yyyy', { locale: idLocale })

/** Whose number a quotation goes to: the person it's addressed to, or the
 *  client's main contact. */
export function quotationPhone(q: Quotation, contacts: ClientContact[]): string | null {
  const reachable = contacts.filter(c => c.client_id === q.client_id && c.phone_number)
  const named = (q.attention ?? '').trim().toUpperCase()
  return (reachable.find(c => named && c.name.trim().toUpperCase() === named) ?? reachable.find(c => c.is_primary) ?? reachable[0])?.phone_number ?? null
}

/** The terms under the prices, a line each, without a number or dash typed
 *  before them (the paper and the message put their own). */
export const quotationTerms = (q: Quotation) =>
  (q.notes ?? '').split('\n').map(s => s.trim().replace(/^(\d+[.)]|[-•])\s*/, '')).filter(Boolean)

/** The offer as a WhatsApp message, in Indonesian (it's for the client).
 *  With its terms, as on the paper: "Harga belum termasuk PPN" was left out. */
export function quotationMessage(q: Quotation): string {
  const lines = q.items.map(l => `- ${l.item_name}${l.size ? ` (${l.size})` : ''}: ${groupDigits(String(l.amount))} pcs x ${formatRp(l.price)}`)
  const terms = quotationTerms(q)
  return [
    `Halo ${q.attention?.trim() || q.company}, berikut penawaran harga no. ${q.id} dari Kreasi Makmur Abadi:`,
    ...lines,
    `Total: ${formatRp(quotationTotal(q))}`,
    ...(q.valid_until ? [`Berlaku sampai ${paperDate(q.valid_until)}.`] : []),
    ...(terms.length ? ['Keterangan:', ...terms.map(s => `- ${s}`)] : []),
    'Terima kasih.',
  ].join('\n')
}

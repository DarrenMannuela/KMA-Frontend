import { formatRp } from '@/utils/money'
import { format } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import type { ClientContact, Order } from '@/types'
import { daysFromToday, localDay } from '@/utils/MonthUtils'
import type { OrderStanding } from '@/utils/orderJourney'

/** The phone number to message for a client: the contact flagged primary,
 *  or the first contact on file with a number if none is flagged, or null
 *  if there's no usable contact at all. */
export function primaryContactPhone(clientId: number | null, contacts: ClientContact[]): string | null {
  if (clientId == null) return null
  const forClient = contacts.filter(c => c.client_id === clientId && c.phone_number)
  return (forClient.find(c => c.is_primary) ?? forClient[0])?.phone_number ?? null
}

/** Builds a wa.me deep link that opens WhatsApp (app or web) with a given
 *  number and a pre-filled message. Nothing is sent automatically — a person
 *  still reviews the message and hits send, which is the right amount of
 *  friction for anything collections-adjacent. Returns null when the number
 *  doesn't look usable after normalizing, so callers can skip rendering the
 *  button rather than link to a dead chat.
 *
 *  Numbers are normalized to Indonesia's country code: a leading 0 (the
 *  common local format, e.g. "0812...") becomes 62, a leading + is dropped,
 *  and a bare national number with neither gets 62 prepended. */
export function waLink(phoneNumber: string | null | undefined, message: string): string | null {
  if (!phoneNumber) return null
  // Only a leading + means "country code follows"; any other + is noise.
  let digits = phoneNumber.trim().replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  else if (digits.startsWith('0')) digits = '62' + digits.slice(1)
  else if (!digits.startsWith('62')) digits = '62' + digits
  // Real numbers are 10–15 digits with the country code (E.164).
  if (digits.length < 10 || digits.length > 15) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

/** The standard wording for nudging a client about an overdue invoice —
 *  kept in one place so every "remind on WhatsApp" button in the app sends
 *  the same message, in Bahasa Indonesia regardless of the staff member's
 *  own UI language, since that's the language actually used with clients. */
export function overdueReminderMessage({ clientName, invoiceId, orderId, daysLate, amount }: {
  clientName: string
  invoiceId: string
  orderId: string
  daysLate: number
  amount: number
}): string {
  return `Halo ${clientName}, mengingatkan kembali bahwa invoice ${invoiceId} (pesanan ${orderId}) sebesar ${formatRp(amount)} sudah jatuh tempo ${daysLate} hari. Mohon konfirmasi pembayarannya ya. Terima kasih — Kreasi Makmur Abadi`
}

/** Where a client's order stands, to tell them before they ask. In Bahasa
 *  Indonesia like the reminder above, and with no amounts: who asks after an
 *  order is often not who pays for it. A date that has already slipped is
 *  left out, for whoever sends it to explain in their own words. */
export function orderUpdateMessage(order: Order, standing: OrderStanding): string {
  const day = (d: string) => format(new Date(`${localDay(d)}T00:00`), 'EEEE, d MMMM yyyy', { locale: idLocale })
  const ahead = order.deadline && daysFromToday(order.deadline) >= 0 ? order.deadline : null
  const { stage, shipped, ordered, shipDay } = standing
  const goods = shipped > 0 && shipped < ordered ? `sebagian (${shipped} dari ${ordered} pcs) ` : ''
  const news = order.delivered_at ? `sudah terkirim ${day(order.delivered_at)}. Kalau ada yang kurang atau perlu diperbaiki, kabari kami ya.`
    : stage === 'delivering' && shipDay ? (
      daysFromToday(shipDay) > 0 ? `${goods}sudah siap dan akan dikirim ${day(shipDay)}.`
        : daysFromToday(shipDay) === 0 ? `${goods}dikirim hari ini.`
        : `${goods}sudah dikirim ${day(shipDay)}. Mohon kabari kami kalau sudah diterima ya.`)
    : stage === 'production' ? `sedang diproduksi${ahead ? `, rencananya dikirim paling lambat ${day(ahead)}` : ''}.`
    : `sudah kami terima${ahead ? `, rencananya dikirim paling lambat ${day(ahead)}` : ''}.`
  return `Halo ${order.company ?? ''}, kabar pesanan ${order.id}${order.po_number ? ` (PO ${order.po_number})` : ''}: ${news} Terima kasih — Kreasi Makmur Abadi`
}

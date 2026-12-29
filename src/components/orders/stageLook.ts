import { Ban, CalendarClock, Check, ClipboardList, FileText, Flag, Scissors, Truck, type LucideIcon } from 'lucide-react'
import type { TileLook } from '@/components/ui/tileLook'
import type { CalendarEntry, CalendarKind } from '@/utils/shopCalendar'
import type { OrderStage } from '@/utils/orderJourney'
import { isPastDue } from '@/utils/orderStatus'
import type { Invoice } from '@/types'

/** A colour and a sign for each stage of an order. They mean the same
 *  everywhere: over the list, on a row, on the order's page. */
export const STAGE_LOOK: Record<OrderStage, { look: TileLook; icon: LucideIcon }> = {
  new:        { look: 'gold', icon: ClipboardList },
  production: { look: 'navy', icon: Scissors },
  delivering: { look: 'sky', icon: Truck },
  billing:    { look: 'violet', icon: FileText },
  done:       { look: 'sage', icon: Check },
  cancelled:  { look: 'sand', icon: Ban },
}

/** An invoice's: green once paid, red while it's late. */
export const invoiceLook = (inv: Invoice): { look: TileLook; icon: LucideIcon } =>
  inv.status === 'paid' ? { look: 'sage', icon: Check } : inv.status === 'cancelled' ? { look: 'sand', icon: Ban } : isPastDue(inv) ? { look: 'red', icon: CalendarClock } : { look: 'violet', icon: FileText }

/** And for what's on the calendar: a deadline, a delivery, an invoice due. */
export const KIND_LOOK: Record<CalendarKind, { look: TileLook; icon: LucideIcon }> = {
  deadline: { look: 'gold', icon: Flag },
  delivery: { look: 'sky', icon: Truck },
  due:      { look: 'violet', icon: FileText },
}

/** An entry's: green once it's done, red while it's late. */
export const entryLook = ({ kind, tone }: CalendarEntry): { look: TileLook; icon: LucideIcon } =>
  tone === 'done' ? { look: 'sage', icon: Check } : tone === 'late' ? { look: 'red', icon: KIND_LOOK[kind].icon } : KIND_LOOK[kind]

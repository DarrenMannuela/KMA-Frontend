import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DeliveredDialog } from '@/components/orders/DeliveredDialog'
import type { Order } from '@/types'
import { useDateMoves } from './useDateMoves'

/** Marking an order delivered on a day, moving that day, or taking the mark
 *  off again. `ask` opens the dialog, which the page draws with `dialog`; the
 *  saving lives here rather than in the dialog, so the toast's Undo still
 *  works once it has closed. */
export function useMarkDelivered() {
  const { t } = useTranslation()
  const [order, setOrder] = useState<Order | null>(null)
  const { apply, saving } = useDateMoves()
  const dialog = order && (
    <DeliveredDialog order={order} saving={saving} onClose={() => setOrder(null)}
      onSave={(day, papers) => {
        const to = day && new Date(day).toISOString()
        setOrder(null)
        void apply([
          { of: 'order', id: order.id, from: order.delivered_at ?? null, to },
          ...papers.map(d => ({ of: 'delivery' as const, id: d.id, from: d.date, to })),
        ], (done, back) => t((back ? order.delivered_at : to) ? (done.length > 1 && !back ? 'delivered.markedMoved' : 'delivered.marked') : 'delivered.unmarked', { id: order.id }))
      }} />
  )
  return { ask: setOrder, dialog }
}

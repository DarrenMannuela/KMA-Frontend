import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { DeadlineDialog } from '@/components/orders/DeadlineDialog'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Order } from '@/types'
import { useDateMoves } from './useDateMoves'

/** An order's delivery deadline: `ask` opens the dialog, which the page draws
 *  with `dialog`; `move` sets it straight away (a drop on the calendar).
 *  Either way the toast has an Undo. */
export function useDeadline() {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const [order, setOrder] = useState<Order | null>(null)
  const { apply, saving } = useDateMoves()
  const move = (o: Order, day: string | null) => {
    const to = day && new Date(day).toISOString()
    void apply([{ of: 'deadline', id: o.id, from: o.deadline ?? null, to }], (_done, back) => {
      const now = back ? o.deadline : to
      return now ? t('calendar.deadlineSet', { id: o.id, date: format(new Date(now), 'd MMM yyyy', { locale }) }) : t('calendar.deadlineOff', { id: o.id })
    })
  }
  const dialog = order && (
    <DeadlineDialog order={order} saving={saving} onClose={() => setOrder(null)}
      onSave={day => { setOrder(null); move(order, day) }} />
  )
  return { ask: setOrder, move, dialog }
}

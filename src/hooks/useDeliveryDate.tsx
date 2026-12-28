import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { DeliveryDateDialog } from '@/components/delivery/DeliveryDateDialog'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Delivery } from '@/types'
import { useDateMoves } from './useDateMoves'

/** Moving a DO's or Surat Jalan's date: `ask` opens the dialog, on a given
 *  day if there is one, which the page draws with `dialog`. */
export function useDeliveryDate() {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const [asked, setAsked] = useState<{ delivery: Delivery; day?: string } | null>(null)
  const { apply, saving } = useDateMoves()
  const dialog = asked && (
    <DeliveryDateDialog delivery={asked.delivery} to={asked.day} saving={saving} onClose={() => setAsked(null)}
      onSave={moves => {
        setAsked(null)
        void apply(moves, (done, back) => {
          const day = back ? done[0].from : done[0].to
          return t(done.length > 1 ? 'deliveryDate.movedMore' : 'deliveryDate.moved', {
            id: done[0].id, count: done.length - 1, date: format(new Date(day!), 'd MMM yyyy', { locale }),
          })
        })
      }} />
  )
  return { ask: (delivery: Delivery, day?: string) => setAsked({ delivery, day }), dialog }
}

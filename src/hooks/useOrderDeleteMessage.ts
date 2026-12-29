import { useTranslation } from 'react-i18next'
import { invoiceHooks } from './invoice'
import { deliveryHooks } from './delivery'

const LISTED = 5

/** The question before an order is deleted, naming what goes with it: its
 *  invoices and its DOs and Surat Jalan went too, without a word. */
export function useOrderDeleteMessage() {
  const { t } = useTranslation()
  const { data: invoices = [] } = invoiceHooks.useList()
  const { data: deliveries = [] } = deliveryHooks.useList()
  return (id: string): string => {
    const docs = [
      ...invoices.filter(i => i.order_id === id).map(i => `Invoice ${i.id}`),
      ...deliveries.filter(d => d.order_id === id).map(d => `${d.type} ${d.id}`),
    ]
    const ask = t('orders.deleteConfirm', { id })
    if (!docs.length) return ask
    const named = docs.slice(0, LISTED).join(', ')
    return `${ask} ${t('orderDelete.also', { docs: docs.length > LISTED ? t('shipped.andMore', { ids: named, count: docs.length - LISTED }) : named })}`
  }
}

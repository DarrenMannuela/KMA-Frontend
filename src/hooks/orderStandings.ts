import { useMemo } from 'react'
import { orderHooks, itemHooks } from './order'
import { invoiceHooks } from './invoice'
import { deliveryHooks, deliveryItemHooks } from './delivery'
import { productionHooks, operationHooks } from './finance'
import { orderStandings, type OrderStanding } from '@/utils/orderJourney'

const NONE = new Map<string, OrderStanding>()

/** Where each order stands (stage, step in hand, days to its deadline), from
 *  the same rules as the order page's journey. Empty until all it's read from
 *  has loaded, so an order never shows as "new" for a moment first. */
export function useOrderStandings(): { standings: Map<string, OrderStanding>; ready: boolean } {
  const orders = orderHooks.useList().data
  const items = itemHooks.useList().data
  const invoices = invoiceHooks.useList().data
  const deliveries = deliveryHooks.useList().data
  const deliveryItems = deliveryItemHooks.useList().data
  const production = productionHooks.useList()
  const operations = operationHooks.useList()
  const costsReady = !production.isLoading && !operations.isLoading
  const productionRows = production.data
  const operationRows = operations.data
  return useMemo(() => {
    if (!orders || !items || !invoices || !deliveries || !deliveryItems || !costsReady) return { standings: NONE, ready: false }
    return {
      standings: orderStandings({
        orders, items, invoices, deliveries, deliveryItems,
        kasBonOrders: [...productionRows.map(r => r.order_id), ...operationRows.map(r => r.order_id)],
      }),
      ready: true,
    }
  }, [orders, items, invoices, deliveries, deliveryItems, productionRows, operationRows, costsReady])
}

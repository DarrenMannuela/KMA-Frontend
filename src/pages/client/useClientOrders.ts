import { useMemo } from 'react'
import { orderHooks, itemHooks, invoiceHooks } from '@/hooks'
import { invoiceAmount } from '@/utils/invoiceAmount'
import { isPastDue } from '@/utils/orderStatus'

/** A client's orders (those linked to it), newest first, with what each is
 *  worth and where its payment stands; and what the client still owes. */
export function useClientOrders(clientId: number) {
  const orders = orderHooks.useList()
  const { data: items = [] } = itemHooks.useList()
  const { data: invoices = [] } = invoiceHooks.useList()
  return useMemo(() => {
    const own = (orders.data ?? [])
      .filter(o => o.client_id === clientId)
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.id.localeCompare(a.id))
    const ids = new Set(own.map(o => o.id))
    const value = new Map<string, number>()
    for (const it of items) if (ids.has(it.order_id)) value.set(it.order_id, (value.get(it.order_id) ?? 0) + it.sub_total)
    // Unpaid: sent and not yet paid (a cancelled order's invoices are struck off).
    const unpaid = invoices.filter(i => ids.has(i.order_id) && i.status !== 'paid' && i.status !== 'cancelled')
    return {
      orders: own,
      isLoading: orders.isLoading,
      isError: orders.isError,
      refetch: orders.refetch,
      value,
      invoices,
      owed: unpaid.reduce((n, i) => n + invoiceAmount(i, invoices), 0),
      overdue: unpaid.some(i => isPastDue(i)),
    }
  }, [orders.data, orders.isLoading, orders.isError, orders.refetch, items, invoices, clientId])
}

export type ClientOrders = ReturnType<typeof useClientOrders>

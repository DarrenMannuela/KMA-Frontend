import { useMemo } from 'react'
import { orderHooks, itemHooks, invoiceHooks, buktiKasHooks } from '@/hooks'
import { creditsOf, paidByLines, stillOwed } from '@/utils/paidInParts'
import type { Item } from '@/types'
import { isPastDue } from '@/utils/orderStatus'

/** A client's orders (those linked to it), newest first, with what each is
 *  worth and where its payment stands; and what the client still owes. */
export function useClientOrders(clientId: number) {
  const orders = orderHooks.useList()
  const { data: items = [] } = itemHooks.useList()
  const { data: invoices = [] } = invoiceHooks.useList()
  const { data: buktiKas = [] } = buktiKasHooks.useList()
  return useMemo(() => {
    const own = (orders.data ?? [])
      .filter(o => o.client_id === clientId)
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.id.localeCompare(a.id))
    const ids = new Set(own.map(o => o.id))
    const value = new Map<string, number>()
    const itemsOf = new Map<string, Item[]>()
    for (const it of items) {
      if (!ids.has(it.order_id)) continue
      value.set(it.order_id, (value.get(it.order_id) ?? 0) + it.sub_total)
      const inside = itemsOf.get(it.order_id)
      if (inside) inside.push(it)
      else itemsOf.set(it.order_id, [it])
    }
    // Unpaid: sent and not yet paid (a cancelled order's invoices are struck off).
    const byLines = paidByLines(buktiKas)
    const unpaid = invoices.filter(i => ids.has(i.order_id) && i.status !== 'paid' && i.status !== 'cancelled')
    return {
      orders: own,
      isLoading: orders.isLoading,
      isError: orders.isError,
      refetch: orders.refetch,
      value,
      /** What's in each of them. */
      itemsOf,
      invoices,
      // Less instalments paid through Bukti Kas so far.
      owed: unpaid.reduce((n, i) => n + stillOwed(i, invoices, byLines), 0),
      overdue: unpaid.some(i => isPastDue(i)),
      // Paid past an invoice's amount: theirs to put towards another invoice.
      credits: creditsOf(invoices, byLines, ids),
      // Where it can go: their invoices with something still to pay.
      payable: unpaid.map(i => ({ invoice: i, left: stillOwed(i, invoices, byLines) })).filter(p => p.left > 0),
      lines: buktiKas,
    }
  }, [orders.data, orders.isLoading, orders.isError, orders.refetch, items, invoices, buktiKas, clientId])
}

export type ClientOrders = ReturnType<typeof useClientOrders>

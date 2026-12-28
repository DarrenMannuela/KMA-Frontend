import { useMemo } from 'react'
import { orderHooks, invoiceHooks, buktiKasHooks, useOrderStandings } from '@/hooks'
import { paidByLines, stillOwed } from '@/utils/paidInParts'
import { isPastDue } from '@/utils/orderStatus'

export interface ClientSummary {
  /** Orders linked to the client, cancelled ones left out. */
  orders: number
  /** Those not finished: something still to make, ship or be paid. */
  running: number
  lastOrder: string | null
  /** Billed and not paid, less instalments through Bukti Kas. */
  owed: number
  overdue: boolean
}

/** Every client's orders and debts in one line each, for the client list. */
export function useClientSummaries(): Map<number, ClientSummary> {
  const { data: orders } = orderHooks.useList()
  const { data: invoices } = invoiceHooks.useList()
  const { data: buktiKas } = buktiKasHooks.useList()
  const { standings, ready } = useOrderStandings()
  return useMemo(() => {
    const out = new Map<number, ClientSummary>()
    if (!orders || !invoices || !buktiKas || !ready) return out
    const clientOf = new Map<string, number>()
    for (const o of orders) {
      if (o.client_id == null) continue
      clientOf.set(o.id, o.client_id)
      const s = out.get(o.client_id) ?? { orders: 0, running: 0, lastOrder: null, owed: 0, overdue: false }
      out.set(o.client_id, s)
      if (o.cancelled_at) continue
      s.orders += 1
      if (standings.get(o.id)?.stage !== 'done') s.running += 1
      if (o.date && (!s.lastOrder || o.date > s.lastOrder)) s.lastOrder = o.date
    }
    const byLines = paidByLines(buktiKas)
    for (const inv of invoices) {
      if (inv.status !== 'unpaid') continue
      const s = out.get(clientOf.get(inv.order_id) ?? -1)
      if (!s) continue
      s.owed += stillOwed(inv, invoices, byLines)
      if (isPastDue(inv)) s.overdue = true
    }
    return out
  }, [orders, invoices, buktiKas, standings, ready])
}

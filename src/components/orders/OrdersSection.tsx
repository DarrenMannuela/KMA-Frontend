import { Building2, FileSignature, FileText, ListOrdered, ShoppingBag } from 'lucide-react'
import { SectionTabs, type SectionTab } from '@/components/layout/SectionTabs'

// All Orders first: it's where the sidebar's Orders link lands, the way
// Finance's Overview is.
const TABS: SectionTab[] = [
  { to: '/orders', labelKey: 'sidebar.allOrders', shortKey: 'sectionShort.orders', icon: ShoppingBag },
  { to: '/quotations', labelKey: 'sidebar.quotations', icon: FileSignature },
  { to: '/items', labelKey: 'sidebar.orderItems', shortKey: 'sectionShort.items', icon: ListOrdered },
  { to: '/invoice', labelKey: 'sidebar.invoice', icon: FileText },
  { to: '/clients', labelKey: 'sidebar.clients', icon: Building2 },
]

/** The order pages (orders, price offers, their items, invoices, clients) under one tab
 *  bar, the same as Finance's. */
export function OrdersSection() {
  return <SectionTabs tabs={TABS} labelKey="sidebar.ordersGroup" />
}

import { financeBackdrop } from '@/components/finance/pockets'
import { ORDER_PAGES } from '@/components/orders/orderPages'

/** The colour behind a phone's page (globals.css): a light of its own over
 *  each area's first page, a page's colour behind its top bar, and a pale
 *  plain one under a record, which picks its own (usePocket). Nothing on a
 *  computer. */
export function phoneBackdrop(pathname: string, search: string): string {
  if (pathname === '/') return 'home-glow'
  if (pathname === '/orders') return 'orders-glow'
  if (pathname === '/delivery') return 'delivery-glow'
  const page = ORDER_PAGES.find(p => p.to === pathname)
  if (page) return `pocket pocket-${page.look}`
  if (/^\/(orders|delivery|clients)\/./.test(pathname)) return 'pocket pocket-plain'
  return financeBackdrop(pathname, search)
}

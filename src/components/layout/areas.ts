import { BarChart3, LayoutDashboard, ShieldCheck, ShoppingBag, Truck, type LucideIcon } from 'lucide-react'

export interface Area {
  labelKey: string
  path: string
  icon: LucideIcon
  /** Other addresses that are part of it, so its link stays lit on every one
   *  of its tabs (Finance's Production, Bukti Kas, Suppliers…). */
  also?: string[]
}

/** The app's areas, in order: the sidebar's links on a computer, the bottom
 *  bar's on a phone. Orders and Finance each have several pages, reached
 *  from the tabs at the top of them. */
export const AREAS: Area[] = [
  { labelKey: 'sidebar.dashboard', path: '/', icon: LayoutDashboard },
  { labelKey: 'sidebar.ordersGroup', path: '/orders', icon: ShoppingBag, also: ['/quotations', '/items', '/invoice', '/clients'] },
  { labelKey: 'sidebar.delivery', path: '/delivery', icon: Truck },
  { labelKey: 'sidebar.financeGroup', path: '/finance', icon: BarChart3, also: ['/production', '/operations', '/bukti-kas', '/suppliers'] },
]
/** Admins only. */
export const USERS_AREA: Area = { labelKey: 'sidebar.users', path: '/admin/users', icon: ShieldCheck }

const under = (pathname: string, path: string) => pathname === path || (path !== '/' && pathname.startsWith(`${path}/`))
export const inArea = (pathname: string, a: Area) => [a.path, ...(a.also ?? [])].some(p => under(pathname, p))

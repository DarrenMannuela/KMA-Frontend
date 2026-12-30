import { Banknote, Factory, HandCoins, PiggyBank, Store, Wrench, type LucideIcon } from 'lucide-react'
import type { TileLook } from '@/components/ui/tileLook'

/** What the Finance overview opens on a phone, over the figures it already
 *  has: `/finance?view=…`, so the phone's own Back leaves it. */
export const FINANCE_VIEWS = ['owed', 'months', 'steps', 'where', 'cash', 'clients', 'orders'] as const
export type FinanceView = (typeof FINANCE_VIEWS)[number]
export const financeView = (search: string): FinanceView | null => {
  const v = new URLSearchParams(search).get('view')
  return FINANCE_VIEWS.find(x => x === v) ?? null
}

export interface Pocket { to: string; labelKey: string; icon: LucideIcon; look: TileLook }

/** Finance on a phone, as pockets: each its own colour, on its tile and at the
 *  top of the page it opens. Money coming in, money going out, the plan. */
export const POCKETS = {
  owed:       { to: '/finance?view=owed', labelKey: 'financeOverview.owedToYou', icon: HandCoins, look: 'rose' },
  buktiKas:   { to: '/bukti-kas', labelKey: 'topbar.titles.buktiKas', icon: Banknote, look: 'sage' },
  production: { to: '/production', labelKey: 'common.production', icon: Factory, look: 'gold' },
  operations: { to: '/operations', labelKey: 'common.operations', icon: Wrench, look: 'sky' },
  budgets:    { to: '/finance/budgets', labelKey: 'sectionShort.budgets', icon: PiggyBank, look: 'violet' },
  suppliers:  { to: '/suppliers', labelKey: 'topbar.titles.suppliers', icon: Store, look: 'sand' },
} satisfies Record<string, Pocket>

/** The colour behind a phone's page (globals.css): a warm light over the
 *  Finance overview, and a pocket's own colour behind its top bar. Nothing on
 *  a computer. */
export function financeBackdrop(pathname: string, search: string): string {
  const view = pathname === '/finance' ? financeView(search) : null
  if (pathname === '/finance') return !view ? 'finance-glow' : `pocket pocket-${view === 'owed' ? 'rose' : 'navy'}`
  const p = Object.values(POCKETS).find(x => x.to === pathname)
  return p ? `pocket pocket-${p.look}` : ''
}

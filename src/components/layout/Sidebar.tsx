import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronsLeft, ChevronsRight } from 'lucide-react'
import { useAuth } from '@/contexts/auth'
import { AREAS, USERS_AREA, inArea, type Area } from './areas'

function AreaLink({ area, collapsed }: { area: Area; collapsed: boolean }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const on = inArea(pathname, area)
  const label = t(area.labelKey)
  return (
    <Link to={area.path} aria-current={on ? 'page' : undefined} title={collapsed ? label : undefined}
      className={`group flex items-center gap-3 rounded-2xl py-2.5 text-sm transition-colors duration-150 ${collapsed ? 'justify-center' : 'px-3.5'} ${on ? 'bg-gold-500 font-semibold text-navy-950' : 'font-medium text-navy-200 hover:bg-white/10 hover:text-white'}`}>
      <area.icon className={`h-[1.125rem] w-[1.125rem] shrink-0 ${on ? '' : 'text-navy-300 group-hover:text-white'}`} aria-hidden />
      <span className={collapsed ? 'sr-only' : 'flex-1'}>{label}</span>
    </Link>
  )
}

/** The sidebar on a computer or tablet (`dock:`, see the tailwind config),
 *  full or as a rail of icons. A phone has the bottom bar instead. AppShell
 *  owns which, so the page beside it keeps the same margin. */
export function Sidebar({ collapsed, onToggleCollapsed }: { collapsed: boolean; onToggleCollapsed: () => void }) {
  const { user } = useAuth()
  const { t } = useTranslation()
  const toggle = collapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')
  return (
    <aside id="app-sidebar"
      className={`fixed left-0 top-0 z-40 hidden h-screen flex-col bg-navy-950 sidebar-pattern shadow-sidebar transition-[width] duration-200 dock:flex ${collapsed ? 'w-[72px]' : 'w-[240px]'}`}>
      <div className={`flex items-center gap-3 px-5 pb-4 pt-5 ${collapsed ? 'justify-center' : ''}`}>
        <img src="/logo-192.png" alt="KMA" width={36} height={36} className="h-9 w-9 shrink-0 rounded-xl object-contain" />
        {!collapsed && (
          <div>
            <p className="font-display text-sm font-bold leading-tight text-white">KMA</p>
            <p className="font-mono text-[11px] leading-tight text-navy-400">Kreasi Makmur Abadi</p>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label={t('qShell.sidebar.label')}>
        <AreaLink area={AREAS[0]} collapsed={collapsed} />
        {AREAS.slice(1).map(a => <AreaLink key={a.path} area={a} collapsed={collapsed} />)}
        {user?.role === 'admin' && (
          <div className="pt-5"><AreaLink area={USERS_AREA} collapsed={collapsed} /></div>
        )}
      </nav>

      <div className="px-3 py-3">
        <button type="button" onClick={onToggleCollapsed} aria-controls="app-sidebar" aria-expanded={!collapsed} aria-label={toggle} title={toggle}
          className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-navy-300 transition-colors hover:bg-white/10 hover:text-white ${collapsed ? 'justify-center' : ''}`}>
          {collapsed ? <ChevronsRight className="h-4 w-4 shrink-0" aria-hidden /> : <ChevronsLeft className="h-4 w-4 shrink-0" aria-hidden />}
          {!collapsed && <span aria-hidden>{t('shell.collapse')}</span>}
        </button>
      </div>
    </aside>
  )
}

import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/contexts/auth'
import { AREAS, USERS_AREA, inArea } from './areas'

/** A phone's way around: the areas along the bottom edge, one tap away and in
 *  reach of a thumb, instead of behind a menu button in the far corner. Its
 *  height is --bottom-nav-h (globals.css), which the page and anything fixed
 *  to the bottom leave free. A phone on its side gets a lower bar, with the
 *  name beside the icon. */
export function BottomNav() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { user } = useAuth()
  const areas = user?.role === 'admin' ? [...AREAS, USERS_AREA] : AREAS
  return (
    <nav aria-label={t('qShell.sidebar.label')} data-bottom-nav
      className="print:hidden dock:hidden fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] dark:border-navy-700 dark:bg-navy-900">
      <ul className="flex h-14 short:h-11">
        {areas.map(a => {
          const on = inArea(pathname, a)
          return (
            <li key={a.path} className="min-w-0 flex-1">
              <Link to={a.path} aria-current={on ? 'page' : undefined}
                className={`flex h-full flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-400 short:flex-row short:gap-2 short:text-xs ${on ? 'text-navy-900 dark:text-white' : 'text-slate-500 active:text-navy-900 dark:text-slate-400 dark:active:text-white'}`}>
                <span className={`flex h-7 w-12 items-center justify-center rounded-full short:w-8 ${on ? 'bg-navy-100 dark:bg-white/15' : ''}`}><a.icon className="h-[18px] w-[18px]" aria-hidden /></span>
                <span className="max-w-full truncate leading-tight">{t(a.labelKey)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

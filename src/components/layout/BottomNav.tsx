import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useNotifications } from '@/hooks/useNotifications'
import { AREAS, inArea } from './areas'

/** A phone's way around: the areas along the bottom edge, one tap away and in
 *  reach of a thumb, instead of behind a menu button in the far corner. Its
 *  height is --bottom-nav-h (globals.css), which the page and anything fixed
 *  to the bottom leave free. Users (admins only, and rarely) is in the
 *  account menu instead: four names have the room that five didn't. A phone on its side gets a lower bar, with the
 *  name beside the icon. */
export function BottomNav() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { unread } = useNotifications()
  return (
    <nav aria-label={t('qShell.sidebar.label')} data-bottom-nav
      className="print:hidden dock:hidden fixed inset-x-0 bottom-0 z-30 bg-white shadow-[0_-6px_24px_-10px_rgba(19,26,50,0.18)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] dark:bg-navy-900 dark:shadow-none">
      <ul className="flex h-14 short:h-11">
        {AREAS.map(a => {
          const on = inArea(pathname, a)
          return (
            <li key={a.path} className="min-w-0 flex-1">
              <Link to={a.path} aria-current={on ? 'page' : undefined}
                className={`flex h-full flex-col items-center justify-center gap-0.5 px-0.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-400 short:flex-row short:gap-2 short:text-xs ${on ? 'font-semibold text-navy-900 dark:text-white' : 'text-slate-500 active:text-navy-900 dark:text-slate-400 dark:active:text-white'}`}>
                {/* The area it's on: a gold pill behind its icon. */}
                <span className={`relative grid h-7 w-14 place-items-center rounded-full transition-colors short:w-10 ${on ? 'bg-gold-400 text-navy-950' : ''}`}>
                  <a.icon className="h-[1.375rem] w-[1.375rem]" strokeWidth={on ? 2.25 : 1.75} aria-hidden />
                  {/* The bell is on the dashboard: this says there's something new. */}
                  {a.path === '/' && !on && unread.length > 0 && <span className="absolute right-2.5 top-0.5 h-2 w-2 rounded-full bg-red-600 ring-2 ring-white dark:ring-navy-900"><span className="sr-only">{t('notifications.unreadCount', { count: unread.length })}</span></span>}
                </span>
                <span className="max-w-full truncate leading-tight">{t(a.labelKey)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

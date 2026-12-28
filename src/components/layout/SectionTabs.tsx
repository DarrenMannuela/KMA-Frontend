import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'

export interface SectionTab { to: string; labelKey: string; icon: LucideIcon; end?: boolean }

function isTabActive(pathname: string, tab: SectionTab) {
  return tab.end ? pathname === tab.to : pathname === tab.to || pathname.startsWith(`${tab.to}/`)
}

/** A section's pages under one tab bar (Orders, Finance), reached from a
 *  single sidebar link. Once docked (`dock:` — see tailwind config), that's
 *  a normal horizontal tab row, stuck to the top. On a phone every page is
 *  on show at once, as a grid of compact tiles (icon beside name, the
 *  current one filled; one 44px tap-height row each, so the page's own
 *  content starts sooner: icon-over-name tiles made Finance's two rows
 *  ~30px taller) that
 *  scrolls away with the page: a single "current page ▾"
 *  picker hid the others behind a tap, and a sideways-scrolling row hid
 *  them past the edge. Detail pages (an order, a client) keep their
 *  section's tab lit. */
export function SectionTabs({ tabs: TABS, labelKey }: { tabs: SectionTab[]; labelKey: string; sheetTitleKey?: string }) {
  const { t } = useTranslation()
  const location = useLocation()
  // Up to four in one row; more go three to a row (six = two rows) on a
  // phone held upright. From 640px wide (a phone on its side, which is also
  // short) they all fit in one row: two rows there took the first screen.
  const cols = TABS.length <= 4 ? TABS.length : 3
  // Five leave the second row two tabs for three places: they share it, so
  // there's no hole at the end. Tracks are counted so both rows divide.
  const last = TABS.length % cols || cols
  const span = (i: number) => (i >= TABS.length - last ? cols : last)
  // Three to a row leaves room for the icon beside the name, which keeps
  // two rows short. Four to a row (Orders, a single row anyway) is too
  // narrow for that on a phone ("Semua Pesanan" broke mid-word), so those
  // keep the icon over the name until there's room.
  const beside = cols === 3
  return (
    <div>
      <nav className="dock:sticky dock:top-0 dock:z-30 dock:bg-slate-50/95 dock:backdrop-blur dock:border-b dock:border-slate-200 dark:dock:bg-navy-950/95 dark:dock:border-navy-700" aria-label={t(labelKey)}>
        <div className="dock:hidden px-4 pt-4">
          <div className="grid gap-1 rounded-2xl border border-slate-200 bg-white p-1 grid-cols-[repeat(var(--tab-tracks),minmax(0,1fr))] sm:grid-cols-[repeat(var(--tab-count),minmax(0,1fr))] dark:border-navy-800 dark:bg-navy-900" style={{ '--tab-tracks': cols * last, '--tab-count': TABS.length } as React.CSSProperties}>
            {TABS.map((tab, i) => {
              const Icon = tab.icon
              const active = isTabActive(location.pathname, tab)
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.end}
                  aria-current={active ? 'page' : undefined}
                  style={{ '--tab-span': span(i) } as React.CSSProperties}
                  className={`[grid-column:span_var(--tab-span)] sm:[grid-column:auto] flex items-center justify-center px-1.5 py-1 rounded-xl text-xs font-medium leading-tight transition-colors ${
                    beside ? 'gap-1.5 min-h-[2.75rem] text-left' : 'flex-col sm:flex-row gap-0.5 sm:gap-1.5 min-h-[3.25rem] sm:min-h-[2.75rem] text-center'
                  } ${
                    active
                      ? 'bg-navy-100 text-navy-900 dark:bg-white/10 dark:text-slate-50'
                      : 'text-slate-600 active:bg-slate-100 dark:text-slate-300 dark:active:bg-white/5'
                  }`}
                >
                  <Icon className={`${beside ? 'w-4 h-4' : 'w-[18px] h-[18px] sm:w-4 sm:h-4'} shrink-0 ${active ? 'text-navy-700 dark:text-slate-100' : 'text-navy-500 dark:text-navy-300'}`} aria-hidden />
                  <span className="min-w-0 break-words">{t(tab.labelKey)}</span>
                </NavLink>
              )
            })}
          </div>
        </div>

        {/* data-kbd: [ and ] step through these tabs (KeyboardShortcuts). */}
        <div data-kbd="tabs" className="hidden dock:flex gap-1 overflow-x-auto -mb-px px-6">
          {TABS.map(({ to, labelKey, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-3 text-sm font-medium border-b-2 transition-colors ${
                  // A light underline in dark mode: navy-900 on the navy-950 bar was invisible.
                  isActive ? 'border-navy-900 text-navy-900 dark:border-slate-200 dark:text-slate-50' : 'border-transparent text-slate-500 hover:text-navy-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:border-navy-600'
                }`
              }
            >
              {/* Words only below 1280px, so all six of Finance's tabs fit a
                  1024px screen and a tablet held upright. */}
              <Icon className="w-4 h-4 hidden xl:block" aria-hidden />
              {t(labelKey)}
            </NavLink>
          ))}
        </div>
      </nav>

      <Outlet />
    </div>
  )
}

import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'
import { ScrollX } from '@/components/ui/ScrollX'

export interface SectionTab {
  to: string
  labelKey: string
  /** One word for a phone's tab, where the section is already named above it
   *  ("Barang" under Pesanan). */
  shortKey?: string
  icon: LucideIcon
  end?: boolean
}

/** A section's pages under one tab bar (Orders, Finance), reached from a
 *  single sidebar link. Once docked (`dock:` — see tailwind config), that's
 *  a normal horizontal tab row, stuck to the top. On a phone it's one line of
 *  words joined to the top bar, which scrolls away with the page: as boxed
 *  tiles with icons it looked like a second bottom bar. A name past the edge fades there, and the page you're on is
 *  brought into view. Detail pages (an order, a client) keep their section's
 *  tab lit on a computer; a phone leaves the tabs out there, since the page
 *  has its own Back and the bottom bar goes to the section. */
export function SectionTabs({ tabs: TABS, labelKey, onPhone = true }: {
  tabs: SectionTab[]
  labelKey: string
  /** False where a phone's first page leads to the others itself (Finance's
   *  pockets): it then has no strip. */
  onPhone?: boolean
}) {
  const { t } = useTranslation()
  const location = useLocation()
  const onList = onPhone && TABS.some(tab => tab.to === location.pathname)
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = strip.current
    const on = box?.querySelector<HTMLElement>('[aria-current="page"]')
    if (box && on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2
  }, [location.pathname])
  return (
    <div>
      <nav className={`${onPhone ? '' : 'hidden dock:block '}dock:sticky dock:top-0 dock:z-30 dock:bg-slate-50/95 dock:backdrop-blur dock:border-b dock:border-slate-200 dark:dock:bg-navy-950/95 dark:dock:border-navy-700`} aria-label={t(labelKey)}>
        {onList && (
          <div data-phone-tabs className="dock:hidden">
            <ScrollX ref={strip} className="relative [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="flex w-max min-w-full px-2">
                {TABS.map(tab => (
                  <NavLink key={tab.to} to={tab.to} end={tab.end} aria-label={tab.shortKey ? t(tab.labelKey) : undefined}
                    className={({ isActive }) => `relative flex min-h-[2.75rem] items-center whitespace-nowrap px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-400 after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full ${
                      isActive ? 'font-semibold text-navy-900 after:bg-navy-900 dark:text-slate-50 dark:after:bg-slate-200' : 'text-slate-500 active:text-navy-900 dark:text-slate-400 dark:active:text-white'}`}>
                    {t(tab.shortKey ?? tab.labelKey)}
                  </NavLink>
                ))}
              </div>
            </ScrollX>
          </div>
        )}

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

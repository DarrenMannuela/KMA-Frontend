import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'

export interface SectionTab {
  to: string
  labelKey: string
  icon: LucideIcon
  end?: boolean
}

/** A section's pages under one tab bar (Orders, Finance), reached from a
 *  single sidebar link: a horizontal row stuck to the top once docked (`dock:`,
 *  see tailwind config). A phone has no bar: the section's first page leads to
 *  the others itself, as pictures (Orders) or pockets (Finance), and each has
 *  its way back. Detail pages (an order, a client) keep their section's tab
 *  lit. */
export function SectionTabs({ tabs: TABS, labelKey }: { tabs: SectionTab[]; labelKey: string }) {
  const { t } = useTranslation()
  return (
    <div>
      <nav className="hidden dock:block dock:sticky dock:top-0 dock:z-30 dock:bg-white dock:shadow-[0_8px_16px_-14px_rgba(19,26,50,0.35)] dark:dock:bg-navy-900 dark:dock:shadow-none" aria-label={t(labelKey)}>
        {/* data-kbd: [ and ] step through these tabs (KeyboardShortcuts). */}
        <div data-kbd="tabs" className="hidden dock:flex gap-1 overflow-x-auto px-6">
          {TABS.map(({ to, labelKey, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative inline-flex items-center gap-1.5 whitespace-nowrap px-3 pb-3.5 pt-2.5 text-sm font-semibold transition-colors ${
                  // The one it's on stands on a gold line, like the app's gold links.
                  isActive ? "text-navy-900 after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-gold-500 after:content-[''] dark:text-white" : 'text-slate-500 hover:text-navy-900 dark:text-slate-400 dark:hover:text-slate-100'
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

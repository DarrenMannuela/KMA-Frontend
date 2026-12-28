import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Zap, AlertCircle, ChevronDown, LogOut, User as UserIcon, KeyRound, ShieldCheck, Languages, Sun, Moon, Search, Keyboard } from 'lucide-react'
import { format } from 'date-fns'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { Trans, useTranslation } from 'react-i18next'
import { useDateLocale } from '@/i18n/dateLocale'
import { useAuth } from '@/contexts/auth'
import { useTheme } from '@/contexts/theme'
import { Kbd } from '@/components/shortcuts/Kbd'
import { NotificationBell } from './NotificationBell'
import { USERS_AREA } from './areas'
import { MOD, openJumpTo, openShortcutsHelp } from '@/utils/shortcuts'

/** Who's here, by the time of day; over the phone's dashboard. */
function Greeting() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const h = new Date().getHours()
  const name = user?.name?.trim()
  return (
    <div className="min-w-0 dock:hidden">
      <p className={name ? 'truncate text-sm leading-5 text-slate-700 dark:text-slate-300' : 'truncate text-xl font-bold leading-7 text-navy-900 dark:text-white'}>
        {t(`phoneHome.${h < 4 || h >= 18 ? 'evening' : h < 11 ? 'morning' : h < 15 ? 'noon' : 'afternoon'}`)}
      </p>
      {name && <p className="truncate text-xl font-bold leading-6 tracking-[-0.01em] text-navy-900 dark:text-white">{name}</p>}
    </div>
  )
}

// The stub/live route banners are for development builds only.
const SHOW_DEV_STATUS = import.meta.env.DEV

const TITLE_KEYS: Record<string, string> = {
  '/':                'topbar.titles.dashboard',
  '/clients':         'topbar.titles.clients',
  '/orders':          'topbar.titles.orders',
  '/quotations':      'topbar.titles.quotations',
  '/items':           'topbar.titles.items',
  '/invoice':     'topbar.titles.invoice',
  '/delivery':        'topbar.titles.delivery',
  '/production':      'topbar.titles.production',
  '/suppliers':       'topbar.titles.suppliers',
  '/operations':      'topbar.titles.operations',
  '/finance':         'topbar.titles.finance',
  '/bukti-kas':       'topbar.titles.buktiKas',
  '/admin/users':     'topbar.titles.users',
}

// Longest matching prefix, so detail routes (/orders/:id) get their section's title key.
function titleKeyFor(pathname: string): string | null {
  let best: string | null = null
  for (const path of Object.keys(TITLE_KEYS)) {
    if ((pathname === path || pathname.startsWith(`${path}/`)) && (best === null || path.length > best.length)) {
      best = path
    }
  }
  return best ? TITLE_KEYS[best] : null
}

// Beside the bell from sm up; on a phone it's in the account menu instead,
// so the page title has the room (it was cut to "Barang Pes…").
function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const { t } = useTranslation()
  const label = theme === 'dark' ? t('topbar.switchToLight') : t('topbar.switchToDark')
  return (
    <button
      className="btn-ghost !px-2 hidden sm:inline-flex"
      onClick={toggleTheme}
      title={label}
      aria-label={label}
    >
      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  )
}

// The tab title index.html starts with, put back when the app shell goes.
const APP_TITLE = document.title

// Routes that are fully wired to real DB handlers in main.go
const LIVE_ROUTES = new Set(['/suppliers', '/orders', '/items', '/invoice',
  '/delivery', '/delivery-orders', '/surat-jalan',
  '/production', '/operations', '/clients', '/finance',])

// Routes still returning stub JSON
const STUB_ROUTES = new Set()

const MENU_ITEM = 'w-full flex items-center gap-2 px-3.5 py-2 min-h-[2.75rem] sm:min-h-0 text-sm text-left text-navy-700 hover:bg-slate-50 focus-visible:bg-slate-50 outline-none transition-colors dark:text-slate-200 dark:hover:bg-white/5 dark:focus-visible:bg-white/5'

function AccountMenu() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { i18n, t } = useTranslation()
  const { theme, toggleTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const nextLang = i18n.resolvedLanguage?.startsWith('id') ? 'en' : 'id'
  const nextLangLabel = nextLang === 'id' ? t('common.languageIndonesian') : t('common.languageEnglish')

  // Close on outside click — a dropdown that only closes when you pick
  // an item (or never) is worse than no dropdown.
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // A menu's keyboard: focus goes to the first item on opening, ↑ ↓ Home End
  // move through them, Esc (or Tab away) closes and Esc returns to the button.
  // (Visible ones only: the phone-only theme item is display:none from sm up.)
  const items = () => [...(listRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].filter(el => el.getClientRects().length > 0)
  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
  }, [open])
  const onMenuKey = (e: React.KeyboardEvent) => {
    const list = items()
    const i = list.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus() }
    else if (e.key === 'Home') { e.preventDefault(); list[0]?.focus() }
    else if (e.key === 'End') { e.preventDefault(); list[list.length - 1]?.focus() }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); buttonRef.current?.focus() }
    else if (e.key === 'Tab') setOpen(false)
  }
  const choose = (run: () => void) => () => { setOpen(false); run() }

  // The name's first letter, as people see each other in History and on a
  // record (the email's when there's no name).
  const initial = (user?.name?.trim() || user?.email)?.[0]?.toUpperCase() ?? 'A'

  async function handleLogout() {
    setOpen(false)
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        ref={buttonRef}
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? 'account-menu' : undefined}
        title={user?.email ?? t('qShell.topbar.accountMenu')}
        className="flex items-center gap-1 px-1 dock:pr-1.5 py-1 min-h-[2.75rem] sm:min-h-0 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 transition-colors group"
      >
        {/* Named by text inside it rather than an aria-label that the
            visible initial isn't part of (axe: label-content-name-mismatch). */}
        <span className="sr-only">{t('qShell.topbar.accountMenu')}</span>
        <div aria-hidden className="w-8 h-8 rounded-full bg-navy-900 flex items-center justify-center shrink-0 dark:bg-navy-600">
          <span className="text-white text-xs font-semibold">{initial}</span>
        </div>
        <ChevronDown className={`hidden dock:block w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {open && (
        <div
          id="account-menu"
          ref={listRef}
          role="menu"
          aria-label={t('qShell.topbar.accountMenu')}
          onKeyDown={onMenuKey}
          className="absolute right-0 top-[calc(100%+8px)] w-64 max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-slate-200 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)] py-1.5 z-40 dark:bg-navy-900 dark:border-navy-700"
        >
          {/* Who's signed in: the name, then the email under it. */}
          {user?.email && (
            <div className="px-3.5 pt-1.5 pb-2.5 border-b border-slate-100 mb-1 min-w-0 dark:border-navy-800" role="presentation">
              {user.name?.trim() && <p className="text-sm font-semibold text-navy-900 truncate dark:text-slate-50">{user.name}</p>}
              <p className={`flex items-center gap-1.5 min-w-0 ${user.name?.trim() ? 'text-xs text-slate-500 dark:text-slate-400' : 'text-xs font-medium text-navy-900 dark:text-slate-100'}`}>
                {!user.name?.trim() && <UserIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden />}
                <span className="truncate">{user.email}</span>
              </p>
            </div>
          )}
          <button role="menuitem" tabIndex={-1} onClick={choose(() => i18n.changeLanguage(nextLang))} className={MENU_ITEM}>
            <Languages className="w-4 h-4 shrink-0" aria-hidden />
            <span className="flex-1">{t('common.switchToLanguage', { language: nextLangLabel })}</span>
          </button>
          {/* On a phone the theme toggle lives here (see ThemeToggle). */}
          <button role="menuitem" tabIndex={-1} onClick={choose(toggleTheme)} className={`${MENU_ITEM} sm:hidden`}>
            {theme === 'dark' ? <Sun className="w-4 h-4 shrink-0" aria-hidden /> : <Moon className="w-4 h-4 shrink-0" aria-hidden />}
            <span className="flex-1">{theme === 'dark' ? t('topbar.switchToLight') : t('topbar.switchToDark')}</span>
          </button>
          {/* Where the sidebar is, Users is there (see BottomNav). */}
          {user?.role === 'admin' && (
            <button role="menuitem" tabIndex={-1} onClick={choose(() => navigate(USERS_AREA.path))} className={`${MENU_ITEM} dock:hidden`}>
              <USERS_AREA.icon className="w-4 h-4 shrink-0" aria-hidden />
              <span className="flex-1">{t(USERS_AREA.labelKey)}</span>
            </button>
          )}
          <button role="menuitem" tabIndex={-1} onClick={choose(openShortcutsHelp)} className={`${MENU_ITEM} hidden dock:flex`}>
            <Keyboard className="w-4 h-4 shrink-0" aria-hidden />
            <span className="flex-1">{t('shortcuts.title')}</span>
            <Kbd>?</Kbd>
          </button>
          <div className="border-t border-slate-100 my-1 dark:border-navy-800" role="separator" />
          <button role="menuitem" tabIndex={-1} onClick={choose(() => navigate('/change-password'))} className={MENU_ITEM}>
            <KeyRound className="w-4 h-4 shrink-0" aria-hidden />
            <span className="flex-1">{t('topbar.changePassword')}</span>
          </button>
          <button role="menuitem" tabIndex={-1} onClick={choose(() => navigate('/two-factor'))} className={MENU_ITEM}>
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden />
            <span className="flex-1">{t('topbar.twoFactor')}</span>
            {user?.totp_enabled && <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" title={t('qShell.topbar.twoFactorOn')} aria-label={t('qShell.topbar.twoFactorOn')} />}
          </button>
          <button
            role="menuitem"
            tabIndex={-1}
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3.5 py-2 min-h-[2.75rem] sm:min-h-0 text-sm text-left text-red-600 hover:bg-red-50 focus-visible:bg-red-50 outline-none transition-colors dark:text-red-400 dark:hover:bg-red-500/10 dark:focus-visible:bg-red-500/10"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden />
            <span className="flex-1">{t('topbar.logOut')}</span>
          </button>
        </div>
      )}
    </div>
  )
}

export function Topbar() {
  const { pathname } = useLocation()
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
  const titleKey = titleKeyFor(pathname)
  const title = titleKey ? t(titleKey) : t('common.appName')

  // The browser tab names the page ("001/KMA/26 · Pesanan — KMA"), so open
  // tabs, the history and bookmarks can be told apart (WCAG 2.4.2: every
  // page its own title; it never changed before). The app's own name comes
  // back when the shell goes, so the print pages keep the name a saved PDF
  // has always had.
  useEffect(() => {
    const record = /^\/(?:orders|delivery)\/([^/]+)$/.exec(pathname)?.[1]
    let doc = ''
    if (record) { try { doc = decodeURIComponent(record) } catch { doc = record } }
    // An address no page has: the tab says so, as the page does.
    document.title = titleKey ? `${doc ? `${doc} · ` : ''}${title} — KMA` : `${t('common.pageNotFound')} — KMA`
  }, [pathname, title, titleKey, t])
  useEffect(() => () => { document.title = APP_TITLE }, [])

  // The unauthenticated health endpoint: is the backend up at all.
  const { data: isUp } = useQuery({
    queryKey: ['health'],
    queryFn: () => axios.get('/api/v1/healthz').then(() => true).catch(() => false),
    refetchInterval: 30_000,
    staleTime: 15_000,
  })

  const isStub = SHOW_DEV_STATUS && STUB_ROUTES.has(pathname)
  const isLive = SHOW_DEV_STATUS && LIVE_ROUTES.has(pathname)

  return (
    <header className="shrink-0 bg-white dark:bg-navy-950 dock:border-b dock:border-slate-100 dock:dark:border-navy-800 dock:dark:bg-navy-900">
      <div className="h-14 dock:h-[60px] flex items-center justify-between px-4 dock:px-6 gap-2 dock:gap-3">
        <div className="flex flex-1 items-center gap-1 dock:gap-3 min-w-0">
          {/* A phone's page puts its record's number here (PhoneBar). */}
          <div id="phone-bar-lead" className="flex min-w-0 items-center gap-1 empty:hidden dock:hidden" />
          <div className="phone-title min-w-0">
            {/* The page's one <h1>: every screen's name lives here. */}
            {/* On a phone's dashboard a greeting stands in for it. */}
            <h1 className={`font-display font-semibold tracking-[-0.01em] text-navy-900 text-[1.4375rem] leading-7 dock:text-base dock:tracking-normal truncate dark:text-slate-50 ${pathname === '/' ? 'sr-only dock:not-sr-only' : ''}`}>{title}</h1>
            {pathname === '/' && <Greeting />}
            {/* Not on a phone held upright: there the title needs the room
                (both were being cut off), and the phone shows the date. */}
            <p className="hidden dock:block text-slate-500 text-xs truncate dark:text-slate-400">
              {format(new Date(), 'EEEE, d MMMM yyyy', { locale: dateLocale })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 dock:gap-3 shrink-0">
          {/* Only while something's wrong (offline, or still connecting): a
              working server isn't news. Below sm only the dot shows. */}
          {isUp !== true && <div role="status" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
            isUp === false ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400'    :
            'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              isUp === false ? 'bg-red-500' : 'bg-slate-400'
            }`} />
            <span className="hidden sm:inline">
              {isUp === false ? t('topbar.backendOffline') : t('topbar.connecting')}
            </span>
          </div>}

          {/* A phone's page puts its own buttons here (PhoneBar). */}
          <div id="phone-bar-actions" className="flex items-center gap-1 empty:hidden dock:hidden" />

          {/* What isn't about the page (search everything, notifications, the
              account) is on a phone's dashboard only: on every screen, it
              left the page's own buttons no room up here. */}
          <div className={`items-center gap-1 dock:flex dock:gap-3 ${pathname === '/' ? 'flex' : 'hidden'}`}>
          {/* Jump to (Ctrl+K / ⌘K): a search-like button on wide screens, an
              icon on phones. */}
          <button
            type="button"
            onClick={() => openJumpTo()}
            aria-keyshortcuts="Control+K Meta+K"
            title={t('jumpTo.title')}
            className="btn-ghost !px-2 min-w-[2.75rem] justify-center md:!px-3 md:w-56 md:justify-start md:gap-2 md:border md:border-slate-200 md:bg-slate-50 md:text-slate-500 md:hover:border-slate-300 dark:md:border-navy-700 dark:md:bg-navy-950/40 dark:md:text-slate-400"
          >
            {/* Named by its own words, not an aria-label that differed from
                them (axe: label-content-name-mismatch); on a phone, where
                only the icon shows, by screen-reader-only text. The key hint
                is left out of the name (aria-keyshortcuts says it). */}
            <Search className="w-4 h-4 shrink-0" aria-hidden />
            <span className="sr-only md:not-sr-only md:flex-1 md:text-left md:text-sm md:font-normal">{t('jumpTo.button')}</span>
            <span className="hidden md:flex items-center gap-0.5 keys-hint" aria-hidden><Kbd>{MOD}</Kbd><Kbd>K</Kbd></span>
          </button>

          <NotificationBell />

          <ThemeToggle />

          <AccountMenu />
          </div>
        </div>
      </div>

      {/* Route status banner */}
      {isStub && (
        <div className="flex items-center gap-2 px-6 py-1.5 bg-amber-50 border-b border-amber-100 dark:bg-amber-500/10 dark:border-amber-500/20">
          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 dark:text-amber-400" />
          <p className="text-xs text-amber-700 dark:text-amber-400">
            <Trans
              i18nKey="shell.stubBanner"
              components={{ b: <span className="font-semibold" />, code: <code className="font-mono bg-amber-100 px-1 rounded dark:bg-amber-500/20" /> }}
            />
          </p>
        </div>
      )}
      {isLive && (
        <div className="flex items-center gap-2 px-6 py-1.5 bg-green-50 border-b border-green-100 dark:bg-green-500/10 dark:border-green-500/20">
          <Zap className="w-3.5 h-3.5 text-green-600 shrink-0 dark:text-green-400" />
          <p className="text-xs text-green-700 dark:text-green-400">
            <Trans i18nKey="shell.liveBanner" components={{ b: <span className="font-semibold" /> }} />
          </p>
        </div>
      )}
    </header>
  )
}
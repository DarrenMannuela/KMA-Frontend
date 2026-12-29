import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'
import {
  AlarmClock, Banknote, BarChart3, Building2, CalendarDays, CornerDownLeft, Factory, FileSignature, FileText, Keyboard, Languages, LayoutDashboard,
  ListOrdered, Moon, PiggyBank, Search, ShieldCheck, ShoppingBag, Truck, Users, Wrench, X,
} from 'lucide-react'
import { useDialog } from '@/hooks/useDialog'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useName } from '@/hooks/useName'
import { CREATE_STATE } from '@/hooks/useCreateOnArrival'
import { useAuth } from '@/contexts/auth'
import { useTheme } from '@/contexts/theme'
import { recentRecords, recordAt } from '@/hooks/useRecentRecords'
import { clientHooks, deliveryHooks, invoiceHooks, orderHooks, quotationHooks } from '@/hooks'
import { Kbd } from './Kbd'

interface Entry {
  key: string
  group: string
  label: string
  hint?: string
  icon: LucideIcon
  /** What a search matches against, lower case. */
  text: string
  run: () => void
}

const RECORDS_PER_GROUP = 6
/** Records opened last, shown before anything is typed. */
const RECENT_SHOWN = 5

/** Newest first: the later date, then the higher number ("025/KMA/26"
 *  before "024/KMA/26"). A copy; the cached list keeps its order. */
function newestFirst<T extends { id: string }>(list: T[], date: (r: T) => string | null | undefined): T[] {
  return [...list].sort((a, b) => (date(b) ?? '').localeCompare(date(a) ?? '') || b.id.localeCompare(a.id, undefined, { numeric: true }))
}

/** "Jump to" (Ctrl+K / ⌘K): type part of a page's name, an order or invoice
 *  number, a client or a company, and Enter goes there. Before anything is
 *  typed it lists the records opened last (so Ctrl+K, Enter goes back to the
 *  one before this), then pages and a few actions. */
export function JumpTo({ initial = '', onClose, onShowShortcuts, isAdmin }: { initial?: string; onClose: () => void; onShowShortcuts: () => void; isAdmin: boolean }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const isMobile = useIsMobile()
  const name = useName()
  const { theme, toggleTheme } = useTheme()
  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  useDialog(panelRef, onClose, inputRef)
  const [query, setQuery] = useState(initial)
  const [active, setActive] = useState(0)

  const { data: orders = [] } = orderHooks.useList()
  const { data: invoices = [] } = invoiceHooks.useList()
  const { data: clients = [] } = clientHooks.useList()
  const { data: deliveries = [] } = deliveryHooks.useList()
  const { data: quotations = [] } = quotationHooks.useList()

  const go = (path: string) => () => { onClose(); navigate(path) }
  const finance = t('sidebar.financeGroup')
  const ordersArea = t('sidebar.ordersGroup')

  // The last field is extra words a page is also found by, in both
  // languages and as staff say them ("kas bon" is the Production and
  // Operations sheets; it found nothing).
  const pages: Entry[] = useMemo(() => {
    const list: [string, string, LucideIcon, string | undefined, string][] = [
      [t('sidebar.dashboard'), '/', LayoutDashboard, undefined, 'dasbor dashboard beranda home'],
      [t('reminders.title'), '/#pengingat', AlarmClock, undefined, 'pengingat reminder reminders tindak lanjut follow up catatan'],
      [t('sidebar.allOrders'), '/orders', ShoppingBag, ordersArea, 'pesanan orders po'],
      [t('calendar.view'), '/orders?view=calendar', CalendarDays, ordersArea, 'kalender calendar jadwal schedule tenggat deadline'],
      [t('sidebar.quotations'), '/quotations', FileSignature, ordersArea, 'penawaran harga sph quotation quote offer'],
      [t('sidebar.orderItems'), '/items', ListOrdered, ordersArea, 'barang pesanan order items'],
      [t('sidebar.invoice'), '/invoice', FileText, ordersArea, 'invoice tagihan faktur piutang kwitansi'],
      [t('sidebar.clients'), '/clients', Building2, ordersArea, 'klien clients pelanggan customer katalog catalogue'],
      [t('sidebar.delivery'), '/delivery', Truck, undefined, 'pengiriman delivery do sj surat jalan'],
      [t('financeTabs.overview'), '/finance', BarChart3, finance, 'keuangan finance laporan report'],
      [t('common.production'), '/production', Factory, finance, 'produksi production kas bon kasbon bahan'],
      [t('common.operations'), '/operations', Wrench, finance, 'operasional operations kas bon kasbon biaya'],
      [t('topbar.titles.buktiKas'), '/bukti-kas', Banknote, finance, 'bukti kas cash'],
      [t('financeTabs.budgets'), '/finance/budgets', PiggyBank, finance, 'anggaran budgets biaya rutin recurring'],
      [t('topbar.titles.suppliers'), '/suppliers', Users, finance, 'pemasok suppliers vendor'],
    ]
    if (isAdmin) list.push([t('sidebar.users'), '/admin/users', ShieldCheck, undefined, 'pengguna users akun accounts'])
    return list.map(([label, path, icon, hint, words]) => ({
      key: `page:${path}`, group: t('jumpTo.pages'), label, hint, icon,
      text: `${label} ${hint ?? ''} ${words}`.toLowerCase(), run: go(path),
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, isAdmin])

  const nextLang = i18n.resolvedLanguage?.startsWith('id') ? 'en' : 'id'
  // Straight into a page's add form, as the dashboard's quick links do.
  const create = (path: string) => () => { onClose(); navigate(path, { state: CREATE_STATE }) }
  const newWords = 'baru tambah buat new add create'
  const actions: Entry[] = [
    { key: 'new:order', group: t('jumpTo.actions'), label: t('dashboard.newOrder'), icon: ShoppingBag, text: `${t('dashboard.newOrder')} pesanan order ${newWords}`.toLowerCase(), run: create('/orders') },
    { key: 'new:quotation', group: t('jumpTo.actions'), label: t('quotations.form.titleNew'), icon: FileSignature, text: `${t('quotations.form.titleNew')} penawaran harga sph quotation offer ${newWords}`.toLowerCase(), run: create('/quotations') },
    { key: 'new:delivery', group: t('jumpTo.actions'), label: t('dashboard.newDelivery'), icon: Truck, text: `${t('dashboard.newDelivery')} pengiriman delivery do sj surat jalan ${newWords}`.toLowerCase(), run: create('/delivery') },
    { key: 'new:production', group: t('jumpTo.actions'), label: t('dashboard.addProduction'), icon: Factory, text: `${t('dashboard.addProduction')} produksi production kas bon kasbon ${newWords}`.toLowerCase(), run: create('/production') },
    { key: 'new:client', group: t('jumpTo.actions'), label: t('clientsArea.addClient'), icon: Building2, text: `${t('clientsArea.addClient')} klien client pelanggan ${newWords}`.toLowerCase(), run: create('/clients') },
    // Not on a phone, which has no keys to learn.
    ...(isMobile ? [] : [{ key: 'act:shortcuts', group: t('jumpTo.actions'), label: t('shortcuts.title'), icon: Keyboard, text: `${t('shortcuts.title')} keyboard shortcuts ?`.toLowerCase(), run: () => { onClose(); onShowShortcuts() } }]),
    { key: 'act:theme', group: t('jumpTo.actions'), label: theme === 'dark' ? t('topbar.switchToLight') : t('topbar.switchToDark'), icon: Moon, text: `${t('topbar.switchToLight')} ${t('topbar.switchToDark')} theme dark light`.toLowerCase(), run: () => { toggleTheme(); onClose() } },
    {
      key: 'act:lang', group: t('jumpTo.actions'),
      label: t('common.switchToLanguage', { language: nextLang === 'id' ? t('common.languageIndonesian') : t('common.languageEnglish') }),
      icon: Languages, text: 'language bahasa english indonesia', run: () => { i18n.changeLanguage(nextLang); onClose() },
    },
  ]

  // Clients first (a name typed is most often the client's), then each
  // kind newest first: by date, then by number. The lists come oldest
  // first, so "kopi" listed a client's first orders and hid its latest.
  const records: Entry[] = useMemo(() => [
    ...clients.map(c => ({ key: `client:${c.id}`, group: t('jumpTo.clients'), label: c.client_name, hint: c.address ?? undefined, icon: Building2, text: `${c.client_name} ${c.address ?? ''}`.toLowerCase(), run: go(`/clients/${c.id}`) })),
    ...newestFirst(orders, o => o.date).map(o => ({ key: `order:${o.id}`, group: t('jumpTo.orders'), label: o.id, hint: o.company ?? undefined, icon: ShoppingBag, text: `${o.id} ${o.company ?? ''} ${o.po_number ?? ''}`.toLowerCase(), run: go(`/orders/${encodeURIComponent(o.id)}`) })),
    ...newestFirst(invoices, i => i.tanggal).map(i => ({ key: `invoice:${i.id}`, group: t('jumpTo.invoices'), label: i.id, hint: `${i.kepada_yth}${i.type === 'dp' ? ` · ${(i.down_payment ?? 0) === 0 ? t('invoiceList.fullInvoice') : 'DP'}` : i.type === 'pelunasan' ? ' · Pelunasan' : ''}`, icon: FileText, text: `${i.id} ${i.kepada_yth} ${i.order_id} ${i.type}`.toLowerCase(), run: go(`/invoice/${encodeURIComponent(i.id)}`) })),
    ...newestFirst(deliveries, d => d.date).map(d => ({ key: `delivery:${d.id}`, group: t('jumpTo.deliveries'), label: d.id, hint: d.company ?? undefined, icon: Truck, text: `${d.id} ${d.company ?? ''} ${d.type}`.toLowerCase(), run: go(`/delivery/${encodeURIComponent(d.id)}`) })),
    ...newestFirst(quotations, q => q.date).map(q => ({ key: `quotation:${q.id}`, group: t('sidebar.quotations'), label: q.id, hint: q.company, icon: FileSignature, text: `${q.id} ${q.company} ${q.attention ?? ''} penawaran`.toLowerCase(), run: go(`/quotations/${encodeURIComponent(q.id)}`) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [orders, invoices, clients, deliveries, quotations, t])

  // Every word typed must appear; records come after pages and actions, a
  // few per kind (see `records` for the order).
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (e: Entry) => words.every(w => e.text.includes(w))
  // Opened last, less the one on screen and any since deleted.
  const recent: Entry[] = useMemo(() => {
    const byKey = new Map(records.map(r => [r.key, r]))
    const here = recordAt(pathname)
    return recentRecords(user?.id).filter(k => k !== here).flatMap(k => byKey.get(k) ?? []).slice(0, RECENT_SHOWN)
      .map(r => ({ ...r, key: `recent:${r.key}`, group: t('jumpTo.recent') }))
  }, [records, pathname, user?.id, t])
  const shown: Entry[] = words.length === 0
    ? [...recent, ...pages, ...actions]
    : (() => {
      const out = [...pages, ...actions].filter(matches)
      const perGroup = new Map<string, number>()
      for (const r of records) {
        if (!matches(r)) continue
        const n = perGroup.get(r.group) ?? 0
        if (n >= RECORDS_PER_GROUP) continue
        perGroup.set(r.group, n + 1)
        out.push(r)
      }
      return out
    })()

  useEffect(() => { setActive(0) }, [query])
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (shown.length ? (a + 1) % shown.length : 0)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (shown.length ? (a - 1 + shown.length) % shown.length : 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); shown[active]?.run() }
  }

  let lastGroup = ''
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-navy-950/40 fade-in dock:px-4 dock:pt-[12vh] dock:backdrop-blur-sm"
      onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={t('jumpTo.title')} tabIndex={-1}
        className="flex h-full w-full flex-col bg-white overflow-hidden outline-none dark:bg-navy-950 dock:block dock:h-auto dock:max-w-xl dock:rounded-2xl dock:shadow-[0_24px_60px_-12px_rgba(15,23,42,0.35)] dock:dark:bg-navy-900 dock:dark:ring-1 dock:dark:ring-navy-700">
        <div className="flex items-center gap-3 px-4 bg-[#f4f6fb] dark:bg-white/5">
          <Search size={16} className="text-slate-400 shrink-0" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('jumpTo.placeholder')}
            aria-label={t('jumpTo.title')}
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="jump-to-list"
            aria-activedescendant={shown[active] ? `jump-${active}` : undefined}
            className="flex-1 min-w-0 py-4 bg-transparent text-[15px] text-navy-900 placeholder:text-slate-400 outline-none dark:text-slate-50"
          />
          {/* Also a button: a phone has no Esc key. */}
          <button type="button" onClick={onClose} className="rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-400">
            {/* Named "Tutup Esc" by its own text, so the visible key is part of the name. */}
            <span className="sr-only">{t('common.close')} </span>
            <Kbd className="cursor-pointer keys-hint">Esc</Kbd>
            <X className="touch-only w-5 h-5 m-2.5 text-slate-500 dark:text-slate-400" aria-hidden />
          </button>
        </div>
        <div ref={listRef} id="jump-to-list" role="listbox" className="min-h-0 flex-1 overflow-y-auto py-2 dock:max-h-[min(60vh,420px)]">
          {shown.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('jumpTo.nothing', { query: query.trim() })}</p>
          )}
          {shown.map((e, i) => {
            const heading = e.group !== lastGroup ? e.group : null
            lastGroup = e.group
            const Icon = e.icon
            return (
              <div key={e.key}>
                {heading && <p className="px-4 pt-2 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{heading}</p>}
                <div
                  id={`jump-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={e.run}
                  className={`mx-2 flex items-center gap-3 px-3 py-2.5 sm:py-2 rounded-lg cursor-pointer ${i === active ? 'bg-slate-100 dark:bg-white/[0.07]' : ''}`}
                >
                  <Icon size={15} className={`shrink-0 ${i === active ? 'text-navy-700 dark:text-slate-100' : 'text-slate-400'}`} aria-hidden />
                  {/* The name keeps its width; the hint (an address, a company)
                      gives way first: "KOPI KEN…" was cut to fit an address. */}
                  <span className="text-sm text-navy-900 truncate shrink-0 max-w-[70%] dark:text-slate-100">{name(e.label)}</span>
                  {e.hint && <span className="min-w-0 text-xs text-slate-600 truncate dark:text-slate-400">{name(e.hint)}</span>}
                  {i === active && <CornerDownLeft size={13} className="ml-auto shrink-0 text-slate-400" aria-hidden />}
                </div>
              </div>
            )
          })}
          {words.length === 0 && (
            <p className="px-4 pt-2 pb-1 text-xs text-slate-500 dark:text-slate-400">{t('jumpTo.typeToFind')}</p>
          )}
        </div>
        <div className="hidden sm:flex items-center gap-4 px-4 py-2.5 bg-[#f4f6fb] dark:bg-white/5 text-xs text-slate-500 dark:border-navy-800 dark:text-slate-400">
          <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> {t('jumpTo.move')}</span>
          <span className="flex items-center gap-1"><Kbd>Enter</Kbd> {t('jumpTo.open')}</span>
        </div>
      </div>
    </div>
  )
}

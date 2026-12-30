import { Suspense, lazy, useEffect, useLayoutEffect, useState } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { useIsMobile } from '@/hooks/useIsMobile'
import { BottomNav } from '@/components/layout/BottomNav'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { AuthProvider } from '@/contexts/AuthContext'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AdminRoute } from '@/components/auth/AdminRoute'
import { MustChangePasswordRoute } from '@/components/auth/MustChangePasswordRoute'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import i18n from '@/i18n/config'
import { FinanceSection } from '@/components/finance/FinanceSection'
import { phoneBackdrop } from '@/components/layout/backdrop'
import { OfflineNotice } from '@/components/layout/OfflineNotice'
import { ScrollPlace } from '@/components/layout/ScrollPlace'
import { OrdersSection } from '@/components/orders/OrdersSection'
import { KeyboardShortcuts } from '@/components/shortcuts/KeyboardShortcuts'
import { PresenceLoop } from '@/components/presence/Presence'
import { LiveUpdates } from '@/components/live/LiveUpdates'
import { NotFoundState } from '@/components/ui/Page'
import { useTranslation } from 'react-i18next'

// Each page is its own chunk, loaded the first time its route is visited.
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then(m => ({ default: m.DashboardPage })))
const OrdersPage = lazy(() => import('@/pages/orders/OrdersPage').then(m => ({ default: m.OrdersPage })))
const WorkSheetPage = lazy(() => import('@/pages/orders/WorkSheetPage').then(m => ({ default: m.WorkSheetPage })))
const QuotationsPage = lazy(() => import('@/pages/quotations/QuotationsPage').then(m => ({ default: m.QuotationsPage })))
const QuotationPrintPage = lazy(() => import('@/pages/quotations/QuotationPrintPage').then(m => ({ default: m.QuotationPrintPage })))
const ItemsPage = lazy(() => import('@/pages/orders/ItemsPage').then(m => ({ default: m.ItemsPage })))
const InvoicePrintRoute = lazy(() => import('@/pages/orders/InvoicePrintRoute').then(m => ({ default: m.InvoicePrintRoute })))
const DeliveryPage = lazy(() => import('@/pages/delivery/DeliveryPages').then(m => ({ default: m.DeliveryPage })))
const DeliveryDetailPage = lazy(() => import('@/pages/delivery/DeliveryDetailsPages').then(m => ({ default: m.DeliveryDetailPage })))
const DeliveryPrintPage = lazy(() => import('@/pages/delivery/DeliveryPrintPage').then(m => ({ default: m.DeliveryPrintPage })))
const ProductionPage = lazy(() => import('@/pages/production/ProductionPage').then(m => ({ default: m.ProductionPage })))
const SuppliersPage = lazy(() => import('@/pages/suppliers/SuppliersPage').then(m => ({ default: m.SuppliersPage })))
const OperationsPage = lazy(() => import('@/pages/operations/OperationsPage').then(m => ({ default: m.OperationsPage })))
const OrderDetailPage = lazy(() => import('@/pages/orders/OrderDetailPage').then(m => ({ default: m.OrderDetailPage })))
const InvoiceListPage = lazy(() => import('@/pages/orders/InvoiceListPage').then(m => ({ default: m.InvoiceListPage })))
const KwitansiPrintPage = lazy(() => import('@/pages/orders/KwitansiPrintPage').then(m => ({ default: m.KwitansiPrintPage })))
const ClientsPage = lazy(() => import('@/pages/client/ClientsPage').then(m => ({ default: m.ClientsPage })))
const ClientDetailPage = lazy(() => import('@/pages/client/ClientDetailPage').then(m => ({ default: m.ClientDetailPage })))
const ClientItemDetailPage = lazy(() => import('@/pages/client/ClientItemDetailPage').then(m => ({ default: m.ClientItemDetailPage })))
const BudgetsPage = lazy(() => import('@/pages/finance/BudgetsPage').then(m => ({ default: m.BudgetsPage })))
const FinancePage = lazy(() => import('@/pages/finance/FinancePage').then(m => ({ default: m.FinancePage })))
const FinanceReportPrintPage = lazy(() => import('@/pages/finance/FinanceReportPrintPage').then(m => ({ default: m.FinanceReportPrintPage })))
const KasBonPrintPage = lazy(() => import('@/pages/finance/KasBonPrintPage').then(m => ({ default: m.KasBonPrintPage })))
const BuktiKasPage = lazy(() => import('@/pages/finance/BuktiKasPage').then(m => ({ default: m.BuktiKasPage })))
const LoginPage = lazy(() => import('@/pages/auth/LoginPage').then(m => ({ default: m.LoginPage })))
const SetPasswordPage = lazy(() => import('@/pages/auth/SetPasswordPage').then(m => ({ default: m.SetPasswordPage })))
const ChangePasswordPage = lazy(() => import('@/pages/auth/ChangePasswordPage').then(m => ({ default: m.ChangePasswordPage })))
const TwoFactorPage = lazy(() => import('@/pages/auth/TwoFactorPage').then(m => ({ default: m.TwoFactorPage })))
const UsersPage = lazy(() => import('@/pages/users/UsersPage').then(m => ({ default: m.UsersPage })))

// Full-page variant for the top-level Routes (login, print pages, the
// AppShell route itself) — nothing else is on screen yet at that point,
// same visual language as ProtectedRoute's own loading state. A status with
// "Memuat…" for screen readers, which heard nothing while it spun.
function FullPageSpinner() {
  return (
    <div role="status" className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-navy-950">
      <div aria-hidden className="w-8 h-8 rounded-full border-2 border-navy-200 dark:border-navy-800 border-t-navy-900 dark:border-t-slate-200 animate-spin" />
      <span className="sr-only">{i18n.t('common.loading')}</span>
    </div>
  )
}

// Scoped variant for routes inside AppShell — Sidebar/Topbar stay put
// while just the routed content area shows this, instead of the whole
// screen blanking out on every in-app navigation.
function ContentSpinner() {
  return (
    <div role="status" className="flex items-center justify-center py-24">
      <div aria-hidden className="w-8 h-8 rounded-full border-2 border-navy-200 dark:border-navy-800 border-t-navy-900 dark:border-t-slate-200 animate-spin" />
      <span className="sr-only">{i18n.t('common.loading')}</span>
    </div>
  )
}

// An address no page has (mistyped, or a link from an older version): says
// so, with the way to the dashboard, instead of an empty page.
function PageNotFound() {
  const { t } = useTranslation()
  return (
    <div className="p-4 md:p-6">
      <NotFoundState title={t('common.pageNotFound')} body={t('common.pageNotFoundBody')} back={{ to: '/', label: t('errorScreen.home') }} />
    </div>
  )
}

// The pages people open most, fetched in the background once the app has
// settled (usePrefetchPages), one after another, so opening one later
// doesn't wait on the network: over Tailscale, a page's first visit had a
// noticeable pause while its file arrived. Same files as the lazy() pages
// above (one file per module, however many times it's imported).
const PREFETCH: (() => Promise<unknown>)[] = [
  () => import('@/pages/orders/OrdersPage'),
  () => import('@/pages/orders/OrderDetailPage'),
  () => import('@/pages/orders/InvoiceListPage'),
  () => import('@/pages/orders/InvoicePrintRoute'),
  () => import('@/pages/delivery/DeliveryPages'),
  () => import('@/pages/delivery/DeliveryDetailsPages'),
  () => import('@/pages/finance/FinancePage'),
  () => import('@/pages/production/ProductionPage'),
  () => import('@/pages/client/ClientsPage'),
  () => import('@/pages/client/ClientDetailPage'),
  () => import('@/pages/orders/ItemsPage'),
  () => import('@/pages/quotations/QuotationsPage'),
  () => import('@/pages/DashboardPage'),
]

/** Starts the background fetch a few seconds after sign-in, when the browser
 *  is idle; not on a phone set to save data or on a slow connection. While it
 *  runs, <html data-prefetching> tells main.tsx's update handler that a
 *  failed fetch is only this one (a deploy since the tab opened): it stops
 *  quietly instead of reloading the page under someone's typing. */
function usePrefetchPages() {
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (conn?.saveData || ['slow-2g', '2g', '3g'].includes(conn?.effectiveType ?? '')) return
    let stopped = false
    const run = async () => {
      document.documentElement.dataset.prefetching = ''
      try {
        for (const load of PREFETCH) {
          if (stopped) break
          await load()
        }
      } catch { /* a missing file (new build): the page's own visit handles it */ }
      delete document.documentElement.dataset.prefetching
    }
    const timer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(() => { void run() }, { timeout: 5000 })
      else void run()
    }, 3000)
    return () => { stopped = true; window.clearTimeout(timer) }
  }, [])
}

// Below this width the docked sidebar starts as an icon rail.
const NARROW_SIDEBAR = '(max-width: 1359px)'

// Print pages and login render outside the sidebar/topbar shell.
function AppShell() {
  const location = useLocation()
  const { t } = useTranslation()
  // Icon rail or full sidebar: the person's own choice once they've made
  // one (Ciutkan / expand), otherwise by the window's width. Below 1360px
  // the full 240px sidebar left a laptop's or tablet's tables scrolling
  // sideways and a tablet's Finance tabs cut off.
  const [sidebarChoice, setSidebarChoice] = useState<boolean | null>(() => {
    try {
      const v = localStorage.getItem('kma.sidebar.rail')
      if (v === '1' || v === '0') return v === '1'
      // The old key was written on every visit, so only its '1' (collapsed
      // on purpose) was ever a choice.
      return localStorage.getItem('kma.sidebar.collapsed') === '1' ? true : null
    } catch { return null }
  })
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW_SIDEBAR).matches)
  useEffect(() => {
    const mq = window.matchMedia(NARROW_SIDEBAR)
    const onChange = () => setNarrow(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  const sidebarCollapsed = sidebarChoice ?? narrow
  const toggleSidebar = () => {
    const next = !sidebarCollapsed
    setSidebarChoice(next)
    try { localStorage.setItem('kma.sidebar.rail', next ? '1' : '0') } catch { /* private mode */ }
  }
  // A CSS var, not just this component's own margin below, because a couple
  // of pages (Ledger's and the catalogue's bulk-action bars) are fixed-
  // position and need to clear the docked sidebar's actual width too, with
  // no prop path from here to them. useLayoutEffect so it's set before the
  // first paint, not after — a plain useEffect would let that first frame
  // render against whatever `--sidebar-w` last was (or nothing at all).
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--sidebar-w', sidebarCollapsed ? '72px' : '240px')
  }, [sidebarCollapsed])
  usePrefetchPages()
  return (
    <div id="app-frame" className="flex min-h-screen">
      {/* First Tab stop: straight to the page, past the menu and top bar
          (13 Tabs before). Shown only while it has focus. */}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-navy-900 focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-white focus:outline-none focus:ring-2 focus:ring-navy-300"
        onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}>
        {t('common.skipToContent')}
      </a>
      <Sidebar collapsed={sidebarCollapsed} onToggleCollapsed={toggleSidebar} />
      {/* min-w-0 lets this flex item shrink below its content's width, so wide
         tables scroll inside their own containers instead of the whole page. */}
      <div id="shell" className={`${phoneBackdrop(location.pathname, location.search)} flex-1 flex flex-col min-h-screen min-w-0 transition-[margin] duration-200 ${sidebarCollapsed ? 'dock:ml-[72px]' : 'dock:ml-[240px]'}`}>
        <Topbar />
        <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto bg-white pb-[var(--bottom-nav-h)] outline-none dark:bg-navy-950">
          {/* Only routed content is behind the boundary; it resets on navigation. */}
          <ErrorBoundary resetKeys={[location.pathname]}>
          <Suspense fallback={<ContentSpinner />}>
          <Routes>
            <Route path="/"                     element={<DashboardPage />} />
            <Route path="/delivery"             element={<DeliveryPage />} />
            <Route path="/delivery/:id"         element={<DeliveryDetailPage />} />
            <Route element={<FinanceSection />}>
              <Route path="/finance"            element={<FinancePage />} />
              <Route path="/finance/budgets"    element={<BudgetsPage />} />
              <Route path="/production"         element={<ProductionPage />} />
              <Route path="/operations"         element={<OperationsPage />} />
              <Route path="/bukti-kas"          element={<BuktiKasPage />} />
              <Route path="/suppliers"          element={<SuppliersPage />} />
            </Route>
            {/* Orders, their items, invoices and clients under one tab bar, like Finance. */}
            <Route element={<OrdersSection />}>
              <Route path="/orders"             element={<OrdersPage />} />
              <Route path="/orders/:id"         element={<OrderDetailPage />} />
              <Route path="/quotations"         element={<QuotationsPage />} />
              <Route path="/items"              element={<ItemsPage />} />
              <Route path="/invoice"            element={<InvoiceListPage />} />
              <Route path="/clients"            element={<ClientsPage />} />
              <Route path="/clients/:id"        element={<ClientDetailPage />} />
              <Route path="/clients/:clientId/items/:itemId" element={<ClientItemDetailPage />} />
            </Route>
            <Route path="/reports/yearly"                 element={<Navigate to="/finance" replace />} />
            {/* The DO and SJ lists were their own pages until July 2026; old
                bookmarks land on the one Delivery list that replaced them. */}
            <Route path="/delivery-orders/*"              element={<Navigate to="/delivery" replace />} />
            <Route path="/surat-jalan/*"                  element={<Navigate to="/delivery" replace />} />
            <Route path="/admin/users" element={<AdminRoute><UsersPage /></AdminRoute>} />
            <Route path="*" element={<PageNotFound />} />
          </Routes>
          </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <BottomNav />
    </div>
  )
}

export default function App() {
  const isMobile = useIsMobile()
  return (
    <ThemeProvider>
    <AuthProvider>
      <>
        <ScrollPlace />
        <OfflineNotice />
        <Suspense fallback={<FullPageSpinner />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* An invited user's link lands here, before any session exists. */}
          <Route path="/set-password" element={<SetPasswordPage />} />

          {/* Not inside MustChangePasswordRoute, which redirects here. */}
          <Route path="/change-password" element={<ProtectedRoute><ChangePasswordPage /></ProtectedRoute>} />
          <Route path="/two-factor" element={<ProtectedRoute><TwoFactorPage /></ProtectedRoute>} />

          {/* Print routes: logged in, no app chrome. A link to one, or a refresh,
             opens it (it used to go to the dashboard); its Back then goes to
             the list it belongs to (see useBack). */}
          <Route path="/invoice/:id" element={<ProtectedRoute><InvoicePrintRoute /></ProtectedRoute>} />
          <Route path="/invoice/:id/kwitansi" element={<ProtectedRoute><KwitansiPrintPage /></ProtectedRoute>} />
          <Route path="/orders/:id/spk" element={<ProtectedRoute><WorkSheetPage /></ProtectedRoute>} />
          <Route path="/quotations/:id" element={<ProtectedRoute><QuotationPrintPage /></ProtectedRoute>} />
          <Route path="/delivery/:id/print" element={<ProtectedRoute><DeliveryPrintPage /></ProtectedRoute>} />
          <Route path="/finance/report" element={<ProtectedRoute><FinanceReportPrintPage /></ProtectedRoute>} />
          <Route path="/finance/kasbon/print" element={<ProtectedRoute><KasBonPrintPage /></ProtectedRoute>} />

          {/* Everything else is behind one ProtectedRoute; a temporary password must be
             changed first. */}
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <MustChangePasswordRoute>
                  <AppShell />
                </MustChangePasswordRoute>
              </ProtectedRoute>
            }
          />
        </Routes>
        </Suspense>

        {/* print-hidden: a notice still showing when someone prints (just after
            editing an invoice, say) must never end up on the paper. */}
        {/* Ctrl+K, 1–4, [ ], /, N, L and ? everywhere once signed in. */}
        <KeyboardShortcuts />

        {/* Tells the server which invoice, delivery or order this tab is on, and
            hears where everyone else is (utils/presence). */}
        <PresenceLoop />

        {/* Others' saves on screen within a second (utils/liveUpdates). */}
        <LiveUpdates />

        {/* On a phone at the top: at the bottom they covered a sheet's
            Simpan / Batal. Just under the top bar, so back and ⋯ stay free. */}
        <Toaster
          containerClassName="kma-toaster"
          containerStyle={isMobile ? { top: 'calc(4rem + env(safe-area-inset-top, 0px))' } : undefined}
          position={isMobile ? 'top-center' : 'bottom-right'}
          toastOptions={{
            style: {
              fontFamily: 'var(--font-ui)',
              fontSize: '15px',
              background: '#131a32',
              color: '#f1f5f9',
              borderRadius: '10px',
              border: '1px solid #1e2748',
            },
            success: { iconTheme: { primary: '#4ade80', secondary: '#131a32' } },
            error:   { iconTheme: { primary: '#ef4444', secondary: '#131a32' } },
          }}
        />
      </>
    </AuthProvider>
    </ThemeProvider>
  )
}

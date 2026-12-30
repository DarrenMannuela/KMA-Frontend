import toast from 'react-hot-toast'
import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { ChevronRight, Coins, Download, Hourglass, MessageCircle, PiggyBank, Printer, Receipt, Repeat, Scale, TrendingUp, Unlink, Wallet } from 'lucide-react'
import { creditsOf, paidByLines } from '@/utils/paidInParts'
import { format, parseISO } from 'date-fns'
import { formatRp } from '@/utils/money'
import { useDateLocale } from '@/i18n/dateLocale'
import { PageHeader, Card, LoadingState, ErrorState } from '@/components/ui/Page'
import { Paged } from '@/components/ui/Paged'
import { ScrollX } from '@/components/ui/ScrollX'
import { Seg } from '@/components/ui/Seg'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { PhoneList, PhoneRow } from '@/components/ui/phone'
import { SOLID, TILE_LOOK, type TileLook } from '@/components/ui/tileLook'
import { PhoneBar } from '@/components/layout/PhoneBar'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useName } from '@/hooks/useName'
import { niceName } from '@/utils/niceName'
import {
  orderHooks, itemHooks, invoiceHooks, clientHooks, clientContactHooks, supplierHooks, productionHooks, operationHooks, buktiKasHooks, useBudgets, useRecurringCosts,
  billable,
} from '@/hooks'
import { waLink, overdueReminderMessage, primaryContactPhone } from '@/utils/whatsapp'
import { monthLabel, shortMonthLabel, localDay, todayISODate } from '@/utils/MonthUtils'
import { changeLabel } from '@/utils/changeLabel'
import type { Invoice } from '@/types'
import { fromProduction, fromOperation, inPeriod, type Period } from '@/components/finance/ledgerModel'
import { PeriodPicker } from '@/components/finance/PeriodPicker'
import { periodLabel, periodSlug, currentPeriod } from '@/components/finance/period'
import { periodLink, periodParam, sheetParams } from '@/components/finance/ledgerParams'
import { financeView } from '@/components/finance/pockets'
import { PhoneCashTable, PhoneClientShare, PhoneFinanceHome, PhoneFinanceView, type FinanceNote } from '@/components/finance/PhoneFinance'
import {
  monthly, totals, cashFlow, receivables, orderStats, clientStats, countsInFinance, dueOn, AGING, budgetTotal, budgetUsage, budgetLabel, runningProfit, monthKey,
} from '@/components/finance/financeStats'
import { AgingBar, RankBars, SplitBar, ValueBar } from '@/components/finance/FinanceCharts'
import { CashChart, MoneyChart } from '@/components/finance/MoneyChart'
import { ClientShare } from '@/components/finance/ClientShare'
import { ProfitSum, RunningChart } from '@/components/finance/ProfitCharts'
import { expenseLook, materialLook, supplierLook, type CostLook } from '@/components/finance/costPictures'
import { useBoxWidth } from '@/components/dashboard/trend'
import { MonthTable } from '@/components/finance/MonthTable'
import { COLORS, shortRp } from '@/components/finance/chartParts'
import { buktiKasSheet, costsByMonthSheet, ledgerSheet, exportLedger } from '@/components/finance/ledgerExport'
import type { SheetSpec } from '@/utils/xlsx'
import { useMediaQuery } from '@/hooks/useMediaQuery'

type Breakdown = 'supplier' | 'material' | 'category'
type MonthView = 'running' | 'months' | 'table'
const MONTH_VIEW_KEY = 'kma.finance.monthView'

// `exact`: the figure to the rupiah, shown on hover over the rounded one
// ("2,4 M"), so a total can be checked without printing the report;
// `subExact`: the line under it with its figures to the rupiah, the same way.
function Kpi({ label, value, exact, sub, subExact, icon: Icon, look, className = '' }: {
  label: string; value: string; exact?: number; sub?: React.ReactNode; subExact?: string; icon: React.ElementType; look: TileLook; className?: string
}) {
  return (
    <div className={`min-w-0 rounded-3xl px-4 py-3.5 ${TILE_LOOK[look].tile} ${className}`}>
      <div className="flex items-center gap-2.5 text-sm font-medium">
        <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${TILE_LOOK[look].icon}`}><Icon size={16} strokeWidth={2.25} /></span>
        <span className="min-w-0 leading-tight">{label}</span>
      </div>
      <div className="mt-1.5 truncate font-mono text-2xl font-bold leading-8 tracking-[-0.015em] tabular-nums" title={exact != null ? formatRp(exact) : undefined}>{value}</div>
      {/* Wraps rather than cutting off: "146 jt diterima · 46% dari tagihan"
          lost its point at the ellipsis on a phone and in a laptop's fifth column. */}
      {sub && <div className="mt-0.5 text-xs opacity-90" title={subExact}>{sub}</div>}
    </div>
  )
}

function Attention({ icon: Icon, tone, children, action, onAction }: {
  icon: React.ElementType; tone: 'bad' | 'warn' | 'info'; children: React.ReactNode; action: string; onAction: () => void
}) {
  return (
    <li className="flex items-center gap-3 py-1.5">
      <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${SOLID[tone === 'bad' ? 'red' : tone === 'warn' ? 'gold' : 'navy']}`}><Icon size={16} strokeWidth={2.25} /></span>
      <span className="min-w-0 text-sm leading-5 text-slate-700 [overflow-wrap:anywhere] dark:text-slate-200">{children}</span>
      <button type="button" className="gold-link !min-h-[2rem] shrink-0 whitespace-nowrap" onClick={onAction}>{action}</button>
    </li>
  )
}

/** The three lists as rows, where their tables don't fit: the width of the
 *  phone's screen, or of the card on an upright tablet. */
function Rows({ phone, children }: { phone: boolean; children: React.ReactNode }) {
  return <PhoneList className={phone ? '' : '!-mx-5 [&>li]:px-5'}>{children}</PhoneList>
}

const badIfNegative = (n: number) => (n < 0 ? 'text-red-600 dark:text-red-400' : '')
const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—')
// With no Kas Bon linked yet, the "profit" is only the order's value: it's
// shown plain and without a margin (that would always read 100%), as the
// order page's Costs & margin does.
const profitTone = (profit: number, costs: number) =>
  !costs ? 'text-slate-700 dark:text-slate-300' : profit < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'
const marginOf = (profit: number, value: number, costs: number) => (costs ? pct(profit, value) : null)
// A jump of three times or more reads as "8×", not "703%" (see changeLabel):
// against a nearly empty last year, the percentage was alarming noise.
const delta = (now: number, before: number, t: TFunction) => {
  if (!before || !now) return null
  const d = Math.round(((now - before) / Math.abs(before)) * 100)
  return t('qFinance.overview.vsLastYear', { arrow: d > 0 ? '▲' : d < 0 ? '▼' : '', change: changeLabel(Math.abs(d), d > 0) })
}

/** The same month or year a year before; of one that's still running, only as
 *  far as today's date: January alone stood against the whole of last year. */
const yearBefore = (p: Period): Period => {
  const before = { ...p, year: p.year - 1 }, today = todayISODate()
  const from = p.mode === 'year' ? `${p.year}-01-01` : `${p.year}-${String(p.month + 1).padStart(2, '0')}-01`
  if (!today.startsWith(from.slice(0, p.mode === 'year' ? 4 : 7))) return before
  return { ...before, mode: 'range', from: `${before.year}${from.slice(4)}`, to: `${before.year}${today.slice(4)}` }
}

const AGING_KEYS: Record<string, string> = {
  current: 'financeOverview.aging.current',
  '1-30': 'financeOverview.aging.days1to30',
  '31-60': 'financeOverview.aging.days31to60',
  '61-90': 'financeOverview.aging.days61to90',
  '90+': 'financeOverview.aging.over90',
}

/** The period last looked at on a phone (see setPeriod). */
let phonePeriod: Period | null = null

/** Money in and out across the business: the year month by month, where it
 *  goes, who owes what, and how each client and order did. */
export function FinancePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const { search } = useLocation()
  // A phone leaves this page for each pocket and report, and comes back to the
  // period it left.
  const [period, setPeriodState] = useState<Period>(() => (isMobile ? phonePeriod : null) ?? currentPeriod('year'))
  const setPeriod = (p: Period) => { setPeriodState(p); phonePeriod = p }
  const [breakdown, setBreakdown] = useState<Breakdown>('supplier')
  // The year as its running profit, month by month or as figures; this
  // browser remembers which.
  const [monthView, setMonthViewState] = useState<MonthView>(() => {
    try { const v = localStorage.getItem(MONTH_VIEW_KEY); return v === 'table' || v === 'months' ? v : 'running' } catch { return 'running' }
  })
  // A phone's report, and the clients on a computer, as the graph or as the
  // figures behind it: one of the two, so either fits the screen.
  const [asList, setAsList] = useState(false)
  const setMonthView = (v: MonthView) => {
    setMonthViewState(v)
    try { localStorage.setItem(MONTH_VIEW_KEY, v) } catch { /* private mode: just not remembered */ }
  }
  // Both tables below are sorted by value already; past the first handful,
  // a long scroll of low-value rows was costing more screen than it earned.
  // Collapsed by default, same data either way — nothing here needs a trip
  // to Excel just to see client/order #6.
  const [showAllClients, setShowAllClients] = useState(false)
  const [showAllOrders, setShowAllOrders] = useState(false)
  const [showAllOwed, setShowAllOwed] = useState(false)
  const [showAllWhere, setShowAllWhere] = useState(false)
  // Phones get the three tables below as rows that fit the screen: as
  // tables, everything past the name (the amounts) was off to the right.
  const nameOf = useName()
  // An upright tablet gets the phone's rows too: the tables were 966px wide
  // in a 658px card there, and scrolled sideways.
  const rowCards = useMediaQuery('(max-width: 1023px)') || isMobile
  // So does half of a computer's screen (these two are never wider than the
  // other card of their row).
  const [halfBox, half] = useBoxWidth<HTMLDivElement>()
  const halfRows = rowCards || half < 700
  // A phone this low has room for its lists alone.
  const shortPhone = useMediaQuery('(max-height: 719px)') && isMobile
  // The cards stand two by two from here on, and the first graphs fill the
  // screen.
  const wide = useMediaQuery('(min-width: 1280px)') && !isMobile
  const showOwed = () => document.getElementById('owed')?.scrollIntoView({ behavior: 'smooth' })
  const dateLocale = useDateLocale()
  // "06 Mei 2026", as every other list shows a date (the export keeps the
  // sortable 2026-05-06).
  const dueLabel = (inv: Invoice) => { const d = dueOn(inv); return d ? format(parseISO(d), 'dd MMM yyyy', { locale: dateLocale }) : '—' }
  // The first few of a list, with the rest a click away. (A phone has them all,
  // a screenful at a time.)
  const PREVIEW = 5

  const ordersQ = orderHooks.useList()
  const itemsQ = itemHooks.useList()
  const invoicesQ = invoiceHooks.useList()
  const clientsQ = clientHooks.useList()
  const suppliersQ = supplierHooks.useList()
  const productionQ = productionHooks.useList()
  const operationQ = operationHooks.useList()
  const buktiKasQ = buktiKasHooks.useList()
  const contactsQ = clientContactHooks.useList()
  const queries = [ordersQ, itemsQ, invoicesQ, clientsQ, suppliersQ, productionQ, operationQ, buktiKasQ]
  const { data: budgets = [] } = useBudgets()
  const { data: recurring = [] } = useRecurringCosts()

  const orders = useMemo(() => ordersQ.data ?? [], [ordersQ.data])
  const items = useMemo(() => itemsQ.data ?? [], [itemsQ.data])
  const invoices = useMemo(() => billable((invoicesQ.data ?? []) as Invoice[]), [invoicesQ.data])
  const clients = useMemo(() => clientsQ.data ?? [], [clientsQ.data])
  const suppliers = useMemo(() => suppliersQ.data ?? [], [suppliersQ.data])
  const costs = useMemo(() => [...productionQ.data.map(fromProduction), ...operationQ.data.map(fromOperation)], [productionQ.data, operationQ.data])
  const buktiKas = useMemo(() => buktiKasQ.data ?? [], [buktiKasQ.data])
  const contacts = useMemo(() => contactsQ.data ?? [], [contactsQ.data])

  const year = period.mode === 'month' || period.mode === 'year' ? period.year : new Date().getFullYear()
  const months = useMemo(() => monthly(year, invoices, costs, buktiKas), [year, invoices, costs, buktiKas])
  const lastYear = useMemo(() => monthly(year - 1, invoices, costs, buktiKas), [year, invoices, costs, buktiKas])
  const tot = useMemo(() => totals(period, invoices, costs, buktiKas), [period, invoices, costs, buktiKas])
  const prevT = useMemo(() => (period.mode === 'year' || period.mode === 'month' ? totals(yearBefore(period), invoices, costs, buktiKas) : null), [period, invoices, costs, buktiKas])
  const allDates = useMemo(() => [...costs.map(c => localDay(c.date)), ...invoices.map(i => localDay(i.tanggal)), ...buktiKas.map(b => localDay(b.date))], [invoices, costs, buktiKas])
  const flow = useMemo(() => cashFlow(period, invoices, costs, allDates, buktiKas), [period, invoices, costs, allDates, buktiKas])
  const running = useMemo(() => runningProfit(period, invoices, costs, allDates), [period, invoices, costs, allDates])
  const open = useMemo(() => receivables(invoices, orders, clients, undefined, buktiKas), [invoices, orders, clients, buktiKas])
  // A WhatsApp reminder for a late invoice, to its client's main contact.
  const reminderLink = (r: (typeof open)[number]) => {
    if (r.daysLate <= 0) return null
    const clientId = orders.find(o => o.id === r.invoice.order_id)?.client_id ?? null
    return waLink(primaryContactPhone(clientId, contacts), overdueReminderMessage({
      clientName: r.client, invoiceId: r.invoice.id, orderId: r.invoice.order_id,
      daysLate: r.daysLate, amount: r.amount,
    }))
  }
  const lateClass = (days: number) => days > 30 ? 'text-red-600 font-semibold dark:text-red-400' : days > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'
  const inPeriodOrders = useMemo(() => orders.filter(o => inPeriod(o.date, period)), [orders, period])
  const stats = useMemo(() => orderStats(orders, items, invoices, costs, clients, buktiKas), [orders, items, invoices, costs, clients, buktiKas])
  const periodStats = useMemo(() => inPeriodOrders.map(o => stats.get(o.id)!).filter(s => s && countsInFinance(s)).sort((a, b) => b.value - a.value), [inPeriodOrders, stats])
  const byClient = useMemo(() => clientStats(periodStats, open, orders), [periodStats, open, orders])
  const periodCosts = useMemo(() => costs.filter(c => inPeriod(c.date, period)), [costs, period])
  const periodBuktiKas = useMemo(() => buktiKas.filter(b => inPeriod(b.date, period)), [buktiKas, period])
  const unlinked = periodCosts.filter(c => c.kind === 'production' && !c.order_id).reduce((n, c) => n + c.total, 0)

  const where = useMemo(() => {
    const sum = new Map<string, { label: string; value: number; look: CostLook }>()
    const add = (id: string, label: string, v: number, look: CostLook) => {
      const cur = sum.get(id) ?? { label, value: 0, look }
      cur.value += v
      sum.set(id, cur)
    }
    for (const c of periodCosts) {
      if (breakdown === 'category' && c.kind === 'operation') add(c.category, c.category || t('financeOverview.uncategorized'), c.total, expenseLook(c.category, c.name))
      if (c.kind !== 'production') continue
      const s = suppliers.find(x => x.id === c.supplier_id)
      if (breakdown === 'supplier') {
        add(String(c.supplier_id), s?.supplier_name ?? t('financeOverview.noSupplier'), c.total, supplierLook(s?.supplier_category))
      } else if (breakdown === 'material') {
        add(c.name, c.name, c.total, materialLook(c.name, s?.supplier_category))
      }
    }
    return [...sum.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.value - a.value)
  }, [periodCosts, breakdown, suppliers, t])

  const aging = AGING.map(b => ({ key: b.key, label: AGING_KEYS[b.key] ? t(AGING_KEYS[b.key]) : b.label, color: b.color, whiteOn: b.key === '90+', value: open.filter(r => r.bucket === b.key).reduce((n, r) => n + r.amount, 0) }))
  const owed = open.reduce((n, r) => n + r.amount, 0)
  const overdue = open.filter(r => r.daysLate > 0).reduce((n, r) => n + r.amount, 0)

  // What needs doing now: always about the current month, whatever period is shown.
  const now = new Date()
  const thisMonth = monthKey(now.getFullYear(), now.getMonth())
  const late = open.filter(r => r.daysLate > 0)
  const tight = budgetUsage(budgets, costs, thisMonth).filter(u => u.share >= 0.8)
  const recurringDue = recurring.filter(c => c.active && (!c.last_posted || c.last_posted < thisMonth))
  const unlinkedNow = costs.filter(c => c.kind === 'production' && !c.order_id && localDay(c.date).slice(0, 7) === thisMonth).reduce((n, c) => n + c.total, 0)
  // Paid over by clients (Bukti Kas lines past an invoice's amount): theirs,
  // to put towards their next invoice. The cash is counted; this showed
  // nowhere else.
  const clientCredits = useMemo(() => {
    const by = new Map<string, { name: string; to: string; amount: number }>()
    for (const c of creditsOf(invoices, paidByLines(buktiKas))) {
      const order = orders.find(o => o.id === c.invoice.order_id)
      const client = order?.client_id != null ? clients.find(k => k.id === order.client_id) : undefined
      const key = client ? `c${client.id}` : `o${c.invoice.order_id}`
      const cur = by.get(key) ?? {
        name: client?.client_name ?? order?.company ?? c.invoice.kepada_yth ?? c.invoice.order_id,
        to: client ? `/clients/${client.id}` : `/orders/${encodeURIComponent(c.invoice.order_id)}`,
        amount: 0,
      }
      cur.amount += c.amount
      by.set(key, cur)
    }
    return [...by.values()].sort((a, b) => b.amount - a.amount)
  }, [invoices, buktiKas, orders, clients])
  const selectedMonth = period.mode === 'month' && period.year === year ? period.month : null

  const openSheet = (kind: 'production' | 'operations', f: { group?: string; q?: string }) => {
    const p = period.mode === 'range' ? 'all' : periodParam(period)
    navigate(`/${kind}?${new URLSearchParams(sheetParams({ ...f, period: p })).toString()}`)
  }

  const download = () => {
    const sheets: SheetSpec[] = [
      {
        // Sheet and column names follow the app's language (always English before).
        name: t('reports.summarySheet', { year }),
        columns: [{ header: t('reports.month') }, { header: t('reports.invoiced'), kind: 'money' }, { header: t('reports.production'), kind: 'money' }, { header: t('reports.operations'), kind: 'money' }, { header: t('reports.spent'), kind: 'money' }, { header: t('reports.profit'), kind: 'money' }, { header: t('reports.paidIn'), kind: 'money' }],
        rows: months.map(m => [`${shortMonthLabel(m.month)} ${year}`, m.invoiced, m.production, m.operation, m.cost, m.profit, m.cashIn]),
        totals: { 0: t('reports.total'), 1: months.reduce((n, m) => n + m.invoiced, 0), 2: months.reduce((n, m) => n + m.production, 0), 3: months.reduce((n, m) => n + m.operation, 0), 4: months.reduce((n, m) => n + m.cost, 0), 5: months.reduce((n, m) => n + m.profit, 0), 6: months.reduce((n, m) => n + m.cashIn, 0) },
      },
      costsByMonthSheet(year, costs, suppliers),
      ledgerSheet(t('reports.production'), periodCosts.filter(c => c.kind === 'production'), suppliers, orders),
      ledgerSheet(t('reports.operations'), periodCosts.filter(c => c.kind === 'operation'), suppliers, orders),
      buktiKasSheet(periodBuktiKas, orders),
      {
        name: t('reports.clientsSheet'),
        columns: [{ header: t('reports.client') }, { header: t('reports.orders'), kind: 'number' }, { header: t('reports.orderValue'), kind: 'money' }, { header: t('reports.invoiced'), kind: 'money' }, { header: t('reports.linkedCosts'), kind: 'money' }, { header: t('reports.profit'), kind: 'money' }, { header: t('reports.owedNow'), kind: 'money' }],
        rows: byClient.map(c => [c.name, c.orders, c.value, c.invoiced, c.costs, c.profit, c.outstanding]),
      },
      {
        name: t('reports.receivables'),
        columns: [{ header: t('reports.invoice') }, { header: t('reports.order') }, { header: t('reports.client') }, { header: t('reports.type') }, { header: t('reports.due'), kind: 'date' }, { header: t('reports.daysLate'), kind: 'number' }, { header: t('reports.amount'), kind: 'money' }],
        // The type as the invoice list names it, not the raw "dp" / "pelunasan".
        rows: open.map(r => [r.invoice.id, r.invoice.order_id, r.client, r.invoice.type === 'dp' ? ((r.invoice.down_payment ?? 0) === 0 ? t('invoiceList.fullInvoice') : 'DP') : 'Pelunasan', dueOn(r.invoice), r.daysLate, r.amount]),
        totals: { 0: t('reports.total'), 6: owed },
      },
    ]
    exportLedger(t('reports.financeFile', { period: periodSlug(period) }), sheets)
  }

  if (queries.some(q => q.isLoading)) return <LoadingState label={t('financeOverview.loading')} />
  if (queries.some(q => q.isError)) {
    return <div className="p-4 md:p-6"><div className="card"><ErrorState what={t('financeOverview.errorWhat')} onRetry={() => queries.forEach(q => q.refetch())} /></div></div>
  }

  const margin = tot.invoiced ? tot.profit / tot.invoiced : 0
  // The printed report is laid out for a month or a year. Under All or Dates
  // the button stays (it used to vanish without a word) and says to pick one.
  const printable = period.mode === 'month' || period.mode === 'year'
  const printReport = () => printable
    ? navigate(`/finance/report?mode=${period.mode}&year=${period.year}&month=${period.month}`)
    : toast(t('financeOverview.printReportPickPeriod'), { id: 'print-report-period' })
  // What a client or an order made, after a phone row's other fact. Red only
  // for a loss; with no Kas Bon linked, there's no profit to name yet.
  const madeOf = (profit: number, value: number, costs: number) => !costs ? t('financePhone.noCosts')
    : <span className={badIfNegative(profit)}>{t(profit < 0 ? 'financePhone.lost' : 'financePhone.made', { amount: shortRp(Math.abs(profit)), percent: marginOf(profit, value, costs) })}</span>
  const attention = late.length > 0 || tight.length > 0 || recurringDue.length > 0 || unlinkedNow > 0 || clientCredits.length > 0
  const unlinkedLink = `/production?${new URLSearchParams(sheetParams({ order: 'none', period: thisMonth })).toString()}`

  // Each part of the page once: in its card on a computer, on a page of its
  // own on a phone.
  const monthTools = (
    <>
      <span className="hidden text-xs text-slate-500 md:inline xl:hidden 2xl:inline dark:text-slate-400">{monthView === 'months' ? t('financeOverview.clickMonth') : monthView === 'table' ? t('monthTable.hint') : null}</span>
      <Seg value={monthView} onChange={setMonthView} options={[['running', t('monthTable.running')], ['months', t('monthTable.months')], ['table', t('monthTable.table')]]} />
    </>
  )
  const monthTable = <MonthTable year={year} months={months} lastYear={lastYear} costs={costs} suppliers={suppliers} selected={selectedMonth} />
  const moneyMonths = months.map((m, i) => ({
    label: shortMonthLabel(m.month), name: monthLabel(year, m.month), invoiced: m.invoiced, unpaid: m.unpaid, production: m.production, operations: m.operation,
    lastYear: lastYear[i].invoiced || lastYear[i].cost ? { invoiced: lastYear[i].invoiced, spent: lastYear[i].cost } : undefined,
  }))
  const upTo = flow.filter(b => b.start <= todayISODate()).length - 1
  const cashChart = <CashChart key={periodLabel(period)} data={flow} upTo={upTo} height={isMobile || wide ? 'fill' : undefined} />
  const steps = <ProfitSum invoiced={tot.invoiced} production={tot.production} operation={tot.operation} />
  const whereTools = <Seg value={breakdown} onChange={setBreakdown} options={[['supplier', t('financeOverview.suppliers')], ['material', 'Bahan'], ['category', t('common.operations')]]} />
  const whereBars = (list: typeof where) => (
    <RankBars
      items={list}
      all={where}
      color={breakdown === 'category' ? COLORS.operations : COLORS.production}
      onSelect={id => (breakdown === 'supplier' ? openSheet('production', { group: id }) : breakdown === 'material' ? openSheet('production', { q: id }) : openSheet('operations', { group: id }))}
    />
  )
  const unlinkedText = unlinked > 0 && !shortPhone && t('financeOverview.unlinkedInPeriod', { amount: formatRp(unlinked).replace(' ', '\u00a0') })
  const whereBody = (
    <>
      {tot.cost > 0 && (
        <div className="mb-3 px-2">
          <SplitBar pair parts={[
            { key: 'production', label: t('common.production'), value: tot.production, color: COLORS.production },
            { key: 'operations', label: t('common.operations'), value: tot.operation, color: COLORS.operations },
          ]} />
        </div>
      )}
      {whereBars(showAllWhere ? where : where.slice(0, PREVIEW))}
      {where.length > PREVIEW && (
        <button className="btn-ghost btn-sm mt-2" onClick={() => setShowAllWhere(v => !v)}>
          {showAllWhere ? t('financeOverview.showLess') : t('financeOverview.showAllWhere', { total: where.length })} <ChevronRight size={14} className={`transition-transform ${showAllWhere ? '-rotate-90' : 'rotate-90'}`} />
        </button>
      )}
      <p className="mt-auto pt-3 text-slate-500 dark:text-slate-400 px-2 text-xs">{t('financeOverview.clickRow')}{unlinkedText && ` ${unlinkedText}`}</p>
    </>
  )
  const owedRows = (list: typeof open) => (
    <Rows phone={isMobile}>
      {list.map(r => {
        const wa = reminderLink(r)
        return (
          <PhoneRow key={r.invoice.id} className={isMobile ? '!py-2.5' : ''} to={`/orders/${encodeURIComponent(r.invoice.order_id)}`} name={nameOf(r.client)} amount={formatRp(r.amount)}
            meta={`${r.invoice.id} · ${r.invoice.type === 'dp' ? 'DP' : 'Pelunasan'}`}
            badge={(
              <span className="relative z-[1] -my-3 inline-flex items-center gap-1">
                <span className={r.daysLate > 30 ? 'text-red-600 dark:text-red-400' : r.daysLate > 0 ? 'text-amber-700 dark:text-amber-400' : ''}>
                  {r.daysLate > 0 ? t('financePhone.daysLate', { count: r.daysLate }) : r.invoice.due_date ? t('financeOverview.notDue') : t('financeOverview.noDueDate')}
                </span>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" title={t('financeOverview.remindOnWhatsapp')} aria-label={t('financeOverview.remindOnWhatsapp')}
                    className="-mr-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-green-700 active:bg-green-50 dark:text-green-400 dark:active:bg-green-500/10">
                    <MessageCircle size={18} aria-hidden />
                  </a>
                )}
              </span>
            )} />
        )
      })}
    </Rows>
  )
  // As rows it stands beside where the money goes, about as high.
  const owedShown = halfRows && !rowCards && monthView !== 'table' ? PREVIEW - 1 : PREVIEW
  const owedList = (
    <>
      {(monthView === 'table' ? rowCards : halfRows) ? (
        owedRows(showAllOwed ? open : open.slice(0, owedShown))
      ) : (
      <ScrollX className="-mx-2">
        <table className="kma-table text-xs [&_td]:!px-2 [&_th]:!px-2 [&_td]:whitespace-nowrap">
        <thead><tr><th>{t('common.client')}</th><th>{t('financeOverview.columns.invoice')}</th><th>{t('financeOverview.columns.order')}</th><th>{t('financeOverview.columns.due')}</th><th className="!text-right">{t('financeOverview.columns.late')}</th><th className="!text-right">{t('financeOverview.columns.amount')}</th><th><span className="sr-only">{t('common.actions')}</span></th></tr></thead>
        <tbody>
          {(showAllOwed ? open : open.slice(0, owedShown)).map(r => {
            const wa = reminderLink(r)
            return (
            <tr key={r.invoice.id} className="cursor-pointer" onClick={() => navigate(`/orders/${encodeURIComponent(r.invoice.order_id)}`)}>
              <td className="font-medium">{r.client}</td>
              <td><span className="font-mono text-xs">{r.invoice.id}</span> <span className="text-xs text-slate-500 dark:text-slate-400">{r.invoice.type === 'dp' ? 'DP' : 'pelunasan'}</span></td>
              <td className="font-mono text-xs">{r.invoice.order_id}</td>
              <td className="text-xs">{dueLabel(r.invoice)}</td>
              <td className={`!text-right text-xs ${lateClass(r.daysLate)}`}>{r.daysLate > 0 ? t('financeOverview.daysLate', { days: r.daysLate }) : r.invoice.due_date ? t('financeOverview.notDue') : t('financeOverview.noDueDate')}</td>
              <td className="!text-right font-mono tabular-nums">{formatRp(r.amount)}</td>
              <td className="!text-right">
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    title={t('financeOverview.remindOnWhatsapp')}
                    className="tap-square inline-flex w-6 h-6 rounded-md items-center justify-center text-green-600 hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-500/10 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 dock:w-3.5 dock:h-3.5" />
                  </a>
                )}
              </td>
            </tr>
            )
          })}
        </tbody>
      </table>
        </ScrollX>
      )}
      {open.length > owedShown && (
        <button className="btn-ghost btn-sm mt-2" onClick={() => setShowAllOwed(v => !v)}>
          {showAllOwed ? t('financeOverview.showLess') : t('financeOverview.showAllUnpaid', { total: open.length })} <ChevronRight size={14} className={`transition-transform ${showAllOwed ? '-rotate-90' : 'rotate-90'}`} />
        </button>
      )}
    </>
  )
  // The bars' two colours: what an order is worth, and what of it went on costs.
  const swatch = (color: string) => <span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] align-[-1px]" style={{ background: color }} />
  const barKey = <p className="flex gap-4 pb-0.5 pt-1.5 text-sm text-slate-600 dark:text-slate-300">{([['value', COLORS.invoiced], ['costs', COLORS.production]] as const).map(([k, color]) => <span key={k}>{swatch(color)}{t(`financeOverview.columns.${k}`)}</span>)}</p>
  const most = (list: { value: number; costs: number }[]) => Math.max(...list.map(x => Math.max(x.value, x.costs)))
  const clientRows = (list: typeof byClient) => (
    <Rows phone={isMobile}>
        {list.map(c => (
          <PhoneRow key={c.key} className={isMobile ? '!py-2' : ''} to={c.clientId != null ? `/clients/${c.clientId}` : undefined} name={nameOf(c.name)} amount={shortRp(c.value)}
            meta={<>{t('financePhone.orders', { count: c.orders })} · {madeOf(c.profit, c.value, c.costs)}</>}
            badge={c.outstanding > 0 ? t('financePhone.owes', { amount: shortRp(c.outstanding) }) : null}>
            <ValueBar className="mt-1.5" value={c.value} costs={c.costs} max={most(byClient)} />
          </PhoneRow>
        ))}
      </Rows>
  )
  const clientsBody = (
    !byClient.length ? <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('financeOverview.noOrdersInPeriod')}</p> : (
      <>
        {halfRows ? (
          <>{barKey}{clientRows(showAllClients ? byClient : byClient.slice(0, PREVIEW))}</>
        ) : (
        <ScrollX>
        <table className="kma-table text-xs [&_td]:!px-2 [&_th]:!px-2 [&_td]:whitespace-nowrap">
          <thead><tr><th>{t('common.client')}</th><td aria-hidden /><th className="!text-right">{t('financeOverview.columns.orders')}</th><th className="!text-right">{swatch(COLORS.invoiced)}{t('financeOverview.columns.value')}</th><th className="!text-right">{swatch(COLORS.production)}{t('financeOverview.columns.costs')}</th><th className="!text-right">{t('common.profit')}</th><th className="!text-right">{t('financeOverview.columns.owed')}</th></tr></thead>
          <tbody>
            {(showAllClients ? byClient : byClient.slice(0, PREVIEW)).map(c => (
              <tr key={c.key} className={c.clientId != null ? 'cursor-pointer' : ''} onClick={() => c.clientId != null && navigate(`/clients/${c.clientId}`)}>
                <td className="font-medium truncate max-w-[20rem]">{c.name}</td>
                <td aria-hidden className="w-2/5 min-w-[6rem]"><ValueBar value={c.value} costs={c.costs} max={most(byClient)} /></td>
                <td className="!text-right">{c.orders}</td>
                <td className="!text-right font-mono tabular-nums" title={formatRp(c.value)}>{shortRp(c.value)}</td>
                <td className="!text-right font-mono tabular-nums text-slate-500 dark:text-slate-400" title={c.costs ? formatRp(c.costs) : undefined}>{c.costs ? shortRp(c.costs) : <span className="text-amber-700 text-xs dark:text-amber-400" title={t('financeOverview.noKasBonLinked')}>{t('financeOverview.noneLinked')}</span>}</td>
                <td className={`!text-right font-mono tabular-nums ${profitTone(c.profit, c.costs)}`} title={formatRp(c.profit)}>{shortRp(c.profit)} {c.costs > 0 && <span className="text-[11px] text-slate-500 dark:text-slate-400">{pct(c.profit, c.value)}</span>}</td>
                <td className={`!text-right font-mono tabular-nums ${c.outstanding ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`} title={c.outstanding ? formatRp(c.outstanding) : undefined}>{c.outstanding ? shortRp(c.outstanding) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </ScrollX>
        )}
        {byClient.length > PREVIEW && (
          <button className="btn-ghost btn-sm mt-2" onClick={() => setShowAllClients(v => !v)}>
            {showAllClients ? t('financeOverview.showLess') : t('financeOverview.showAllClients', { total: byClient.length })} <ChevronRight size={14} className={`transition-transform ${showAllClients ? '-rotate-90' : 'rotate-90'}`} />
          </button>
        )}
      </>
    )
  )
  const orderRows = (list: typeof periodStats) => (
    <Rows phone={isMobile}>
        {list.map(s => (
          <PhoneRow key={s.order.id} className={isMobile ? '!py-2' : ''} to={`/orders/${encodeURIComponent(s.order.id)}`} name={nameOf(s.client)} amount={shortRp(s.value)}
            meta={<>{s.order.id} · {s.order.cancelled_at ? t('orderStage.stages.cancelled') : madeOf(s.profit, s.value, s.costs)}</>}>
            <ValueBar className="mt-1.5" value={s.value} costs={s.costs} max={most(periodStats)} />
          </PhoneRow>
        ))}
      </Rows>
  )
  const ordersBody = (
    !periodStats.length ? <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('financeOverview.noOrdersInPeriod')}</p> : (
      <>
        {rowCards ? (
          orderRows(showAllOrders ? periodStats : periodStats.slice(0, PREVIEW))
        ) : (
        <ScrollX>
        <table className="kma-table text-xs [&_td]:!px-2 [&_th]:!px-2 [&_td]:whitespace-nowrap">
          <thead><tr><th>{t('financeOverview.columns.order')}</th><td aria-hidden /><th className="!text-right">{swatch(COLORS.invoiced)}{t('financeOverview.columns.value')}</th><th className="!text-right">{swatch(COLORS.production)}{t('financeOverview.columns.costs')}</th><th className="!text-right">{t('common.profit')}</th><th className="!text-right">{t('financeOverview.columns.paid')}</th></tr></thead>
          <tbody>
            {(showAllOrders ? periodStats : periodStats.slice(0, PREVIEW)).map(s => (
              <tr key={s.order.id} className="cursor-pointer" onClick={() => navigate(`/orders/${encodeURIComponent(s.order.id)}`)}>
                <td><span className="font-mono text-xs">{s.order.id}</span> <span className="text-xs text-slate-500 truncate dark:text-slate-400">{s.client}{s.order.cancelled_at ? ` · ${t('orderStage.stages.cancelled')}` : ''}</span></td>
                <td aria-hidden className="w-2/5 min-w-[6rem]"><ValueBar value={s.value} costs={s.costs} max={most(periodStats)} /></td>
                <td className="!text-right font-mono tabular-nums" title={formatRp(s.value)}>{shortRp(s.value)}</td>
                <td className="!text-right font-mono tabular-nums text-slate-500 dark:text-slate-400" title={s.costs ? formatRp(s.costs) : undefined}>{s.costs ? shortRp(s.costs) : <span className="text-amber-700 text-xs dark:text-amber-400" title={t('financeOverview.noKasBonLinked')}>{t('financeOverview.noneLinked')}</span>}</td>
                <td className={`!text-right font-mono tabular-nums ${profitTone(s.profit, s.costs)}`} title={formatRp(s.profit)}>{shortRp(s.profit)} {s.costs > 0 && <span className="text-[11px] text-slate-500 dark:text-slate-400">{pct(s.profit, s.value)}</span>}</td>
                <td className="!text-right text-xs text-slate-500 dark:text-slate-400">{pct(s.paid, s.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </ScrollX>
        )}
        {periodStats.length > PREVIEW && (
          <button className="btn-ghost btn-sm mt-2" onClick={() => setShowAllOrders(v => !v)}>
            {showAllOrders ? t('financeOverview.showLess') : t('financeOverview.showAllOrders', { total: periodStats.length })} <ChevronRight size={14} className={`transition-transform ${showAllOrders ? '-rotate-90' : 'rotate-90'}`} />
          </button>
        )}
      </>
    )
  )

  if (isMobile) {
    const view = financeView(search)
    const picker = <PeriodPicker value={period} onChange={setPeriod} />
    const wide = 'soft-card overflow-hidden px-4 py-1.5'
    if (view) {
      const yearProfit = months.reduce((n, m) => n + m.profit, 0)
      const net = tot.cashIn - tot.cost
      const value = periodStats.reduce((n, s) => n + s.value, 0)
      // The weeks or months with anything in them.
      const moved = flow.filter(b => b.cashIn || b.cashOut)
      const chartCard = 'soft-card flex flex-1 flex-col p-4'
      const either = (list: string) => <Seg value={asList ? 'list' : 'chart'} onChange={v => setAsList(v === 'list')} options={[['chart', t('monthTable.chart')], ['list', list]]} />
      return (
        <div className="phone-page px-4 pb-3">
          {view === 'owed' && (
            <PhoneFinanceView title={t('financeOverview.owedToYou')} amount={formatRp(owed)} note={t('financeOverview.unpaidInvoices', { count: open.length })}>
              {open.length > 0 && <div className="soft-card px-4 py-3"><AgingBar parts={aging} /></div>}
              {open.length > 0 && <div className={wide}><Paged items={open} row={68}>{owedRows}</Paged></div>}
            </PhoneFinanceView>
          )}
          {view === 'months' && (
            <PhoneFinanceView title={t('financePhone.byMonth')} amount={formatRp(Math.abs(yearProfit))} bad={yearProfit < 0} note={t(yearProfit < 0 ? 'common.loss' : 'common.profit')}
              period={<PeriodPicker value={{ ...period, mode: 'year', year }} onChange={setPeriod} modes={['year']} />}>
              {either(t('monthTable.table'))}
              {asList ? <div className="soft-card overflow-hidden p-4">{monthTable}</div> : <div className={chartCard}><MoneyChart key={year} data={moneyMonths} height="fill" /></div>}
            </PhoneFinanceView>
          )}
          {view === 'steps' && (
            <PhoneFinanceView title={t('financePhone.steps')} period={picker} amount={formatRp(Math.abs(tot.profit))} bad={tot.profit < 0}
              note={[t(tot.profit < 0 ? 'common.loss' : 'common.profit'), tot.invoiced > 0 && t('financeOverview.marginSub', { percent: Math.round(margin * 100) })].filter(Boolean).join(' · ')}>
              <div className={chartCard}>{steps}</div>
            </PhoneFinanceView>
          )}
          {view === 'where' && (
            <PhoneFinanceView title={t('financeOverview.whereMoneyGoes')} period={picker} amount={formatRp(tot.cost)} note={t('financeOverview.spentSub', { production: shortRp(tot.production), operation: shortRp(tot.operation) })}>
              <div className="soft-card p-4">
                {whereTools}
                <div className="-mx-2 mt-3">{where.length ? <Paged key={breakdown} items={where} row={64} keep={unlinkedText ? 92 : 32}>{whereBars}</Paged> : whereBars(where)}</div>
                {unlinkedText && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{unlinkedText}</p>}
              </div>
            </PhoneFinanceView>
          )}
          {view === 'cash' && (
            <PhoneFinanceView title={t('financePhone.cash')} period={picker} amount={formatRp(net).replace('-', '−')} bad={net < 0}
              note={<>{([['financeCharts.in', tot.cashIn], ['financeCharts.out', tot.cost]] as const).map(([k, v]) => <span key={k} className="mr-4 inline-block whitespace-nowrap [@media(max-width:379px)]:mr-2.5 [@media(max-width:379px)]:text-xs">{t(k)} {formatRp(v)}</span>)}</>}>
              {moved.length > 0 && either(t('financePhone.list'))}
              <div className={chartCard}>{asList && moved.length ? <PhoneCashTable rows={moved} /> : cashChart}</div>
            </PhoneFinanceView>
          )}
          {view === 'clients' && (
            <PhoneFinanceView title={t('financePhone.topClients')} period={picker} amount={formatRp(value)} note={asList ? `${t('orderCosts.orderValue')} · ${t('financePhone.clients', { count: byClient.length })}` : t('orderCosts.orderValue')}>
              {byClient.length > 0 && either(t('financePhone.byClient'))}
              {asList && byClient.length ? <div className={wide}>{barKey}<Paged items={byClient} row={78}>{clientRows}</Paged></div>
                : <div className="soft-card p-4"><PhoneClientShare clients={byClient} /></div>}
            </PhoneFinanceView>
          )}
          {view === 'orders' && (
            <PhoneFinanceView title={t('financePhone.byOrder')} period={picker} amount={formatRp(value)} note={`${t('orderCosts.orderValue')} · ${t('financePhone.orders', { count: periodStats.length })}`}>
              <div className={wide}>{periodStats.length > 0 ? <>{barKey}<Paged items={periodStats} row={78}>{orderRows}</Paged></> : ordersBody}</div>
            </PhoneFinanceView>
          )}
        </div>
      )
    }
    const link = (to: string) => `${to}?period=${encodeURIComponent(periodLink(period))}`
    const used = budgetTotal(budgetUsage(budgets, costs, thisMonth))
    const notes: FinanceNote[] = [
      ...tight.map(u => ({
        key: `b${u.budget.id}`, to: '/finance/budgets', icon: Scale, look: u.share > 1 ? 'rose' as const : 'gold' as const,
        name: t('financePhone.budget', { label: niceName(budgetLabel(u.budget, t)) }), meta: `${formatRp(u.spent)} / ${formatRp(u.budget.amount)}`,
        amount: <span className={u.share > 1 ? 'text-red-600 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}>{Math.round(u.share * 100)}%</span>,
      })),
      ...(recurringDue.length ? [{
        key: 'recurring', to: '/finance/budgets', icon: Repeat, look: 'violet' as const,
        name: t('financePhone.recurring', { count: recurringDue.length }), amount: formatRp(recurringDue.reduce((n, c) => n + c.price, 0)), meta: t('financePhone.notThisMonth'),
      }] : []),
      ...clientCredits.slice(0, 3).map(c => ({ key: c.to, to: c.to, icon: Coins, look: 'sage' as const, name: niceName(c.name), amount: formatRp(c.amount), meta: t('financePhone.overpaid') })),
      ...(unlinkedNow > 0 ? [{ key: 'unlinked', to: unlinkedLink, icon: Unlink, look: 'gold' as const, name: t('financePhone.unlinked'), amount: formatRp(unlinkedNow), meta: t('financePhone.unlinkedNote') }] : []),
    ]
    return (
      <>
        <h2 className="sr-only">{t('financeOverview.title')}</h2>
        <PhoneBar>
          <ActionMenu label={t('common.actions')}>
            <button type="button" className="menu-item" onClick={printReport}><Printer aria-hidden /> {t('financeOverview.printReport')}</button>
            <button type="button" className="menu-item" onClick={download}><Download aria-hidden /> Excel</button>
          </ActionMenu>
        </PhoneBar>
        <PhoneFinanceHome period={picker} periodName={periodLabel(period)} invoiced={tot.invoiced} spent={tot.cost} margin={tot.invoiced ? Math.round(margin * 100) : null}
          pockets={{
            owed: { value: shortRp(owed), flag: late.length ? t('financePhone.lateShort', { count: late.length }) : undefined },
            buktiKas: { value: shortRp(periodBuktiKas.reduce((n, b) => n + b.price, 0)), to: link('/bukti-kas') },
            production: { value: shortRp(tot.production), to: link('/production') },
            operations: { value: shortRp(tot.operation), to: link('/operations') },
            budgets: { value: used.budget ? `${Math.round((used.spent / used.budget) * 100)}%` : t('financePhone.notSet') },
            suppliers: { value: String(suppliers.length) },
          }}
          notes={notes} flow={running.data} last={running.last} before={running.before}
          reports={{
            months: String(year),
            steps: tot.invoiced ? t('financeOverview.marginSub', { percent: Math.round(margin * 100) }) : periodLabel(period),
            where: formatRp(tot.cost),
            cash: formatRp(tot.cashIn - tot.cost).replace('-', '−'),
            clients: t('financePhone.clients', { count: byClient.length }),
            orders: t('financePhone.orders', { count: periodStats.length }),
          }} />
      </>
    )
  }

  // The year as a table needs the whole width: what's beside it otherwise
  // goes under it.
  const byChart = monthView !== 'table'
  const fill = 'flex flex-col', filled = 'flex flex-1 flex-col p-5'
  const stepsCard = <Card id="steps" className={fill} bodyClassName={filled} title={t('financeOverview.fromInvoiced', { period: periodLabel(period) })}>{steps}</Card>
  return (
    <div className="p-4 md:p-6 space-y-5">
      {/* The first screen: how the period stands, what needs doing, whether
          it's ahead and what the costs left. The two graphs take the height
          that's left of it. */}
      <div className={`flex flex-col gap-5 [&>:first-child]:mb-0 ${byChart ? 'first-screen' : ''}`}>
      <PageHeader
        title={t('financeOverview.title')}
        subtitle={t('financeOverview.subtitle', { period: periodLabel(period) })}
        actions={
          <>
            <PeriodPicker value={period} onChange={setPeriod} />
            <button className={`btn-secondary btn-sm ${printable ? '' : 'opacity-60'}`} aria-disabled={!printable || undefined} onClick={printReport}
              title={printable ? t('financeOverview.printReportTitle') : t('financeOverview.printReportPickPeriod')}>
              <Printer size={14} /> {t('financeOverview.printReport')}
            </button>
            <button className="btn-secondary btn-sm" onClick={download} title={t('financeOverview.excelTitle')}><Download size={14} /> Excel</button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5 xl:gap-4">
        <Kpi label={t('financeCharts.invoiced')} icon={Receipt} look="navy" value={shortRp(tot.invoiced)} exact={tot.invoiced} sub={prevT ? delta(tot.invoiced, prevT.invoiced, t) ?? formatRp(tot.invoiced) : formatRp(tot.invoiced)} />
        <Kpi label={t('financeCharts.spent')} icon={Wallet} look="gold" value={shortRp(tot.cost)} exact={tot.cost} sub={t('financeOverview.spentSub', { production: shortRp(tot.production), operation: shortRp(tot.operation) })}
          subExact={t('financeOverview.spentSub', { production: formatRp(tot.production), operation: formatRp(tot.operation) })} />
        <Kpi label={t('common.profit')} icon={TrendingUp} look={tot.profit < 0 ? 'rose' : 'sage'} value={shortRp(tot.profit)} exact={tot.profit} sub={tot.invoiced ? t('financeOverview.marginSub', { percent: Math.round(margin * 100) }) : undefined} />
        <Kpi label={t('financeOverview.cashInMinusOut')} icon={PiggyBank} look={tot.cashIn - tot.cost < 0 ? 'rose' : 'sky'} value={shortRp(tot.cashIn - tot.cost)} sub={tot.otherCash > 0
          ? t('financeOverview.cashSubOther', { paidIn: shortRp(tot.cashIn), invoices: shortRp(tot.cashIn - tot.otherCash) })
          : t('financeOverview.cashSub', { paidIn: shortRp(tot.cashIn), share: pct(tot.cashIn, tot.invoiced) })} exact={tot.cashIn - tot.cost}
          subExact={tot.otherCash > 0
            ? t('financeOverview.cashSubOther', { paidIn: formatRp(tot.cashIn), invoices: formatRp(tot.cashIn - tot.otherCash) })
            : t('financeOverview.cashSub', { paidIn: formatRp(tot.cashIn), share: pct(tot.cashIn, tot.invoiced) })} />
        {/* Five cards in two columns left this one alone on a half-empty row. */}
        <Kpi className="col-span-2 lg:col-span-1" label={t('financeOverview.owedToYou')} icon={Hourglass} look={overdue > 0 ? 'rose' : 'sand'} value={shortRp(owed)} exact={owed} sub={overdue > 0 ? t('financeOverview.overdueAmount', { amount: shortRp(overdue) }) : t('financeOverview.nothingOverdue')}
          subExact={overdue > 0 ? t('financeOverview.overdueAmount', { amount: formatRp(overdue) }) : undefined} />
      </div>

      {attention && (
        <section aria-labelledby="attention-title" className="card px-5 py-2">
          <h3 id="attention-title" className="sr-only">{t('financeOverview.needsAttention', { month: monthLabel(now.getFullYear(), now.getMonth()) })}</h3>
            <ul className="grid gap-x-8 lg:[grid-template-columns:repeat(auto-fit,minmax(21rem,1fr))]">
              {late.length > 0 && (
                <Attention icon={Hourglass} tone="bad" action={t('financeOverview.seeWho')} onAction={showOwed}>
                  <Trans i18nKey="financeOverview.overdueInvoices" count={late.length} values={{ amount: formatRp(late.reduce((n, r) => n + r.amount, 0)), days: late[0].daysLate, client: late[0].client }} components={{ b: <b /> }} />
                </Attention>
              )}
              {tight.map(u => (
                <Attention key={u.budget.id} icon={Scale} tone={u.share > 1 ? 'bad' : 'warn'} action={t('financeOverview.budgets')} onAction={() => navigate('/finance/budgets')}>
                  <Trans i18nKey="financeOverview.budgetTight" values={{ label: budgetLabel(u.budget, t), percent: Math.round(u.share * 100), spent: formatRp(u.spent), budget: formatRp(u.budget.amount) }} components={{ b: <b /> }} />
                </Attention>
              ))}
              {recurringDue.length > 0 && (
                <Attention icon={Repeat} tone="info" action={t('financeOverview.addThem')} onAction={() => navigate('/finance/budgets')}>
                  {t('financeOverview.recurringDue', { count: recurringDue.length, amount: formatRp(recurringDue.reduce((n, c) => n + c.price, 0)) })}
                </Attention>
              )}
              {clientCredits.slice(0, 3).map(c => (
                <Attention key={c.to} icon={Coins} tone="info" action={t('financeOverview.openClient')} onAction={() => navigate(c.to)}>
                  <Trans i18nKey="financeOverview.clientCredit" values={{ client: c.name, amount: formatRp(c.amount) }} components={{ b: <b /> }} />
                </Attention>
              ))}
              {unlinkedNow > 0 && (
                <Attention icon={Unlink} tone="info" action={t('financeOverview.linkThem')} onAction={() => navigate(unlinkedLink)}>
                  {t('financeOverview.unlinkedThisMonth', { amount: formatRp(unlinkedNow) })}
                </Attention>
              )}
            </ul>
        </section>
      )}

      <div className={`grid flex-1 grid-cols-1 gap-5 ${byChart ? 'xl:min-h-[18rem] xl:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[minmax(0,1fr)_27rem]' : ''}`}>
        <Card
          id="months"
          className={fill}
          bodyClassName={filled}
          title={monthView === 'running' ? t('financeOverview.runningProfit', { period: periodLabel(period) }) : t('financeOverview.monthByMonth', { year })}
          actionsFullOnPhone
          actions={monthTools}
        >
          {monthView === 'running' ? <RunningChart key={periodLabel(period)} {...running} height={wide ? 'fill' : undefined} min={120} /> : monthView === 'months' ? (
            <MoneyChart
              data={moneyMonths}
              height={wide ? 'fill' : undefined}
              selected={selectedMonth}
              onSelect={i => setPeriod(period.mode === 'month' && period.month === i && period.year === year ? { ...period, mode: 'year' } : { ...period, mode: 'month', year, month: i })}
            />
          ) : monthTable}
        </Card>
        {byChart && stepsCard}
      </div>
      </div>

      {/* Two by two: who the business depends on and the cash; where the money
          went and who still owes some. */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {!byChart && stepsCard}
        <Card id="share" title={t(asList ? 'financeOverview.clientsInPeriod' : 'financeOverview.topClients', { period: periodLabel(period) })} actionsFullOnPhone
          actions={byClient.length > 0 && <Seg value={asList ? 'list' : 'chart'} onChange={v => setAsList(v === 'list')} options={[['chart', t('monthTable.chart')], ['list', t('financePhone.byClient')]]} />}>
          <div ref={halfBox}>{asList ? clientsBody : <ClientShare clients={byClient} rows={8} row={40} />}</div>
        </Card>
        <Card id="cash" className={fill} bodyClassName={filled} title={t('financeOverview.cashInOut', { period: periodLabel(period) })}>
          {cashChart}
        </Card>
        <Card id="where" className={fill} bodyClassName="flex flex-1 flex-col px-3 py-5" title={t('financeOverview.whereMoneyGoes')} actionsFullOnPhone actions={whereTools}>{whereBody}</Card>
        <Card
          id="owed"
          className={`scroll-mt-20 ${byChart ? '' : 'xl:col-span-2'}`}
          title={
            <span className="inline-flex flex-wrap items-baseline gap-3">
              {t('financeOverview.owedToYou')}
              <span className="font-mono font-normal text-slate-600 dark:text-slate-300">{formatRp(owed)}</span>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{t('financeOverview.unpaidInvoices', { count: open.length })}</span>
            </span>
          }
        >
          <SplitBar parts={aging} />
          {open.length > 0 && <div className="mt-4">{owedList}</div>}
        </Card>
      </div>

      <Card id="orders" title={t('financeOverview.ordersProfit')} bodyClassName="p-5">{ordersBody}</Card>
    </div>
  )
}

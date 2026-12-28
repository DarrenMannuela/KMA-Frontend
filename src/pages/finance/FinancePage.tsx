import toast from 'react-hot-toast'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { AlertCircle, BarChart3, CheckCircle2, ChevronRight, Coins, Download, Hourglass, MessageCircle, PiggyBank, Printer, Receipt, Repeat, Scale, TrendingUp, Unlink, Wallet } from 'lucide-react'
import { creditsOf, paidByLines } from '@/utils/paidInParts'
import { format, parseISO } from 'date-fns'
import { formatRp } from '@/utils/money'
import { useDateLocale } from '@/i18n/dateLocale'
import { PageHeader, Card, LoadingState, ErrorState } from '@/components/ui/Page'
import { ScrollX } from '@/components/ui/ScrollX'
import { useIsMobile } from '@/hooks/useIsMobile'
import {
  orderHooks, itemHooks, invoiceHooks, clientHooks, clientContactHooks, supplierHooks, productionHooks, operationHooks, buktiKasHooks, useBudgets, useRecurringCosts,
  billable,
} from '@/hooks'
import { waLink, overdueReminderMessage, primaryContactPhone } from '@/utils/whatsapp'
import { monthLabel, shortMonthLabel, localDay } from '@/utils/MonthUtils'
import { changeLabel } from '@/utils/changeLabel'
import { CATEGORY_COLORS } from '@/constants/supplierCategories'
import type { Invoice } from '@/types'
import { fromProduction, fromOperation, inPeriod, type Period } from '@/components/finance/ledgerModel'
import { PeriodPicker } from '@/components/finance/PeriodPicker'
import { periodLabel, periodSlug, currentPeriod } from '@/components/finance/period'
import { periodParam, sheetParams } from '@/components/finance/ledgerParams'
import {
  monthly, totals, cashFlow, receivables, orderStats, clientStats, dueOn, AGING, budgetUsage, budgetLabel, monthKey,
} from '@/components/finance/financeStats'
import { TrendChart, CashFlowChart, Legend, RankBars, SplitBar } from '@/components/finance/FinanceCharts'
import { MonthTable } from '@/components/finance/MonthTable'
import { trendLegend, cashLegend, shortRp } from '@/components/finance/chartParts'
import { buktiKasSheet, costsByMonthSheet, ledgerSheet, exportLedger } from '@/components/finance/ledgerExport'
import type { SheetSpec } from '@/utils/xlsx'
import { useMediaQuery } from '@/hooks/useMediaQuery'

type Breakdown = 'supplier' | 'material' | 'category'
type MonthView = 'chart' | 'table'
const MONTH_VIEW_KEY = 'kma.finance.monthView'

// `exact`: the figure to the rupiah, shown on hover over the rounded one
// ("2,4 M"), so a total can be checked without printing the report;
// `subExact`: the line under it with its figures to the rupiah, the same way.
function Kpi({ label, value, exact, sub, subExact, icon: Icon, tone = 'default', className = '' }: {
  label: string; value: string; exact?: number; sub?: React.ReactNode; subExact?: string; icon: React.ElementType; tone?: 'default' | 'good' | 'bad'; className?: string
}) {
  const color = tone === 'good' ? 'text-green-700 dark:text-green-400' : tone === 'bad' ? 'text-red-600 dark:text-red-400' : 'text-navy-900 dark:text-slate-50'
  return (
    <div className={`card p-4 min-w-0 ${className}`}>
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
        <Icon size={14} className="shrink-0 text-slate-500 dark:text-slate-400" />{label}
      </div>
      <div className={`mt-1.5 text-xl font-semibold font-mono tabular-nums truncate ${color}`} title={exact != null ? formatRp(exact) : undefined}>{value}</div>
      {/* Wraps rather than cutting off: "146 jt diterima · 46% dari tagihan"
          lost its point at the ellipsis on a phone and in a laptop's fifth column. */}
      {sub && <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400" title={subExact}>{sub}</div>}
    </div>
  )
}

function Attention({ icon: Icon, tone, children, action, onAction }: {
  icon: React.ElementType; tone: 'bad' | 'warn' | 'info'; children: React.ReactNode; action: string; onAction: () => void
}) {
  const color = tone === 'bad' ? 'text-red-600 dark:text-red-400' : tone === 'warn' ? 'text-amber-600 dark:text-amber-400' : 'text-navy-500 dark:text-navy-300'
  return (
    // The button wraps under the text when both don't fit: beside it on a
    // phone, it squeezed the sentence into a column six lines tall.
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
      {/* The icon alone, in the row's colour: a tinted square round it was a box in the card's box. */}
      <Icon size={16} aria-hidden className={`shrink-0 ${color}`} />
      <span className="flex-1 min-w-[min(14rem,100%)] text-sm text-slate-700 dark:text-slate-300">{children}</span>
      <button className="btn-ghost btn-sm shrink-0 ml-auto" onClick={onAction}>{action} <ChevronRight size={14} /></button>
    </li>
  )
}

/** Phones: one row of a table that doesn't fit — the name with its amount,
 *  and the other columns as a line under it. The whole row opens it. */
function PhoneRow({ title, amount, amountClass = '', sub, aside, onOpen }: {
  title: React.ReactNode; amount: React.ReactNode; amountClass?: string; sub: React.ReactNode; aside?: React.ReactNode; onOpen?: () => void
}) {
  return (
    <li className="flex items-center gap-1 pr-2">
      <button type="button" onClick={onOpen} disabled={!onOpen} className="flex-1 min-w-0 pl-5 pr-2 py-2.5 text-left active:bg-slate-50 disabled:cursor-default dark:active:bg-white/5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-sm font-medium text-navy-900 dark:text-slate-50">{title}</span>
          <span className={`shrink-0 font-mono text-sm tabular-nums ${amountClass || 'text-navy-900 dark:text-slate-50'}`}>{amount}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">{sub}</span>
      </button>
      {aside}
    </li>
  )
}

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
  if (!before) return null
  const d = Math.round(((now - before) / Math.abs(before)) * 100)
  return t('qFinance.overview.vsLastYear', { arrow: d > 0 ? '▲' : d < 0 ? '▼' : '', change: changeLabel(Math.abs(d), d > 0) })
}

const AGING_KEYS: Record<string, string> = {
  current: 'financeOverview.aging.current',
  '1-30': 'financeOverview.aging.days1to30',
  '31-60': 'financeOverview.aging.days31to60',
  '61-90': 'financeOverview.aging.days61to90',
  '90+': 'financeOverview.aging.over90',
}

/** Money in and out across the business: the year month by month, where it
 *  goes, who owes what, and how each client and order did. */
export function FinancePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [period, setPeriod] = useState<Period>(() => currentPeriod('year'))
  const [breakdown, setBreakdown] = useState<Breakdown>('supplier')
  // The year as a chart or as figures; this browser remembers which.
  const [monthView, setMonthViewState] = useState<MonthView>(() => {
    try { return localStorage.getItem(MONTH_VIEW_KEY) === 'table' ? 'table' : 'chart' } catch { return 'chart' }
  })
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
  // Phones get the three tables below as rows that fit the screen: as
  // tables, everything past the name (the amounts) was off to the right.
  const isMobile = useIsMobile()
  // An upright tablet gets the phone's rows too: the tables were 966px wide
  // in a 658px card there, and scrolled sideways.
  const rowCards = useMediaQuery('(max-width: 1023px)') || isMobile
  const dateLocale = useDateLocale()
  // "06 Mei 2026", as every other list shows a date (the export keeps the
  // sortable 2026-05-06).
  const dueLabel = (inv: Invoice) => { const d = dueOn(inv); return d ? format(parseISO(d), 'dd MMM yyyy', { locale: dateLocale }) : '—' }
  const ROW_PREVIEW = 5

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
  const prevT = useMemo(() => (period.mode === 'year' || period.mode === 'month' ? totals({ ...period, year: period.year - 1 }, invoices, costs, buktiKas) : null), [period, invoices, costs, buktiKas])
  const flow = useMemo(() => cashFlow(period, invoices, costs, [...costs.map(c => localDay(c.date)), ...invoices.map(i => localDay(i.tanggal)), ...buktiKas.map(b => localDay(b.date))], buktiKas), [period, invoices, costs, buktiKas])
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
  const periodStats = useMemo(() => inPeriodOrders.map(o => stats.get(o.id)!).filter(Boolean).sort((a, b) => b.value - a.value), [inPeriodOrders, stats])
  const byClient = useMemo(() => clientStats(periodStats, open, orders), [periodStats, open, orders])
  const periodCosts = useMemo(() => costs.filter(c => inPeriod(c.date, period)), [costs, period])
  const periodBuktiKas = useMemo(() => buktiKas.filter(b => inPeriod(b.date, period)), [buktiKas, period])
  const unlinked = periodCosts.filter(c => c.kind === 'production' && !c.order_id).reduce((n, c) => n + c.total, 0)

  const where = useMemo(() => {
    const sum = new Map<string, { label: string; value: number; color?: string; sub?: string }>()
    const add = (id: string, label: string, v: number, color?: string, sub?: string) => {
      const cur = sum.get(id) ?? { label, value: 0, color, sub }
      cur.value += v
      sum.set(id, cur)
    }
    for (const c of periodCosts) {
      if (breakdown === 'category' && c.kind === 'operation') add(c.category, c.category || t('financeOverview.uncategorized'), c.total)
      if (c.kind !== 'production') continue
      if (breakdown === 'supplier') {
        const s = suppliers.find(x => x.id === c.supplier_id)
        add(String(c.supplier_id), s?.supplier_name ?? t('financeOverview.noSupplier'), c.total, s ? CATEGORY_COLORS[s.supplier_category] : undefined)
      } else if (breakdown === 'material') {
        add(c.name, c.name, c.total)
      }
    }
    return [...sum.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.value - a.value).slice(0, 12)
  }, [periodCosts, breakdown, suppliers, t])

  const aging = AGING.map(b => ({ key: b.key, label: AGING_KEYS[b.key] ? t(AGING_KEYS[b.key]) : b.label, color: b.color, value: open.filter(r => r.bucket === b.key).reduce((n, r) => n + r.amount, 0) }))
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
  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1400px]">
      <PageHeader
        icon={BarChart3}
        title={t('financeOverview.title')}
        subtitle={t('financeOverview.subtitle', { period: periodLabel(period) })}
        actions={
          <>
            <PeriodPicker value={period} onChange={setPeriod} />
            {/* The printed report is laid out for a month or a year. Under All
                or Dates the button stays (it used to vanish without a word)
                and says to pick one. */}
            {(() => {
              const printable = period.mode === 'month' || period.mode === 'year'
              return (
                <button
                  className={`btn-secondary btn-sm ${printable ? '' : 'opacity-60'}`}
                  aria-disabled={!printable || undefined}
                  onClick={() => printable
                    ? navigate(`/finance/report?mode=${period.mode}&year=${period.year}&month=${period.month}`)
                    : toast(t('financeOverview.printReportPickPeriod'), { id: 'print-report-period' })}
                  title={printable ? t('financeOverview.printReportTitle') : t('financeOverview.printReportPickPeriod')}
                >
                  <Printer size={14} /> {t('financeOverview.printReport')}
                </button>
              )
            })()}
            <button className="btn-secondary btn-sm" onClick={download} title={t('financeOverview.excelTitle')}><Download size={14} /> Excel</button>
          </>
        }
      />

      <Card title={t('financeOverview.needsAttention', { month: monthLabel(now.getFullYear(), now.getMonth()) })} icon={AlertCircle} bodyClassName="px-5 pb-2">
        {late.length || tight.length || recurringDue.length || unlinkedNow > 0 || clientCredits.length ? (
          <ul className="divide-y divide-slate-100 dark:divide-navy-800">
            {late.length > 0 && (
              <Attention icon={Hourglass} tone="bad" action={t('financeOverview.seeWho')} onAction={() => document.getElementById('owed')?.scrollIntoView({ behavior: 'smooth' })}>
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
              <Attention icon={Unlink} tone="info" action={t('financeOverview.linkThem')} onAction={() => navigate(`/production?${new URLSearchParams(sheetParams({ order: 'none', period: thisMonth })).toString()}`)}>
                {t('financeOverview.unlinkedThisMonth', { amount: formatRp(unlinkedNow) })}
              </Attention>
            )}
          </ul>
        ) : (
          <p className="flex items-center gap-2 py-3 text-sm text-green-700 dark:text-green-400"><CheckCircle2 size={16} /> {t('financeOverview.nothingNeedsAttention')}</p>
        )}
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Kpi label={t('financeCharts.invoiced')} icon={Receipt} value={shortRp(tot.invoiced)} exact={tot.invoiced} sub={prevT ? delta(tot.invoiced, prevT.invoiced, t) ?? formatRp(tot.invoiced) : formatRp(tot.invoiced)} />
        <Kpi label={t('financeCharts.spent')} icon={Wallet} value={shortRp(tot.cost)} exact={tot.cost} sub={t('financeOverview.spentSub', { production: shortRp(tot.production), operation: shortRp(tot.operation) })}
          subExact={t('financeOverview.spentSub', { production: formatRp(tot.production), operation: formatRp(tot.operation) })} />
        <Kpi label={t('common.profit')} icon={TrendingUp} value={shortRp(tot.profit)} exact={tot.profit} tone={tot.profit < 0 ? 'bad' : 'good'} sub={tot.invoiced ? t('financeOverview.marginSub', { percent: Math.round(margin * 100) }) : undefined} />
        <Kpi label={t('financeOverview.cashInMinusOut')} icon={PiggyBank} value={shortRp(tot.cashIn - tot.cost)} tone={tot.cashIn - tot.cost < 0 ? 'bad' : 'good'} sub={tot.otherCash > 0
          ? t('financeOverview.cashSubOther', { paidIn: shortRp(tot.cashIn), invoices: shortRp(tot.cashIn - tot.otherCash) })
          : t('financeOverview.cashSub', { paidIn: shortRp(tot.cashIn), share: pct(tot.cashIn, tot.invoiced) })} exact={tot.cashIn - tot.cost}
          subExact={tot.otherCash > 0
            ? t('financeOverview.cashSubOther', { paidIn: formatRp(tot.cashIn), invoices: formatRp(tot.cashIn - tot.otherCash) })
            : t('financeOverview.cashSub', { paidIn: formatRp(tot.cashIn), share: pct(tot.cashIn, tot.invoiced) })} />
        {/* Five cards in two columns left this one alone on a half-empty row. */}
        <Kpi className="col-span-2 lg:col-span-1" label={t('financeOverview.owedToYou')} icon={Hourglass} value={shortRp(owed)} exact={owed} tone={overdue > 0 ? 'bad' : 'default'} sub={overdue > 0 ? t('financeOverview.overdueAmount', { amount: shortRp(overdue) }) : t('financeOverview.nothingOverdue')}
          subExact={overdue > 0 ? t('financeOverview.overdueAmount', { amount: formatRp(overdue) }) : undefined} />
      </div>

      <Card
        title={t('financeOverview.monthByMonth', { year })}
        actionsFullOnPhone
        actions={<>
          {monthView === 'chart' && <Legend items={trendLegend(t)} />}
          <span className="text-xs text-slate-500 hidden md:inline dark:text-slate-400">{monthView === 'chart' ? t('financeOverview.clickMonth') : t('monthTable.hint')}</span>
          <div className="flex w-full sm:w-auto sm:inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-white/10">
            {(['chart', 'table'] as const).map(v => (
              <button key={v} type="button" aria-pressed={monthView === v} onClick={() => setMonthView(v)} className={`tap flex-1 sm:flex-none justify-center px-2.5 py-1 text-xs font-medium rounded-md ${monthView === v ? 'bg-white text-navy-900 shadow-sm dark:bg-navy-900 dark:text-slate-50' : 'text-slate-600 dark:text-slate-400'}`}>{t(v === 'chart' ? 'monthTable.chart' : 'monthTable.table')}</button>
            ))}
          </div>
        </>}
      >
        {monthView === 'table' ? (
          <MonthTable year={year} months={months} lastYear={lastYear} costs={costs} suppliers={suppliers} selected={selectedMonth} />
        ) : (
        <TrendChart
          data={months.map((m, i) => ({ label: shortMonthLabel(m.month), invoiced: m.invoiced, cost: m.cost, profit: m.profit, lastYearProfit: lastYear[i].invoiced || lastYear[i].cost ? lastYear[i].profit : undefined }))}
          selected={selectedMonth}
          onSelect={i => setPeriod(p => (p.mode === 'month' && p.month === i && p.year === year ? { ...p, mode: 'year' } : { ...p, mode: 'month', year, month: i }))}
        />
        )}
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <Card
          title={t('financeOverview.whereMoneyGoes')}
          actionsFullOnPhone
          actions={
            <div className="flex w-full sm:w-auto sm:inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-white/10">
              {([['supplier', t('financeOverview.suppliers')], ['material', 'Bahan'], ['category', t('common.operations')]] as [Breakdown, string][]).map(([k, label]) => (
                <button key={k} type="button" aria-pressed={breakdown === k} onClick={() => setBreakdown(k)} className={`tap flex-1 sm:flex-none justify-center px-2.5 py-1 text-xs font-medium rounded-md ${breakdown === k ? 'bg-white text-navy-900 shadow-sm dark:bg-navy-900 dark:text-slate-50' : 'text-slate-600 dark:text-slate-400'}`}>{label}</button>
              ))}
            </div>
          }
        >
          <RankBars
            items={where}
            onSelect={id => (breakdown === 'supplier' ? openSheet('production', { group: id }) : breakdown === 'material' ? openSheet('production', { q: id }) : openSheet('operations', { group: id }))}
          />
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t('financeOverview.clickRow')}{unlinked > 0 && ` ${t('financeOverview.unlinkedInPeriod', { amount: formatRp(unlinked) })}`}</p>
        </Card>
        <Card title={t('financeOverview.cashInOut', { period: periodLabel(period) })} actions={<Legend items={cashLegend(t)} />}>
          <CashFlowChart data={flow} />
        </Card>
      </div>

      <Card
        id="owed"
        className="scroll-mt-20"
        title={
          <span className="inline-flex flex-wrap items-baseline gap-3">
            {t('financeOverview.owedToYou')}
            <span className="font-mono font-normal text-slate-600 dark:text-slate-300">{formatRp(owed)}</span>
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{t('financeOverview.unpaidInvoices', { count: open.length })}</span>
          </span>
        }
      >
        <SplitBar parts={aging} />
        {open.length > 0 && (
          <div className="mt-4">
            {rowCards ? (
              <ul className="-mx-5 divide-y divide-slate-100 dark:divide-navy-800">
                {(showAllOwed ? open : open.slice(0, ROW_PREVIEW)).map((r, _i, shown) => {
                  const wa = reminderLink(r)
                  // Rows without a reminder keep its space, so the amounts line up.
                  const anyWa = shown.some(x => reminderLink(x))
                  return (
                    <PhoneRow
                      key={r.invoice.id}
                      title={r.client}
                      amount={formatRp(r.amount)}
                      onOpen={() => navigate(`/orders/${encodeURIComponent(r.invoice.order_id)}`)}
                      sub={<>
                        <span className="font-mono">{r.invoice.id}</span>
                        <span>{r.invoice.type === 'dp' ? 'DP' : 'pelunasan'}</span>
                        <span className={`ml-auto ${lateClass(r.daysLate)}`}>{r.daysLate > 0 ? `${t('financeOverview.columns.late')} ${t('financeOverview.daysLate', { days: r.daysLate })}` : r.invoice.due_date ? t('financeOverview.notDue') : t('financeOverview.noDueDate')}</span>
                      </>}
                      aside={wa ? (
                        <a href={wa} target="_blank" rel="noopener noreferrer" title={t('financeOverview.remindOnWhatsapp')} aria-label={t('financeOverview.remindOnWhatsapp')}
                          className="inline-flex w-11 h-11 shrink-0 rounded-lg items-center justify-center text-green-600 active:bg-green-50 dark:text-green-400 dark:active:bg-green-500/10">
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      ) : anyWa ? <span className="w-11 shrink-0" aria-hidden /> : null}
                    />
                  )
                })}
              </ul>
            ) : (
            <ScrollX>
              <table className="kma-table text-xs [&_td]:!px-2 [&_th]:!px-2 [&_td]:whitespace-nowrap">
              <thead><tr><th>{t('common.client')}</th><th>{t('financeOverview.columns.invoice')}</th><th>{t('financeOverview.columns.order')}</th><th>{t('financeOverview.columns.due')}</th><th className="!text-right">{t('financeOverview.columns.late')}</th><th className="!text-right">{t('financeOverview.columns.amount')}</th><th><span className="sr-only">{t('common.actions')}</span></th></tr></thead>
              <tbody>
                {(showAllOwed ? open : open.slice(0, ROW_PREVIEW)).map(r => {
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
            {open.length > ROW_PREVIEW && (
              <button className="btn-ghost btn-sm mt-2" onClick={() => setShowAllOwed(v => !v)}>
                {showAllOwed ? t('financeOverview.showLess') : t('financeOverview.showAllUnpaid', { total: open.length })} <ChevronRight size={14} className={`transition-transform ${showAllOwed ? '-rotate-90' : 'rotate-90'}`} />
              </button>
            )}
          </div>
        )}
      </Card>

      {/* Side by side only where both fit whole: at laptop widths the two
          tables cut off their last columns (Owed, Profit). */}
      <div className="grid grid-cols-1 min-[1760px]:grid-cols-2 gap-5 items-start">
        <Card title={t('financeOverview.clientsInPeriod', { period: periodLabel(period) })} bodyClassName="p-5">
          {!byClient.length ? <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('financeOverview.noOrdersInPeriod')}</p> : (
            <>
              {rowCards ? (
                <ul className="-mx-5 divide-y divide-slate-100 dark:divide-navy-800">
                  {(showAllClients ? byClient : byClient.slice(0, ROW_PREVIEW)).map(c => (
                    <PhoneRow
                      key={c.key}
                      title={c.name}
                      amount={shortRp(c.value)}
                      onOpen={c.clientId != null ? () => navigate(`/clients/${c.clientId}`) : undefined}
                      sub={<>
                        <span>{c.orders} {t('financeOverview.columns.orders').toLowerCase()}</span>
                        <span>{t('financeOverview.columns.costs')} {c.costs ? <span className="font-mono">{shortRp(c.costs)}</span> : <span className="text-amber-700 dark:text-amber-400">{t('financeOverview.noneLinked')}</span>}</span>
                        <span className={profitTone(c.profit, c.costs)}>{t('common.profit')} <span className="font-mono">{shortRp(c.profit)}</span> {marginOf(c.profit, c.value, c.costs)}</span>
                        {c.outstanding > 0 && <span className="text-amber-700 dark:text-amber-400">{t('financeOverview.columns.owed')} <span className="font-mono">{shortRp(c.outstanding)}</span></span>}
                      </>}
                    />
                  ))}
                </ul>
              ) : (
              <ScrollX>
              <table className="kma-table text-xs [&_td]:!px-2 [&_th]:!px-2 [&_td]:whitespace-nowrap">
                <thead><tr><th>{t('common.client')}</th><th className="!text-right">{t('financeOverview.columns.orders')}</th><th className="!text-right">{t('financeOverview.columns.value')}</th><th className="!text-right">{t('financeOverview.columns.costs')}</th><th className="!text-right">{t('common.profit')}</th><th className="!text-right">{t('financeOverview.columns.owed')}</th></tr></thead>
                <tbody>
                  {(showAllClients ? byClient : byClient.slice(0, ROW_PREVIEW)).map(c => (
                    <tr key={c.key} className={c.clientId != null ? 'cursor-pointer' : ''} onClick={() => c.clientId != null && navigate(`/clients/${c.clientId}`)}>
                      <td className="font-medium truncate max-w-[20rem]">{c.name}</td>
                      <td className="!text-right">{c.orders}</td>
                      <td className="!text-right font-mono tabular-nums" title={formatRp(c.value)}>{shortRp(c.value)}</td>
                      <td className="!text-right font-mono tabular-nums text-slate-500 dark:text-slate-400" title={c.costs ? formatRp(c.costs) : undefined}>{c.costs ? shortRp(c.costs) : <span className="text-amber-700 text-[11px] dark:text-amber-400" title={t('financeOverview.noKasBonLinked')}>{t('financeOverview.noneLinked')}</span>}</td>
                      <td className={`!text-right font-mono tabular-nums ${profitTone(c.profit, c.costs)}`} title={formatRp(c.profit)}>{shortRp(c.profit)} {c.costs > 0 && <span className="text-[10px] text-slate-500 dark:text-slate-400">{pct(c.profit, c.value)}</span>}</td>
                      <td className={`!text-right font-mono tabular-nums ${c.outstanding ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`} title={c.outstanding ? formatRp(c.outstanding) : undefined}>{c.outstanding ? shortRp(c.outstanding) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </ScrollX>
              )}
              {byClient.length > ROW_PREVIEW && (
                <button className="btn-ghost btn-sm mt-2" onClick={() => setShowAllClients(v => !v)}>
                  {showAllClients ? t('financeOverview.showLess') : t('financeOverview.showAllClients', { total: byClient.length })} <ChevronRight size={14} className={`transition-transform ${showAllClients ? '-rotate-90' : 'rotate-90'}`} />
                </button>
              )}
            </>
          )}
        </Card>
        <Card title={t('financeOverview.ordersProfit')} bodyClassName="p-5">
          {!periodStats.length ? <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('financeOverview.noOrdersInPeriod')}</p> : (
            <>
              {rowCards ? (
                <ul className="-mx-5 divide-y divide-slate-100 dark:divide-navy-800">
                  {(showAllOrders ? periodStats : periodStats.slice(0, ROW_PREVIEW)).map(s => (
                    <PhoneRow
                      key={s.order.id}
                      title={<><span className="font-mono text-xs">{s.order.id}</span> <span className="font-normal text-slate-500 dark:text-slate-400">{s.client}</span></>}
                      amount={shortRp(s.value)}
                      onOpen={() => navigate(`/orders/${encodeURIComponent(s.order.id)}`)}
                      sub={<>
                        <span>{t('financeOverview.columns.costs')} {s.costs ? <span className="font-mono">{shortRp(s.costs)}</span> : <span className="text-amber-700 dark:text-amber-400">{t('financeOverview.noneLinked')}</span>}</span>
                        <span className={profitTone(s.profit, s.costs)}>{t('common.profit')} <span className="font-mono">{shortRp(s.profit)}</span> {marginOf(s.profit, s.value, s.costs)}</span>
                        <span className="ml-auto">{t('financeOverview.columns.paid')} {pct(s.paid, s.value)}</span>
                      </>}
                    />
                  ))}
                </ul>
              ) : (
              <ScrollX>
              <table className="kma-table text-xs [&_td]:!px-2 [&_th]:!px-2 [&_td]:whitespace-nowrap">
                <thead><tr><th>{t('financeOverview.columns.order')}</th><th className="!text-right">{t('financeOverview.columns.value')}</th><th className="!text-right">{t('financeOverview.columns.costs')}</th><th className="!text-right">{t('common.profit')}</th><th className="!text-right">{t('financeOverview.columns.paid')}</th></tr></thead>
                <tbody>
                  {(showAllOrders ? periodStats : periodStats.slice(0, ROW_PREVIEW)).map(s => (
                    <tr key={s.order.id} className="cursor-pointer" onClick={() => navigate(`/orders/${encodeURIComponent(s.order.id)}`)}>
                      <td><span className="font-mono text-xs">{s.order.id}</span> <span className="text-xs text-slate-500 truncate dark:text-slate-400">{s.client}</span></td>
                      <td className="!text-right font-mono tabular-nums" title={formatRp(s.value)}>{shortRp(s.value)}</td>
                      <td className="!text-right font-mono tabular-nums text-slate-500 dark:text-slate-400" title={s.costs ? formatRp(s.costs) : undefined}>{s.costs ? shortRp(s.costs) : <span className="text-amber-700 text-[11px] dark:text-amber-400" title={t('financeOverview.noKasBonLinked')}>{t('financeOverview.noneLinked')}</span>}</td>
                      <td className={`!text-right font-mono tabular-nums ${profitTone(s.profit, s.costs)}`} title={formatRp(s.profit)}>{shortRp(s.profit)} {s.costs > 0 && <span className="text-[10px] text-slate-500 dark:text-slate-400">{pct(s.profit, s.value)}</span>}</td>
                      <td className="!text-right text-xs text-slate-500 dark:text-slate-400">{pct(s.paid, s.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </ScrollX>
              )}
              {periodStats.length > ROW_PREVIEW && (
                <button className="btn-ghost btn-sm mt-2" onClick={() => setShowAllOrders(v => !v)}>
                  {showAllOrders ? t('financeOverview.showLess') : t('financeOverview.showAllOrders', { total: periodStats.length })} <ChevronRight size={14} className={`transition-transform ${showAllOrders ? '-rotate-90' : 'rotate-90'}`} />
                </button>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  )
}

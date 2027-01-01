import { invoiceAmount, isFullInvoice as isFull } from '@/utils/invoiceAmount'
import { useState } from 'react'
import { Ban, CalendarClock, Check, FileText, Eye, Receipt, CircleCheck, RotateCcw, type LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { CrudPage } from '@/components/ui/CrudPage'
import { FilterChips } from '@/components/ui/FilterChips'
import { PictureTile } from '@/components/ui/PictureTile'
import type { TileLook } from '@/components/ui/tileLook'
import { PocketHead } from '@/components/finance/PocketHead'
import { formatRp } from '@/utils/money'
import { invoiceHooks, buktiKasHooks } from '@/hooks'
import { MarkPaidDialog } from '@/components/orders/MarkPaid'
import { useMarkPaid } from '@/hooks/useMarkPaid'
import { useDateLocale } from '@/i18n/dateLocale'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useListYear } from '@/hooks/useListYear'
import type { Invoice } from '@/types'
import { recordYear } from '@/utils/docNumber'
import { isPastDue } from '@/utils/orderStatus'
import { PresenceDots } from '@/components/presence/Presence'
import { invoiceTypeTag } from '@/utils/invoiceType'
import { paidByLines, stillOwed, overpaid } from '@/utils/paidInParts'

// Colour by meaning: unpaid is in progress (blue), red only once it's past
// its due date, paid is done (green).
// An invoice cancelled with its order is struck off (grey), under All only.
const statusBadge = (r: Invoice) => r.status === 'cancelled' ? 'badge-slate line-through decoration-slate-400' : r.status === 'paid' ? 'badge-green' : isPastDue(r) ? 'badge-red' : 'badge-blue'

// On a phone the same, as the colour and sign of the invoice's picture.
const signOf = (r: Invoice): { look: TileLook; mark: LucideIcon } =>
  r.status === 'paid' ? { look: 'sage', mark: Check } : r.status === 'cancelled' ? { look: 'sand', mark: Ban }
    : isPastDue(r) ? { look: 'red', mark: CalendarClock } : { look: 'violet', mark: FileText }

export function InvoiceListPage() {
  const { data, isLoading, isError, refetch } = invoiceHooks.useList()
  const del = invoiceHooks.useDelete()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
  const isMobile = useIsMobile()

  // Defaults to Unpaid (the receivables). Kept in sessionStorage so it survives
  // opening an invoice and coming back.
  const [statusFilter, setStatusFilterState] = useState<'unpaid' | 'paid' | 'all'>(() => {
    try {
      const saved = sessionStorage.getItem('invoice-status-filter')
      if (saved === 'unpaid' || saved === 'paid' || saved === 'all') return saved
    } catch { /* ignore */ }
    return 'unpaid'
  })
  const setStatusFilter = (value: 'unpaid' | 'paid' | 'all') => {
    setStatusFilterState(value)
    try { sessionStorage.setItem('invoice-status-filter', value) } catch { /* private mode / quota — filter just won't persist */ }
  }
  // This year's, and what earlier years' clients still owe.
  const { rows, years } = useListYear(data ?? [], {
    yearOf: inv => recordYear(inv.tanggal, inv.id),
    open: inv => inv.status === 'unpaid',
    carriedName: year => t('years.carried.invoices', { year }),
  })
  const filteredData = rows.filter(inv => statusFilter === 'all' || inv.status === statusFilter)

  const countOf = (f: 'unpaid' | 'paid' | 'all') => rows.filter(inv => f === 'all' || inv.status === f).length

  const typeBadge = (r: Invoice) => (
    <span className={`badge ${invoiceTypeTag(r.type)}`}>
      {isFull(r) ? t('invoiceList.fullInvoice') : r.type === 'dp' ? t('common.downPayment') : 'Pelunasan'}
    </span>
  )

  const statusLabel = (r: Invoice) =>
    r.status === 'cancelled' ? t('dashboardKpi.paymentStatus.cancelled') : r.status === 'paid' ? t('common.paid') : isPastDue(r) ? t('dashboardKpi.paymentStatus.overdue') : t('common.unpaid')

  // Invoices paid by a Bukti Kas line: unpaid again only by unlinking it there.
  const { data: buktiKas = [] } = buktiKasHooks.useList()
  const paidByBuktiKas = (id: string) => buktiKas.find(b => b.invoice_id === id)?.header_id ?? null
  // Being paid in instalments (Bukti Kas lines short of its amount so far):
  // what's left shows under the amount, and the rest is recorded there too,
  // so it isn't marked paid from here.
  const byLines = paidByLines(buktiKas)
  const partPaid = (r: Invoice) => r.status === 'unpaid' && (byLines.get(r.id) ?? 0) > 0

  // Marking paid asks the date it was paid (today unless changed); marking
  // unpaid clears it, so a paid date always means paid.
  const owing = rows.filter(r => r.status === 'unpaid')
  const late = owing.filter(isPastDue).length
  const markPaid = useMarkPaid()
  const [payFor, setPayFor] = useState<Invoice | null>(null)
  const toggleStatus = (row: Invoice) => {
    if (row.status === 'paid') { markPaid.unpaid(row); return }
    setPayFor(row)
  }

  // The status badge, a button to mark paid / unpaid. A cancelled one isn't
  // marked paid from here: reactivate its order.
  const statusCell = (r: Invoice) => r.status === 'paid' && paidByBuktiKas(r.id) ? (
      <span className={`badge ${statusBadge(r)} min-w-16 justify-center`} title={t('invoiceList.paidByBuktiKas', { id: paidByBuktiKas(r.id) })}>{statusLabel(r)}</span>
    ) : partPaid(r) ? (
      <span className={`badge ${statusBadge(r)} min-w-16 justify-center`} title={t('invoiceList.payingInParts')}>{statusLabel(r)}</span>
    ) : r.status === 'cancelled' ? (
      <span className={`badge ${statusBadge(r)} min-w-16 justify-center`} title={t('invoiceList.cancelledTitle')}>{statusLabel(r)}</span>
    ) : (
      <button
        type="button"
        className={`badge ${statusBadge(r)} cursor-pointer hover:opacity-75 transition-opacity min-w-16 justify-center tap`}
        onClick={() => toggleStatus(r)}
        disabled={markPaid.isPending}
        title={r.status === 'paid' ? t('invoiceList.markUnpaid') : t('invoiceList.markPaid')}
        // The badge is also the button: its name says what a click does.
        aria-label={`${statusLabel(r)} · ${r.status === 'paid' ? t('invoiceList.markUnpaid') : t('invoiceList.markPaid')}`}
      >
        {statusLabel(r)}
      </button>
    )

  return (
    <>
    <CrudPage<Invoice>
      title={t('invoiceList.title')}
      phoneHead={<PocketHead title={t('invoiceList.title')} back={{ to: '/orders', label: t('orders.backToOrders') }} picture="invoice" amount={formatRp(owing.reduce((n, r) => n + stillOwed(r, data ?? [], byLines), 0))}
        note={owing.length ? [t('dashboardKpi.unpaidInvoices', { count: owing.length }), late && t('phoneHome.overdue', { count: late })].filter(Boolean).join(' · ') : t('phoneOrders.allPaid')} />}
      tableLead
      phoneLead={(r, size) => <PictureTile name="invoice" {...signOf(r)} size={size} />}
      icon={FileText}
      data={filteredData}
      years={years}
      isLoading={isLoading}
      isError={isError}
      onRetry={refetch}
      searchKeys={['id', 'kepada_yth', 'order_id']}
      // A search found nothing in Belum Lunas while the paid invoice was
      // there under Lunas: the ones the filter hides are counted, a tap away.
      searchHint={query => {
        if (statusFilter === 'all') return null
        const q = query.toLowerCase()
        const hidden = rows.filter(inv => inv.status !== statusFilter &&
          [inv.id, inv.kepada_yth, inv.order_id].some(v => String(v ?? '').toLowerCase().includes(q))).length
        if (!hidden) return null
        return { text: t('invoiceList.hiddenByFilter', { count: hidden }), action: t('invoiceList.showAll'), onAction: () => setStatusFilter('all') }
      }}
      filterBar={<FilterChips label={t('qOrders.invoiceFilter')} value={statusFilter} all="all" onChange={setStatusFilter}
        chips={([['unpaid', 'violet', FileText], ['paid', 'sage', Check], ['all', undefined, undefined]] as const).map(([f, look, icon]) => ({ value: f, label: t(`invoiceList.filters.${f}`), count: countOf(f), look, icon }))} />}
      columns={[
        { header: t('common.invoiceNo'), key: 'id', card: 'meta',
          cardRender: r => <span className="whitespace-nowrap"><span className="id-chip font-mono">{r.id}</span><PresenceDots kind="invoice" id={r.id} /></span>,
          // Its kind (DP, Pelunasan, full) under the number, as on the
          // dashboard: a column of its own left the client's name a
          // narrow strip, three or four lines tall. (A phone's ⋯ details
          // list the kind on a line of its own.)
          render: r => (
            <div className="space-y-1">
              <span className="whitespace-nowrap"><span className="id-chip font-mono">{r.id}</span><PresenceDots kind="invoice" id={r.id} /></span>
              {!isMobile && <div>{typeBadge(r)}</div>}
            </div>
          ) },
        { header: t('common.orderId'), key: 'order_id',          secondary: true, wideOnly: true,
          render: r => <span className="font-mono text-xs whitespace-nowrap text-slate-500 dark:text-slate-400">{r.order_id}</span> },
        { header: t('common.client'), key: 'kepada_yth', card: 'title',
          // Upright tablet: the date under the client, its column left out.
          render: r => <>
            <span className="font-medium">{r.kepada_yth}</span>
            {r.tanggal && <span className="tablet-only text-xs whitespace-nowrap text-slate-500 dark:text-slate-400">{format(new Date(r.tanggal), 'dd MMM yyyy', { locale: dateLocale })}</span>}
          </> },
        { header: t('common.type'), key: 'type', secondary: true, mobileOnly: true, render: typeBadge },
        { header: t('dashboard.amountDue'), key: 'total', card: 'amount', align: 'right',
          // Sorts by what the column shows: what's due, not the order total.
          sortValue: r => invoiceAmount(r, data),
          // A phone card shows what's due alone: "of total …" beside it took
          // the client's name down to three lines. The ⋯ details keep it.
          // Being paid in instalments: what's left under it, as on a computer
          // (the card read as wholly unpaid until its ⋯ was opened).
          cardRender: r => partPaid(r)
            ? <span className="flex flex-col items-end"><span className="font-mono">{formatRp(invoiceAmount(r, data))}</span><span className="text-xs font-medium text-amber-700 dark:text-amber-400">{t('invoiceList.leftToPay', { amount: formatRp(stillOwed(r, data ?? [], byLines)) })}</span></span>
            : <span className="font-mono">{formatRp(invoiceAmount(r, data))}</span>,
          render: r => {
            // The unfiltered list, not filteredData: a Pelunasan's sibling DP
            // invoice may be 'paid' and hidden under the Unpaid filter, but
            // still needs to be found for the live amount (see invoiceAmount).
            const due = invoiceAmount(r, data)
            return (
              <div className="whitespace-nowrap">
                <span className="font-mono">{formatRp(due)}</span>
                {/* The total only when it differs from what's due (a DP or
                    Pelunasan is part of it); a full invoice's would repeat it. */}
                {due !== r.total && <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('invoiceList.ofTotal', { amount: formatRp(r.total) })}</div>}
                {partPaid(r) && <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400">{t('invoiceList.leftToPay', { amount: formatRp(stillOwed(r, data ?? [], byLines)) })}</div>}
                {/* Paid past its amount: the extra is the client's (their page puts it towards another invoice). */}
                {overpaid(r, data ?? [], byLines) > 0 && <div className="text-[11px] font-medium text-green-700 dark:text-green-400">{t('invoiceList.paidOver', { amount: formatRp(overpaid(r, data ?? [], byLines)) })}</div>}
                {/* Upright tablet: the status under the amount, its column left out. */}
                <div className="tablet-only mt-1">{statusCell(r)}</div>
              </div>
            )
          }},
        { header: t('common.date'), key: 'tanggal', card: 'meta', wideOnly: 'lg',
          render: r => r.tanggal ? <span className="whitespace-nowrap">{format(new Date(r.tanggal), 'dd MMM yyyy', { locale: dateLocale })}</span> : '—' },
        { header: t('common.status'), key: 'status', card: 'badge', wideOnly: 'lg',
          // The card shows a plain badge; marking paid is in its ⋯ details.
          cardRender: r => <span className={`badge ${statusBadge(r)}`}>{statusLabel(r)}</span>,
          // In a phone's ⋯ sheet, the day it was paid under the badge.
          render: r => (
            <span className="inline-flex flex-col items-start gap-0.5">
              {/* A phone's ⋯ sheet has Tandai lunas / belum lunas as named
                  actions, so its badge is only a badge: as a button it looked
                  like a label, and one tap changed the payment. */}
              {isMobile ? <span className={`badge ${statusBadge(r)}`}>{statusLabel(r)}</span> : statusCell(r)}
              {/* Why the sheet has no Tandai lunas: the rest goes on a Bukti Kas line. */}
              {isMobile && partPaid(r) && <span className="text-xs text-amber-700 dark:text-amber-400">{t('invoiceList.payingInParts')}</span>}
              {r.status === 'paid' && r.paid_date && (
                <span className="sm:hidden text-xs text-slate-500 dark:text-slate-400">{t('invoiceList.paidOn')} {format(new Date(r.paid_date), 'd MMM yyyy', { locale: dateLocale })}</span>
              )}
            </span>
          ) },
      ]}
      formTitle={() => ''}
      renderForm={() => null}
      onDelete={id => del.mutate(id)}
      // Paid by Bukti Kas lines: deleting it leaves that money paying nothing
      // (Undo brings it back), which the plain question didn't say.
      deleteMessage={r => byLines.get(r.id)
        ? t('invoiceList.deleteConfirmLinePaid', { id: r.id, amount: formatRp(byLines.get(r.id)!) })
        : t('invoiceList.deleteConfirm', { id: r.id })}
      // Invoices are made and edited from their order; the pencil opens it with the
      // right form.
      onEditClick={row => navigate(`/orders/${encodeURIComponent(row.order_id)}`, {
        state: { openInvoiceType: row.type },
      })}
      onAddClick={() => navigate('/orders')}
      undoDeletes
      rowHref={row => `/invoice/${encodeURIComponent(row.id)}`}
      paperLabel={t('invoiceList.viewInvoice')}
      rowActions={row => (
        <>
          {/* Phones: marking paid named in the ⋯ sheet, first. The status
              badge there does it too, but didn't look like a button. */}
          {isMobile && row.status === 'unpaid' && !partPaid(row) && (
            <button className="btn-ghost btn-sm !px-2" onClick={() => setPayFor(row)} disabled={markPaid.isPending}
              title={t('invoiceList.markPaid')} aria-label={t('invoiceList.markPaid')}>
              <CircleCheck className="w-3.5 h-3.5" />
            </button>
          )}
          {/* And back, named too (with Undo), unless a Bukti Kas line paid it. */}
          {isMobile && row.status === 'paid' && !paidByBuktiKas(row.id) && (
            <button className="btn-ghost btn-sm !px-2" onClick={() => toggleStatus(row)} disabled={markPaid.isPending}
              title={t('invoiceList.markUnpaid')} aria-label={t('invoiceList.markUnpaid')}>
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          {/* (A phone's sheet has its own button to the paper.) */}
          {!isMobile && (
            <button
              className="btn-ghost btn-sm !px-2"
              onClick={() => navigate(`/invoice/${encodeURIComponent(row.id)}`)}
              title={t('invoiceList.viewInvoice')} aria-label={t('invoiceList.viewInvoice')}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            className="btn-ghost btn-sm !px-2"
            onClick={() => navigate(`/invoice/${encodeURIComponent(row.id)}/kwitansi`)}
            title={t('invoiceList.printKwitansi')} aria-label={t('invoiceList.printKwitansi')}
          >
            <Receipt className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    />
    {payFor && (
      <MarkPaidDialog invoice={payFor} saving={markPaid.isPending}
        onConfirm={date => { markPaid.paid(payFor, date); setPayFor(null) }}
        onClose={() => setPayFor(null)} />
    )}
    </>
  )
}

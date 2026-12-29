import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Download, History, Plus, Pencil, Search, Trash2, X } from 'lucide-react'
import { ConfirmDialog, Form, FormField } from '@/components/ui'
import { formatRp } from '@/utils/money'
import { Modal } from '@/components/ui/Modal'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { PhoneList, PhoneListHeading, PhoneRow } from '@/components/ui/phone'
import { HeadPanel, HEAD_AMOUNT, HEAD_META } from '@/components/ui/HeadPanel'
import { PocketHead } from '@/components/finance/PocketHead'
import { PhoneSearch } from '@/components/ui/PhoneSearch'
import { PhoneBar } from '@/components/layout/PhoneBar'
import { niceName } from '@/utils/niceName'
import { LoadingState, ErrorState } from '@/components/ui/Page'
import { useIsMobile } from '@/hooks/useIsMobile'
import { buktiKasHooks, orderHooks, invoiceHooks } from '@/hooks'
import { invoiceAmount } from '@/utils/invoiceAmount'
import { suggestNextBuktiKasId } from '@/utils/BuktiKasId'
import { HistoryDialog, HistoryLine } from '@/components/history/History'
import { NumberInUseDialog } from '@/components/finance/NumberInUseDialog'
import { todayISODate, formatDateShort, formatDay, localDay } from '@/utils/MonthUtils'
import { inPeriod, matchesSearch, orderLabel, previousPeriod, type Period } from '@/components/finance/ledgerModel'
import { PeriodPicker } from '@/components/finance/PeriodPicker'
import { currentPeriod, periodLabel, periodSlug } from '@/components/finance/period'
import { filtersFromParams } from '@/components/finance/ledgerParams'
import { buktiKasSheet, exportLedger } from '@/components/finance/ledgerExport'
import type { BuktiKasRow, Invoice } from '@/types'
import { onAmountPaste } from '@/utils/NumberFormat'
import { DOC_ID_PATTERN } from '@/utils/limits'
import { fullOrderId } from '@/utils/orderId'
import { overpaid, paidByLines } from '@/utils/paidInParts'

// Cash RECEIVED, grouped by Bukti Kas header the same way Kas Bon groups
// production/operation lines — see types/finance.ts's own comment for why
// this is a separate header type rather than a third `kind` on FinanceHeader.
// Simpler than the Kas Bon sheet (a card per Bukti Kas, no pasting from
// Excel), but with the same bar on top: the total, a search, the period and
// an Excel of what's shown.
const PERIOD_KEY = 'kma.buktiKas.period'

export function BuktiKasPage() {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const { data: rows = [], isLoading, isError, refetch } = buktiKasHooks.useList()
  const { data: orders = [] } = orderHooks.useList()
  const { data: invoices = [] } = invoiceHooks.useList()
  const del = buktiKasHooks.useDelete()

  const [formFor, setFormFor] = useState<{ headerId?: string } | null>(null)
  const [editingRow, setEditingRow] = useState<BuktiKasRow | null>(null)
  const [historyOf, setHistoryOf] = useState<string | null>(null)
  const [confirmDeleteRow, setConfirmDeleteRow] = useState<BuktiKasRow | null>(null)

  // The year by default (a handful a month at most); the way of looking is
  // remembered, the month or year itself always starts at today's.
  const [params] = useSearchParams()
  const [period, setPeriodState] = useState<Period>(() => {
    const asked = filtersFromParams(params).period
    if (asked) return asked
    try {
      const mode = localStorage.getItem(PERIOD_KEY)
      return currentPeriod(mode === 'month' || mode === 'all' ? mode : 'year')
    } catch { return currentPeriod('year') }
  })
  const setPeriod = (p: Period) => {
    setPeriodState(p)
    try { localStorage.setItem(PERIOD_KEY, p.mode) } catch { /* private mode: just not remembered */ }
  }
  const [search, setSearch] = useState(() => params.get('q') ?? '')
  const q = useDeferredValue(search).trim()
  // As on the Kas Bon sheet: while a month is shown, a search looks through
  // all of them.
  const allMonths = !!q && period.mode === 'month'

  // One card per header, newest first — each with its lines and their sum.
  const headers = useMemo(() => {
    const map = new Map<string, { header_id: string; date: string; description: string; rows: BuktiKasRow[] }>()
    for (const r of rows) {
      if (!map.has(r.header_id)) map.set(r.header_id, { header_id: r.header_id, date: r.date, description: r.description, rows: [] })
      map.get(r.header_id)!.rows.push(r)
    }
    return [...map.values()].sort((a, b) => b.date.localeCompare(a.date) || b.header_id.localeCompare(a.header_id))
  }, [rows])

  // A Bukti Kas is found by anything on it or on one of its lines, and then
  // shown whole: its total is the paper's.
  const shown = useMemo(() => headers.filter(h =>
    (allMonths || inPeriod(h.date, period)) &&
    (!q || matchesSearch([
      h.header_id, h.description, localDay(h.date), formatDateShort(h.date),
      ...h.rows.flatMap(r => [r.item_description, String(r.price), r.price.toLocaleString('id-ID'), orderLabel(orders, r.order_id), r.invoice_id ?? '']),
    ].join(' ').toLowerCase(), q))), [headers, allMonths, period, q, orders])
  const shownRows = useMemo(() => shown.flatMap(h => h.rows), [shown])
  const shownTotal = shownRows.reduce((n, r) => n + r.price, 0)
  const before = previousPeriod(period)

  // What a line does to its invoice. An instalment says so, with what's
  // still owed: "melunasi 028" under the first Rp 1 jt of 4 jt read as paid.
  const byLines = useMemo(() => paidByLines(rows), [rows])
  // Each invoice's newest line: the one that took it past its amount.
  const newestLine = useMemo(() => {
    const m = new Map<string, BuktiKasRow>()
    for (const r of rows) {
      if (!r.invoice_id) continue
      const cur = m.get(r.invoice_id)
      if (!cur || r.date > cur.date || (r.date === cur.date && r.id > cur.id)) m.set(r.invoice_id, r)
    }
    return m
  }, [rows])
  const pays = (r: BuktiKasRow) => {
    const inv = invoices.find(i => i.id === r.invoice_id)
    // Paid past its amount: the extra is the client's (see their page),
    // said on the line that went over.
    const extra = inv && newestLine.get(inv.id)?.id === r.id ? overpaid(inv, invoices, byLines) : 0
    if (inv && extra > 0) return { text: t('buktiKas.paysInvoiceOver', { id: r.invoice_id, extra: formatRp(extra) }), color: 'text-green-700 dark:text-green-400' }
    return !inv || inv.status === 'paid'
      ? { text: t('buktiKas.paysInvoice', { id: r.invoice_id }), color: 'text-green-700 dark:text-green-400' }
      : { text: t('buktiKas.paysInstalment', { id: r.invoice_id, left: formatRp(leftToPay(inv, invoices, rows)) }), color: 'text-amber-700 dark:text-amber-400' }
  }

  if (isLoading) return <LoadingState label={t('buktiKas.loading')} />
  if (isError) return <div className="p-4 md:p-6"><div className="card"><ErrorState what="Bukti Kas" onRetry={refetch} /></div></div>

  const download = () => exportLedger(`Bukti Kas ${allMonths ? 'all' : periodSlug(period)}`, [buktiKasSheet(shownRows, orders)])
  return (
    <div className={isMobile ? 'px-4 pb-6' : 'p-4 md:p-6 space-y-5'}>
      {isMobile ? (<>
        <PhoneBar>
          <ActionMenu label={t('common.actions')}>
            <button type="button" className="menu-item" disabled={!shown.length} onClick={download}><Download aria-hidden /> {t('ledger.export')}</button>
          </ActionMenu>
          <button type="button" className="bar-add ml-1" onClick={() => setFormFor({})} aria-label={t('common.addNew')} data-kbd="new"><Plus size={22} aria-hidden /></button>
        </PhoneBar>
        <PocketHead picture="cash" title={t('topbar.titles.buktiKas')} period={<PeriodPicker value={period} onChange={setPeriod} />} amount={formatRp(shownTotal)} note={`${shown.length} Bukti Kas`} />
        <div className="mt-4"><PhoneSearch label={t('buktiKas.search')} value={search} onChange={setSearch} /></div>
        {allMonths && <p role="status" className="px-1 pt-2 text-sm text-slate-600 dark:text-slate-300">{t('ledger.searchAllMonths', { period: periodLabel(period) })}</p>}
      </>) : (
        <HeadPanel look="sage" picture="cash"
          actions={<>
            <button className="btn-secondary" disabled={!shown.length} title={t('ledger.exportTitle')} aria-label={t('ledger.export')}
              onClick={download}>
              <Download size={15} aria-hidden /> {t('ledger.export')}
            </button>
            <button className="btn-primary" onClick={() => setFormFor({})} data-kbd="new" aria-keyshortcuts="n" title={t('shortcuts.withKey', { action: t('common.addNew'), key: 'N' })}>
              <Plus size={15} aria-hidden /> {t('common.addNew')}
            </button>
          </>}
          title={<>
            <p className={HEAD_AMOUNT}>{formatRp(shownTotal)}</p>
            <p className={HEAD_META}>{t('buktiKas.summary', { count: shown.length, period: allMonths ? t('ledger.allMonths') : periodLabel(period) })}</p>
          </>}
          foot={
            <div className="mt-4 flex flex-wrap items-center gap-2 dock:gap-2.5">
              <div className="relative flex-1 min-w-[12rem]">
                <Search size={15} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-300" />
                <input className="field !pl-9" data-kbd="search" aria-keyshortcuts="/" aria-label={t('buktiKas.search')}
                  placeholder={`${t('buktiKas.search')}   /`} value={search} onChange={e => setSearch(e.target.value)} />
                {search && <button className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600 hover:text-navy-900 dark:text-slate-300 dark:hover:text-white" onClick={() => setSearch('')} aria-label={t('ledger.clearSearch')}><X size={14} /></button>}
              </div>
              <PeriodPicker value={period} onChange={setPeriod} />
              {allMonths && <p className={`w-full ${HEAD_META}`}>{t('ledger.searchAllMonths', { period: periodLabel(period) })}</p>}
            </div>
          } />
      )}

      {headers.length === 0 ? (
        <div className="card p-10 text-center text-slate-500 text-sm dark:text-slate-400">
          {t('buktiKas.empty')}
        </div>
      ) : shown.length === 0 ? (
        <div className="card p-10 text-center text-slate-500 text-sm dark:text-slate-400">
          {q ? t('buktiKas.nothingMatches', { query: q }) : t('buktiKas.noneInPeriod', { period: periodLabel(period) })}
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {q && <button className="btn-secondary btn-sm" onClick={() => setSearch('')}><X size={14} aria-hidden /> {t('ledger.clearSearch')}</button>}
            {!q && before && <button className="btn-secondary btn-sm" onClick={() => setPeriod(before)}>{t('qFinance.ledger.showPeriod', { period: periodLabel(before) })}</button>}
            {period.mode !== 'all' && !allMonths && <button className="btn-secondary btn-sm" onClick={() => setPeriod({ ...period, mode: 'all' })}>{t('buktiKas.showAll')}</button>}
          </div>
        </div>
      ) : isMobile ? shown.map(h => (
        <section key={h.header_id} className="soft-card mt-3 overflow-hidden px-4 py-1.5">
          <PhoneListHeading name={niceName(h.description) || h.header_id} meta={`${h.header_id} · ${formatDay(h.date, allMonths || period.mode === 'all' || period.mode === 'range')}`}
            amount={h.rows.length > 1 ? formatRp(h.rows.reduce((n, r) => n + r.price, 0)) : undefined}
            add={{ label: t('buktiKas.addLineTo', { id: h.header_id }), run: () => setFormFor({ headerId: h.header_id }) }} />
          {/* Tap a line to change it (Delete is in its form). */}
          <PhoneList>
            {h.rows.map(r => (
              <PhoneRow key={r.id} name={niceName(r.item_description)} amount={formatRp(r.price)} onClick={() => setEditingRow(r)} opens="dialog"
                meta={r.invoice_id ? pays(r).text : r.order_id ? niceName(orderLabel(orders, r.order_id)) : null} />
            ))}
          </PhoneList>
        </section>
      )) : (
        <div className="space-y-4">
          {shown.map((h, hi) => {
            const total = h.rows.reduce((n, r) => n + r.price, 0)
            return (
              <div key={h.header_id} className="card overflow-hidden pb-2">
                {/* Number and date with the total on one line, the description
                    under them: inline, a long description wrapped the total onto
                    a line of its own on a phone. The add-line button says what it
                    does (it was a lone "+") and sits at the card's foot on a phone. */}
                <div className="flex items-start dock:items-center gap-x-3 gap-y-1 pl-5 pr-3 pt-3.5 pb-1.5">
                  <div className="min-w-0 flex-1 flex flex-col gap-1 dock:flex-row dock:flex-wrap dock:items-center dock:gap-x-2">
                    <span className="flex items-center gap-2 dock:contents">
                      <span className="id-chip font-mono">{h.header_id}</span>
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300 dock:order-last">{formatDateShort(h.date)}</span>
                    </span>
                    <span className="text-base text-navy-900 font-bold break-words dark:text-slate-50">{h.description}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-base font-bold text-navy-900 whitespace-nowrap dark:text-slate-50">{formatRp(total)}</span>
                    <button className="btn-ghost btn-sm !px-2" onClick={() => setHistoryOf(h.header_id)} aria-haspopup="dialog" title={t('history.dialogTitle', { id: h.header_id })} aria-label={t('history.dialogTitle', { id: h.header_id })}><History size={14} aria-hidden /></button>
                    <button className="btn-ghost btn-sm" onClick={() => setFormFor({ headerId: h.header_id })} title={t('buktiKas.addLineTitle')}>
                      <Plus size={14} aria-hidden /> {t('qFinance.buktiKas.addLine')}
                    </button>
                  </div>
                </div>

                  <div className="overflow-x-auto">
                    {/* Fixed column widths (from dock up), so Order and Amount
                        sit in the same place in every Bukti Kas down the page. */}
                    <table className="kma-table dock:table-fixed">
                      <colgroup><col /><col className="dock:w-[32%]" /><col className="dock:w-44" /><col className="dock:w-24" /></colgroup>
                      {/* The columns line up from card to card (fixed widths), so
                          their names show once, on the first card; the others
                          keep them for screen readers only. */}
                      <thead className={hi > 0 ? 'sr-only' : undefined}>
                        <tr><th>{t('buktiKas.description')}</th><th>{t('buktiKas.order')}</th><th className="!text-right">{t('buktiKas.amount')}</th><th><span className="sr-only">{t('common.actions')}</span></th></tr>
                      </thead>
                      <tbody>
                        {h.rows.map(r => (
                          <tr key={r.id}>
                            <td>{r.item_description}</td>
                            <td className="text-slate-500 text-xs dark:text-slate-400">
                              {r.order_id ? orderLabel(orders, r.order_id) : '—'}
                              {r.invoice_id && <div className={`mt-0.5 font-medium ${pays(r).color}`}>{pays(r).text}</div>}
                            </td>
                            <td className="text-right font-mono">{formatRp(r.price)}</td>
                            <td className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button className="btn-ghost btn-sm !px-2" onClick={() => setEditingRow(r)} title={t('common.edit')} aria-label={t('qFinance.buktiKas.editLine', { name: r.item_description })}><Pencil className="w-3.5 h-3.5" /></button>
                                <button className="btn-ghost btn-sm !px-1.5 hover:!text-red-600 dark:hover:!text-red-400" onClick={() => setConfirmDeleteRow(r)} title={t('common.delete')} aria-label={t('qFinance.buktiKas.deleteLine', { name: r.item_description })}><Trash2 className="w-3.5 h-3.5" /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
              </div>
            )
          })}
        </div>
      )}

      {formFor && (
        <BuktiKasLineForm
          headers={headers.map(h => ({ id: h.header_id, date: h.date, description: h.description }))}
          orders={orders}
          invoices={invoices}
          headerId={formFor.headerId}
          onClose={() => setFormFor(null)}
        />
      )}

      {historyOf && <HistoryDialog kind="bukti_kas" id={historyOf} onClose={() => setHistoryOf(null)} />}

      {editingRow && (
        <BuktiKasEditForm row={editingRow} orders={orders} invoices={invoices} onClose={() => setEditingRow(null)}
          onDelete={() => setConfirmDeleteRow(editingRow)} />
      )}

      {confirmDeleteRow && (
        <ConfirmDialog
          message={t('buktiKas.deleteConfirm', { name: confirmDeleteRow.item_description, amount: formatRp(confirmDeleteRow.price), id: confirmDeleteRow.header_id })}
          // From the edit form: deleting closes it too; Batal goes back to it
          // with the edits still there.
          onConfirm={() => { del.mutate(confirmDeleteRow.id); setConfirmDeleteRow(null); setEditingRow(null) }}
          onCancel={() => setConfirmDeleteRow(null)}
        />
      )}
    </div>
  )
}

// New Bukti Kas (or another line on an existing one) — header fields only
// editable when starting a new one; adding to an existing Bukti Kas reuses
// its date/description as-is, same convention as Kas Bon's "add a line".
function BuktiKasLineForm({ headers, orders, invoices, headerId: existingId, onClose }: {
  headers: { id: string; date: string; description: string }[]
  orders: { id: string; company?: string | null }[]
  invoices: Invoice[]
  headerId?: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const existing = existingId ? headers.find(h => h.id === existingId) : undefined
  const create = buktiKasHooks.useCreate()
  const [date, setDate] = useState(existing?.date ?? todayISODate())
  const [id, setId] = useState(existing?.id ?? suggestNextBuktiKasId(headers))
  const [idTouched, setIdTouched] = useState(!!existing)
  const [description, setDescription] = useState(existing?.description ?? '')
  const [itemDescription, setItemDescription] = useState('')
  const [price, setPrice] = useState('')
  const [orderId, setOrderId] = useState('')
  const [invoiceId, setInvoiceId] = useState('')
  // The amount is exactly what the order's one unpaid invoice asks: that's
  // the invoice it pays, picked (and shown) until changed by hand.
  const [invoiceTouched, setInvoiceTouched] = useState(false)
  const { data: allLines = [] } = buktiKasHooks.useList()
  useDropOtherOrdersInvoice(orderId, orders, invoices, invoiceId, setInvoiceId)
  useEffect(() => {
    if (invoiceTouched) return
    const unpaid = invoices.filter(i => i.order_id === orderId.trim() && i.status === 'unpaid')
    // What's left on it: an instalment already paid comes off.
    const match = unpaid.length === 1 && Number(price) > 0 && leftToPay(unpaid[0], invoices, allLines) === Number(price) ? unpaid[0].id : ''
    setInvoiceId(match)
  }, [orderId, price, invoices, invoiceTouched, allLines])

  const changeDate = (value: string) => {
    setDate(value)
    if (!idTouched && value) setId(suggestNextBuktiKasId(headers, Number(value.slice(0, 4))))
  }
  // As on Kas Bon: a suggested number someone else has just used moves on to
  // the next one, and a typed one that's taken is asked about on saving.
  useEffect(() => {
    if (existing || idTouched || create.isPending || !headers.some(h => h.id === id)) return
    setId(suggestNextBuktiKasId(headers, Number(date.slice(0, 4)) || undefined))
  }, [headers, existing, idTouched, create.isPending, id, date])
  const [askInUse, setAskInUse] = useState(false)
  const taken = existing ? undefined : headers.find(h => h.id === id.trim())
  const nextId = suggestNextBuktiKasId(headers, Number(date.slice(0, 4)) || undefined)

  // Empty fields and an amount of 0 are caught by the Form, under each field.
  const submit = (as?: { id: string }) => {
    if (taken && !as) { setAskInUse(true); return }
    setAskInUse(false)
    const headerIdTrimmed = as?.id ?? id.trim().toUpperCase()
    const priceNum = Number(price)
    create.mutate({
      header_id: headerIdTrimmed, date, description: (description.trim() || itemDescription.trim()).toUpperCase(),
      item_description: itemDescription.trim().toUpperCase(), price: Math.round(priceNum),
      // A number that isn't an order is refused by the server ("Pesanan 012
      // tidak ada"), as on Kas Bon, rather than quietly saved without one.
      order_id: fullOrderId(orderId, orders) || null,
      invoice_id: invoiceId || null,
    }, { onSuccess: onClose })
  }

  return (
    <Modal title={existing ? t('buktiKas.addLineTo', { id: existing.id }) : t('buktiKas.addBuktiKas')} onClose={onClose}>
      {askInUse && taken && (
        <NumberInUseDialog doc="Bukti Kas" taken={taken} nextId={nextId} onClose={() => setAskInUse(false)}
          onUseNext={() => { setId(nextId); submit({ id: nextId }) }} onAddTo={() => submit({ id: taken.id })} />
      )}
      <Form onSubmit={() => submit()} className="space-y-4">
        {!existing && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label={t('buktiKas.number')} required invalid={t('serverErrors.badDocId')}>
              <input className="field font-mono" pattern={DOC_ID_PATTERN}
                maxLength={40} value={id} onChange={e => { setId(e.target.value.toUpperCase()); setIdTouched(true) }} />
            </FormField>
            <FormField label={t('common.date')} required>
              <input className="field" type="date" value={date} onChange={e => changeDate(e.target.value)} />
            </FormField>
            <div className="col-span-1 sm:col-span-2">
              <FormField label={t('buktiKas.descriptionOptional')}>
                <input className="field" placeholder={t('buktiKas.descriptionPlaceholder')} value={description}
                  onChange={e => setDescription(e.target.value.toUpperCase())} />
              </FormField>
            </div>
          </div>
        )}
        <FormField label={t('buktiKas.receivedFor')} required>
          <input className="field"
            placeholder={t('buktiKas.receivedForPlaceholder')} value={itemDescription}
            onChange={e => setItemDescription(e.target.value.toUpperCase())} />
        </FormField>
        <FormField label={t('buktiKas.amountRp')} required invalid={t('formCheck.moreThanZero', { field: t('buktiKas.amountRp') })}>
          <input className="field font-mono" pattern=".*[1-9].*"
            inputMode="numeric" value={price ? Number(price).toLocaleString('id-ID') : ''}
            onChange={e => setPrice(e.target.value.replace(/\D/g, '').slice(0, 12))} onPaste={onAmountPaste(d => setPrice(d.slice(0, 12)))} />
        </FormField>
        <FormField label={t('buktiKas.orderOptional')}>
          <input className="field font-mono text-sm" placeholder={t('buktiKas.orderPlaceholder')} list="bukti-kas-order-list"
            value={orderId} onChange={e => setOrderId(e.target.value.toUpperCase())} onBlur={() => setOrderId(v => fullOrderId(v, orders))} />
          <datalist id="bukti-kas-order-list">
            {orders.slice(-300).reverse().map(o => <option key={o.id} value={o.id}>{o.company ?? ''}</option>)}
          </datalist>
        </FormField>
        <PaysInvoice orderId={orderId} invoices={invoices} value={invoiceId} current={null} price={price}
          onChange={(id, amount) => { setInvoiceTouched(true); setInvoiceId(id); if (id && !price) setPrice(String(amount)) }} />
        <div className="form-actions flex gap-2">
          <button type="submit" className="btn-primary" disabled={create.isPending}>
            {create.isPending ? t('common.saving') : t('finance.budgets.add')}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </Form>
    </Modal>
  )
}

// Editing one existing line — description/amount/order only; the header's
// own date/description change from the header card itself, not here (same
// split OrderDetailPage/DeliveryItemsManager use elsewhere in this app).
function BuktiKasEditForm({ row, orders, invoices, onClose, onDelete }: {
  row: BuktiKasRow
  orders: { id: string; company?: string | null }[]
  invoices: Invoice[]
  onClose: () => void
  /** Asks first (the page's confirm); on a phone this is the line's only delete. */
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const update = buktiKasHooks.useUpdate()
  const [itemDescription, setItemDescription] = useState(row.item_description)
  const [price, setPrice] = useState(String(row.price))
  const [orderId, setOrderId] = useState(row.order_id ?? '')
  const [invoiceId, setInvoiceId] = useState(row.invoice_id ?? '')
  useDropOtherOrdersInvoice(orderId, orders, invoices, invoiceId, setInvoiceId)

  const submit = () => {
    const priceNum = Number(price)
    update.mutate({
      id: row.id,
      fields: {
        description: itemDescription.trim().toUpperCase(), price: Math.round(priceNum),
        order_id: fullOrderId(orderId, orders) || null,
        invoice_id: invoiceId || null,
      },
    }, { onSuccess: onClose })
  }

  return (
    <Modal title={t('buktiKas.editLineOn', { id: row.header_id })} onClose={onClose}>
      <Form onSubmit={submit} className="space-y-4">
        <FormField label={t('buktiKas.receivedFor')} required>
          <input className="field"
            value={itemDescription} onChange={e => setItemDescription(e.target.value.toUpperCase())} />
        </FormField>
        <FormField label={t('buktiKas.amountRp')} required invalid={t('formCheck.moreThanZero', { field: t('buktiKas.amountRp') })}>
          <input className="field font-mono" pattern=".*[1-9].*"
            inputMode="numeric" value={price ? Number(price).toLocaleString('id-ID') : ''}
            onChange={e => setPrice(e.target.value.replace(/\D/g, '').slice(0, 12))} onPaste={onAmountPaste(d => setPrice(d.slice(0, 12)))} />
        </FormField>
        <FormField label={t('buktiKas.orderOptional')}>
          <input className="field font-mono text-sm" placeholder={t('buktiKas.orderPlaceholder')} list="bukti-kas-order-list-edit"
            value={orderId} onChange={e => setOrderId(e.target.value.toUpperCase())} onBlur={() => setOrderId(v => fullOrderId(v, orders))} />
          <datalist id="bukti-kas-order-list-edit">
            {orders.slice(-300).reverse().map(o => <option key={o.id} value={o.id}>{o.company ?? ''}</option>)}
          </datalist>
        </FormField>
        <PaysInvoice orderId={orderId} invoices={invoices} value={invoiceId} current={row.invoice_id} price={price} lineId={row.id}
          onChange={id => setInvoiceId(id)} />
        <HistoryLine kind="bukti_kas" id={row.header_id} />
        <div className="form-actions flex items-center gap-2">
          <button type="submit" className="btn-primary" disabled={update.isPending}>
            {update.isPending ? t('common.saving') : t('common.save')}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
          {/* As in the Kas Bon line editor: Delete last, in red, apart at the
              far end on a computer (on a phone the three share the row). */}
          <span className="hidden dock:block flex-1" />
          <button type="button" className="btn-ghost text-red-600 dark:text-red-400" onClick={onDelete}><Trash2 size={14} aria-hidden /> {t('common.delete')}</button>
        </div>
      </Form>
    </Modal>
  )
}

/** What's left to pay on an invoice: its amount less what other Bukti Kas
 *  lines have paid on it (instalments), leaving out the line being edited. */
/** A line moved to another order lets go of the invoice it paid: the list
 *  already showed "bukan pembayaran invoice" while the note still said it
 *  would mark 047 paid, and saving was refused ("belongs to order 036"). */
function useDropOtherOrdersInvoice(orderId: string, orders: { id: string }[], invoices: Invoice[], invoiceId: string, setInvoiceId: (id: string) => void) {
  useEffect(() => {
    const order = fullOrderId(orderId, orders)
    const inv = invoiceId ? invoices.find(i => i.id === invoiceId) : undefined
    if (inv && order && inv.order_id !== order) setInvoiceId('')
  }, [orderId, orders, invoices, invoiceId, setInvoiceId])
}

function leftToPay(inv: Invoice, invoices: Invoice[], lines: BuktiKasRow[], lineId?: number) {
  const paid = lines.reduce((n, l) => n + (l.invoice_id === inv.id && l.id !== lineId ? l.price : 0), 0)
  return Math.max(0, invoiceAmount(inv, invoices) - paid)
}

/** Which of the order's invoices this cash pays, if any. Only unpaid ones
 *  are offered (and the one it already pays). A line for less than what's
 *  left is an instalment: the invoice stays unpaid until the lines paying it
 *  add up to its amount, and each counts as cash in on its own date. The
 *  line that completes it marks it paid, dated its Bukti Kas. */
function PaysInvoice({ orderId, invoices, value, current, price, lineId, onChange }: {
  orderId: string
  invoices: Invoice[]
  value: string
  current: string | null
  price: string
  /** The line being edited: its own amount isn't an earlier instalment. */
  lineId?: number
  onChange: (invoiceId: string, left: number) => void
}) {
  const { t } = useTranslation()
  const { data: lines = [] } = buktiKasHooks.useList()
  const own = invoices.filter(i => i.order_id === orderId && (i.status === 'unpaid' || i.id === current))
  if (!orderId || (!own.length && !value)) return null
  const chosen = invoices.find(i => i.id === value)
  const left = (i: Invoice) => leftToPay(i, invoices, lines, lineId)
  const paying = Number(price) || 0
  const rest = chosen ? left(chosen) - paying : 0
  return (
    <FormField label={t('buktiKas.paysInvoiceLabel')}>
      <select className="field" value={value} onChange={e => {
        const inv = invoices.find(i => i.id === e.target.value)
        onChange(e.target.value, inv ? left(inv) : 0)
      }}>
        <option value="">{t('buktiKas.paysNothing')}</option>
        {own.map(i => (
          <option key={i.id} value={i.id}>
            {i.id} · {i.type === 'pelunasan' ? 'Pelunasan' : (i.down_payment ?? 0) === 0 ? 'Invoice' : 'DP'} · {formatRp(invoiceAmount(i, invoices))}
            {left(i) < invoiceAmount(i, invoices) ? ` · ${t('invoiceList.leftToPay', { amount: formatRp(left(i)) })}` : ''}
          </option>
        ))}
      </select>
      {chosen && paying > 0 && rest > 0 ? (
        <p role="status" className="text-xs mt-1 font-medium text-amber-700 dark:text-amber-400">
          {t('buktiKas.paysPart', { id: chosen.id, rest: formatRp(rest) })}
        </p>
      ) : chosen && paying > 0 && rest < 0 ? (
        <p role="status" className="text-xs mt-1 font-medium text-amber-700 dark:text-amber-400">
          {t('buktiKas.paysOver', { id: chosen.id, over: formatRp(-rest) })}
        </p>
      ) : (
        <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
          {chosen ? t('buktiKas.paysHint', { id: chosen.id }) : t('buktiKas.paysNothingHint')}
        </p>
      )}
    </FormField>
  )
}

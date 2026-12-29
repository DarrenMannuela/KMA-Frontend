import { useState, useEffect, useRef, useMemo, Fragment } from 'react'
import { itemNumbersProblem, MAX_QTY } from '@/utils/limits'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, FileText, Flag, Copy, Pencil, Trash2, PackageSearch, ChevronDown, ChevronRight, CornerDownRight, Ban, RotateCcw, Repeat, ClipboardList, MessageCircle } from 'lucide-react'
import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { ConfirmDialog, Form, FormField, UppercaseField } from '@/components/ui'
import { formatRp } from '@/utils/money'
import { groupDigits, onAmountPaste } from '@/utils/NumberFormat'
import { markSaved } from '@/utils/markSaved'
import { LoadingState, ErrorState } from '@/components/ui/Page'
import { useIsMobile } from '@/hooks/useIsMobile'
import { backToList } from '@/hooks/useListView'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { orderHooks, itemHooks, clientItemHooks, clientItemPriceHooks, useOrderRemainingItems, useOrderStandings, useShippedWarning, useOrderDeleteMessage, buktiKasHooks, quotationHooks, clientContactHooks, useItemPhotos } from '@/hooks'
import { paidByLines, stillOwed } from '@/utils/paidInParts'
import { itemsApi, invoicesApi, ordersApi } from '@/api'
import { friendlyError } from '@/utils/friendlyError'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Item, CreateItemRequest, Invoice } from '@/types'
import { invoiceAmount, isFullInvoice } from '@/utils/invoiceAmount'
import { orderPaymentStatus } from '@/utils/orderStatus'
import { orderUpdateMessage, primaryContactPhone, waLink } from '@/utils/whatsapp'
import { GenerateInvoiceForm } from './GenerateInvoiceForm'
import { MarkPaidDialog } from '@/components/orders/MarkPaid'
import { useMarkPaid } from '@/hooks/useMarkPaid'
import { useMarkDelivered } from '@/hooks/useMarkDelivered'
import { useDeadline } from '@/hooks/useDeadline'
import { useInvoiceState } from '@/hooks/useInvoiceState'
import { Modal } from '@/components/ui/Modal'
import { OrderCosts } from '@/components/finance/OrderCosts'
import { OrderJourney } from '@/components/orders/OrderJourney'
import { OrderForm } from '@/components/orders/OrderForm'
import { DeadlineText } from '@/components/orders/OrderStage'
import { ItemThumb } from '@/components/orders/ItemThumb'
import { ShippedNote } from '@/components/orders/ShippedNote'
import { PhoneOrderBilling, PhoneOrderHead, PhoneOrderItems } from '@/components/orders/PhoneOrder'
import { STAGE_LOOK, invoiceLook } from '@/components/orders/stageLook'
import { HeadPanel, HEAD_AMOUNT, HEAD_LINK, HEAD_META, HEAD_PILL, HEAD_TITLE } from '@/components/ui/HeadPanel'
import { PictureTile } from '@/components/ui/PictureTile'
import { SOLID } from '@/components/ui/tileLook'
import { PhoneBar } from '@/components/layout/PhoneBar'
import { garmentOf, mostlyOf } from '@/components/ui/garments'
import { PhoneCard } from '@/components/ui/phone'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { PhotoViewer } from '@/components/ui/PhotoViewer'
import { useGroupedNumberField } from '@/hooks/useGroupedNumberField'
import { priceForYear } from '@/utils/PriceHistory'
import { changedFields } from '@/utils/changedFields'
import { usePresenceHere } from '@/utils/presence'
import { PresenceNotice } from '@/components/presence/Presence'
import { HistoryPanel } from '@/components/history/History'

function ItemForm({
  orderId,
  clientId,
  orderYear,
  editing,
  prefill,
  orderItems,
  paidInvoice,
  onClose,
}: {
  orderId: string
  clientId: number | null
  orderYear: number
  editing: Item | null
  prefill?: Item
  /** The order's items, to compare a price with the same item's other lines. */
  orderItems: Item[]
  /** A paid invoice whose amount follows the items (a COD, a Pelunasan). */
  paidInvoice: Invoice | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const create = itemHooks.useCreate()
  const update = itemHooks.useUpdate()

  // Only fetched when the order is actually linked to a client — an
  // unlinked order just skips straight to the free-text fields below.
  const { data: catalogue = [] } = clientItemHooks.useByClient(clientId ?? undefined)
  const { data: pricesGrouped = {} } = clientItemPriceHooks.useGrouped()

  // The catalogue price for the order's year, not one already set for next year.
  const latestPriceFor = (clientItemId: number) => priceForYear(pricesGrouped[String(clientItemId)] ?? [], orderYear)?.price

  // The picked catalogue entry, only to keep the select controlled: the fields
  // it fills stay editable.
  const [catalogueItemId, setCatalogueItemId] = useState<number | ''>('')

  const [form, setForm] = useState<Omit<CreateItemRequest, 'sub_total'>>({
    order_id:  orderId,
    item_name: editing?.item_name ?? prefill?.item_name ?? '',
    size:      editing?.size      ?? prefill?.size      ?? '',
    amount:    editing?.amount    ?? prefill?.amount    ?? 1,
    price:     editing?.price     ?? prefill?.price     ?? 0,
  })

  const handlePickCatalogueItem = (idStr: string) => {
    if (!idStr) { setCatalogueItemId(''); return }
    const id = Number(idStr)
    const item = catalogue.find(c => c.id === id)
    if (!item) return
    setCatalogueItemId(id)
    const price = latestPriceFor(id)
    // Uppercase like typed entries: the backend merges duplicate items by exact
    // name and size.
    setForm(p => ({
      ...p,
      item_name: item.item_name.toUpperCase(),
      size: (item.size ?? '').toUpperCase(),
      price: price ?? p.price,
    }))
  }

  const subTotal = form.amount * form.price
  // Out of range (a quantity of 0, a price with a few zeros too many): said
  // under the fields, and Save waits.
  const numbersProblem = itemNumbersProblem(form.amount, form.price)
  // Said under the field it's about (a price over the limit was said under
  // the Subtotal).
  const qtyOutOfRange = form.amount > MAX_QTY
  const priceProblem = numbersProblem && form.amount >= 1 && !qtyOutOfRange ? numbersProblem : null
  const priceField = useGroupedNumberField(form.price, price => setForm(p => ({ ...p, price })))

  // A price far from what this item usually costs (a zero too many or too
  // few): the client's catalogue price for the item and size, or else what
  // the order's other lines of the same item cost. Said under the field; it
  // can still be saved, since a one-off price is allowed.
  const priceReference = useMemo(() => {
    const name = form.item_name.trim().toUpperCase()
    if (!name) return null
    const size = (form.size ?? '').trim().toUpperCase()
    const entry = catalogue.find(c => c.item_name.trim().toUpperCase() === name && (c.size ?? '').trim().toUpperCase() === size)
    const fromCatalogue = entry ? priceForYear(pricesGrouped[String(entry.id)] ?? [], orderYear)?.price : undefined
    if (fromCatalogue && fromCatalogue > 0) return { price: fromCatalogue, from: 'catalogue' as const }
    const others = orderItems
      .filter(i => i.id !== editing?.id && i.item_name.trim().toUpperCase() === name && i.price > 0)
      .map(i => i.price)
      .sort((a, b) => a - b)
    if (!others.length) return null
    return { price: others[Math.floor(others.length / 2)], from: 'order' as const }
  }, [form.item_name, form.size, catalogue, pricesGrouped, orderYear, orderItems, editing?.id])
  const priceFarOff = !!priceReference && form.price > 0 &&
    (form.price >= priceReference.price * 5 || form.price * 5 <= priceReference.price)

  // "Add and add another": the form stays open, empty, for the next item
  // (adding an order's five items took five trips back to the button).
  const keepOpen = useRef(false)
  const formWrap = useRef<HTMLDivElement>(null)
  const [qtyText, setQtyText] = useState(String(form.amount || ''))
  const startNext = () => {
    setForm({ order_id: orderId, item_name: '', size: '', amount: 1, price: 0 })
    setQtyText('1')
    setCatalogueItemId('')
    // The item just added is saved: closing the empty form for the next one
    // shouldn't ask to discard it.
    markSaved(formWrap.current)
    requestAnimationFrame(() => formWrap.current?.querySelector<HTMLElement>('select, input')?.focus())
  }

  // Under what its DOs already carry: asked first.
  const shippedWarning = useShippedWarning()
  const [ask, setAsk] = useState<string | null>(null)

  const handleSubmit = (sure = false) => {
    const again = keepOpen.current
    keepOpen.current = false
    if (numbersProblem) return
    // A blank size is '' rather than null, so "no size" rows of the same item merge
    // (SQLite's unique index treats NULLs as distinct).
    const payload: CreateItemRequest = { ...form, size: form.size || '', sub_total: subTotal }
    if (editing) {
      // Only what changed: the server works sub_total out from the row as
      // it is now, so a price edited here and a quantity edited by someone
      // else both stand.
      const body = changedFields({ ...form, size: form.size || '' }, { ...editing, size: editing.size || '' })
      const warning = sure ? null : shippedWarning(editing, body)
      if (warning) { setAsk(warning); return }
      update.mutate({ id: editing.id, body }, { onSuccess: onClose })
    } else {
      // If this exact name+size+price already exists on the order, the
      // backend merges it into that row instead of creating a duplicate
      // (see PostItems' upsert) — no need to check for that here.
      create.mutate(payload, { onSuccess: again ? startNext : onClose })
    }
  }

  const busy = create.isPending || update.isPending

  return (
    <div ref={formWrap}>
    {ask && <ConfirmDialog message={ask} confirmLabel={t('shipped.save')} onConfirm={() => { setAsk(null); handleSubmit(true) }} onCancel={() => setAsk(null)} />}
    <Form onSubmit={() => handleSubmit()} className="space-y-4">
      {/* Its amount follows the items, though it's paid: said before the
          change, which used to grow a paid invoice without a word. */}
      {paidInvoice && (
        <p role="status" className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-300">
          {t('orders.itemForm.changesPaidInvoice', { id: paidInvoice.id })}
        </p>
      )}
      {prefill && !editing && (
        <div className="bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 text-xs text-blue-700 dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400">
          {t('orders.itemForm.duplicatedFrom', { name: prefill.item_name, size: prefill.size || t('orders.itemForm.noSize') })}
        </div>
      )}
      {catalogue.length > 0 && (
        <FormField label={t('orders.itemForm.pickFromCatalogue')}>
          <div className="relative">
            <PackageSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none dark:text-slate-500" />
            <select className="field pl-8" value={catalogueItemId} onChange={e => handlePickCatalogueItem(e.target.value)}>
              <option value="">{t('orders.itemForm.typeManually')}</option>
              {catalogue.map(c => (
                <option key={c.id} value={c.id}>{c.item_name}{c.size ? ` (${c.size})` : ''}</option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
            {t('orders.itemForm.catalogueHint')}
          </p>
        </FormField>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label={t('orders.itemForm.itemName')} required>
          <UppercaseField className="field" placeholder={t('orders.itemForm.itemNamePlaceholder')} value={form.item_name}
            onChange={v => setForm(p => ({ ...p, item_name: v }))} />
        </FormField>
        <FormField label={t('orders.itemForm.size')}>
          <UppercaseField className="field" placeholder={t('orders.itemForm.sizePlaceholder')} value={form.size ?? ''}
            onChange={v => setForm(p => ({ ...p, size: v }))} />
        </FormField>
        <FormField label={t('orders.itemForm.qty')} required invalid={t('formCheck.moreThanZero', { field: t('orders.itemForm.qty') })}>
          {/* Whole items only; onChange also filters pasted text. A typed 0
              stays on screen and is told "must be more than 0" (it used to
              vanish, and the field then said it was required). */}
          <input
            className="field"
            type="text"
            inputMode="numeric"
            pattern="\d*[1-9]\d*"
            value={qtyText}
            onChange={e => {
              // A minus stays, so "-2" is told "must be more than 0" rather
              // than quietly becoming 2.
              const minus = e.target.value.trim().startsWith('-') ? '-' : ''
              const digits = e.target.value.replace(/\D/g, '').slice(0, 7)
              setQtyText(minus + digits)
              // A refused "-2" counts as nothing, so the subtotal below
              // isn't shown for +2 while the field says it's wrong.
              setForm(p => ({ ...p, amount: digits === '' || minus ? 0 : Math.trunc(Number(digits)) }))
            }}
            // A pasted "3,5" is 3 items, and "1,000" a thousand: keeping
            // every digit made the first 35.
            onPaste={onAmountPaste(digits => {
              const n = digits.slice(0, 7)
              setQtyText(n)
              setForm(p => ({ ...p, amount: n === '' ? 0 : Number(n) }))
            })}
          />
          {qtyOutOfRange && <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{numbersProblem}</p>}
        </FormField>
        <FormField label={t('orders.itemForm.unitPrice')} required check={false}>
          <input className="field font-mono" type="text" inputMode="numeric"
            ref={priceField.ref}
            value={priceField.display}
            onChange={priceField.onChange} onPaste={priceField.onPaste} onBlur={priceField.onBlur} />
          {priceProblem && <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{priceProblem}</p>}
          {!priceProblem && priceFarOff && (
            <p role="status" className="text-xs text-amber-700 mt-1 dark:text-amber-400">
              {t(priceReference!.from === 'catalogue' ? 'orders.itemForm.farFromCatalogue' : 'orders.itemForm.farFromOrder', { price: formatRp(priceReference!.price) })}
            </p>
          )}
        </FormField>
      </div>
      <div className="bg-slate-50 rounded-lg px-4 py-3 flex justify-between dark:bg-navy-950">
        <span className="text-sm text-slate-500 dark:text-slate-400">{t('orders.itemForm.subtotal')}</span>
        <span className="font-mono font-semibold">{formatRp(subTotal)}</span>
      </div>
      {/* An empty quantity is said under its field on save (see Form);
          a number out of range is said above, and Save waits. */}
      <div className="form-actions flex gap-2">
        <button type="submit" className="btn-primary" disabled={busy || (!!numbersProblem && form.amount > 0)}>
          {busy ? t('common.saving') : editing ? t('orders.itemForm.updateItem') : t('orders.itemForm.addItem')}
        </button>
        {!editing && (
          <button type="submit" className="btn-secondary" disabled={busy || (!!numbersProblem && form.amount > 0)} onClick={() => { keepOpen.current = true }}>
            {t('orders.itemForm.addAnother')}
          </button>
        )}
        <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Form>
    </div>
  )
}

// Copy / Edit / Delete on an item line. Each names its item for a screen
// reader ("Ubah KEMEJA SERVER (M)"): a list of identical "Ubah" buttons
// didn't say which line they were for.
function ItemActions({ item, disabled, onCopy, onEdit, onDelete, className = '' }: {
  item: Item
  disabled: boolean
  onCopy: (item: Item) => void
  onEdit: (item: Item) => void
  onDelete: (item: Item) => void
  className?: string
}) {
  const { t } = useTranslation()
  const name = `${item.item_name}${item.size ? ` (${item.size})` : ''}`
  const btn = 'tap px-2 dock:px-1.5 dock:py-1 rounded-lg text-slate-600 text-sm dock:text-xs flex items-center gap-1.5 dock:gap-1 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10'
  return (
    <div className={`flex items-center ${className}`} onClick={e => e.stopPropagation()}>
      <button type="button" className={btn} onClick={() => onCopy(item)}
        title={t('orders.detail.duplicateTooltip')} aria-label={`${t('orders.detail.copy')} ${name}`}>
        <Copy size={12} aria-hidden /> <span className="label-roomy">{t('orders.detail.copy')}</span>
      </button>
      <button type="button" className={`${btn} hover:text-blue-600`} onClick={() => onEdit(item)}
        title={t('orders.detail.editTooltip')} aria-label={`${t('orders.detail.edit')} ${name}`}>
        <Pencil size={12} aria-hidden /> <span className="label-roomy">{t('orders.detail.edit')}</span>
      </button>
      <button type="button" className={`${btn} hover:text-red-600 disabled:opacity-50 dark:hover:text-red-400`} onClick={() => onDelete(item)}
        disabled={disabled} title={t('orders.detail.delete')} aria-label={`${t('orders.detail.delete')} ${name}`}>
        <Trash2 size={12} aria-hidden /> <span className="label-roomy">{t('orders.detail.delete')}</span>
      </button>
    </div>
  )
}

// ─── Payment panel ────────────────────────────────────────────────────────────
// Where the order's money stands, one tile per invoice (DP and Pelunasan, or
// the single full invoice), each with its own make/update button, so the
// items card above only deals with items.
function InvoiceTile({ label, invoice, allInvoices, actionLabel, onAction, locked = false }: {
  label: string
  invoice: Invoice | null
  allInvoices: Invoice[]
  actionLabel: string
  onAction: () => void
  /** The order is cancelled: nothing to generate or update. */
  locked?: boolean
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const stateOf = useInvoiceState()
  // Instalments paid through Bukti Kas so far, on an invoice not yet paid.
  const { data: lines = [] } = buktiKasHooks.useList()
  const left = invoice && invoice.status === 'unpaid' ? stillOwed(invoice, allInvoices, paidByLines(lines)) : null
  const inParts = invoice != null && left != null && left < invoiceAmount(invoice, allInvoices)

  const state = invoice ? stateOf(invoice) : null

  const sign = invoice ? invoiceLook(invoice) : { look: 'sand' as const, icon: undefined }

  return (
    <div className="flex min-w-0 flex-col rounded-2xl bg-[#f6f8fc] p-3.5 dark:bg-white/5">
      <div className="flex items-start gap-3">
        <PictureTile name="invoice" look={sign.look} mark={sign.icon} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-navy-900 dark:text-slate-50">{label}</p>
          {invoice ? (
            <button
              type="button"
              onClick={() => navigate(`/invoice/${encodeURIComponent(invoice.id)}`, { state: { backTo: location.pathname } })}
              className="tap font-mono text-sm text-navy-700 hover:underline dark:text-navy-200"
              title={t('orders.detail.payment.open')}
            >
              {invoice.id}
            </button>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('orders.detail.payment.notYet')}</p>
          )}
        </div>
      </div>
      {/* No paid/unpaid badge here: the line under the amount already says
          paid on, overdue, due or cancelled, and the card's own badge says
          where the order stands. */}
      {invoice && (
        <div className="mt-3">
          <p className="currency text-xl font-bold leading-7 text-navy-900 dark:text-white">{formatRp(invoiceAmount(invoice, allInvoices))}</p>
          {state && <p className={`text-xs ${state.className}`}>{state.text}</p>}
          {inParts && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{t('invoiceList.leftToPay', { amount: formatRp(left!) })}</p>}
        </div>
      )}
      {!locked && (
        <button type="button" className={`${invoice ? 'btn-secondary' : 'btn-primary'} btn-sm mt-3 justify-center`} onClick={onAction}>
          <FileText size={14} aria-hidden /> {actionLabel}
        </button>
      )}
    </div>
  )
}

function OrderPayment({ orderId, cancelled, hasItems, delivered, dpInvoice, pelunasanInvoice, allInvoices, onOpenForm }: {
  orderId: string
  cancelled: boolean
  /** Already delivered with no invoice yet: billing in one go (COD) comes
   *  first, as the order's journey says; before that, a DP. */
  delivered: boolean
  /** With no items yet an invoice would be for Rp 0: the line says to add
   *  the items first, and the buttons wait until there are some (an empty
   *  invoice could be made, and printed for Rp 0). */
  hasItems: boolean
  dpInvoice: Invoice | null
  pelunasanInvoice: Invoice | null
  allInvoices: Invoice[]
  onOpenForm: (type: 'dp' | 'pelunasan' | 'cod') => void
}) {
  const { t } = useTranslation()
  const status = orderPaymentStatus(orderId, allInvoices, cancelled)
  const full = !!dpInvoice && (dpInvoice.down_payment ?? 0) === 0

  return (
    <section className="card p-5 fade-up">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="section-title">{t('orders.detail.payment.title')}</h2>
        <span className={status.className}>{status.label}</span>
      </div>
      {!dpInvoice && pelunasanInvoice ? (
        // Billed with a Pelunasan only (no DP): it said "no invoice yet"
        // while the journey above showed the Pelunasan.
        <div className="grid">
          <InvoiceTile
            label="Pelunasan"
            invoice={pelunasanInvoice}
            allInvoices={allInvoices}
            actionLabel={t('orders.detail.updatePelunasanInvoice')}
            onAction={() => onOpenForm('pelunasan')}
            locked={cancelled}
          />
        </div>
      ) : !dpInvoice && cancelled ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('orders.detail.cancel.neverInvoiced')}</p>
      ) : !dpInvoice ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-stretch">
          <p className="text-sm text-slate-500 flex-1 dark:text-slate-400">{hasItems ? t('orders.detail.payment.noInvoice') : t('orders.detail.payment.noItemsYet')}</p>
          {hasItems && (
            <div className="flex flex-wrap gap-2 lg:flex-col [&>button]:justify-center">
              {(delivered ? ['cod', 'dp'] as const : ['dp', 'cod'] as const).map((type, i) => (
                <button key={type} className={i === 0 ? 'btn-primary' : 'btn-secondary'} onClick={() => onOpenForm(type)}>
                  <FileText size={14} aria-hidden /> {t(type === 'dp' ? 'orders.detail.generateDpInvoice' : 'orders.detail.generateCodInvoice')}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className={`grid gap-3 ${full ? '' : 'sm:grid-cols-2 lg:grid-cols-1'}`}>
          <InvoiceTile
            label={full ? t('orders.detail.payment.fullInvoice') : 'DP'}
            invoice={dpInvoice}
            allInvoices={allInvoices}
            actionLabel={full ? t('orders.detail.updateInvoice') : t('orders.detail.updateDpInvoice')}
            onAction={() => onOpenForm('dp')}
            locked={cancelled}
          />
          {!full && (cancelled && !pelunasanInvoice ? null : (
            <InvoiceTile
              label="Pelunasan"
              invoice={pelunasanInvoice}
              allInvoices={allInvoices}
              actionLabel={pelunasanInvoice ? t('orders.detail.updatePelunasanInvoice') : t('orders.detail.generatePelunasanInvoice')}
              onAction={() => onOpenForm('pelunasan')}
              locked={cancelled}
            />
          ))}
        </div>
      )}
    </section>
  )
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const orderId = decodeURIComponent(id ?? '')
  usePresenceHere('order', orderId || undefined)
  const isMobile = useIsMobile()
  // An upright tablet (under 1024px, beside the sidebar) gets the phone's
  // item cards too: the table left the name one word wide there, eleven
  // lines per item, with Hapus scrolled out of reach.
  const cardItems = useMediaQuery('(max-width: 1023px)') || isMobile
  // Four buttons beside the order's details need more room than that.
  const menuActions = useMediaQuery('(max-width: 1279px)') || isMobile
  const { t } = useTranslation()
  const dateLocale = useDateLocale()

  const { data: order, isLoading: orderLoading, isError: orderError, error: orderFetchError, refetch: refetchOrder } = orderHooks.useGet(orderId)
  // Once something has shipped, each line says how much of it has and
  // what's left (only the order's total "kirim sisa 30 pcs" said so before).
  const remainingItems = useOrderRemainingItems(orderId || null)
  const anyShipped = remainingItems.some(r => r.delivered > 0)
  // Quantities grouped like the amounts beside them ("1.000.000", not 1000000).
  const qty = (n: number) => groupDigits(String(n))
  // One line or a group of sizes (a phone's folded row says it for all its
  // sizes, so what's left shows without unfolding).
  const shippedNote = (...items: Item[]) => {
    if (!anyShipped) return null
    let shipped = 0, left = 0, found = false
    for (const item of items) {
      const r = remainingItems.find(x => x.item_name === item.item_name && (x.size ?? '') === (item.size ?? ''))
      if (!r) continue
      found = true
      shipped += Math.min(r.delivered, r.amount)
      left += r.remaining
    }
    // On a phone, only while some of it is still to go: the bar at the top
    // says the rest.
    if (!found || (isMobile && !left)) return null
    return (
      <ShippedNote shipped={shipped} left={left} delivered={!!order?.delivered_at} />
    )
  }
  const {
    data: orderItems = [],
    isLoading: itemsLoading, isError: itemsError, refetch: refetchItems,
  } = useQuery({
    queryKey: ['items', orderId],
    queryFn: () => itemsApi.getByOrder(orderId),
    enabled: !!orderId,
  })
  // A failed invoice fetch blocks the page: an empty list would offer to create
  // an invoice that already exists.
  const {
    data: allInvoices = [],
    isLoading: invoicesLoading, isError: invoicesError, refetch: refetchInvoices,
  } = useQuery({
    queryKey: ['invoices'],
    queryFn: () => invoicesApi.list(),
    enabled: !!orderId,
  })

  const orderInvoices = allInvoices.filter(inv => inv.order_id === orderId)
  const dpInvoice = orderInvoices.find(inv => inv.type === 'dp') ?? null
  const pelunasanInvoice = orderInvoices.find(inv => inv.type === 'pelunasan') ?? null
  // A paid invoice whose amount follows the items (a paid DP keeps what it
  // collected): changing an item changes it too, so the item form and the
  // delete question say so first.
  const paidItemsInvoice = [pelunasanInvoice, dpInvoice && isFullInvoice(dpInvoice) ? dpInvoice : null]
    .find(inv => inv?.status === 'paid') ?? null
  // A 0% DP is a full invoice: no DP wording, and no Pelunasan to collect.
  const dpIsFullPayment = !!dpInvoice && (dpInvoice.down_payment ?? 0) === 0

  const del = itemHooks.useDelete()
  const shippedWarning = useShippedWarning()
  // On a phone, whose list has no buttons on its rows, the order is deleted here.
  const delOrder = orderHooks.useDelete()
  const deleteMessage = useOrderDeleteMessage()
  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState(false)
  // Cancelling keeps the order (and what was paid and spent on it) but
  // takes its unpaid invoices out of what's owed; it can be reactivated.
  const qc = useQueryClient()
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const setCancelled = useMutation({
    mutationFn: (cancel: boolean) => ordersApi.update(orderId, (cancel
      ? { cancelled_at: new Date().toISOString(), cancel_reason: cancelReason.trim() || null }
      : { cancelled_at: null }) as Parameters<typeof ordersApi.update>[1]),
    onSuccess: (_d, cancel) => {
      // The order and its invoices both changed.
      for (const key of ['orders', 'invoice', 'invoices']) qc.invalidateQueries({ queryKey: [key] })
      setCancelOpen(false)
      setCancelReason('')
      toast.success(t(cancel ? 'orders.detail.cancel.done' : 'orders.detail.cancel.reactivated'))
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  })
  const [orderForm, setOrderForm] = useState<'edit' | 'repeat' | null>(null)
  const { standings } = useOrderStandings()
  const deadline = useDeadline()
  const { data: contacts = [] } = clientContactHooks.useByClient(order?.client_id ?? undefined)
  // The price offer it came from, if it did.
  const { data: quotations = [] } = quotationHooks.useList()
  const quotation = quotations.find(q => q.order_id === orderId)
  const photoOf = useItemPhotos(order?.client_id)
  const [viewing, setViewing] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Item | null>(null)
  const [duplicating, setDuplicating] = useState<Item | null>(null)
  const [invoiceFormType, setInvoiceFormType] = useState<'dp' | 'pelunasan' | 'cod' | null>(null)
  // Deleting an item asks first. One shared dialog, since rows are <tr>s.
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<Item | null>(null)
  // The journey's "Mark as paid" for the invoice being waited on.
  const markPaid = useMarkPaid()
  const [payFor, setPayFor] = useState<Invoice | null>(null)
  const delivered = useMarkDelivered()

  // Coming from the invoice list's pencil opens that invoice's form once.
  useEffect(() => {
    const openType = (location.state as { openInvoiceType?: 'dp' | 'pelunasan' } | null)?.openInvoiceType
    if (openType) {
      setInvoiceFormType(openType)
      navigate(location.pathname, { replace: true, state: null })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state])

  const total = orderItems.reduce((s, i) => s + i.sub_total, 0)

  // Items with the same name (one per size) collapse into one row, in the order
  // they were added.
  const itemGroups: { name: string; items: Item[] }[] = []
  const groupIndex = new Map<string, number>()
  for (const item of orderItems) {
    const idx = groupIndex.get(item.item_name)
    if (idx === undefined) {
      groupIndex.set(item.item_name, itemGroups.length)
      itemGroups.push({ name: item.item_name, items: [item] })
    } else {
      itemGroups[idx].items.push(item)
    }
  }
  // When some items fold (a ▸ before the name), a one-size item's name is
  // set in by the same width, so the names line up in one column.
  const nameInset = itemGroups.some(g => g.items.length > 1)

  // The photos the client's catalogue has of what's in the order.
  const photos = itemGroups.flatMap(g => { const src = photoOf(g.name); return src ? [{ id: g.name, src, title: g.name }] : [] })
  const openSpk = () => navigate(`/orders/${encodeURIComponent(orderId)}/spk`)

  // Collapsed by default — expanding is opt-in per group, keyed by
  // item_name. Only matters for groups with 2+ items; single-item groups
  // never look at this since they don't render a toggle at all.
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())
  const toggleGroup = (name: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  // A cancelled order's items are fixed (the server refuses changes too).
  const locked = !!order?.cancelled_at
  const openAdd = () => {
    setEditing(null)
    setDuplicating(null)
    setShowForm(true)
  }

  // On a computer the form opens inside the items card; it takes the focus,
  // so typing starts in it (picking from the catalogue first) and Esc or
  // Tab move on from there. On a phone it's a dialog, which does this itself.
  const inlineFormRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!showForm || isMobile) return
    inlineFormRef.current?.querySelector<HTMLElement>('select, input:not([type=hidden]), textarea')?.focus({ preventScroll: true })
  }, [showForm, isMobile, editing, duplicating])
  // When it closes (saved or cancelled) with the focus inside it, the focus
  // goes back to "Add item", ready for the next one, rather than to the top
  // of the page.
  const addItemRef = useRef<HTMLButtonElement>(null)
  const formWasOpen = useRef(false)
  useEffect(() => {
    if (showForm) { formWasOpen.current = true; return }
    if (!formWasOpen.current) return
    formWasOpen.current = false
    if (!isMobile && (!document.activeElement || document.activeElement === document.body)) addItemRef.current?.focus({ preventScroll: true })
  }, [showForm, isMobile])

  // The journey's "Add item": on a computer the form opens inside the items
  // card further down, so it's brought into view.
  const addFromJourney = () => {
    openAdd()
    if (!isMobile) setTimeout(() => document.getElementById('order-item-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
  }

  const openEdit = (item: Item) => {
    setEditing(item)
    setDuplicating(null)
    setShowForm(true)
  }

  const openDuplicate = (item: Item) => {
    setEditing(null)
    setDuplicating(item)
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
    setDuplicating(null)
  }

  if (orderLoading || itemsLoading || invoicesLoading) return <div className="p-4 md:p-6"><LoadingState label={t('orders.detail.loading')} /></div>
  // A failed fetch shows Retry, not "Order not found"; only the server
  // saying so (a 404: deleted, or an old link) shows that, with the way back.
  if (orderError || itemsError || invoicesError) {
    return (
      <div className="p-4 md:p-6">
        <ErrorState what={t('orders.detail.errorWhat')} onRetry={() => { refetchOrder(); refetchItems(); refetchInvoices() }} error={orderFetchError} back={{ to: '/orders' }} />
      </div>
    )
  }
  if (!order) return <div className="p-4 md:p-6"><ErrorState what={t('orders.detail.errorWhat')} notFound back={{ to: '/orders' }} /></div>

  // Word on the order for the client, ready to read over and send. With no
  // number on file, WhatsApp asks who it's for.
  const standing = standings.get(order.id)
  const tellClient = (() => {
    if (!standing || order.cancelled_at || !orderItems.length) return null
    const text = orderUpdateMessage(order, standing)
    return { text, href: waLink(primaryContactPhone(order.client_id, contacts), text) ?? `https://wa.me/?text=${encodeURIComponent(text)}` }
  })()

  // What can be done with the order as a whole, behind one ⋯.
  const menu = (<>
    <button type="button" className="menu-item min-h-[2.75rem]" onClick={() => setOrderForm('edit')}><Pencil size={16} aria-hidden /> {t('orders.formTitleEdit')}</button>
    {tellClient && <a href={tellClient.href} title={tellClient.text} target="_blank" rel="noopener noreferrer" className="menu-item min-h-[2.75rem]"><MessageCircle size={16} aria-hidden /> {t('calendar.tellClient')}</a>}
    {cardItems && orderItems.length > 0 && <button type="button" className="menu-item min-h-[2.75rem]" onClick={openSpk}><ClipboardList size={16} aria-hidden /> {t('spk.print')}</button>}
    {orderItems.length > 0 && <button type="button" className="menu-item min-h-[2.75rem]" onClick={() => setOrderForm('repeat')}><Repeat size={16} aria-hidden /> {t('repeatOrder.button')}</button>}
    {!order.cancelled_at && <button type="button" className="menu-item min-h-[2.75rem] !text-red-600 dark:!text-red-400" onClick={() => setCancelOpen(true)}><Ban size={16} aria-hidden /> {t('orders.detail.cancel.button')}</button>}
    {isMobile && <button type="button" className="menu-item !text-red-600 dark:!text-red-400" onClick={() => setConfirmDeleteOrder(true)}><Trash2 size={16} aria-hidden /> {t('orders.detail.deleteOrder')}</button>}
  </>)

  const journey = (
    <OrderJourney
      cancelledAt={order.cancelled_at ?? null}
      deliveredAt={order.delivered_at ?? null}
      orderId={order.id}
      orderDate={order.date}
      itemCount={orderItems.length}
      dpInvoice={dpInvoice}
      pelunasanInvoice={pelunasanInvoice}
      onAddItems={addFromJourney}
      onOpenInvoice={setInvoiceFormType}
      onMarkPaid={setPayFor}
      onMarkDelivered={() => delivered.ask(order)}
    />
  )

  const itemForm = (
    <ItemForm
      orderId={orderId}
      clientId={order.client_id}
      orderYear={order.date ? new Date(order.date).getFullYear() : new Date().getFullYear()}
      editing={editing}
      prefill={duplicating ?? undefined}
      orderItems={orderItems}
      paidInvoice={paidItemsInvoice}
      onClose={closeForm}
    />
  )

  // Everything that opens over the page, on a phone and a computer alike.
  const dialogs = (<>
      {orderForm && (
        <Modal title={orderForm === 'edit' ? t('orders.formTitleEdit') : t('repeatOrder.title', { id: order.id })} onClose={() => setOrderForm(null)}>
          <OrderForm
            editing={orderForm === 'edit' ? order : null}
            repeat={orderForm === 'repeat' ? { order, items: orderItems } : null}
            onClose={() => setOrderForm(null)}
            // Its number can be changed here: the page follows it.
            onSaved={saved => { if (saved.id !== order.id) navigate(`/orders/${encodeURIComponent(saved.id)}`, { replace: true }) }}
          />
        </Modal>
      )}

      {delivered.dialog}
      {deadline.dialog}
      {viewing && <PhotoViewer photos={photos} start={Math.max(0, photos.findIndex(p => p.id === viewing))} onClose={() => setViewing(null)} />}
      {payFor && (
        <MarkPaidDialog invoice={payFor} saving={markPaid.isPending}
          onConfirm={date => { markPaid.paid(payFor, date); setPayFor(null) }}
          onClose={() => setPayFor(null)} />
      )}

      {invoiceFormType && (
        <Modal
          title={
            invoiceFormType === 'cod'
              ? t('orders.detail.generateCodInvoice')
              : invoiceFormType === 'dp'
                ? (!dpInvoice ? t('orders.detail.generateDpInvoice') : dpIsFullPayment ? t('orders.detail.updateInvoice') : t('orders.detail.updateDpInvoice'))
                : (pelunasanInvoice ? t('orders.detail.updatePelunasanInvoice') : t('orders.detail.generatePelunasanInvoice'))
          }
          onClose={() => setInvoiceFormType(null)}
          size="lg"
        >
          <GenerateInvoiceForm
            order={order}
            items={orderItems}
            forcedType={invoiceFormType}
            // COD is saved as a 'dp' invoice too.
            existingInvoice={invoiceFormType === 'pelunasan' ? pelunasanInvoice : dpInvoice}
            prefillFrom={invoiceFormType === 'pelunasan' ? dpInvoice : null}
            clientId={order.client_id}
            onClose={() => setInvoiceFormType(null)}
          />
        </Modal>
      )}

      {cancelOpen && (
        <Modal title={t('orders.detail.cancel.title', { id: order.id })} onClose={() => setCancelOpen(false)}>
          <div className="space-y-4">
            <ul className="text-sm text-slate-600 list-disc pl-5 space-y-1 dark:text-slate-300">
              <li>{t('orders.detail.cancel.effectUnpaid')}</li>
              <li>{t('orders.detail.cancel.effectPaid')}</li>
              <li>{t('orders.detail.cancel.effectUndo')}</li>
            </ul>
            <FormField label={t('orders.detail.cancel.reasonLabel')}>
              <input className="field" value={cancelReason} maxLength={200} onChange={e => setCancelReason(e.target.value)} placeholder={t('orders.detail.cancel.reasonPlaceholder')} />
            </FormField>
            <div className="flex flex-wrap gap-2 pt-1">
              <button className="btn-primary !bg-red-600 !border-red-600 hover:!bg-red-700 !text-white" disabled={setCancelled.isPending} onClick={() => setCancelled.mutate(true)}>
                <Ban size={14} aria-hidden /> {setCancelled.isPending ? t('common.saving') : t('orders.detail.cancel.confirm')}
              </button>
              <button className="btn-secondary" onClick={() => setCancelOpen(false)}>{t('orders.detail.cancel.keep')}</button>
            </div>
          </div>
        </Modal>
      )}
      {confirmDeleteItem && (
        <ConfirmDialog
          message={`${t('orders.detail.deleteConfirm', { name: `${confirmDeleteItem.item_name}${confirmDeleteItem.size ? ` (${confirmDeleteItem.size})` : ''}` })}${paidItemsInvoice ? ` ${t('orders.itemForm.changesPaidInvoice', { id: paidItemsInvoice.id })}` : ''} ${shippedWarning(confirmDeleteItem, null) ?? ''}`.trim()}
          onConfirm={() => { del.mutate(confirmDeleteItem.id); setConfirmDeleteItem(null) }}
          onCancel={() => setConfirmDeleteItem(null)}
        />
      )}
      {confirmDeleteOrder && (
        <ConfirmDialog
          message={`${deleteMessage(order.id)} ${t('common.canUndoAfter')}`}
          onConfirm={() => { setConfirmDeleteOrder(false); navigate(backToList('/orders')); delOrder.mutate(order.id) }}
          onCancel={() => setConfirmDeleteOrder(false)}
        />
      )}
  </>)

  if (isMobile) {
    return (
      <div className="px-4 pb-8">
        <PhoneBar title={order.id} back={{ to: backToList('/orders'), label: t('orders.backToOrders') }}>
          <ActionMenu label={t('common.actions')}>{menu}</ActionMenu>
        </PhoneBar>
        <PhoneOrderHead order={order} look={standing ? STAGE_LOOK[standing.stage].look : null} picture={mostlyOf(orderItems)} total={total} pieces={orderItems.reduce((n, i) => n + i.amount, 0)}
          daysLeft={standing?.daysLeft} quotation={quotation} onDeadline={() => deadline.ask(order)} />
        {order.cancelled_at && (
          <div role="status" className="soft-card mt-4 p-4 text-sm text-slate-600 dark:text-slate-300">
            <p className="text-base font-semibold text-navy-900 dark:text-slate-50">{t('orders.detail.cancel.banner', { date: format(new Date(order.cancelled_at), 'd MMMM yyyy', { locale: dateLocale }) })}</p>
            <p>{order.cancel_reason ? t('orders.detail.cancel.reasonIs', { reason: order.cancel_reason }) : t('orders.detail.cancel.noReason')} {t('orders.detail.cancel.bannerEffect')}</p>
            <button className="btn-secondary mt-3" disabled={setCancelled.isPending} onClick={() => setCancelled.mutate(false)}><RotateCcw size={16} aria-hidden /> {t('orders.detail.cancel.reactivate')}</button>
          </div>
        )}
        {journey}
        <PresenceNotice kind="order" id={order.id} className="px-1 pt-3" />
        <PhoneOrderItems groups={itemGroups} locked={locked} thumb={name => photoOf(name) && <ItemThumb src={photoOf(name)} name={name} onOpen={() => setViewing(name)} className="!h-11 !w-11 !rounded-[32%] !border-0" />} shipped={shippedNote}
          onAdd={openAdd} onEdit={openEdit} onCopy={openDuplicate} onDelete={setConfirmDeleteItem} />
        <PhoneOrderBilling orderId={order.id} cancelled={!!order.cancelled_at} hasItems={orderItems.length > 0} delivered={!!order.delivered_at}
          full={dpIsFullPayment} dpInvoice={dpInvoice} pelunasanInvoice={pelunasanInvoice} allInvoices={allInvoices} onOpenForm={setInvoiceFormType} onMarkPaid={setPayFor} />
        <PhoneCard className="mt-6 !py-0">
          {orderItems.length > 0 && <OrderCosts orderId={order.id} value={total} />}
          <HistoryPanel kind="order" id={order.id} />
        </PhoneCard>
        {showForm && (
          <Modal title={editing ? t('items.formTitleEdit') : duplicating ? t('orders.detail.duplicateItemTitle') : t('orders.detail.addItem')} onClose={closeForm}>
            {itemForm}
          </Modal>
        )}
        {dialogs}
      </div>
    )
  }

  // Each line's picture: its photo from the client's catalogue, or a drawing
  // of what it is.
  const thumb = (name: string) => photoOf(name)
    ? <ItemThumb src={photoOf(name)} name={name} onOpen={() => setViewing(name)} />
    : <PictureTile name={garmentOf(name)} look="navy" size={40} />
  const late = standing?.daysLeft != null && standing.daysLeft < 0
  const Stage = standing && STAGE_LOOK[standing.stage]

  return (
    <div className="p-4 md:p-6 space-y-5">
      <HeadPanel look={Stage ? Stage.look : 'sand'} picture={mostlyOf(orderItems)} back={{ run: () => navigate(backToList('/orders')), label: t('orders.backToOrders') }}
        // What can be done with the order as a whole; behind one button where
        // there isn't room for them all beside its details. Cancel stays quiet
        // until pointed at: it still asks first.
        actions={menuActions ? <ActionMenu label={t('common.actions')}>{menu}</ActionMenu> : (<>
          {!order.cancelled_at && (
            <button className="btn-ghost hover:!text-red-700 focus-visible:!text-red-700 dark:hover:!text-red-300 dark:focus-visible:!text-red-300" onClick={() => setCancelOpen(true)}>
              <Ban size={14} aria-hidden /> {t('orders.detail.cancel.button')}
            </button>
          )}
          {tellClient && <a href={tellClient.href} title={tellClient.text} target="_blank" rel="noopener noreferrer" className="btn-secondary"><MessageCircle size={14} aria-hidden /> {t('calendar.tellClient')}</a>}
          {orderItems.length > 0 && <button type="button" className="btn-secondary" onClick={() => setOrderForm('repeat')}><Repeat size={14} aria-hidden /> {t('repeatOrder.button')}</button>}
          <button type="button" className="btn-secondary" onClick={() => setOrderForm('edit')}><Pencil size={14} aria-hidden /> {t('orders.formTitleEdit')}</button>
        </>)}
        title={<>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className={HEAD_TITLE}>{order.id}</h1>
          {standing && Stage && (
            <span className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold ${SOLID[Stage.look]}`} title={t(`orderStage.hints.${standing.stage}`)}>
              <Stage.icon size={13} strokeWidth={2.5} aria-hidden />{t(`orderStage.stages.${standing.stage}`)}
            </span>
          )}
        </div>
        {/* Wraps rather than cutting off: cut off, a long company name or PO
            hid the client link. No line starts or ends with a "·" (.meta-line). */}
        <div className={`meta-line mt-0.5 [overflow-wrap:anywhere] ${HEAD_META}`}>
          <p>
            <span className="font-semibold text-navy-900 dark:text-white">{order.company}</span>
            <span className="whitespace-nowrap">{order.date ? format(new Date(order.date), 'dd MMM yyyy', { locale: dateLocale }) : '—'}</span>
            {/* "PO" stays with its number when the line wraps. */}
            {order.po_number && <span>PO <span className="font-mono">{order.po_number}</span></span>}
            {quotation && (
              <span className="whitespace-nowrap">
                <button type="button" className={HEAD_LINK} title={t('quotations.from')} onClick={() => navigate(`/quotations/${encodeURIComponent(quotation.id)}`)}>
                  {t('quotations.one')} <span className="font-mono">{quotation.id}</span>
                </button>
              </span>
            )}
            {order.client_id && (
              <span className="whitespace-nowrap">
                <button type="button" className={HEAD_LINK} onClick={() => navigate(`/clients/${order.client_id}`)}>{t('common.clientRecord')}</button>
              </span>
            )}
          </p>
        </div>
        </>}>
        <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 empty:hidden">
          {total > 0 && (
            <p className="flex items-baseline gap-2">
              <span className="sr-only">{t('phoneOrders.value')} </span>
              <span className={HEAD_AMOUNT}>{formatRp(total)}</span>
              <span className={`whitespace-nowrap ${HEAD_META}`}>{t('common.pcs', { count: orderItems.reduce((n, i) => n + i.amount, 0) })}</span>
            </p>
          )}
          {/* The day it's wanted by, and how long that leaves; a click changes it. */}
          {!order.cancelled_at && (
            <button type="button" onClick={() => deadline.ask(order)} title={t(order.deadline ? 'orderStage.deadline.change' : 'orderStage.deadline.set')}
              className={`${HEAD_PILL} outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-400 ${late ? '!bg-red-600 !text-white' : ''}`}>
              <Flag size={14} strokeWidth={2.5} aria-hidden className="shrink-0" />
              {order.deadline ? <DeadlineText deadline={order.deadline} daysLeft={standing?.daysLeft} label plain /> : t('orderStage.deadline.set')}
            </button>
          )}
        </div>
        <PresenceNotice kind="order" id={order.id} className="pt-3" />
      </HeadPanel>

      {order.cancelled_at && (
        <div role="status" className="card p-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Ban size={18} className="text-slate-500 shrink-0 dark:text-slate-400" aria-hidden />
          <div className="flex-1 min-w-[12rem] text-sm">
            <p className="font-semibold text-navy-900 dark:text-slate-50">{t('orders.detail.cancel.banner', { date: format(new Date(order.cancelled_at), 'd MMMM yyyy', { locale: dateLocale }) })}</p>
            <p className="text-slate-600 dark:text-slate-300">
              {order.cancel_reason ? t('orders.detail.cancel.reasonIs', { reason: order.cancel_reason }) : t('orders.detail.cancel.noReason')} {t('orders.detail.cancel.bannerEffect')}
            </p>
          </div>
          <button className="btn-secondary" disabled={setCancelled.isPending} onClick={() => setCancelled.mutate(false)}>
            <RotateCcw size={14} aria-hidden /> {t('orders.detail.cancel.reactivate')}
          </button>
        </div>
      )}

      {journey}

      {/* What's being made on the left, its money on the right; one under the
          other where there's no room for both. */}
      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start 2xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-5">
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-4 flex-wrap">
          <h2 className="section-title">{t('orders.detail.orderItems', { count: orderItems.length })}</h2>
          <div className="flex items-center gap-2">
            {orderItems.length > 0 && !cardItems && (
              <button type="button" className="btn-secondary" title={t('spk.hint')} onClick={openSpk}><ClipboardList size={14} aria-hidden /> {t('spk.print')}</button>
            )}
            {!locked && (
              <button ref={addItemRef} className="btn-primary flex items-center gap-1 !px-3 sm:!px-4" onClick={openAdd}>
                <Plus size={14} /> {t('orders.detail.addItem')}
              </button>
            )}
          </div>
        </div>

        {showForm && (
          <div id="order-item-form" ref={inlineFormRef} className="mx-3 mb-3 rounded-2xl bg-[#f6f8fc] p-4 dark:bg-white/5">{itemForm}</div>
        )}
        {/* The list scrolls inside a fixed height so Total stays in view. */}
        {cardItems ? (
          <div className="max-h-[480px] overflow-y-auto">
            {orderItems.length === 0 ? (
              <p className="text-center text-slate-500 py-8 dark:text-slate-400">{t('orders.detail.noItemsYetAddOne')}</p>
            ) : itemGroups.map(group => {
              const rowActions = (item: Item) => locked ? null : (
                <ItemActions item={item} disabled={del.isPending} className="gap-1 mt-2 -ml-2"
                  onCopy={openDuplicate} onEdit={openEdit} onDelete={setConfirmDeleteItem} />
              )

              if (group.items.length === 1) {
                const item = group.items[0]
                return (
                  <div key={item.id} className="p-4 flex items-start gap-3">
                    {thumb(item.item_name)}
                    <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-medium min-w-0 break-words ${nameInset ? 'pl-5' : ''}`}>{item.item_name}{item.size ? ` · ${item.size}` : ''}</span>
                      <span className="font-mono font-semibold shrink-0">{formatRp(item.sub_total)}</span>
                    </div>
                    <div className={`text-xs text-slate-500 mt-0.5 dark:text-slate-400 ${nameInset ? 'pl-5' : ''}`}>
                      {qty(item.amount)} × {formatRp(item.price)}
                      {shippedNote(item)}
                    </div>
                    <div className={nameInset ? 'pl-5' : ''}>{rowActions(item)}</div>
                    </div>
                  </div>
                )
              }

              const groupQty = group.items.reduce((s, i) => s + i.amount, 0)
              const groupSubtotal = group.items.reduce((s, i) => s + i.sub_total, 0)
              const uniquePrices = new Set(group.items.map(i => i.price))
              const expanded = expandedGroups.has(group.name)

              return (
                <div key={group.name}>
                  <div className="flex items-start">
                  <span className="shrink-0 pl-4 pt-4">{thumb(group.name)}</span>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    className={`flex-1 min-w-0 text-left p-4 !pl-3 flex items-start justify-between gap-2 hover:bg-slate-50 dark:hover:bg-white/5`}
                    onClick={() => toggleGroup(group.name)}
                  >
                    {/* The name wraps, with the size count under it: on one
                        line beside the amount it was cut to "KEMEJA SE…". */}
                    <span className="flex items-start gap-1.5 min-w-0">
                      {expanded ? <ChevronDown size={14} aria-hidden className="mt-1 text-slate-500 shrink-0 dark:text-slate-400" /> : <ChevronRight size={14} aria-hidden className="mt-1 text-slate-500 shrink-0 dark:text-slate-400" />}
                      <span className="min-w-0">
                        <span className="block font-medium break-words">{group.name}</span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">{t('orders.detail.sizesCount', { count: group.items.length })}</span>
                        {shippedNote(...group.items)}
                      </span>
                    </span>
                    <span className="text-right shrink-0">
                      <div className="font-mono font-semibold">{formatRp(groupSubtotal)}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t('common.pcs', { count: groupQty })}{uniquePrices.size === 1 ? ` · ${formatRp(group.items[0].price)}` : ''}
                      </div>
                    </span>
                  </button>
                  </div>
                  {expanded && group.items.map(item => (
                    <div key={item.id} className="px-4 pb-3 pl-9 bg-slate-50/60 dark:bg-white/5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm">{item.size ?? '—'}</span>
                        <span className="font-mono font-semibold shrink-0">{formatRp(item.sub_total)}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                        {qty(item.amount)} × {formatRp(item.price)}
                        {shippedNote(item)}
                      </div>
                      {rowActions(item)}
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        ) : (
        <div className="max-h-[480px] overflow-y-auto overflow-x-auto">
          <table className="w-full text-sm min-w-[560px] [&_:is(th,td)]:px-3 [&_:is(th,td):first-child]:pl-5 [&_:is(th,td):last-child]:pr-4">
            <thead>
              <tr className="text-xs font-semibold text-slate-500 sticky top-0 bg-white z-10 dark:text-slate-400 dark:bg-navy-900">
                <th className="text-left py-2">{t('orders.detail.item')}</th>
                <th className="text-left py-2">{t('orders.detail.size')}</th>
                <th className="text-right py-2">{t('orders.detail.qty')}</th>
                <th className="text-right py-2">{t('orders.detail.price')}</th>
                <th className="text-right py-2">{t('orders.detail.subtotal')}</th>
                <th className="py-2"><span className="sr-only">{t('common.actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {orderItems.length === 0 ? (
                <tr><td colSpan={6} className="text-center text-slate-500 py-8 dark:text-slate-400">{t('orders.detail.noItemsYetAddOne')}</td></tr>
              ) : itemGroups.map(group => {
                // A single-size item (the common case for one-off items) —
                // no size variants to collapse, so it's just a plain row,
                // same as before grouping existed.
                if (group.items.length === 1) {
                  const item = group.items[0]
                  return (
                    <tr key={item.id} className="hover:bg-[#f4f6fb] dark:hover:bg-white/5">
                      <td className="py-2.5 font-medium text-navy-900 dark:text-slate-50"><span className="flex items-center gap-3">{thumb(item.item_name)}<span className={nameInset ? 'pl-5' : ''}>{item.item_name}</span></span></td>
                      <td className="py-2.5">{item.size ?? '—'}</td>
                      <td className="py-2.5 text-right">{qty(item.amount)}{shippedNote(item)}</td>
                      <td className="py-2.5 text-right font-mono whitespace-nowrap">{formatRp(item.price)}</td>
                      <td className="py-2.5 text-right font-mono font-semibold whitespace-nowrap">{formatRp(item.sub_total)}</td>
                      <td className="py-2.5 text-right">
                        {!locked && <ItemActions item={item} disabled={del.isPending} className="justify-end gap-1"
                          onCopy={openDuplicate} onEdit={openEdit} onDelete={setConfirmDeleteItem} />}
                      </td>
                    </tr>
                  )
                }

                // Sizes of one item collapse into a row with the combined qty and subtotal;
                // the price shows only if every size shares it.
                const groupQty = group.items.reduce((s, i) => s + i.amount, 0)
                const groupSubtotal = group.items.reduce((s, i) => s + i.sub_total, 0)
                const uniquePrices = new Set(group.items.map(i => i.price))
                const expanded = expandedGroups.has(group.name)

                return (
                  <Fragment key={group.name}>
                    <tr
                      className="hover:bg-[#f4f6fb] cursor-pointer dark:hover:bg-white/5"
                      onClick={() => toggleGroup(group.name)}
                    >
                      <td className="py-2.5 font-medium text-navy-900 dark:text-slate-50">
                        {/* The row toggles on a click anywhere; this button is
                            how a keyboard (and a screen reader) gets at it. */}
                        <span className="flex items-center gap-3">
                        {thumb(group.name)}
                        <button type="button" aria-expanded={expanded}
                          onClick={e => { e.stopPropagation(); toggleGroup(group.name) }}
                          className="flex items-center gap-1.5 text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-400">
                          {expanded ? <ChevronDown size={14} aria-hidden className="text-slate-500 shrink-0 dark:text-slate-400" /> : <ChevronRight size={14} aria-hidden className="text-slate-500 shrink-0 dark:text-slate-400" />}
                          {group.name}
                        </button>
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-500 text-xs dark:text-slate-400">{t('orders.detail.sizesCount', { count: group.items.length })}</td>
                      <td className="py-2.5 text-right">{qty(groupQty)}</td>
                      <td className="py-2.5 text-right font-mono whitespace-nowrap">{uniquePrices.size === 1 ? formatRp(group.items[0].price) : '—'}</td>
                      <td className="py-2.5 text-right font-mono font-semibold whitespace-nowrap">{formatRp(groupSubtotal)}</td>
                      <td className="py-2.5" />
                    </tr>
                    {expanded && group.items.map(item => (
                      <tr key={item.id} className="bg-[#f8f9fd] hover:bg-[#f0f3f9] dark:bg-white/[0.04] dark:hover:bg-white/10">
                        <td className="py-2 !pl-9 text-slate-400 dark:text-slate-500"><CornerDownRight size={14} aria-hidden /></td>
                        <td className="py-2.5">{item.size ?? '—'}</td>
                        <td className="py-2.5 text-right">{qty(item.amount)}{shippedNote(item)}</td>
                        <td className="py-2.5 text-right font-mono whitespace-nowrap">{formatRp(item.price)}</td>
                        <td className="py-2.5 text-right font-mono font-semibold whitespace-nowrap">{formatRp(item.sub_total)}</td>
                        <td className="py-2.5 text-right">
                          {!locked && <ItemActions item={item} disabled={del.isPending} className="justify-end gap-1"
                            onCopy={openDuplicate} onEdit={openEdit} onDelete={setConfirmDeleteItem} />}
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                )
              })}
            </tbody>
            {orderItems.length > 0 && (
              // A quiet footer row, not a solid navy slab: the figure carries
              // it. In the table, so the total sits under Subtotal (it was a
              // strip under the table, out at the card's edge); pinned to the
              // bottom of the scrolling list, so it stays in view.
              <tfoot>
                <tr className="text-navy-900 dark:text-slate-50 [&>td]:sticky [&>td]:bottom-0 [&>td]:bg-[#f4f6fb] dark:[&>td]:bg-[#1b2340]">
                  <td colSpan={4} className="py-3.5 font-semibold">{t('orders.detail.total')}</td>
                  <td className="py-2.5 text-right font-mono font-bold text-lg whitespace-nowrap">{formatRp(total)}</td>
                  <td className="py-2.5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        )}
        {orderItems.length > 0 && cardItems && (
          // A quiet footer row, not a solid navy slab: the figure carries it.
          <div className="flex items-center justify-between gap-3 px-5 py-4 bg-[#f4f6fb] text-navy-900 dark:bg-white/5 dark:text-slate-50">
            <span className="font-semibold">{t('orders.detail.total')}</span>
            <span className="font-mono font-bold text-lg">{formatRp(total)}</span>
          </div>
        )}
      </div>
      <div className="order-last"><HistoryPanel kind="order" id={order.id} /></div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2 xl:flex xl:flex-col xl:items-stretch">
      <OrderPayment
        cancelled={!!order.cancelled_at}
        orderId={order.id}
        hasItems={orderItems.length > 0}
        delivered={!!order.delivered_at}
        dpInvoice={dpInvoice}
        pelunasanInvoice={pelunasanInvoice}
        allInvoices={allInvoices}
        onOpenForm={setInvoiceFormType}
      />

      <OrderCosts orderId={order.id} value={total} />
      </div>
      </div>

      {dialogs}
    </div>
  )
}
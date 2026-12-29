import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { CircleCheck, Copy, FileText, Flag, Plus, Receipt } from 'lucide-react'
import type { Invoice, Item, Order, Quotation } from '@/types'
import { PhoneList, PhoneRow, PhoneSection } from '@/components/ui/phone'
import { garmentOf } from '@/components/ui/garments'
import { PageHead } from '@/components/ui/PageHead'
import type { PictureName } from '@/components/ui/pictures'
import { PictureTile } from '@/components/ui/PictureTile'
import { RowSheet } from '@/components/ui/RowSheet'
import type { TileLook } from '@/components/ui/tileLook'
import { DeadlineText } from '@/components/orders/OrderStage'
import { invoiceLook } from '@/components/orders/stageLook'
import { buktiKasHooks } from '@/hooks'
import { useInvoiceState } from '@/hooks/useInvoiceState'
import { usePocket } from '@/hooks/usePocket'
import { useDateLocale } from '@/i18n/dateLocale'
import { poName } from '@/utils/orderId'
import { formatRp } from '@/utils/money'
import { groupDigits } from '@/utils/NumberFormat'
import { niceName } from '@/utils/niceName'
import { invoiceAmount } from '@/utils/invoiceAmount'
import { orderPaymentStatus } from '@/utils/orderStatus'
import { paidByLines, stillOwed } from '@/utils/paidInParts'

/* An order's page on a phone, part by part: who it's for, its items, and its
 * invoices. Each is a card of rows; what can be done with one is in the sheet
 * it opens, and what can be done with the order in the top bar's ⋯. */

const qty = (n: number) => groupDigits(String(n))

/** Who it's for, what it's worth and when it's wanted, on the colour of the
 *  stage it's at, with a picture of what's being made. */
export function PhoneOrderHead({ order, look, picture, total, pieces, daysLeft, quotation, onDeadline }: {
  order: Order
  look: TileLook | null
  picture: PictureName
  total: number
  pieces: number
  daysLeft: number | null | undefined
  quotation?: Quotation
  onDeadline: () => void
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  usePocket(look)
  const name = <span className="[overflow-wrap:anywhere]">{niceName(order.company)}</span>
  const late = daysLeft != null && daysLeft < 0
  const amount = formatRp(total)
  return (
    <PageHead picture={picture} overlap={!order.cancelled_at}>
      <p className="text-[1.375rem] font-bold leading-7 tracking-[-0.01em]">
        {order.client_id ? <Link to={`/clients/${order.client_id}`} title={t('common.clientRecord')} className="tap -my-2 rounded-lg outline-none active:opacity-70 focus-visible:ring-2 focus-visible:ring-navy-400">{name}</Link> : name}
      </p>
      <p className="mt-1 text-sm text-navy-900/80 dark:text-white/80">
        {order.date ? format(new Date(order.date), 'd MMM yyyy', { locale }) : '—'}
        {order.po_number && <> · {poName(order.po_number)}</>}
        {quotation && <> · <Link to={`/quotations/${encodeURIComponent(quotation.id)}`} title={t('quotations.from')} className="tap -my-3 font-medium underline decoration-gold-500 decoration-2 underline-offset-4">{t('quotations.one')} {quotation.id}</Link></>}
      </p>
      {total > 0 && (
        <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
          <span className="sr-only">{t('phoneOrders.value')} </span>
          <span className="whitespace-nowrap font-mono text-[1.75rem] font-bold leading-none tracking-[-0.02em]" style={{ fontSize: `min(1.75rem, calc((100vw - 7.75rem) / ${(amount.length * 0.55).toFixed(1)}))` }}>{amount}</span>
          <span className="whitespace-nowrap text-sm text-navy-900/80 dark:text-white/80">{t('common.pcs', { count: pieces })}</span>
        </p>
      )}
      {!order.cancelled_at && (
        <button type="button" onClick={onDeadline} title={t(order.deadline ? 'orderStage.deadline.change' : 'orderStage.deadline.set')} className="group -mb-1 mt-1.5 flex min-h-[2.75rem] items-center rounded-full outline-none">
          <span className={`inline-flex min-h-[2.125rem] items-center gap-2 rounded-full px-3 text-sm font-semibold group-active:opacity-80 group-focus-visible:ring-2 group-focus-visible:ring-navy-500 ${late ? 'bg-red-600 text-white' : 'bg-white text-navy-900 dark:bg-white/15 dark:text-white'}`}>
            <Flag size={14} strokeWidth={2.5} aria-hidden className="shrink-0" />
            {order.deadline ? <DeadlineText deadline={order.deadline} daysLeft={daysLeft} label plain /> : t('orderStage.deadline.set')}
          </span>
        </button>
      )}
    </PageHead>
  )
}

/** So many items at first: an order's page is read top to bottom, and one of
 *  thirty items hid what comes after them. */
const FIRST = 6

export function PhoneOrderItems({ groups, locked, thumb, shipped, onAdd, onEdit, onCopy, onDelete }: {
  groups: { name: string; items: Item[] }[]
  /** The order is cancelled: nothing in it changes. */
  locked: boolean
  /** Its photo from the client's catalogue, if there is one. */
  thumb: (name: string) => React.ReactNode
  /** How much of it is on a DO, once something is. */
  shipped: (...items: Item[]) => React.ReactNode
  onAdd: () => void
  onEdit: (item: Item) => void
  onCopy: (item: Item) => void
  onDelete: (item: Item) => void
}) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string[]>([])
  const [item, setItem] = useState<Item | null>(null)
  const shown = all ? groups : groups.slice(0, FIRST)
  const each = (i: Item) => <>{qty(i.amount)} × {formatRp(i.price)}</>
  const act = (run: (i: Item) => void) => () => { const i = item!; setItem(null); run(i) }
  return (
    <PhoneSection title={t('orders.detail.itemsShort')} aside={!locked && groups.length > 0 && <button type="button" className="gold-link" onClick={onAdd}>{t('orders.detail.addItem')}</button>}>
      {!groups.length ? (
        <div className="flex items-center gap-3.5 py-2.5 text-sm text-slate-600 dark:text-slate-300">
          <PictureTile name="hanger" look="sand" />
          <div>
            <p>{t('orders.detail.payment.noItemsYet')}</p>
            {!locked && <button type="button" className="text-btn -mb-2 -mt-1.5 font-semibold" onClick={onAdd}>{t('orders.detail.addItem')}</button>}
          </div>
        </div>
      ) : (<>
        <PhoneList>
          {shown.map(g => {
            const lead = thumb(g.name) || <PictureTile name={garmentOf(g.name)} look="navy" />
            if (g.items.length === 1) {
              const i = g.items[0]
              return <PhoneRow key={g.name} wrap lead={lead} name={`${niceName(i.item_name)}${i.size ? ` · ${i.size}` : ''}`} amount={formatRp(i.sub_total)}
                meta={<>{each(i)}{shipped(i)}</>} onClick={() => setItem(i)} opens="dialog" />
            }
            // One item in several sizes: one row for them all, and a tap for each.
            const pcs = g.items.reduce((n, i) => n + i.amount, 0)
            const samePrice = g.items.every(i => i.price === g.items[0].price)
            const unfolded = open.includes(g.name)
            return (
              <PhoneRow key={g.name} wrap lead={lead} name={niceName(g.name)} amount={formatRp(g.items.reduce((n, i) => n + i.sub_total, 0))}
                meta={<>{samePrice ? <>{qty(pcs)} × {formatRp(g.items[0].price)}</> : t('common.pcs', { count: pcs })} · {t('orders.detail.sizesCount', { count: g.items.length })}{shipped(...g.items)}</>}
                expanded={unfolded} onClick={() => setOpen(o => unfolded ? o.filter(n => n !== g.name) : [...o, g.name])}>
                {unfolded && (
                  <ul className="relative z-[1] -mb-1 mt-2 pl-14">
                    {g.items.map(i => (
                      <li key={i.id}>
                        <button type="button" aria-haspopup="dialog" onClick={() => setItem(i)}
                          className="-mx-2 flex min-h-[2.75rem] w-[calc(100%+1rem)] items-baseline justify-between gap-3 rounded-lg px-2 py-2.5 text-left text-sm text-slate-600 outline-none active:bg-slate-100 focus-visible:ring-2 focus-visible:ring-navy-400 dark:text-slate-300 dark:active:bg-white/10">
                          <span className="min-w-0"><span className="font-medium text-navy-900 dark:text-slate-100">{i.size || '—'}</span> · {each(i)}{shipped(i)}</span>
                          <span className="shrink-0 font-mono">{formatRp(i.sub_total)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </PhoneRow>
            )
          })}
        </PhoneList>
        {groups.length > shown.length && <button type="button" className="text-btn font-semibold" onClick={() => setAll(true)}>{t('orders.detail.moreItems', { count: groups.length - shown.length })}</button>}
      </>)}
      {item && (
        <RowSheet title={niceName(item.item_name)} onClose={() => setItem(null)}
          details={[
            ...(item.size ? [{ label: t('orders.detail.size'), value: item.size }] : []),
            { label: t('orders.detail.qty'), value: qty(item.amount) },
            { label: t('orders.detail.price'), value: formatRp(item.price) },
            { label: t('orders.detail.subtotal'), value: formatRp(item.sub_total) },
          ]}
          onEdit={locked ? undefined : act(onEdit)}
          actions={locked ? undefined : <button type="button" className="btn-ghost" onClick={act(onCopy)} title={t('orders.detail.duplicateTooltip')} aria-label={t('orders.detail.copy')}><Copy aria-hidden /></button>}
          onDelete={locked ? undefined : act(onDelete)} />
      )}
    </PhoneSection>
  )
}

/** The order's invoices, a row each: its amount, its number and how it stands.
 *  One not made yet is a line that makes it. */
export function PhoneOrderBilling({ orderId, cancelled, hasItems, delivered, full, dpInvoice, pelunasanInvoice, allInvoices, onOpenForm, onMarkPaid }: {
  orderId: string
  cancelled: boolean
  hasItems: boolean
  delivered: boolean
  /** A 0% DP: the one invoice is for the whole amount. */
  full: boolean
  dpInvoice: Invoice | null
  pelunasanInvoice: Invoice | null
  allInvoices: Invoice[]
  onOpenForm: (type: 'dp' | 'pelunasan' | 'cod') => void
  onMarkPaid: (invoice: Invoice) => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const stateOf = useInvoiceState()
  const { data: lines = [] } = buktiKasHooks.useList()
  const byLines = paidByLines(lines)
  const [open, setOpen] = useState<'dp' | 'pelunasan' | null>(null)
  // With no items there's nothing to bill: the items' own line says so.
  if (!hasItems && !dpInvoice && !pelunasanInvoice) return null
  const status = orderPaymentStatus(orderId, allInvoices, cancelled)
  const nameOf = (type: 'dp' | 'pelunasan') => type === 'pelunasan' ? 'Pelunasan' : full ? t('orders.detail.payment.fullInvoice') : 'DP'
  // Instalments paid through Bukti Kas so far, on an invoice not yet paid.
  const leftOf = (inv: Invoice) => {
    const left = inv.status === 'unpaid' ? stillOwed(inv, allInvoices, byLines) : null
    return left != null && left < invoiceAmount(inv, allInvoices) ? left : null
  }
  const row = (type: 'dp' | 'pelunasan', inv: Invoice) => {
    const state = stateOf(inv), left = leftOf(inv)
    const { look, icon: Icon } = invoiceLook(inv)
    return <PhoneRow key={type} lead={<PictureTile name="invoice" look={look} mark={Icon} />} name={nameOf(type)} amount={formatRp(invoiceAmount(inv, allInvoices))} onClick={() => setOpen(type)} opens="dialog"
      meta={left != null ? t('invoiceList.leftToPay', { amount: formatRp(left) }) : inv.status === 'paid' ? state.text : <span className={state.className}>{state.text}</span>} />
  }
  const make = (type: 'dp' | 'pelunasan' | 'cod') => (
    <PhoneRow key={type} onClick={() => onOpenForm(type)} opens="dialog"
      lead={<span aria-hidden className="grid h-11 w-11 place-items-center rounded-[32%] bg-slate-100 text-navy-700 dark:bg-white/10 dark:text-navy-100"><Plus size={20} /></span>}
      name={t(type === 'dp' ? 'orders.detail.generateDpInvoice' : type === 'cod' ? 'orders.detail.generateCodInvoice' : 'orders.detail.generatePelunasanInvoice')} />
  )
  const inv = open === 'dp' ? dpInvoice : open === 'pelunasan' ? pelunasanInvoice : null
  const go = (path: string) => navigate(path, { state: { backTo: pathname } })
  return (
    <PhoneSection title={t('orders.detail.payment.title')} aside={<span className={`text-sm ${status.className}`}>{status.label}</span>}>
      {!dpInvoice && !pelunasanInvoice && cancelled ? (
        <p className="py-2 text-sm text-slate-600 dark:text-slate-300">{t('orders.detail.cancel.neverInvoiced')}</p>
      ) : (
        <PhoneList>
          {dpInvoice && row('dp', dpInvoice)}
          {pelunasanInvoice && row('pelunasan', pelunasanInvoice)}
          {!cancelled && !dpInvoice && !pelunasanInvoice && (delivered ? ['cod', 'dp'] as const : ['dp', 'cod'] as const).map(make)}
          {!cancelled && dpInvoice && !full && !pelunasanInvoice && make('pelunasan')}
        </PhoneList>
      )}
      {open && inv && (
        <RowSheet title={nameOf(open)} onClose={() => setOpen(null)}
          details={[
            { label: t('common.invoiceNo'), value: inv.id },
            { label: t('dashboard.amountDue'), value: formatRp(invoiceAmount(inv, allInvoices)) },
            ...(leftOf(inv) != null ? [{ label: t('common.status'), value: t('invoiceList.leftToPay', { amount: formatRp(leftOf(inv)!) }) }] : [{ label: t('common.status'), value: <span className={stateOf(inv).className}>{stateOf(inv).text}</span> }]),
          ]}
          paper={{ label: t('orders.detail.payment.open'), open: () => go(`/invoice/${encodeURIComponent(inv.id)}`) }}
          actions={<div>
            {inv.status === 'unpaid' && leftOf(inv) == null && !cancelled && (
              <button type="button" className="btn-ghost" onClick={() => { setOpen(null); onMarkPaid(inv) }} aria-label={t('invoiceList.markPaid')}><CircleCheck aria-hidden /></button>
            )}
            <button type="button" className="btn-ghost" onClick={() => go(`/invoice/${encodeURIComponent(inv.id)}/kwitansi`)} aria-label={t('invoiceList.printKwitansi')}><Receipt aria-hidden /></button>
            {!cancelled && (
              <button type="button" className="btn-ghost" onClick={() => { const type = open; setOpen(null); onOpenForm(type) }}
                aria-label={t(open === 'pelunasan' ? 'orders.detail.updatePelunasanInvoice' : full ? 'orders.detail.updateInvoice' : 'orders.detail.updateDpInvoice')}><FileText aria-hidden /></button>
            )}
          </div>} />
      )}
    </PhoneSection>
  )
}

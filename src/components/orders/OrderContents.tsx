import { useState } from 'react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { ArrowRight, ClipboardList, PackageCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ItemThumb } from '@/components/orders/ItemThumb'
import { ShippedNote } from '@/components/orders/ShippedNote'
import { PhotoViewer } from '@/components/ui/PhotoViewer'
import { buktiKasHooks, deliveryHooks, deliveryItemHooks, useItemPhotos } from '@/hooks'
import { useDeliveryDate } from '@/hooks/useDeliveryDate'
import { useInvoiceState } from '@/hooks/useInvoiceState'
import { useMarkDelivered } from '@/hooks/useMarkDelivered'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Invoice, Item, Order } from '@/types'
import { invoiceAmount, isFullInvoice } from '@/utils/invoiceAmount'
import { formatRp } from '@/utils/money'
import { groupDigits } from '@/utils/NumberFormat'
import { docName } from '@/utils/deliveryDoc'
import { contentDeliveries, contentGroups } from '@/utils/orderContents'
import { paidByLines, stillOwed } from '@/utils/paidInParts'

/** Items shown before "show all": a long order would push the rest of the
 *  list off the screen. */
const ITEMS_SHOWN = 8

const link = 'tap font-mono text-sm text-navy-700 hover:underline dark:text-navy-200'
const muted = 'text-xs text-slate-500 dark:text-slate-400'

/** What's in one order, opened under its row in the Orders list: its items
 *  with their sizes, its invoices and its deliveries, each a tap away. */
export function OrderContents({ order, items, invoices, billed, discount }: {
  order: Order
  /** This order's items. */
  items: Item[]
  /** Every invoice: a Pelunasan's amount follows its order's DP. */
  invoices: Invoice[]
  /** What the client is billed, after this discount. */
  billed: number
  discount: number
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const { data: allDeliveries = [] } = deliveryHooks.useList()
  const { data: allDeliveryItems = [] } = deliveryItemHooks.useList()
  const { data: buktiKas = [] } = buktiKasHooks.useList()
  const photoOf = useItemPhotos(order.client_id)
  const stateOf = useInvoiceState()
  const delivered = useMarkDelivered()
  const moving = useDeliveryDate()
  const [viewing, setViewing] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  const qty = (n: number) => groupDigits(String(n))
  const { deliveries, lines } = contentDeliveries(order.id, allDeliveries, allDeliveryItems)
  const groups = contentGroups(items, lines)
  const shown = showAll ? groups : groups.slice(0, ITEMS_SHOWN)
  const anyShipped = groups.some(g => g.shipped > 0)
  const withPhotos = groups.some(g => photoOf(g.name))
  const photos = groups.flatMap(g => { const src = photoOf(g.name); return src ? [{ id: g.name, src, title: g.name }] : [] })
  const own = invoices.filter(i => i.order_id === order.id).sort((a, b) => a.type.localeCompare(b.type))
  const byLines = paidByLines(buktiKas)
  const page = `/orders/${encodeURIComponent(order.id)}`

  return (
    <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="min-w-0">
        <ul className="divide-y divide-slate-200/70 dark:divide-navy-800">
          {shown.map(g => (
            <li key={g.name} className="flex items-start gap-3 py-2.5 first:pt-0">
              {withPhotos && <ItemThumb src={photoOf(g.name)} name={g.name} onOpen={() => setViewing(g.name)} className="[@media(max-width:359px)]:!h-8 [@media(max-width:359px)]:!w-8" />}
              <div className="min-w-0 flex-1 space-y-1.5">
                {g.lines.map((l, i) => (
                  // The name with its amount at the right edge, and its
                  // sizes between them on a computer; a phone gives them the
                  // full width under both.
                  <div key={l.price} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 sm:gap-x-4 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                      {i === 0 && <p className="text-sm font-medium break-words text-navy-900 dark:text-slate-50">{g.name}</p>}
                      {i === 0 && anyShipped && (
                        <ShippedNote shipped={g.shipped} left={g.ordered - g.shipped} delivered={!!order.delivered_at} />
                      )}
                    </div>
                    <p className="col-span-2 row-start-2 mt-1 flex min-w-0 flex-wrap gap-x-3.5 gap-y-0.5 text-sm text-slate-600 empty:hidden lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:mt-0 dark:text-slate-300">
                      {l.sizes.map((s, n) => (
                        <span key={`${s.size}-${n}`} className="whitespace-nowrap"><span className="font-medium text-navy-900 dark:text-slate-100">{s.size}</span> × <span className="tabular-nums">{qty(s.amount)}</span></span>
                      ))}
                    </p>
                    <div className="col-start-2 row-start-1 text-right lg:col-start-3">
                      <p className="font-mono text-sm font-medium tabular-nums whitespace-nowrap text-navy-900 dark:text-slate-50">{formatRp(l.subTotal)}</p>
                      <p className={`${muted} whitespace-nowrap tabular-nums`}>{t('delivery.list.pcs', { qty: qty(l.amount) })} × {formatRp(l.price)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {groups.length > shown.length && (
          <button type="button" onClick={() => setShowAll(true)} className="tap mb-1 text-xs font-medium text-navy-600 hover:underline dark:text-navy-200">
            {t('orderContents.showAll', { count: groups.length })}
          </button>
        )}
        <div className="flex items-baseline justify-between gap-4 border-t border-slate-200 pt-2.5 dark:border-navy-700">
          <p className="text-sm font-medium text-navy-900 dark:text-slate-50">
            {t('orders.detail.total')} <span className={`${muted} font-normal tabular-nums`}>{t('delivery.list.pcs', { qty: qty(groups.reduce((n, g) => n + g.ordered, 0)) })}</span>
          </p>
          <div className="text-right">
            <p className="font-mono text-sm font-semibold tabular-nums whitespace-nowrap text-navy-900 dark:text-slate-50">{formatRp(billed)}</p>
            {discount > 0 && <p className={muted}>{t('orders.afterDiscount', { amount: formatRp(discount) })}</p>}
          </div>
        </div>
        {order.work_notes?.trim() && (
          <p className="mt-3 max-w-prose whitespace-pre-line break-words text-sm text-slate-600 dark:text-slate-300">
            <span className="font-medium text-navy-900 dark:text-slate-100">{t('orderContents.notes')}:</span> {order.work_notes.trim()}
          </p>
        )}
      </div>

      <div className="grid content-start gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-1">
        <div>
          <h3 className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">{t('orderContents.invoices')}</h3>
          {own.length === 0 ? <p className="text-sm text-slate-500 dark:text-slate-400">{t('orderContents.noInvoice')}</p> : (
            <ul className="space-y-2">
              {own.map(inv => {
                const state = stateOf(inv)
                const amount = invoiceAmount(inv, invoices)
                const left = inv.status === 'unpaid' ? stillOwed(inv, invoices, byLines) : amount
                return (
                  <li key={inv.id}>
                    <div className="flex items-baseline justify-between gap-3">
                      <Link to={`/invoice/${encodeURIComponent(inv.id)}`} state={{ backTo: '/orders' }} className={`${link} min-w-0 break-words`} title={t('orders.detail.payment.open')}>{inv.id}</Link>
                      <span className="font-mono text-sm tabular-nums whitespace-nowrap text-navy-900 dark:text-slate-50">{formatRp(amount)}</span>
                    </div>
                    <p className="text-xs">
                      <span className="text-slate-600 dark:text-slate-300">{isFullInvoice(inv) ? t('orders.detail.payment.fullInvoice') : inv.type === 'dp' ? 'DP' : 'Pelunasan'}</span>
                      <span className="text-slate-500 dark:text-slate-400"> · </span>
                      <span className={state.className}>{state.text}</span>
                    </p>
                    {left < amount && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{t('invoiceList.leftToPay', { amount: formatRp(left) })}</p>}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div>
          <h3 className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">{t('orderContents.deliveries')}</h3>
          {deliveries.length === 0 ? <p className="text-sm text-slate-500 dark:text-slate-400">{t('orderContents.noDelivery')}</p> : (
            <ul className="space-y-2">
              {deliveries.map(({ delivery: d, pcs }) => (
                <li key={d.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <Link to={`/delivery/${encodeURIComponent(d.id)}`} className={`${link} min-w-0 break-words`} title={t('orderContents.openDelivery')}>{d.id}</Link>
                    <span className="text-sm tabular-nums whitespace-nowrap text-navy-900 dark:text-slate-50">{pcs ? t('delivery.list.pcs', { qty: qty(pcs) }) : t('delivery.list.empty')}</span>
                  </div>
                  <p className={`${muted} flex items-center gap-x-2`}>
                    {format(new Date(d.date), 'dd MMM yyyy', { locale })}
                    {!order.cancelled_at && (
                      <button type="button" onClick={() => moving.ask(d)} aria-label={`${t('deliveryDate.changeOf', { doc: docName(d.type) })} ${d.id}`}
                        className="tap -my-3 px-1 font-medium text-navy-600 hover:underline dock:my-0 dark:text-navy-200">{t('deliveryDate.change')}</button>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {/* Delivered is staff's own mark, whatever the papers say. */}
          {order.delivered_at ? (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-green-700 dark:text-green-400">
              <span className="inline-flex items-center gap-1.5"><PackageCheck size={14} aria-hidden /> {t('delivered.on', { date: format(new Date(order.delivered_at), 'd MMM yyyy', { locale }) })}</span>
              {!order.cancelled_at && <button type="button" onClick={() => delivered.ask(order)} aria-label={t('delivered.change')} className="tap text-xs font-medium text-navy-600 hover:underline dark:text-navy-200">{t('common.edit')}</button>}
            </p>
          ) : !order.cancelled_at && items.length > 0 && (
            <button type="button" onClick={() => delivered.ask(order)} className="btn-secondary btn-sm mt-3"><PackageCheck size={14} aria-hidden /> {t('delivered.mark')}</button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 lg:col-span-2">
        <Link to={page} className="btn-secondary btn-sm">{t('qOrders.openOrder')} <ArrowRight size={14} aria-hidden /></Link>
        <Link to={`${page}/spk`} className="btn-ghost btn-sm" title={t('spk.hint')}><ClipboardList size={14} aria-hidden /> {t('spk.print')}</Link>
      </div>
      {delivered.dialog}
      {moving.dialog}
      {viewing && <PhotoViewer photos={photos} start={Math.max(0, photos.findIndex(p => p.id === viewing))} onClose={() => setViewing(null)} />}
    </div>
  )
}

import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Printer, Building2, Pencil, ShoppingBag, MapPin, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { deliveryHooks, orderHooks } from '@/hooks'
import { useDeliveryDate } from '@/hooks/useDeliveryDate'
import { useMarkDelivered } from '@/hooks/useMarkDelivered'
import { LoadingState, ErrorState } from '@/components/ui/Page'
import { DeliveryDates } from '@/components/delivery/DeliveryDates'
import { DeliveryPhotos } from '@/components/delivery/DeliveryPhotos'
import { DeliveryItemsManager } from './DeliveryItemsManager'
import { DeliveryForm } from './DeliveryPages'
import { Modal } from '@/components/ui/Modal'
import { usePresenceHere } from '@/utils/presence'
import { PresenceNotice } from '@/components/presence/Presence'
import { HistoryPanel } from '@/components/history/History'
import { PhoneBar } from '@/components/layout/PhoneBar'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { ConfirmDialog } from '@/components/ui'
import { PhoneFact, PhoneList } from '@/components/ui/phone'
import { useIsMobile } from '@/hooks/useIsMobile'
import { niceName } from '@/utils/niceName'

export function DeliveryDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const deliveryId = decodeURIComponent(id ?? '')
  usePresenceHere('delivery', deliveryId || undefined)

  const {
    data: delivery,
    isLoading: deliveryLoading,
    isError: deliveryError,
    error: deliveryFetchError,
    refetch: refetchDelivery,
  } = deliveryHooks.useGet(deliveryId)

  const isDO = delivery?.type === 'DO'
  // Its order can be marked delivered from here, where the signed DO comes in.
  const { data: order } = orderHooks.useGet(delivery?.order_id ?? '')
  const delivered = useMarkDelivered()
  const moving = useDeliveryDate()
  const [editing, setEditing] = useState(false)
  const isMobile = useIsMobile()
  // On a phone, whose list has no buttons on its rows, it's deleted here.
  const del = deliveryHooks.useDelete()
  const [deleting, setDeleting] = useState(false)

  if (deliveryLoading) return <div className="p-4 md:p-6"><LoadingState label={t('delivery.loading')} /></div>
  // A failed fetch shows Retry, not "Delivery not found"; only a 404 says that.
  if (deliveryError) {
    return <div className="p-4 md:p-6"><ErrorState what={t('delivery.errorWhat')} onRetry={() => refetchDelivery()} error={deliveryFetchError} back={{ to: '/delivery' }} /></div>
  }
  if (!delivery) return <div className="p-4 md:p-6"><ErrorState what={t('delivery.errorWhat')} notFound back={{ to: '/delivery' }} /></div>

  const dialogs = (<>
    {moving.dialog}
    {delivered.dialog}
    {editing && (
      <Modal title={t('delivery.formTitleEdit')} onClose={() => setEditing(false)}>
        <DeliveryForm editing={delivery} onClose={() => setEditing(false)} />
      </Modal>
    )}
    {deleting && (
      <ConfirmDialog message={`${t('delivery.deleteConfirm', { id: delivery.id })} ${t('common.canUndoAfter')}`}
        onConfirm={() => { setDeleting(false); navigate('/delivery'); del.mutate(delivery.id) }}
        onCancel={() => setDeleting(false)} />
    )}
  </>)
  const itsOrder = isDO && order && !order.cancelled_at ? order : null
  const print = () => navigate(`/delivery/${encodeURIComponent(delivery.id)}/print`)

  // A phone: who it's for, a line for each thing about it that changes, then
  // what's in it. Print is in the top bar, and the rest behind its ⋯.
  if (isMobile) {
    const phone = delivery.phone_number
    return (
      <div className="px-4 pb-8 pt-2">
        <PhoneBar title={delivery.id} back={{ to: '/delivery', label: t('delivery.backToDelivery') }}>
          <button type="button" className="bar-btn" onClick={print} aria-label={t('delivery.print')} title={t('delivery.print')}><Printer size={21} strokeWidth={1.75} aria-hidden /></button>
          <ActionMenu label={t('common.actions')}>
            <button type="button" className="menu-item" onClick={() => setEditing(true)}><Pencil aria-hidden /> {t('delivery.formTitleEdit')}</button>
            <button type="button" className="menu-item !text-red-600 dark:!text-red-400" onClick={() => setDeleting(true)}><Trash2 aria-hidden /> {t('delivery.deleteDelivery')}</button>
          </ActionMenu>
        </PhoneBar>
        <div className="text-sm text-slate-500 dark:text-slate-400">
          <p className="text-[1.375rem] font-semibold leading-7 text-navy-900 [overflow-wrap:anywhere] dark:text-slate-50">
            {delivery.client_id
              ? <Link to={`/clients/${delivery.client_id}`} title={t('common.clientRecord')} className="tap -my-2 rounded-lg outline-none active:opacity-70 focus-visible:ring-2 focus-visible:ring-navy-400">{niceName(delivery.company)}</Link>
              : niceName(delivery.company)}
          </p>
          {(delivery.contact_person || phone) && (
            <p className="mt-0.5">
              {niceName(delivery.contact_person)}{delivery.contact_person && phone && ' · '}
              {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="tap -my-3 text-navy-600 dark:text-navy-200">{phone}</a>}
            </p>
          )}
          {delivery.address && <p className="mt-0.5 [overflow-wrap:anywhere]">{niceName(delivery.address)}</p>}
        </div>
        <PresenceNotice kind="delivery" id={delivery.id} className="pt-2" />
        <PhoneList className="mt-3">
          <DeliveryDates delivery={delivery} order={itsOrder} onMove={() => moving.ask(delivery)} onMark={() => order && delivered.ask(order)} />
          {delivery.order_id && <PhoneFact label={t('delivery.viewOrder')} value={delivery.order_id} to={`/orders/${encodeURIComponent(delivery.order_id)}`} />}
          <DeliveryPhotos deliveryId={delivery.id} isDO={isDO} />
        </PhoneList>
        {itsOrder && !itsOrder.delivered_at && (
          <button type="button" className="btn-primary mt-4 w-full justify-center" onClick={() => delivered.ask(itsOrder)}>{t('delivered.mark')}</button>
        )}
        <DeliveryItemsManager deliveryId={deliveryId} />
        <div className="mt-7"><HistoryPanel kind="delivery" id={delivery.id} /></div>
        {dialogs}
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="fade-up">
        {/* min-w-0 lets the title shrink and wrap so Print stays on screen. */}
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/delivery')} className="btn-secondary !px-2.5 shrink-0" title={t('delivery.backToDelivery')} aria-label={t('delivery.backToDelivery')}>
            <ArrowLeft size={14} />
          </button>
          <div className="flex-1 min-w-0 flex items-center gap-x-2 gap-y-1 flex-wrap">
            <h2 className="font-display font-semibold text-navy-900 leading-tight break-all dark:text-slate-50">{delivery.id}</h2>
            <span className={`badge text-xs ${isDO ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400' : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400'}`}>
              {isDO ? t('delivery.deliveryOrder') : t('delivery.suratJalan')}
            </span>
          </div>
          <button
            onClick={print}
            className="btn-secondary flex items-center gap-1.5 shrink-0" aria-label={t('delivery.print')}
          >
            {/* Only its icon on the narrowest phones, where the word broke
                the number over two lines. */}
            <Printer size={14} aria-hidden /> <span className="[@media(max-width:359px)]:hidden">{t('delivery.print')}</span>
          </button>
        </div>

        {/* Who it's for and where it goes, under the title across the full
            width and wrapped: it was one line cut off with "…", which on a
            phone hid the order and client links. In line with the title
            once docked. */}
        <div className="mt-2 dock:pl-12 min-w-0">
          {/* A phone gives the company its own line; no line starts or ends
              with a "·" (.meta-line). */}
          <div className="meta-line text-xs text-slate-500 dark:text-slate-400">
            <p>
              <span className="meta-own-line font-medium text-slate-600 dark:text-slate-300">{delivery.company}</span>
              {delivery.contact_person && <span>{delivery.contact_person}</span>}
              {delivery.phone_number && <span className="font-mono whitespace-nowrap">{delivery.phone_number}</span>}
            </p>
          </div>
          {delivery.address && (
            <p className="mt-0.5 flex items-start gap-1 text-xs text-slate-500 dark:text-slate-400">
              <MapPin size={12} className="mt-px shrink-0" aria-hidden />
              <span className="min-w-0">{delivery.address}</span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4">
            {delivery.order_id && (
              <Link to={`/orders/${encodeURIComponent(delivery.order_id)}`}
                className="tap inline-flex items-center gap-1 py-1 text-xs font-medium text-navy-600 hover:text-navy-800 hover:underline dark:text-navy-300 dark:hover:text-slate-100">
                <ShoppingBag size={12} aria-hidden /> {t('delivery.viewOrder')} <span className="font-mono">{delivery.order_id}</span>
              </Link>
            )}
            {delivery.client_id && (
              <Link to={`/clients/${delivery.client_id}`}
                className="tap inline-flex items-center gap-1 py-1 text-xs font-medium text-navy-600 hover:text-navy-800 hover:underline dark:text-navy-300 dark:hover:text-slate-100">
                <Building2 size={12} aria-hidden /> {t('common.clientRecord')}
              </Link>
            )}
            {/* The address, contact, company and the rest, without going back
                to the list for it. */}
            <button type="button" onClick={() => setEditing(true)}
              className="tap inline-flex items-center gap-1 py-1 text-xs font-medium text-navy-600 hover:text-navy-800 hover:underline dark:text-navy-300 dark:hover:text-slate-100">
              <Pencil size={12} aria-hidden /> {t('delivery.formTitleEdit')}
            </button>
          </div>
          <PresenceNotice kind="delivery" id={delivery.id} className="mt-2" />
        </div>
      </div>

      <DeliveryDates delivery={delivery} order={itsOrder}
        onMove={() => moving.ask(delivery)} onMark={() => order && delivered.ask(order)} />
      {dialogs}

      <DeliveryPhotos deliveryId={delivery.id} isDO={isDO} />

      {/* Items — locked to this delivery, no picker (omitting
          onDeliveryIdChange puts the manager in "locked" mode: a read-only
          chip instead of a Delivery <select>). */}
      <DeliveryItemsManager deliveryId={deliveryId} />

      <HistoryPanel kind="delivery" id={delivery.id} />
    </div>
  )
}

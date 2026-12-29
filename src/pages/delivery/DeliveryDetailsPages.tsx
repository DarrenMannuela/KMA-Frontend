import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CalendarClock, Check, Package, PackageCheck, Printer, Pencil, MapPin, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { deliveryHooks, deliveryItemHooks, orderHooks } from '@/hooks'
import { backToList } from '@/hooks/useListView'
import { usePocket } from '@/hooks/usePocket'
import { useDateLocale } from '@/i18n/dateLocale'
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
import { HeadPanel, HEAD_LINK, HEAD_META, HEAD_PILL, HEAD_TITLE } from '@/components/ui/HeadPanel'
import { PageHead } from '@/components/ui/PageHead'
import { SOLID, type TileLook } from '@/components/ui/tileLook'
import { PhoneCard, PhoneFact, PhoneList } from '@/components/ui/phone'
import { useIsMobile } from '@/hooks/useIsMobile'
import { niceName } from '@/utils/niceName'
import { daysFromToday } from '@/utils/MonthUtils'
import { groupDigits } from '@/utils/NumberFormat'

const HEAD_TAG = 'inline-flex min-h-[1.875rem] items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-navy-900 dark:bg-white/15 dark:text-white'

/** The delivery's day as a leaf off a calendar. Only a picture of it: the line
 *  under it says the date, and changes it. */
function DateLeaf({ date }: { date: string }) {
  const locale = useDateLocale()
  const say = (pattern: string) => format(new Date(date), pattern, { locale })
  return (
    <span aria-hidden className="relative mr-1 mt-2.5 block w-[4.5rem] shrink-0 rounded-2xl bg-white text-center text-navy-900 shadow-soft">
      <span className="absolute -top-1.5 left-4 h-3 w-1.5 rounded-full bg-slate-500" /><span className="absolute -top-1.5 right-4 h-3 w-1.5 rounded-full bg-slate-500" />
      <span className="block rounded-t-2xl bg-red-600 pb-0.5 pt-1.5 text-xs font-bold uppercase tracking-wide text-white">{say('MMM')}</span>
      <span className="block pt-1 text-[1.75rem] font-bold leading-8 tabular-nums">{say('d')}</span>
      <span className="block pb-1.5 text-xs font-medium text-slate-600">{say('EEE')}</span>
    </span>
  )
}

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
  const locale = useDateLocale()
  const { data: allLines } = deliveryItemHooks.useList()
  const lines = allLines?.filter(l => l.delivery_id === deliveryId) ?? []
  // On a phone, whose list has no buttons on its rows, it's deleted here.
  const del = deliveryHooks.useDelete()
  const [deleting, setDeleting] = useState(false)

  const itsOrder = isDO && order && !order.cancelled_at ? order : null
  // Its day has gone by and nobody has said it arrived.
  const passed = !!itsOrder && !itsOrder.delivered_at && !!delivery?.date && daysFromToday(delivery.date) < 0
  const look: TileLook | null = !delivery ? null : !isDO ? 'sand' : itsOrder?.delivered_at ? 'sage' : passed ? 'gold' : 'sky'
  usePocket(look)
  const pcs = lines.reduce((n, l) => n + l.amount, 0)
  const boxes = new Set(lines.map(l => l.box_number).filter(Boolean)).size
  const howMuch = [t('delivery.list.pcs', { qty: groupDigits(String(pcs)) }), boxes > 0 && t('delivery.list.boxes', { count: boxes })].filter(Boolean).join(' · ')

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
        onConfirm={() => { setDeleting(false); navigate(backToList('/delivery')); del.mutate(delivery.id) }}
        onCancel={() => setDeleting(false)} />
    )}
  </>)
  const print = () => navigate(`/delivery/${encodeURIComponent(delivery.id)}/print`)

  // A phone: who it's for, a line for each thing about it that changes, then
  // what's in it. Print is in the top bar, and the rest behind its ⋯.
  if (isMobile) {
    const phone = delivery.phone_number
    return (
      <div className="px-4 pb-8">
        <PhoneBar title={delivery.id} back={{ to: backToList('/delivery'), label: t('delivery.backToDelivery') }}>
          <button type="button" className="bar-btn" onClick={print} aria-label={t('delivery.print')} title={t('delivery.print')}><Printer size={21} strokeWidth={1.75} aria-hidden /></button>
          <ActionMenu label={t('common.actions')}>
            <button type="button" className="menu-item" onClick={() => setEditing(true)}><Pencil aria-hidden /> {t('delivery.formTitleEdit')}</button>
            <button type="button" className="menu-item !text-red-600 dark:!text-red-400" onClick={() => setDeleting(true)}><Trash2 aria-hidden /> {t('delivery.deleteDelivery')}</button>
          </ActionMenu>
        </PhoneBar>
        <PageHead overlap side={delivery.date && <DateLeaf date={delivery.date} />} className="text-sm">
          <p className="text-[1.375rem] font-bold leading-7 tracking-[-0.01em] [overflow-wrap:anywhere]">
            {delivery.client_id
              ? <Link to={`/clients/${delivery.client_id}`} title={t('common.clientRecord')} className="tap -my-2 rounded-lg outline-none active:opacity-70 focus-visible:ring-2 focus-visible:ring-navy-400">{niceName(delivery.company)}</Link>
              : niceName(delivery.company)}
          </p>
          {(delivery.contact_person || phone) && (
            <p className="mt-1 text-navy-900/80 dark:text-white/80">
              {niceName(delivery.contact_person)}{delivery.contact_person && phone && ' · '}
              {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="tap -my-3 font-medium underline decoration-gold-500 decoration-2 underline-offset-4">{phone}</a>}
            </p>
          )}
          {delivery.address && <p className="mt-0.5 text-navy-900/80 [overflow-wrap:anywhere] dark:text-white/80">{niceName(delivery.address)}</p>}
          <p className="mt-3 flex flex-wrap gap-1.5 empty:hidden">
            {isDO && pcs > 0 && <span className={HEAD_TAG}><Package size={14} strokeWidth={2.25} aria-hidden />{howMuch}</span>}
            {itsOrder?.delivered_at ? <span className={HEAD_TAG}><Check size={14} strokeWidth={3} aria-hidden />{t('delivered.on', { date: format(new Date(itsOrder.delivered_at), 'd MMM', { locale }) })}</span>
              : passed && <span className={HEAD_TAG}><CalendarClock size={14} strokeWidth={2.25} aria-hidden />{t('deliveryDate.notMarked')}</span>}
          </p>
        </PageHead>
        <PhoneCard className="relative -mt-9">
        <PhoneList>
          <DeliveryDates delivery={delivery} order={itsOrder} onMove={() => moving.ask(delivery)} onMark={() => order && delivered.ask(order)} />
          {delivery.order_id && <PhoneFact label={t('delivery.viewOrder')} value={delivery.order_id} to={`/orders/${encodeURIComponent(delivery.order_id)}`} />}
          <DeliveryPhotos deliveryId={delivery.id} isDO={isDO} />
        </PhoneList>
        {itsOrder && !itsOrder.delivered_at && (
          <button type="button" className="btn-primary mb-2.5 mt-2 w-full justify-center" onClick={() => delivered.ask(itsOrder)}><PackageCheck size={17} aria-hidden /> {t('delivered.mark')}</button>
        )}
        </PhoneCard>
        <PresenceNotice kind="delivery" id={delivery.id} className="px-1 pt-3" />
        <DeliveryItemsManager deliveryId={deliveryId} />
        <PhoneCard className="mt-6 !py-0"><HistoryPanel kind="delivery" id={delivery.id} /></PhoneCard>
        {dialogs}
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-5">
      <HeadPanel look={look ?? 'sky'} lead={delivery.date && <DateLeaf date={delivery.date} />} back={{ run: () => navigate(backToList('/delivery')), label: t('delivery.backToDelivery') }}
        // The address, contact, company and the rest are changed from here,
        // without going back to the list for it.
        actions={<>
          <button type="button" onClick={() => setEditing(true)} className="btn-secondary"><Pencil size={14} aria-hidden /> {t('delivery.formTitleEdit')}</button>
          <button type="button" onClick={print} className="btn-secondary"><Printer size={14} aria-hidden /> {t('delivery.print')}</button>
        </>}
        title={<>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className={HEAD_TITLE}>{delivery.id}</h2>
            <span className={`inline-flex h-7 items-center rounded-full px-2.5 text-xs font-semibold ${SOLID[isDO ? 'sky' : 'sand']}`}>
              {isDO ? t('delivery.deliveryOrder') : t('delivery.suratJalan')}
            </span>
          </div>
          {/* Who it's for and where it goes, wrapped rather than cut off.
              No line starts or ends with a "·" (.meta-line). */}
          <div className={`meta-line mt-0.5 [overflow-wrap:anywhere] ${HEAD_META}`}>
            <p>
              <span className="font-semibold text-navy-900 dark:text-white">{delivery.company}</span>
              {delivery.contact_person && <span>{delivery.contact_person}</span>}
              {delivery.phone_number && <span className="font-mono whitespace-nowrap">{delivery.phone_number}</span>}
              {delivery.order_id && (
                <span className="whitespace-nowrap"><Link to={`/orders/${encodeURIComponent(delivery.order_id)}`} className={HEAD_LINK}>{t('delivery.viewOrder')} <span className="font-mono">{delivery.order_id}</span></Link></span>
              )}
              {delivery.client_id && (
                <span className="whitespace-nowrap"><Link to={`/clients/${delivery.client_id}`} className={HEAD_LINK}>{t('common.clientRecord')}</Link></span>
              )}
            </p>
          </div>
          {delivery.address && (
            <p className={`mt-0.5 flex items-start gap-1.5 ${HEAD_META}`}>
              <MapPin size={14} className="mt-[3px] shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{delivery.address}</span>
            </p>
          )}
        </>}>
        <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
          {isDO && pcs > 0 && <span className={HEAD_PILL}><Package size={15} strokeWidth={2.25} aria-hidden />{howMuch}</span>}
          {itsOrder?.delivered_at ? <span className={HEAD_PILL}><Check size={15} strokeWidth={3} aria-hidden />{t('delivered.on', { date: format(new Date(itsOrder.delivered_at), 'd MMM', { locale }) })}</span>
            : passed && <span className={HEAD_PILL}><CalendarClock size={15} strokeWidth={2.25} aria-hidden />{t('deliveryDate.notMarked')}</span>}
        </div>
        <PresenceNotice kind="delivery" id={delivery.id} className="pt-3" />
      </HeadPanel>

      {/* Its days beside the signed paper that comes back. */}
      <div className="grid items-stretch gap-5 lg:grid-cols-2">
        <DeliveryDates delivery={delivery} order={itsOrder}
          onMove={() => moving.ask(delivery)} onMark={() => order && delivered.ask(order)} />
        <DeliveryPhotos deliveryId={delivery.id} isDO={isDO} />
      </div>
      {dialogs}

      {/* Items — locked to this delivery, no picker (omitting
          onDeliveryIdChange puts the manager in "locked" mode: a read-only
          chip instead of a Delivery <select>). */}
      <DeliveryItemsManager deliveryId={deliveryId} />

      <HistoryPanel kind="delivery" id={delivery.id} />
    </div>
  )
}

import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Printer, Building2, ShoppingBag, MapPin } from 'lucide-react'
import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { deliveryHooks } from '@/hooks'
import { LoadingState, ErrorState } from '@/components/ui/Page'
import { useDateLocale } from '@/i18n/dateLocale'
import { DeliveryPhotos } from '@/components/delivery/DeliveryPhotos'
import { DeliveryItemsManager } from './DeliveryItemsManager'
import { usePresenceHere } from '@/utils/presence'
import { PresenceNotice } from '@/components/presence/Presence'
import { HistoryPanel } from '@/components/history/History'

export function DeliveryDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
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

  if (deliveryLoading) return <div className="p-4 md:p-6"><LoadingState label={t('delivery.loading')} /></div>
  // A failed fetch shows Retry, not "Delivery not found"; only a 404 says that.
  if (deliveryError) {
    return <div className="p-4 md:p-6"><ErrorState what={t('delivery.errorWhat')} onRetry={() => refetchDelivery()} error={deliveryFetchError} back={{ to: '/delivery' }} /></div>
  }
  if (!delivery) return <div className="p-4 md:p-6"><ErrorState what={t('delivery.errorWhat')} notFound back={{ to: '/delivery' }} /></div>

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
            onClick={() => navigate(`/delivery/${encodeURIComponent(delivery.id)}/print`)}
            className="btn-secondary flex items-center gap-1.5 shrink-0"
          >
            <Printer size={14} /> {t('delivery.print')}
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
              {delivery.date && <span className="whitespace-nowrap">{format(new Date(delivery.date), 'dd MMM yyyy', { locale: dateLocale })}</span>}
            </p>
          </div>
          {delivery.address && (
            <p className="mt-0.5 flex items-start gap-1 text-xs text-slate-500 dark:text-slate-400">
              <MapPin size={12} className="mt-px shrink-0" aria-hidden />
              <span className="min-w-0">{delivery.address}</span>
            </p>
          )}
          {(delivery.client_id || delivery.order_id) && (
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
            </div>
          )}
          <PresenceNotice kind="delivery" id={delivery.id} className="mt-2" />
        </div>
      </div>

      <DeliveryPhotos deliveryId={delivery.id} isDO={isDO} />

      {/* Items — locked to this delivery, no picker (omitting
          onDeliveryIdChange puts the manager in "locked" mode: a read-only
          chip instead of a Delivery <select>). */}
      <DeliveryItemsManager deliveryId={deliveryId} />

      <HistoryPanel kind="delivery" id={delivery.id} />
    </div>
  )
}

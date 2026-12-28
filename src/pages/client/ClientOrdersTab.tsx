import { Link, useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { ShoppingBag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState, TableSkeleton } from '@/components/ui'
import { ErrorState } from '@/components/ui/Page'
import { PhoneRow } from '@/components/ui/phone'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useDateLocale } from '@/i18n/dateLocale'
import { formatRp } from '@/utils/money'
import { orderPaymentStatus } from '@/utils/orderStatus'
import { poName } from '@/utils/orderId'
import type { Order } from '@/types'
import type { ClientOrders } from './useClientOrders'
import { ClientCredit } from './ClientCredit'

export function ClientOrdersTab({ data }: { data: ClientOrders }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const dateLocale = useDateLocale()
  const { orders, isLoading, isError, refetch, value, invoices } = data
  const open = (o: Order) => navigate(`/orders/${encodeURIComponent(o.id)}`)
  const day = (o: Order) => (o.date ? format(new Date(o.date), 'dd MMM yyyy', { locale: dateLocale }) : '—')
  const total = orders.reduce((n, o) => n + (value.get(o.id) ?? 0), 0)

  if (isLoading) return <div className="card mt-4 overflow-hidden"><TableSkeleton columns={isMobile ? 2 : 5} /></div>
  if (isError) return <div className="mt-4"><ErrorState what={t('clientsArea.orders.errorWhat')} onRetry={() => refetch()} /></div>
  if (orders.length === 0) {
    return (
      <div className="card mt-4">
        <EmptyState icon={ShoppingBag} title={t('clientsArea.orders.none')} subtitle={t('clientsArea.orders.noneHint')} />
      </div>
    )
  }

  return (
    <div className="mt-4 space-y-3">
      <ClientCredit data={data} />
      <p className="text-sm text-slate-600 dark:text-slate-300">
        {t('clientsArea.orders.summary', { count: orders.length, total: formatRp(total) })}
        {/* (On a phone the overview, a tap away, says what's owed.) */}
        {data.owed > 0 && !isMobile && <> · <span className={data.overdue ? 'text-red-600 font-medium dark:text-red-400' : 'font-medium text-navy-900 dark:text-slate-50'}>{t('clientsArea.orders.owed', { amount: formatRp(data.owed) })}</span></>}
      </p>
      <div className="card overflow-hidden">
        {isMobile ? (
          <ul>
            {orders.map(o => {
              const st = orderPaymentStatus(o.id, invoices, !!o.cancelled_at)
              return <PhoneRow key={o.id} name={o.id} to={`/orders/${encodeURIComponent(o.id)}`} amount={value.get(o.id) ? formatRp(value.get(o.id)!) : null}
                meta={`${day(o)}${o.po_number ? ` · ${poName(o.po_number)}` : ''}`} badge={<span className={`badge ${st.className}`}>{st.label}</span>} />
            })}
          </ul>
        ) : (
          <table className="kma-table">
            <thead>
              <tr>
                <th>{t('orders.columns.orderId')}</th>
                <th>{t('orders.columns.date')}</th>
                <th>{t('orders.columns.poNumber')}</th>
                <th className="!text-right">{t('orders.columns.value')}</th>
                <th>{t('orders.columns.payment')}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map(o => {
                const st = orderPaymentStatus(o.id, invoices, !!o.cancelled_at)
                return (
                  // The number is the link (for the keyboard); the rest of
                  // the row opens it too.
                  <tr key={o.id} className="cursor-pointer" onClick={e => { if (!(e.target as HTMLElement).closest('a')) open(o) }}>
                    <td><Link to={`/orders/${encodeURIComponent(o.id)}`} className="id-chip hover:underline">{o.id}</Link></td>
                    <td className="whitespace-nowrap">{day(o)}</td>
                    <td className="font-mono text-xs"><span className="block max-w-[9rem] truncate" title={o.po_number ?? undefined}>{o.po_number ?? '—'}</span></td>
                    <td className="!text-right font-mono tabular-nums whitespace-nowrap">
                      {value.get(o.id) ? formatRp(value.get(o.id)!) : <span className="font-sans text-xs text-slate-500 dark:text-slate-400">{t('orders.noItems')}</span>}
                    </td>
                    <td><span className={`badge ${st.className}`}>{st.label}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

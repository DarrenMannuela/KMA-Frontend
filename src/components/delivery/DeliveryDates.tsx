import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { CalendarClock, PackageCheck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PhoneFact } from '@/components/ui/phone'
import { SOLID, type TileLook } from '@/components/ui/tileLook'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Delivery, Order } from '@/types'
import { daysFromToday } from '@/utils/MonthUtils'
import { docName } from '@/utils/deliveryDoc'

/** The two days that matter on a delivery, side by side: the one on the
 *  paper, which moves when the trip does, and the one its order arrived. */
export function DeliveryDates({ delivery, order, onMove, onMark }: {
  delivery: Delivery
  /** Its order, when it can be marked delivered from here (a DO's). */
  order: Order | null
  onMove: () => void
  onMark: () => void
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const isMobile = useIsMobile()
  const doc = docName(delivery.type)
  // The short weekday on a phone keeps it on one line beside its button.
  const long = (d: string) => format(new Date(d), isMobile ? 'EEE, d MMM yyyy' : 'EEEE, d MMM yyyy', { locale })
  const away = delivery.date ? daysFromToday(delivery.date) : null
  const waiting = !!order && !order.delivered_at
  // The day has come and nobody has said it arrived: it may have, or the
  // trip was moved. Both answers are one tap away.
  const passed = away != null && away < 0 && waiting

  // A phone: two of the page's lines, each opening what changes it.
  if (isMobile) {
    return (<>
      <PhoneFact label={t('deliveryDate.label', { doc })} onClick={onMove} opens="dialog"
        value={<>{delivery.date ? long(delivery.date) : '—'}{away != null && (waiting || away >= 0) && <span className={`block text-sm ${passed ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}><DayAway days={away} /></span>}</>} />
      {order?.delivered_at && <PhoneFact label={t('delivered.label')} onClick={onMark} opens="dialog" value={long(order.delivered_at)} />}
    </>)
  }

  return (
    <div className="card fade-up flex flex-col justify-center gap-4 p-5">
      <Row icon={CalendarClock} look={passed ? 'gold' : 'sky'} label={t('deliveryDate.label', { doc })}
        value={delivery.date ? long(delivery.date) : '—'}
        note={away == null ? null : <span className={passed ? 'text-amber-700 dark:text-amber-400' : ''}><DayAway days={away} /></span>}
        action={<button type="button" className="btn-secondary btn-sm shrink-0" aria-label={t('deliveryDate.changeOf', { doc })} onClick={onMove}>{t('deliveryDate.change')}</button>} />
      {order && (
        <Row icon={PackageCheck} look="sand" label={t('delivered.ofOrder', { id: order.id })} done={!waiting}
          value={order.delivered_at ? t('delivered.on', { date: format(new Date(order.delivered_at), 'd MMM yyyy', { locale }) }) : t('delivered.notYet')}
          action={order.delivered_at
            ? <button type="button" className="btn-secondary btn-sm shrink-0" aria-label={t('delivered.change')} onClick={onMark}>{t('common.edit')}</button>
            : <button type="button" className="btn-secondary btn-sm shrink-0" onClick={onMark}>{t('delivered.mark')}</button>} />
      )}
    </div>
  )
}

function Row({ icon: Icon, look, label, value, note, done = false, action }: {
  icon: LucideIcon
  look: TileLook
  label: string
  value: string
  note?: React.ReactNode
  done?: boolean
  action: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${SOLID[done ? 'sage' : look]}`}><Icon size={18} strokeWidth={2.25} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-600 dark:text-slate-300">{label}</p>
        <p className={`text-base font-semibold leading-6 ${done ? 'text-green-700 dark:text-green-400' : 'text-navy-900 dark:text-slate-50'}`}>
          {value}
          {note && <span className="block text-xs font-normal leading-4 text-slate-600 dark:text-slate-300">{note}</span>}
        </p>
      </div>
      {action}
    </div>
  )
}

/** "hari ini", "besok", "3 hari lagi", "8 hari lalu". */
export function DayAway({ days }: { days: number }) {
  const { t } = useTranslation()
  return <>{days === 0 ? t('deliveryDate.away.today') : days === 1 ? t('deliveryDate.away.tomorrow') : days === -1 ? t('deliveryDate.away.yesterday')
    : days > 0 ? t('deliveryDate.away.in', { count: days }) : t('deliveryDate.away.ago', { count: -days })}</>
}

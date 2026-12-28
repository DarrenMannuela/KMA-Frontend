import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { addDays, format } from 'date-fns'
import { Form, FormField } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { QuickDays } from '@/components/ui/QuickDays'
import { deliveryHooks, orderHooks, useDeliveryPhotos } from '@/hooks'
import type { DateMove } from '@/hooks/useDateMoves'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Delivery } from '@/types'
import { daysFromToday, localDay } from '@/utils/MonthUtils'
import { docName } from '@/utils/deliveryDoc'

const QUICK = ['today', 'tomorrow', 'dayAfter'] as const

/** Moves a DO or Surat Jalan to the day it really goes out. The order's other
 *  papers for the same trip (same day) come along unless unticked, and so
 *  does the order's own delivered mark when it was set to that day. */
export function DeliveryDateDialog({ delivery, to, saving, onSave, onClose }: {
  delivery: Delivery
  /** The day to start on (it was dropped there on the calendar). */
  to?: string
  saving: boolean
  onSave: (moves: DateMove[]) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const { data: deliveries = [] } = deliveryHooks.useList()
  const { data: order } = orderHooks.useGet(delivery.order_id ?? '')
  const signed = !!useDeliveryPhotos().get(delivery.id)?.length
  const was = localDay(delivery.date)
  const [day, setDay] = useState(to ?? was)
  const [staying, setStaying] = useState<string[]>([])
  const say = (d: string) => format(new Date(`${d}T00:00`), 'd MMM yyyy', { locale })
  const doc = docName(delivery.type)

  const moved = !!day && day !== was
  const together = delivery.order_id ? deliveries.filter(d => d.id !== delivery.id && d.order_id === delivery.order_id && localDay(d.date) === was) : []
  // Marked delivered on this very day: the mark was the paper's day, so it
  // follows, but never into the future.
  const marked = order?.delivered_at ?? null
  const ahead = !!day && daysFromToday(day) > 0
  const markFollows = !!marked && localDay(marked) === was && !ahead
  const lateBy = moved && order?.deadline && !marked && !order.cancelled_at
    ? Math.round((Date.parse(day) - Date.parse(localDay(order.deadline))) / 86400000) : 0

  const extras = [
    ...together.map(d => ({ key: d.id, label: d.id, note: docName(d.type) })),
    ...(markFollows ? [{ key: 'mark', label: t('deliveryDate.mark', { id: order!.id }), note: null }] : []),
  ]
  const toggle = (key: string) => setStaying(s => (s.includes(key) ? s.filter(k => k !== key) : [...s, key]))

  const save = () => {
    if (!moved) { onClose(); return }
    const moveTo = new Date(day).toISOString()
    onSave([
      { of: 'delivery', id: delivery.id, from: delivery.date, to: moveTo },
      ...together.filter(d => !staying.includes(d.id)).map(d => ({ of: 'delivery' as const, id: d.id, from: d.date, to: moveTo })),
      ...(markFollows && !staying.includes('mark') ? [{ of: 'order' as const, id: order!.id, from: marked, to: moveTo }] : []),
    ])
  }

  return (
    <Modal title={t('deliveryDate.changeOf', { doc })} onClose={onClose}>
      <Form onSubmit={save} className="space-y-4">
        <div className="text-sm">
          <p className="font-medium text-navy-900 dark:text-slate-50"><span className="font-mono">{delivery.id}</span>{delivery.company && <> · {delivery.company}</>}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('deliveryDate.now', { date: say(was) })}</p>
        </div>
        <FormField label={t('deliveryDate.new')} required>
          <input className="field" type="date" min="2000-01-01" max="2100-12-31" value={day} onChange={e => setDay(e.target.value)} />
        </FormField>
        {/* The days it usually becomes, without opening the calendar. */}
        <QuickDays value={day} onPick={setDay} days={QUICK.map((k, n) => ({ label: t(`deliveryDate.quick.${k}`), day: format(addDays(new Date(), n), 'yyyy-MM-dd') }))} />
        {lateBy > 0 && (
          <p className="text-xs text-amber-700 dark:text-amber-400" role="status">{t('deliveryDate.pastDeadline', { count: lateBy, date: say(localDay(order!.deadline)) })}</p>
        )}
        {moved && extras.length > 0 && (
          <fieldset>
            <legend className="field-label">{t('deliveryDate.along')}</legend>
            {extras.map(x => (
              <label key={x.key} className="flex min-h-[2.75rem] items-center gap-2.5 text-sm text-navy-900 dock:min-h-[2rem] dark:text-slate-100">
                <input type="checkbox" checked={!staying.includes(x.key)} onChange={() => toggle(x.key)} />
                <span className="min-w-0"><span className={x.note ? 'font-mono' : ''}>{x.label}</span>{x.note && <span className="text-slate-500 dark:text-slate-400"> · {x.note}</span>}</span>
              </label>
            ))}
          </fieldset>
        )}
        {moved && marked && ahead && (
          <p className="text-xs text-amber-700 dark:text-amber-400">{t('deliveryDate.alreadyDelivered', { id: order!.id, date: say(localDay(marked)) })}</p>
        )}
        {moved && (
          <p className="text-xs text-slate-500 dark:text-slate-400">{t(signed ? 'deliveryDate.signedOld' : 'deliveryDate.reprint', { date: say(was) })}</p>
        )}
        <div className="form-actions flex gap-2">
          <button type="submit" className="btn-primary" disabled={saving}>{t('common.save')}</button>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </Form>
    </Modal>
  )
}

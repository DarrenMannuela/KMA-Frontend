import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { Form, FormField } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { deliveryHooks, useOrderRemainingItems } from '@/hooks'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Delivery, Order } from '@/types'
import { localDay, todayISODate } from '@/utils/MonthUtils'
import { groupDigits } from '@/utils/NumberFormat'

/** Asks the day an order was delivered (today unless changed). On one already
 *  marked it changes the day, or takes the mark off. When its papers say
 *  another day, they can take this one too. */
export function DeliveredDialog({ order, saving, onSave, onClose }: {
  order: Order
  saving: boolean
  /** The day, or null to take the mark off, and the papers to date the same. */
  onSave: (day: string | null, papers: Delivery[]) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const marked = !!order.delivered_at
  const [day, setDay] = useState(marked ? localDay(order.delivered_at) : todayISODate())
  const items = useOrderRemainingItems(order.id)
  const ordered = items.reduce((n, r) => n + r.amount, 0)
  const onDo = items.reduce((n, r) => n + Math.min(r.amount, r.delivered), 0)
  const qty = (n: number) => groupDigits(String(n))
  // The last trip's papers, when they carry another day than this one. Only
  // offered: goods can arrive days after the day on their DO, and that DO is
  // then right as it is.
  const { data: deliveries = [] } = deliveryHooks.useList()
  const own = deliveries.filter(d => d.order_id === order.id)
  const last = own.map(d => localDay(d.date)).sort().pop()
  const off = day && last !== day ? own.filter(d => localDay(d.date) === last) : []
  const [redate, setRedate] = useState(false)
  return (
    <Modal title={t(marked ? 'delivered.titleEdit' : 'delivered.title', { id: order.id })} onClose={onClose}>
      <Form onSubmit={() => onSave(day, redate ? off : [])} className="space-y-4">
        <div>
          <p className="text-sm font-medium text-navy-900 dark:text-slate-50">{order.company}</p>
          {/* What the papers say, when it isn't everything: said, not refused.
              Whether it arrived is for whoever marks it to know. */}
          {ordered > 0 && onDo < ordered && (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{t('delivered.notAllOnDo', { onDo: qty(onDo), ordered: qty(ordered) })}</p>
          )}
        </div>
        <FormField label={t('delivered.day')} required>
          <input className="field" type="date" value={day} min="2000-01-01" max={todayISODate()} onChange={e => setDay(e.target.value)} />
        </FormField>
        {off.length > 0 && (
          <label className="flex items-start gap-2.5 text-sm text-navy-900 dark:text-slate-100">
            <input type="checkbox" className="mt-0.5" checked={redate} onChange={e => setRedate(e.target.checked)} />
            <span>
              {t('delivered.redate')}
              <span className="block text-xs text-slate-500 dark:text-slate-400">{off.map(d => d.id).join(', ')} · {format(new Date(`${last}T00:00`), 'd MMM yyyy', { locale })}</span>
            </span>
          </label>
        )}
        <div className="form-actions flex flex-wrap gap-2">
          <button type="submit" className="btn-primary" disabled={saving}>{t(marked ? 'common.save' : 'delivered.mark')}</button>
          {marked && <button type="button" className="btn-secondary" disabled={saving} onClick={() => onSave(null, [])}>{t('delivered.unmark')}</button>}
          <button type="button" className={marked ? 'btn-ghost' : 'btn-secondary'} onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </Form>
    </Modal>
  )
}

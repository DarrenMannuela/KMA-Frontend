import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Form, FormField } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { QuickDays } from '@/components/ui/QuickDays'
import type { Order } from '@/types'
import { localDay, todayISODate } from '@/utils/MonthUtils'
import { shiftDay } from '@/utils/shopCalendar'

/** Sets, moves or takes off an order's delivery deadline, without the rest of
 *  the order's form around it. */
export function DeadlineDialog({ order, saving, onSave, onClose }: {
  order: Order
  saving: boolean
  /** The day, or null to take it off. */
  onSave: (day: string | null) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const was = order.deadline ? localDay(order.deadline) : ''
  const [day, setDay] = useState(was)
  const today = todayISODate()
  return (
    <Modal title={t(was ? 'orderStage.deadline.change' : 'orderStage.deadline.set')} size="sm" onClose={onClose}>
      <Form onSubmit={() => (day === was ? onClose() : onSave(day))} className="space-y-4">
        <p className="text-sm font-medium text-navy-900 dark:text-slate-50"><span className="font-mono">{order.id}</span>{order.company && <> · {order.company}</>}</p>
        <FormField label={t('orderStage.deadline.label')} required>
          <input className="field" type="date" min="2000-01-01" max="2100-12-31" value={day} onChange={e => setDay(e.target.value)} />
        </FormField>
        {/* An order usually takes two to three weeks. */}
        <QuickDays value={day} onPick={setDay} days={[1, 2, 3].map(n => ({ label: t('calendar.weeks', { count: n }), day: shiftDay(today, n * 7) }))} />
        {day && order.date && day < localDay(order.date) && (
          <p className="text-xs text-amber-700 dark:text-amber-400" role="status">{t('orderStage.deadline.beforeOrder')}</p>
        )}
        <div className="form-actions flex flex-wrap gap-2">
          <button type="submit" className="btn-primary" disabled={saving}>{t('common.save')}</button>
          {was && <button type="button" className="btn-secondary" disabled={saving} onClick={() => onSave(null)}>{t('orderStage.deadline.remove')}</button>}
          <button type="button" className={was ? 'btn-ghost' : 'btn-secondary'} onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </Form>
    </Modal>
  )
}

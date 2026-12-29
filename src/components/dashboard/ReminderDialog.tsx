import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Form, FormField } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { QuickDays } from '@/components/ui/QuickDays'
import { reminderHooks } from '@/hooks'
import type { Order, Reminder } from '@/types'
import { todayISODate } from '@/utils/MonthUtils'
import { fullOrderId } from '@/utils/orderId'
import { shiftDay } from '@/utils/shopCalendar'

/** As the server's (see ReminderHandler.go). */
const MAX_TEXT = 300

/** Writes a reminder down, or changes or deletes `reminder`: what to do, by
 *  when, and for which order. Only the first has to be filled in. */
export function ReminderDialog({ reminder, orders, onClose }: { reminder: Reminder | null; orders: Order[]; onClose: () => void }) {
  const { t } = useTranslation()
  const [text, setText] = useState(reminder?.text ?? '')
  const [due, setDue] = useState(reminder?.due ?? '')
  const [order, setOrder] = useState(reminder?.order_id ?? '')
  const [noOrder, setNoOrder] = useState<string | null>(null)
  const create = reminderHooks.useCreate(), update = reminderHooks.useUpdate(), remove = reminderHooks.useDelete()
  const saving = create.isPending || update.isPending || remove.isPending
  const listId = useId(), errorId = useId()
  const today = todayISODate()

  const save = () => {
    const orderId = fullOrderId(order, orders)
    if (orderId && !orders.some(o => o.id === orderId)) { setNoOrder(orderId); return }
    const body = { text: text.trim(), due: due || null, order_id: orderId || null }
    if (!reminder) create.mutate(body, { onSuccess: onClose })
    else if (body.text === reminder.text && body.due === reminder.due && body.order_id === reminder.order_id) onClose()
    else update.mutate({ id: reminder.id, body }, { onSuccess: onClose })
  }
  return (
    <Modal title={t(reminder ? 'reminders.edit' : 'reminders.new')} size="sm" onClose={onClose}>
      <Form onSubmit={save} className="space-y-4">
        <FormField label={t('reminders.text')} required>
          {/* Enter saves, as in every other field; a long one still shows whole. */}
          <textarea className="field resize-none" rows={2} maxLength={MAX_TEXT} value={text} placeholder={t('reminders.placeholder')}
            onChange={e => setText(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} />
        </FormField>
        <FormField label={t('reminders.due')}>
          <input className="field" type="date" min="2000-01-01" max="2100-12-31" value={due} onChange={e => setDue(e.target.value)} />
        </FormField>
        <QuickDays value={due} onPick={setDue} days={[
          { label: t('deliveryDate.quick.today'), day: today },
          { label: t('deliveryDate.quick.tomorrow'), day: shiftDay(today, 1) },
          { label: t('calendar.weeks', { count: 1 }), day: shiftDay(today, 7) },
        ]} />
        <div>
          <FormField label={t('ledger.orderOptional')}>
            <input className="field font-mono" list={listId} value={order} placeholder="014/KMA/26" aria-invalid={!!noOrder} aria-describedby={noOrder ? errorId : undefined}
              onChange={e => { setOrder(e.target.value.toUpperCase()); setNoOrder(null) }} onBlur={() => setOrder(v => fullOrderId(v, orders))} />
          </FormField>
          {noOrder && <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{t('serverErrors.orderMissing', { id: noOrder })}</p>}
          <datalist id={listId}>
            {orders.filter(o => !o.cancelled_at).slice(-300).reverse().map(o => <option key={o.id} value={o.id}>{o.company ?? ''}</option>)}
          </datalist>
        </div>
        <div className="form-actions flex flex-wrap gap-2">
          <button type="submit" className="btn-primary" disabled={saving}>{t('common.save')}</button>
          {reminder && <button type="button" className="btn-secondary" disabled={saving} onClick={() => remove.mutate(reminder.id, { onSuccess: onClose })}>{t('common.delete')}</button>}
          <button type="button" className={reminder ? 'btn-ghost' : 'btn-secondary'} onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </Form>
    </Modal>
  )
}

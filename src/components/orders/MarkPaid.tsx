import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/ui/Modal'
import { Form, FormField } from '@/components/ui'
import { todayISODate } from '@/utils/MonthUtils'
import type { Invoice } from '@/types'

/** Asks the day an invoice was paid (today unless changed), so a paid date
 *  always means paid. */
export function MarkPaidDialog({ invoice, saving = false, onConfirm, onClose }: {
  invoice: Invoice
  saving?: boolean
  onConfirm: (date: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [date, setDate] = useState(invoice.paid_date ? invoice.paid_date.slice(0, 10) : todayISODate())
  return (
    <Modal title={t('invoiceList.markPaidTitle', { id: invoice.id })} onClose={onClose}>
      <Form onSubmit={() => onConfirm(date)} className="space-y-4">
        <FormField label={t('invoiceList.paidOn')} required>
          <input className="field" type="date" value={date} max={todayISODate()} onChange={e => setDate(e.target.value)} />
        </FormField>
        <div className="form-actions flex flex-wrap gap-2">
          <button type="submit" className="btn-primary" disabled={saving}>{t('invoiceList.markPaid')}</button>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </Form>
    </Modal>
  )
}

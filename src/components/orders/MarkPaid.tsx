import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/ui/Modal'
import { Form, FormField } from '@/components/ui'
import { todayISODate, localDay } from '@/utils/MonthUtils'
import type { Invoice } from '@/types'
import { invoiceHooks, buktiKasHooks } from '@/hooks'
import { invoiceAmount } from '@/utils/invoiceAmount'
import { formatRp } from '@/utils/money'

/** Asks the day an invoice was paid (today unless changed), so a paid date
 *  always means paid. */
export function MarkPaidDialog({ invoice, saving = false, onConfirm, onClose }: {
  invoice: Invoice
  saving?: boolean
  onConfirm: (date: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [date, setDate] = useState(invoice.status === 'paid' && invoice.paid_date ? localDay(invoice.paid_date) : todayISODate())
  // What's being marked paid, and that it records no cash (a Bukti Kas line
  // can pay the invoice instead): it asked only for a date before.
  const { data: all = [] } = invoiceHooks.useList()
  // Being paid in instalments through Bukti Kas: the rest is recorded there
  // too (the server refuses it here, as it would count twice).
  const { data: lines = [] } = buktiKasHooks.useList()
  const inParts = invoice.status !== 'paid' && lines.some(l => l.invoice_id === invoice.id)
  return (
    <Modal title={t('invoiceList.markPaidTitle', { id: invoice.id })} onClose={onClose}>
      <Form onSubmit={() => onConfirm(date)} className="space-y-4">
        <div>
          <p className="currency text-lg font-semibold text-navy-900 dark:text-slate-50">{formatRp(invoiceAmount(invoice, all))}</p>
          <p className="text-sm text-slate-600 dark:text-slate-300">{invoice.kepada_yth}</p>
          {inParts
            ? <p role="alert" className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-400">{t('invoiceList.payingInParts')}</p>
            : <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('invoiceList.markPaidNoCash')}</p>}
        </div>
        <FormField label={t('invoiceList.paidOn')} required>
          <input className="field" type="date" value={date} max={todayISODate()} onChange={e => setDate(e.target.value)} />
        </FormField>
        <div className="form-actions flex flex-wrap gap-2">
          <button type="submit" className="btn-primary" disabled={saving || inParts}>{t('invoiceList.markPaid')}</button>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </Form>
    </Modal>
  )
}

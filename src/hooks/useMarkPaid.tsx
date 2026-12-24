import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { invoiceHooks } from '@/hooks'
import type { Invoice } from '@/types'

/** Marking an invoice paid (on a given day) or unpaid again. Lives in the
 *  page, not the dialog, so the toast's Undo still works once the dialog
 *  has closed.
 *  Used by the invoice list and the order page's next step (MarkPaidDialog). */
export function useMarkPaid() {
  const { t } = useTranslation()
  // It says what happened itself, so the generic "Invoice updated" stays out.
  const update = invoiceHooks.useUpdate({ quiet: true })
  const withUndo = (message: string, undo: () => void) => toast(toastItem => (
    <span className="flex items-center gap-3">
      {message}
      <button
        type="button"
        className="font-semibold text-navy-300 hover:text-white underline underline-offset-2"
        onClick={() => { toast.dismiss(toastItem.id); undo() }}
      >
        {t('common.undo')}
      </button>
    </span>
  ))
  // Undo puts the paid date back as it was: one tap on a paid badge cleared
  // it with no way back. The undo of an undo says it plainly, no third Undo.
  const unpaid = (inv: Invoice, { offerUndo = true } = {}) => update.mutate(
    { id: inv.id, body: { status: 'unpaid', paid_date: null } },
    {
      onSuccess: () => {
        if (offerUndo && inv.status === 'paid' && inv.paid_date) withUndo(t('invoiceList.markedUnpaid'), () => paid(inv, inv.paid_date!, { offerUndo: false }))
        else toast.success(t('invoiceList.markedUnpaid'))
      },
    },
  )
  const paid = (inv: Invoice, date: string, { offerUndo = true } = {}) => update.mutate(
    { id: inv.id, body: { status: 'paid', paid_date: new Date(date).toISOString() } },
    {
      // A paid invoice drops out of an Unpaid list, so the toast offers Undo.
      onSuccess: () => {
        if (offerUndo) withUndo(t('invoiceList.markedPaid'), () => unpaid(inv, { offerUndo: false }))
        else toast.success(t('invoiceList.markedPaid'))
      },
    },
  )
  return { paid, unpaid, isPending: update.isPending }
}

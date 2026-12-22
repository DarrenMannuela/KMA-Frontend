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
  const unpaid = (inv: Invoice) => update.mutate(
    { id: inv.id, body: { status: 'unpaid', paid_date: null } },
    { onSuccess: () => { toast.success(t('invoiceList.markedUnpaid')) } },
  )
  const paid = (inv: Invoice, date: string) => update.mutate(
    { id: inv.id, body: { status: 'paid', paid_date: new Date(date).toISOString() } },
    {
      // A paid invoice drops out of an Unpaid list, so the toast offers Undo.
      onSuccess: () => {
        toast(toastItem => (
          <span className="flex items-center gap-3">
            {t('invoiceList.markedPaid')}
            <button
              type="button"
              className="font-semibold text-navy-300 hover:text-white underline underline-offset-2"
              onClick={() => { toast.dismiss(toastItem.id); unpaid(inv) }}
            >
              {t('common.undo')}
            </button>
          </span>
        ))
      },
    },
  )
  return { paid, unpaid, isPending: update.isPending }
}

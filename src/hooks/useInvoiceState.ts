import { differenceInCalendarDays, format } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Invoice } from '@/types'
import { isPastDue } from '@/utils/orderStatus'

/** Where one invoice stands in words and colour: paid on, overdue, due or
 *  cancelled. The same line on the order's page and in the Orders list. */
export function useInvoiceState(): (invoice: Invoice) => { text: string; className: string } {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const fmt = (d: string) => format(new Date(d), 'dd MMM yyyy', { locale })
  return invoice => {
    if (invoice.status === 'cancelled') return { text: t('orders.detail.cancel.invoiceCancelled'), className: 'text-slate-500 dark:text-slate-400' }
    if (invoice.status === 'paid') return { text: invoice.paid_date ? t('orders.detail.payment.paidOn', { date: fmt(invoice.paid_date) }) : t('common.paid'), className: 'text-green-700 dark:text-green-400' }
    if (isPastDue(invoice)) {
      const days = differenceInCalendarDays(new Date(), new Date(invoice.due_date!))
      return { text: `${t('dashboard.overdueBy', { count: days })} · ${fmt(invoice.due_date!)}`, className: 'text-red-600 font-semibold dark:text-red-400' }
    }
    return { text: invoice.due_date ? t('orders.detail.payment.dueOn', { date: fmt(invoice.due_date) }) : t('orders.detail.payment.noDueDate'), className: 'text-slate-500 dark:text-slate-400' }
  }
}

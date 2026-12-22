/** The tint behind an invoice's type (DP, Pelunasan, a full invoice) in the
 *  dashboard, the invoice list and the invoice switcher. Neutral on purpose:
 *  colour in the app means a status (red overdue, green paid, blue waiting
 *  for payment), so the type is told apart by its name, with DP in a soft
 *  navy and the rest in grey. */
export const invoiceTypeTag = (type: string | null | undefined): string =>
  type === 'dp'
    ? 'bg-navy-50 text-navy-700 dark:bg-navy-500/20 dark:text-navy-100'
    : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'

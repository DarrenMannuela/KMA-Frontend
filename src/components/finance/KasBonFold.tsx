import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { formatDay } from '@/utils/MonthUtils'

/** On a phone, a Kas Bon's number, date and description on one row: they're
 *  filled in already, and what was bought comes first. A tap opens the fields. */
export function KasBonFold({ id, date, description, open = false, children }: {
  id: string
  date: string
  description: string
  /** Something in it needs fixing. */
  open?: boolean
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  const [opened, setOpened] = useState(false)
  const on = open || opened
  return (
    <div className="rounded-2xl bg-slate-100 dark:bg-white/[0.06]" data-kasbon-fold>
      <button type="button" aria-expanded={on} onClick={() => setOpened(o => !o)} className="flex min-h-[3.5rem] w-full items-center gap-3 rounded-2xl px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-navy-400">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-navy-900 dark:text-white">{id || 'Kas Bon'}<span className="font-normal text-slate-600 dark:text-slate-300"> · {formatDay(date)}</span></span>
          <span className="block truncate text-sm text-slate-600 dark:text-slate-300">{description || t('kasBon.descriptionAuto')}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-navy-900 underline decoration-gold-500 decoration-2 underline-offset-4 dark:text-white">{on ? t('ledger.done') : t('common.edit')}</span>
        <ChevronDown size={16} aria-hidden className={`-ml-2 shrink-0 text-slate-500 transition-transform motion-reduce:transition-none dark:text-slate-400 ${on ? 'rotate-180' : ''}`} />
      </button>
      <div hidden={!on} className="px-4 pb-4 [&_.field]:!bg-white dark:[&_.field]:!bg-navy-950">{children}</div>
    </div>
  )
}

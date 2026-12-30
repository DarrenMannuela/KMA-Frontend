import { PhoneBar } from '@/components/layout/PhoneBar'
import { PageHead } from '@/components/ui/PageHead'
import type { PictureName } from '@/components/ui/pictures'
import { useTranslation } from 'react-i18next'

/** The top of a pocket's page on a phone, in the pocket's colour (its page's
 *  backdrop, see phoneBackdrop): the period, what it comes to, and a line on
 *  that. The top bar over it is the same colour, with the way back. */
export function PocketHead({ title, back, picture, period, amount, note, bad = false, compact = false, children }: {
  title: string
  /** Where its Back goes; Finance's overview unless said. */
  back?: { to: string; label: string }
  picture?: PictureName
  /** The page's PeriodPicker, where it has one. */
  period?: React.ReactNode
  amount: string
  note?: React.ReactNode
  /** The amount is a loss. */
  bad?: boolean
  /** A page laid out to one screen: less room round the total. */
  compact?: boolean
  /** Under the total: how far along its budget is. */
  children?: React.ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className={`-mx-4 rounded-b-[1.75rem] bg-[var(--pocket)] px-4 ${compact ? 'pb-3.5' : 'pb-5'}`}>
      <PhoneBar title={title} back={back ?? { to: '/finance', label: t('financePhone.back') }} />
      {period}
      <PageHead picture={picture} className="!pb-0">
        <p className={`${compact ? 'pt-0.5' : 'pt-2'} font-mono font-bold leading-tight tracking-[-0.02em] ${bad ? 'text-red-700 dark:text-red-300' : ''}`}
          // Beside the picture, a long amount is smaller rather than cut.
          style={{ fontSize: `min(1.75rem, calc((100vw - ${picture ? '7.75rem' : '2rem'}) / ${(amount.length * 0.55).toFixed(1)}))` }}>{amount}</p>
        {note && <p className="mt-0.5 text-sm text-navy-900/80 dark:text-white/80">{note}</p>}
      </PageHead>
      {children}
    </div>
  )
}

/** How much of a budget is gone. */
export function PocketBudget({ spent, budget, text }: { spent: number; budget: number; text: string }) {
  const over = spent > budget
  return (
    <div className="mt-3.5 text-navy-900 dark:text-white">
      <div className="h-2.5 overflow-hidden rounded-full bg-white/70 dark:bg-white/15">
        <div className={`h-full rounded-full ${over ? 'bg-red-600 dark:bg-red-400' : 'bg-navy-900 dark:bg-white'}`} style={{ width: `${Math.min(100, (spent / budget) * 100)}%` }} />
      </div>
      <p className={`mt-1.5 text-sm font-medium ${over ? 'text-red-700 dark:text-red-300' : ''}`}>{text}</p>
    </div>
  )
}

import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** The top of a page: the line saying what's on it, and the page's actions.
 *  The top bar and the section tab already name the page, so the title is
 *  for screen readers only (as on the list pages), and the decorative icon
 *  tile is gone: the same name three times over, with a navy badge, was
 *  the busiest part of these pages. `icon` is still accepted, unused. */
export function PageHeader({ title, subtitle, actions }: {
  icon?: LucideIcon
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 mb-5 fade-up">
      <h2 className="sr-only">{title}</h2>
      {/* Takes the rest of the row and wraps, so nothing is cut off. */}
      <div className="flex-1 basis-48 min-w-0">
        {subtitle && <p className="text-slate-500 text-sm dark:text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** A white card, optionally with a title row (and actions on its right). */
export function Card({ id, title, icon: Icon, actions, actionsFullOnPhone = false, children, className = '', bodyClassName = 'p-5' }: {
  id?: string
  title?: ReactNode
  icon?: LucideIcon
  actions?: ReactNode
  /** The actions take their own full-width row on a phone (a switch whose
   *  options share the width), instead of hanging at the right. */
  actionsFullOnPhone?: boolean
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section id={id} className={`card ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
          {Icon && <Icon className="w-4 h-4 text-navy-500" />}
          {title && <h3 className="font-semibold text-navy-900 text-sm dark:text-slate-100">{title}</h3>}
          {actions && <div className={`ml-auto flex flex-wrap items-center gap-2 ${actionsFullOnPhone ? 'w-full sm:w-auto' : ''}`}>{actions}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useTranslation()
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500 dark:text-slate-400">
      <Loader2 className="w-5 h-5 text-navy-400 animate-spin" aria-hidden /> {label ?? t('common.loading')}
    </div>
  )
}

/** A fetch that failed: says what, and offers to try again. */
export function ErrorState({ what, onRetry }: { what: string; onRetry?: () => void }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="flex flex-col items-center justify-center py-16 text-center">
      <AlertTriangle className="w-9 h-9 mb-3 text-red-300 dark:text-red-400/70" aria-hidden />
      <p className="font-medium text-slate-600 text-sm dark:text-slate-300">{t('common.couldntLoad', { what })}</p>
      <p className="text-xs text-slate-500 mt-1 mb-4 dark:text-slate-400">{t('common.checkConnection')}</p>
      {onRetry && <button className="btn-secondary btn-sm" onClick={onRetry}>{t('common.retry')}</button>}
    </div>
  )
}

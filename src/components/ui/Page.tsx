import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, ArrowLeft, Loader2, SearchX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { isNotFound } from '@/api'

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

// The grey lines in these states are slate-600, not 500: on a print page's
// slightly darker frame (slate-100) slate-500 fell just short of 4.5:1.
export function LoadingState({ label }: { label?: string }) {
  const { t } = useTranslation()
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600 dark:text-slate-400">
      <Loader2 className="w-5 h-5 text-navy-400 animate-spin" aria-hidden /> {label ?? t('common.loading')}
    </div>
  )
}

/** Something that isn't there, said calmly, with the way back. No Retry:
 *  asking again gets the same answer. Used for a record the server says
 *  doesn't exist, and for an address no page has. */
export function NotFoundState({ title, body, back }: { title: string; body: string; back: { to: string; label: string } }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <SearchX className="w-9 h-9 mb-3 text-slate-300 dark:text-slate-600" aria-hidden />
      <h2 className="font-medium text-slate-700 text-sm dark:text-slate-200">{title}</h2>
      <p className="text-xs text-slate-600 mt-1 mb-4 max-w-sm text-balance dark:text-slate-400">{body}</p>
      <Link to={back.to} className="btn-secondary btn-sm">
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden /> {back.label}
      </Link>
    </div>
  )
}

/** A fetch that failed: says what, and offers to try again. When the
 *  failure is the server saying the record doesn't exist (`error` is a 404,
 *  or `notFound` when there's simply nothing), it says that instead, with
 *  `back` (the list it belongs to) rather than Retry. Without `back` it
 *  stays the plain error. */
export function ErrorState({ what, onRetry, error, notFound, back }: {
  what: string
  onRetry?: () => void
  error?: unknown
  notFound?: boolean
  back?: { to: string; label?: string }
}) {
  const { t } = useTranslation()
  if (back && (notFound || isNotFound(error))) {
    return <NotFoundState title={t('common.notFoundTitle', { what })} body={t('common.notFoundBody')} back={{ to: back.to, label: back.label ?? t('common.backToList') }} />
  }
  return (
    <div role="alert" className="flex flex-col items-center justify-center py-16 text-center">
      <AlertTriangle className="w-9 h-9 mb-3 text-red-300 dark:text-red-400/70" aria-hidden />
      <p className="font-medium text-slate-700 text-sm dark:text-slate-200">{t('common.couldntLoad', { what })}</p>
      <p className="text-xs text-slate-600 mt-1 mb-4 max-w-sm text-balance dark:text-slate-400">{t('common.checkConnection')}</p>
      {onRetry && <button className="btn-secondary btn-sm" onClick={onRetry}>{t('common.retry')}</button>}
    </div>
  )
}

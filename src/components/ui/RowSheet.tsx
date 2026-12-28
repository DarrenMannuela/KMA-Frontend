import { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Pencil, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useDialog } from '@/hooks/useDialog'

/** A row's sheet on a phone: its details, the button to its paper, then its
 *  actions by name (the page's own, Edit, and Delete last). For anything on
 *  a list with no page of its own to do them on. */
export function RowSheet({ title, details = [], paper, actions, onEdit, onDelete, onClose }: {
  title: React.ReactNode
  details?: { label: string; value: React.ReactNode }[]
  paper?: { label: string; open: () => void }
  actions?: React.ReactNode
  onEdit?: () => void
  onDelete?: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useDialog(panelRef, onClose)
  // At the end of <body>, like Modal: a list inside an animated (transformed)
  // ancestor would otherwise pin the sheet to that ancestor, not the screen.
  const hasActions = !!(actions || onEdit || onDelete)
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end bg-navy-950/40 fade-in" onClick={e => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className="w-full max-h-[85vh] overflow-y-auto bg-white rounded-t-3xl shadow-2xl slide-up outline-none pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:bg-navy-900">
        <div className="sticky top-0 z-[1] flex items-start gap-3 bg-white px-5 pt-5 pb-2 dark:bg-navy-900">
          <div id={titleId} className="flex-1 min-w-0 text-lg font-semibold leading-snug text-navy-900 break-words dark:text-slate-50">{title}</div>
          <button type="button" onClick={onClose} className="bar-btn -mr-2.5 -mt-2.5" aria-label={t('common.close')}><X size={20} /></button>
        </div>
        {details.length > 0 && (
          <dl className="px-5 pb-4 text-sm">
            {details.map(d => (
              <div key={d.label} className="flex items-baseline justify-between gap-6 py-1.5">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">{d.label}</dt>
                <dd className="min-w-0 break-words text-right text-navy-900 dark:text-slate-100 [&_.id-chip]:text-inherit [&_.id-open]:!bg-transparent [&_.id-open]:!p-0 [&_.id-open]:!m-0 [&_.inline-flex]:items-end">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {paper && <div className="px-5 pb-3"><button type="button" className="btn-primary w-full justify-center" onClick={paper.open}>{paper.label}</button></div>}
        {/* The page's own actions are icon buttons; here each shows its
            name (its aria-label) beside the icon, as a full-width row. */}
        {hasActions && <div className="px-2 pt-1
          [&_button]:!w-full [&_button]:!justify-start [&_button]:!gap-3.5 [&_button]:!px-3 [&_button]:!min-h-[3rem] [&_button]:!text-base [&_button]:!font-normal [&_button]:text-navy-900 dark:[&_button]:text-slate-100 [&_svg]:!h-5 [&_svg]:!w-5
          [&_.row-action_button]:after:content-[attr(aria-label)] [&_.row-action_div]:!flex [&_.row-action_div]:!flex-col [&_.row-action_div]:!items-stretch [&_.row-action_div]:!gap-0">
          {actions && <div className="row-action">{actions}</div>}
          {onEdit && <button type="button" className="btn-ghost" onClick={onEdit}><Pencil aria-hidden /> {t('common.edit')}</button>}
          {onDelete && <button type="button" className="btn-ghost !text-red-600 dark:!text-red-400" onClick={onDelete}><Trash2 aria-hidden /> {t('common.delete')}</button>}
        </div>}
      </div>
    </div>,
    document.body,
  )
}

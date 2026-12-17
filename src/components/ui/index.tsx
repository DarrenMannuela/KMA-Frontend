import { useEffect, useId, useRef, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, AlertTriangle } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useDialog } from '@/hooks/useDialog'

// ─── Spinner ──────────────────────────────────────────────────────────────────
export function Spinner({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  // role=status + a hidden word: a screen reader hears "Loading…" instead of
  // nothing while the icon spins.
  return (
    <div role="status" className={`flex items-center justify-center py-16 ${className}`}>
      <Loader2 className="w-6 h-6 text-navy-400 animate-spin" aria-hidden />
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  )
}

// ─── EmptyState ───────────────────────────────────────────────────────────────
export function EmptyState({ icon: Icon, title, subtitle, action }: {
  icon: LucideIcon
  title: string
  subtitle?: string
  /** The way out, e.g. "Clear search": an empty result should say how to fix it. */
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center text-slate-300 dark:text-navy-500">
      <Icon className="w-12 h-12 mb-3 opacity-40" aria-hidden />
      <p className="font-medium text-slate-600 text-sm dark:text-slate-300">{title}</p>
      {subtitle && <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">{subtitle}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// ─── TableSkeleton ────────────────────────────────────────────────────────────
/** Placeholder rows shaped like the table while it loads. Shown only after a
 *  short delay, so a fast load doesn't flash it (NN/g: no indicator under a
 *  second; a skeleton for a full-page load). */
export function TableSkeleton({ rows = 8, columns = 5, delay = 250, label }: { rows?: number; columns?: number; delay?: number; label?: string }) {
  const { t } = useTranslation()
  const [show, setShow] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setShow(true), delay)
    return () => window.clearTimeout(id)
  }, [delay])
  return (
    <div role="status" aria-live="polite" className="min-h-[24rem]">
      <span className="sr-only">{label ?? t('common.loading')}</span>
      {show && (
        <div aria-hidden className="divide-y divide-slate-100 dark:divide-navy-800">
          {Array.from({ length: rows }, (_, r) => (
            <div key={r} className="flex items-center gap-4 px-4 py-4">
              {Array.from({ length: columns }, (_, c) => (
                <span
                  key={c}
                  className="h-3 rounded bg-slate-100 motion-safe:animate-pulse dark:bg-white/10"
                  style={{ flex: c === 0 ? '0 0 5.5rem' : `1 1 ${[40, 28, 22, 34, 18][(r + c) % 5]}%` }}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── ConfirmDialog ────────────────────────────────────────────────────────────
export function ConfirmDialog({ message, onConfirm, onCancel, confirmLabel, focusConfirm = false }: {
  message: string
  onConfirm: () => void
  onCancel: () => void
  // Defaults to a delete, but any one-way action can use it.
  confirmLabel?: string
  /** Start on the confirm button so Enter goes ahead. Only for actions that
   *  can be undone afterwards (the Ledger's Delete key); everything else
   *  starts on Cancel. */
  focusConfirm?: boolean
}) {
  const isMobile = useIsMobile()
  const { t } = useTranslation()
  const confirm = confirmLabel ?? t('common.delete')
  const messageId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  useDialog(panelRef, onCancel, focusConfirm ? confirmRef : cancelRef)

  // The message is the dialog's name: there's no title above it, and a
  // screen reader then says it once, as the dialog opens.
  const panelProps = {
    ref: panelRef,
    role: 'alertdialog',
    'aria-modal': true,
    'aria-labelledby': messageId,
    tabIndex: -1,
  } as const

  const body = (
    <>
      <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" aria-hidden />
      <p id={messageId} className="text-sm text-slate-700 dark:text-slate-200">{message}</p>
    </>
  )

  // Bottom sheet on phones, buttons full width with Cancel first.
  // At the end of <body>, like Modal: see the note there.
  if (isMobile) {
    return createPortal(
      <div
        className="fixed inset-0 z-[60] flex items-end bg-navy-950/30 backdrop-blur-sm fade-in"
        onClick={e => e.target === e.currentTarget && onCancel()}
      >
        <div {...panelProps} className="bg-white w-full rounded-t-3xl shadow-2xl slide-up outline-none dark:bg-navy-900">
          <div className="pt-2.5 pb-1 flex justify-center" aria-hidden>
            <div className="w-9 h-1 rounded-full bg-slate-200 dark:bg-navy-700" />
          </div>
          <div className="flex gap-3 px-5 pt-2 pb-5">{body}</div>
          <div className="flex flex-col gap-2 px-5 pb-6">
            <button ref={cancelRef} type="button" className="btn-secondary w-full" onClick={onCancel}>{t('common.cancel')}</button>
            <button ref={confirmRef} type="button" className="btn-danger w-full" onClick={onConfirm}>{confirm}</button>
          </div>
        </div>
      </div>,
      document.body,
    )
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-navy-950/50 backdrop-blur-sm fade-in"
      onClick={e => e.target === e.currentTarget && onCancel()}
    >
      <div {...panelProps} className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm fade-up outline-none dark:bg-navy-900">
        <div className="flex gap-3 mb-4">{body}</div>
        <div className="flex gap-2 justify-end">
          <button ref={cancelRef} type="button" className="btn-secondary btn-sm" onClick={onCancel}>{t('common.cancel')}</button>
          <button ref={confirmRef} type="button" className="btn-danger btn-sm" onClick={onConfirm}>{confirm}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// ─── FormField wrapper ────────────────────────────────────────────────────────
export function FormField({ label, children, required }: {
  label: string
  children: React.ReactNode
  required?: boolean
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLLabelElement>(null)
  const fallbackId = useId()
  // Ties the label to the field under it, so a screen reader names the field
  // and tapping the label focuses it. Done on the DOM, after render, because
  // the field is whatever the caller passed in (an input, a select, a
  // custom picker with one inside); fields that already have a name of
  // their own are left alone.
  useEffect(() => {
    const field = wrapRef.current?.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea')
    const labelEl = labelRef.current
    if (!field || !labelEl) return
    if (field.labels?.length || field.hasAttribute('aria-label') || field.hasAttribute('aria-labelledby')) return
    if (!field.id) field.id = fallbackId
    labelEl.htmlFor = field.id
  })
  return (
    <div ref={wrapRef}>
      <label ref={labelRef} className="field-label">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  )
}

// ─── UppercaseField ────────────────────────────────────────────────────────
// An <input> (or as="textarea") that uppercases as you type, keeping the
// caret where it was. The app's convention for names, addresses and IDs.
//   <UppercaseField className="field" value={v} onChange={setV} />
type UppercaseFieldElement = HTMLInputElement | HTMLTextAreaElement

type UppercaseInputProps = {
  value: string
  onChange: (value: string) => void
  as?: 'input'
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>

type UppercaseTextareaProps = {
  value: string
  onChange: (value: string) => void
  as: 'textarea'
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>

export function UppercaseField(props: UppercaseInputProps | UppercaseTextareaProps) {
  const { value, onChange, as = 'input', ...rest } = props
  const ref = useRef<UppercaseFieldElement>(null)
  const caretPos = useRef<number | null>(null)

  useLayoutEffect(() => {
    if (caretPos.current != null && ref.current) {
      ref.current.setSelectionRange(caretPos.current, caretPos.current)
    }
  }, [value])

  const handleChange = (e: React.ChangeEvent<UppercaseFieldElement>) => {
    caretPos.current = e.target.selectionStart
    onChange(e.target.value.toUpperCase())
  }

  if (as === 'textarea') {
    return (
      <textarea
        ref={ref as React.RefObject<HTMLTextAreaElement>}
        value={value}
        onChange={handleChange}
        {...(rest as React.TextareaHTMLAttributes<HTMLTextAreaElement>)}
      />
    )
  }

  return (
    <input
      ref={ref as React.RefObject<HTMLInputElement>}
      value={value}
      onChange={handleChange}
      {...(rest as React.InputHTMLAttributes<HTMLInputElement>)}
    />
  )
}

// ─── Currency formatter ───────────────────────────────────────────────────────
export function formatRp(value: number | null | undefined) {
  if (value == null) return '—'
  return 'Rp ' + value.toLocaleString('id-ID')
}



export * from './EditableCell'
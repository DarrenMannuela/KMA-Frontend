import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useVisualViewportHeight } from '@/hooks/useVisualViewportHeight'
import { useDialog } from '@/hooks/useDialog'
import { ConfirmDialog } from './index'
import { SAVED_EVENT } from '@/utils/markSaved'

interface ModalProps {
  title: string
  onClose: () => void
  children: React.ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** Ask before an accidental close (backdrop, Escape, X) once something has
   *  been typed. Turn off where the content saves every edit itself (the
   *  supplier catalogue) or the form already guards its own close
   *  (useUnsavedChanges), so nobody is asked twice, or about nothing. */
  guard?: boolean
}

const sizes = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-5xl' }

// A bottom sheet on phones, a centered dialog on desktop.
export function Modal({ title, onClose, children, size = 'md', guard = true }: ModalProps) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const viewportHeight = useVisualViewportHeight()
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [askDiscard, setAskDiscard] = useState(false)
  // Any real edit inside the modal (typing, picking a date/select, checking a
  // box) marks it touched. Tracked at the DOM level, not per-field React
  // state, so every modal in the app gets this for free with no changes to
  // what it renders inside — a click alone (e.g. an "Add" button) doesn't
  // count, only input/change.
  const touchedRef = useRef(false)

  // Re-attached when the sheet and the centred dialog swap (a phone rotated,
  // a window resized): each is its own element.
  useEffect(() => {
    const el = contentRef.current
    if (!el) return
    const onTouch = () => { touchedRef.current = true }
    // A form that saves and stays open for the next one (Tambah & lanjut, a
    // delivery's add panel) says so: closing then asked "discard unsaved
    // changes?" about a line already saved (see markSaved).
    const onSaved = () => { touchedRef.current = false }
    el.addEventListener('input', onTouch)
    el.addEventListener('change', onTouch)
    el.addEventListener(SAVED_EVENT, onSaved)
    return () => {
      el.removeEventListener('input', onTouch)
      el.removeEventListener('change', onTouch)
      el.removeEventListener(SAVED_EVENT, onSaved)
    }
  }, [isMobile])

  // That swap also drops focus to the page behind; bring it back inside.
  // (Only on a real swap: a re-run of the same layout, as StrictMode does,
  // must leave the opening focus to useDialog, which remembers what to give
  // focus back to on close.)
  const shownAs = useRef(isMobile)
  useEffect(() => {
    if (shownAs.current === isMobile) return
    shownAs.current = isMobile
    const panel = panelRef.current
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true })
  }, [isMobile])

  // The backdrop, Escape and the X are how a modal gets closed by accident;
  // asking first there is most of the value. A form's own Cancel/Done button
  // is a deliberate choice and is each form's to guard if it wants to (see
  // useUnsavedChanges).
  const guardedClose = () => {
    if (guard && touchedRef.current) setAskDiscard(true)
    else onClose()
  }

  useDialog(panelRef, guardedClose)

  const header = (
    <>
      <h2 id={titleId} className={`min-w-0 font-semibold text-navy-900 dark:text-slate-50 ${isMobile ? 'text-lg leading-snug' : 'font-display text-base'}`}>{title}</h2>
      <button
        type="button"
        className={isMobile ? 'bar-btn -mr-2.5' : 'btn-ghost !px-2 !py-1.5'}
        onClick={guardedClose}
        aria-label={t('common.close')}
      >
        <X size={isMobile ? 20 : 16} aria-hidden />
      </button>
    </>
  )

  const discard = askDiscard && (
    <ConfirmDialog
      message={t('common.discardChanges')}
      confirmLabel={t('common.discard')}
      onConfirm={() => { setAskDiscard(false); onClose() }}
      onCancel={() => setAskDiscard(false)}
    />
  )

  const panelProps = {
    ref: panelRef,
    role: 'dialog',
    'aria-modal': true,
    'aria-labelledby': titleId,
    tabIndex: -1,
  } as const

  // Rendered at the end of <body>: inside the page, an ancestor's transform
  // (its entrance animation) made `fixed` relative to that ancestor, and the
  // backdrop missed a strip at the top of the screen.
  if (isMobile) {
    return createPortal(
      <div
        className="fixed inset-0 z-50 flex items-end bg-navy-950/40 fade-in"
        onClick={e => e.target === e.currentTarget && guardedClose()}
      >
        {/* Inline max-height, not a `vh` class: `vh` stays sized to the
           pre-keyboard viewport on many mobile browsers, so opening the
           keyboard on a field inside the sheet just overlaid it over
           whatever was at the bottom instead of the sheet shrinking to
           make room — this tracks the real visible height live instead. */}
        {/* A phone on its side (under 500px tall) gives the sheet the whole
            height, less the handle and some padding: at 88% with the title
            and the Save row pinned, about one field showed at a time. */}
        <div {...panelProps} className="bg-white w-full rounded-t-3xl short:rounded-t-2xl shadow-2xl slide-up flex flex-col outline-none dark:bg-navy-900" style={{ maxHeight: viewportHeight < 500 ? viewportHeight - 8 : viewportHeight * 0.88 }}>
          {/* The grab handle is only a visual cue; the backdrop and X close it. */}
          <div className="shrink-0 pt-2.5 pb-1 flex justify-center short:hidden" aria-hidden>
            <div className="w-9 h-1 rounded-full bg-slate-200 dark:bg-navy-700" />
          </div>
          <div className="flex items-center justify-between px-5 pb-2 short:py-1 shrink-0">{header}</div>
          {/* A form's Save row (.form-actions) stays at the sheet's bottom
              edge while a long form scrolls under it. */}
          <div ref={contentRef} className="overflow-y-auto flex-1 px-5 pb-6 short:pb-2
            [&_.form-actions]:sticky [&_.form-actions]:-bottom-6 [&_.form-actions]:z-[1] [&_.form-actions]:-mx-5 [&_.form-actions]:px-5 [&_.form-actions]:py-3 [&_.form-actions]:pb-6
            short:[&_.form-actions]:-bottom-2 short:[&_.form-actions]:py-2 short:[&_.form-actions]:pb-2
            [&_.form-actions]:bg-white dark:[&_.form-actions]:bg-navy-900 [&_.form-actions]:shadow-[0_-10px_18px_-14px_rgba(19,26,50,0.28)] dark:[&_.form-actions]:shadow-none">{children}</div>
        </div>
        {discard}
      </div>,
      document.body,
    )
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/50 backdrop-blur-sm fade-in"
      onClick={e => e.target === e.currentTarget && guardedClose()}
    >
      <div {...panelProps} className={`bg-white w-full ${sizes[size]} rounded-2xl shadow-2xl fade-up flex flex-col max-h-[90vh] outline-none dark:bg-navy-900`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0 dark:border-navy-800">{header}</div>
        {/* As on a phone: a long form's Save row stays in view. */}
        <div ref={contentRef} className="overflow-y-auto flex-1 px-6 py-5
          [&_.form-actions]:sticky [&_.form-actions]:-bottom-5 [&_.form-actions]:z-[1] [&_.form-actions]:-mx-6 [&_.form-actions]:px-6 [&_.form-actions]:py-4
          [&_.form-actions]:bg-white dark:[&_.form-actions]:bg-navy-900 [&_.form-actions]:border-t [&_.form-actions]:border-slate-100 dark:[&_.form-actions]:border-navy-800">{children}</div>
      </div>
      {discard}
    </div>,
    document.body,
  )
}

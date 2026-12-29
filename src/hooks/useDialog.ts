import { useEffect, useRef } from 'react'

// Open dialogs, innermost last: only the top one answers Escape and keeps Tab,
// so a ConfirmDialog over a Modal closes alone.
interface OpenDialog { close: () => void }
const stack: OpenDialog[] = []

/* The phone's (or browser's) Back while a dialog is open closes the dialog, as
 * Escape does, asking first about something typed; it used to leave the page
 * and take the form with it. The browser has already gone back by the time it
 * says so, so this goes forward again, keeps the router from hearing of either
 * step, and then closes the dialog on top. Registered as the app loads, so it
 * hears Back before the router does. `idx` is where the router says each page
 * is in the history. */
let pageIdx: number | null = null
let returning: OpenDialog | null = null
const historyIdx = () => (window.history.state as { idx?: number } | null)?.idx ?? null
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', e => {
    if (returning) {
      e.stopImmediatePropagation()
      // Back pressed twice in a row: not there yet.
      const at = historyIdx()
      if (pageIdx !== null && at !== null && at !== pageIdx) { window.history.go(pageIdx - at); return }
      const dialog = returning
      returning = null
      // Outside this event: the question may be the browser's own, which waits.
      setTimeout(() => { if (stack[stack.length - 1] === dialog) dialog.close() })
      return
    }
    const top = stack[stack.length - 1]
    const here = historyIdx()
    if (!top || pageIdx === null || here === null || here === pageIdx) return
    e.stopImmediatePropagation()
    returning = top
    window.history.go(pageIdx - here)
  }, true)
}

/** Whether any dialog is open (app-wide shortcuts stay quiet while one is). */
export const anyDialogOpen = () => stack.length > 0

// Where focus was before it last moved. A field with autoFocus inside a
// dialog takes focus before the dialog's effect runs, so "where focus was
// on open" was that field, and closing dropped focus to the page body (the
// next Tab went back to the top of the page) instead of the button that
// opened it.
let focused: HTMLElement | null = null
let focusedBefore: HTMLElement | null = null
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', e => {
    if (e.target instanceof HTMLElement && e.target !== focused) {
      focusedBefore = focused
      focused = e.target
    }
  }, true)
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/** Dialog keyboard behaviour: focus moves in on open (to `initialFocus`, or
 *  the panel itself, never an input, so a phone keyboard doesn't pop up
 *  uninvited), Tab stays inside, Escape calls `onEscape` unless something
 *  inside already handled it (an EditableCell cancelling its own edit), and
 *  focus goes back where it was on close. */
export function useDialog(
  panelRef: React.RefObject<HTMLElement | null>,
  onEscape: () => void,
  initialFocus?: React.RefObject<HTMLElement | null>,
) {
  const onEscapeRef = useRef(onEscape)
  onEscapeRef.current = onEscape

  useEffect(() => {
    const token: OpenDialog = { close: () => onEscapeRef.current() }
    stack.push(token)
    pageIdx = historyIdx()
    const opened = panelRef.current
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previous = active && opened?.contains(active) ? focusedBefore : active
    // A field with autoFocus has already taken focus by now; leave it there.
    if (opened && !opened.contains(document.activeElement)) {
      (initialFocus?.current ?? opened).focus({ preventScroll: true })
    }

    const onKey = (e: KeyboardEvent) => {
      // The panel as it is now, not as it was on open: a Modal turned from a
      // centred dialog into a bottom sheet (a phone rotated, a window
      // resized) renders a new panel element, and the old one is gone.
      const panel = panelRef.current
      if (stack[stack.length - 1] !== token || !panel) return
      if (e.key === 'Escape') {
        // An IME composing a word (Escape cancels the composition) or a
        // field inside that handled it already.
        if (e.defaultPrevented || e.isComposing) return
        e.preventDefault()
        onEscapeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.getClientRects().length > 0)
      if (!items.length) { e.preventDefault(); return }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      const outside = !panel.contains(active) || active === panel
      if (e.shiftKey && (active === first || outside)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (active === last || outside)) { e.preventDefault(); first.focus() }
    }

    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(token), 1)
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

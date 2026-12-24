export const SAVED_EVENT = 'kma-saved'

/** Tells the Modal around `el` that what was typed is saved, so closing it
 *  doesn't ask "discard unsaved changes?" (a form that stays open for the
 *  next entry, like a delivery's add panel). */
export function markSaved(el: Element | null | undefined) {
  el?.dispatchEvent(new Event(SAVED_EVENT, { bubbles: true }))
}

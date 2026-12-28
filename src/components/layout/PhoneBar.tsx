import { useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useIsMobile } from '@/hooks/useIsMobile'

interface Slots { lead: HTMLElement; actions: HTMLElement }

/** A phone's one top bar, filled in by the page it's over: a record puts its
 *  Back and its number there (in place of the section's name), and any page
 *  the buttons that act on the whole of it. Each used to have a row of its own
 *  under the bar, so a screen began with four rows of controls. Draws nothing
 *  on a computer, whose pages keep theirs. */
export function PhoneBar({ title, back, children }: {
  /** The record's number. Without one, and without a `back`, the section's
   *  name stays; with only a `back`, the page starts with its own heading. */
  title?: string
  back?: { to: string; label: string }
  children?: React.ReactNode
}) {
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const [slots, setSlots] = useState<Slots | null>(null)
  // The bar is on the page before any page is (Topbar, in App's shell).
  useLayoutEffect(() => {
    const lead = document.getElementById('phone-bar-lead')
    const actions = document.getElementById('phone-bar-actions')
    setSlots(lead && actions ? { lead, actions } : null)
  }, [isMobile])
  if (!isMobile || !slots) return null
  return (
    <>
      {(title || back) && createPortal(
        <>
          {back && (
            <button type="button" onClick={() => navigate(back.to)} aria-label={back.label} title={back.label} className="bar-btn -ml-2.5">
              <ChevronLeft size={24} aria-hidden />
            </button>
          )}
          {title && <h1 className="min-w-0 truncate text-lg font-semibold text-navy-900 dark:text-slate-50">{title}</h1>}
        </>, slots.lead)}
      {children && createPortal(children, slots.actions)}
    </>
  )
}

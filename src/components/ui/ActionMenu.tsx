import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MoreHorizontal } from 'lucide-react'
import { useDialog } from '@/hooks/useDialog'
import { useIsMobile } from '@/hooks/useIsMobile'

/** A page's own actions behind one "⋯" button, where they don't fit side by
 *  side: a menu under it on a computer, and on a phone a sheet from the bottom,
 *  within reach of a thumb. The children are `menu-item` buttons; picking one
 *  closes it, as do Esc and a tap outside. */
export function ActionMenu({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open || isMobile) return
    const onDown = (e: PointerEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open, isMobile])
  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button ref={buttonRef} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup={isMobile ? 'dialog' : undefined} aria-label={label} title={label} className={isMobile ? 'bar-btn' : 'btn-secondary !px-2.5'}>
        <MoreHorizontal size={isMobile ? 22 : 16} aria-hidden />
      </button>
      {open && (isMobile ? <MenuSheet label={label} onClose={() => setOpen(false)}>{children}</MenuSheet> : (
        <div onClick={() => setOpen(false)}
          className="absolute right-0 top-[calc(100%+0.375rem)] z-30 w-56 rounded-2xl border border-transparent bg-white p-1.5 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.28)] fade-in dark:border-navy-700 dark:bg-navy-900 dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)]">
          {children}
        </div>
      ))}
    </div>
  )
}

/** The same actions as named rows, as in a list row's sheet. */
function MenuSheet({ label, children, onClose }: { label: string; children: React.ReactNode; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null)
  useDialog(panelRef, onClose)
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end bg-navy-950/40 fade-in" onClick={e => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onClick={onClose}
        className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl outline-none slide-up dark:bg-navy-900
          [&_.menu-item]:min-h-[3rem] [&_.menu-item]:gap-3.5 [&_.menu-item]:text-base [&_.menu-item]:text-navy-900 dark:[&_.menu-item]:text-slate-100 [&_svg]:h-5 [&_svg]:w-5 [&_svg]:shrink-0">
        {children}
      </div>
    </div>,
    document.body,
  )
}

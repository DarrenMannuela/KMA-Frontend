import { useEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'

/** A page's own actions behind one "⋯" button, where they don't fit side by
 *  side. The children are `menu-item` buttons; picking one closes it, as do
 *  Esc and a tap outside. */
export function ActionMenu({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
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
  }, [open])
  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button ref={buttonRef} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={label} title={label} className="btn-secondary !px-2.5">
        <MoreHorizontal size={16} aria-hidden />
      </button>
      {open && (
        <div onClick={() => setOpen(false)}
          className="absolute right-0 top-[calc(100%+0.375rem)] z-30 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.28)] fade-in dark:border-navy-700 dark:bg-navy-900 dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)]">
          {children}
        </div>
      )}
    </div>
  )
}

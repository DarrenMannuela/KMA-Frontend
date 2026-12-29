import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, Plus, type LucideIcon } from 'lucide-react'

/* What a phone's screens are made of, so every page reads the same way: a
 * heading over a white card of two-line rows or one-line facts, and a line
 * that folds the rest. No outlines and no lines: space sets the parts and the
 * rows apart. */

const press = 'active:bg-slate-50 dark:active:bg-white/5'
const muted = 'text-slate-500 dark:text-slate-400'
// The whole row is the link's (or button's) target, so it has one name for a
// screen reader and nothing else on it to miss.
const target = "min-w-0 text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-navy-400"

/** A white card of rows or facts (they run its whole width). */
export function PhoneCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`soft-card overflow-hidden px-4 py-1.5 ${className}`}>{children}</div>
}

/** A heading and the card under it. `aside` sits at the heading's right: a
 *  quiet button (`.gold-link`) or a word on where it stands. */
export function PhoneSection({ title, aside, children, className = '', bare = false }: {
  title: React.ReactNode
  aside?: React.ReactNode
  children: React.ReactNode
  className?: string
  /** What's in it brings its own cards. */
  bare?: boolean
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={`pt-5 ${className}`}>
      <div className="flex min-h-[2.75rem] items-center justify-between gap-3 px-1">
        <h2 id={id} className="phone-heading min-w-0">{title}</h2>
        {aside}
      </div>
      {bare ? children : <PhoneCard>{children}</PhoneCard>}
    </section>
  )
}

/** Rows the width of the screen. */
export function PhoneList({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <ul className={`-mx-4 ${className}`}>{children}</ul>
}

export interface PhoneRowProps {
  name: React.ReactNode
  amount?: React.ReactNode
  /** The second line, muted: a fact or two, no more. */
  meta?: React.ReactNode
  /** One word at the second line's right, in colour only for a problem. */
  badge?: React.ReactNode
  /** A picture before the name. */
  lead?: React.ReactNode
  /** The name whole, on as many lines as it takes (a record's own page; a
   *  list cuts it to one). */
  wrap?: boolean
  /** Where a tap goes, or what it does; neither, and it's only text. */
  to?: string
  onClick?: () => void
  /** It opens a sheet, or unfolds what's under it. */
  opens?: 'dialog'
  expanded?: boolean
  /** Being picked from a list (true) or not yet (false). */
  pressed?: boolean
  /** What can't wait about it, on a tinted line of its own. */
  note?: React.ReactNode
  /** More under the two lines. */
  children?: React.ReactNode
  className?: string
}

/** Two lines: the name with its amount, then what it is with how it stands. */
export function PhoneRow({ name, amount, meta, badge, lead, wrap = false, to, onClick, opens, expanded, pressed, note, children, className = '' }: PhoneRowProps) {
  const words = <span className={wrap ? 'block [overflow-wrap:anywhere]' : 'block truncate'}>{name}</span>
  const type = 'block min-w-0 text-base font-medium text-navy-900 dark:text-slate-50'
  return (
    <li data-row className={`relative px-4 py-3 ${to || onClick ? press : ''} ${className}`}>
      <div className="flex items-center gap-3">
        {lead && <span className="relative z-[1] flex shrink-0">{lead}</span>}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            {to ? <Link to={to} className={`${type} ${target}`}>{words}</Link>
              : onClick ? <button type="button" className={`${type} ${target}`} aria-haspopup={opens} aria-expanded={expanded} aria-pressed={pressed} onClick={onClick}>{words}</button>
              : <span className={type}>{words}</span>}
            {amount != null && amount !== '' && <span className="shrink-0 whitespace-nowrap text-right font-mono text-base font-medium text-navy-900 dark:text-slate-50">{amount}</span>}
          </div>
          {(meta || badge) && (
            <div className={`mt-0.5 flex items-baseline justify-between gap-3 text-sm ${muted}`}>
              <span className={`min-w-0 ${wrap ? '' : 'truncate'}`}>{meta}</span>
              {badge && <span className="shrink-0">{badge}</span>}
            </div>
          )}
          {note && <div className="mt-1.5 flex">{note}</div>}
        </div>
      </div>
      {children}
    </li>
  )
}

/** A paper with lines under it (a Kas Bon, a Bukti Kas): what it was for, then
 *  its total, number and date. The rows under it follow in the same list;
 *  `add` puts a + at its right, for one more. */
export function PhoneListHeading({ name, amount, meta, onClick, expanded, add }: {
  name: React.ReactNode
  amount?: React.ReactNode
  meta?: React.ReactNode
  onClick?: () => void
  expanded?: boolean
  add?: { label: string; run: () => void }
}) {
  const type = 'section-title block min-w-0'
  const words = <span className="block truncate">{name}</span>
  return (
    <div className={`relative -mx-4 flex min-h-[3rem] items-center gap-2 pl-4 ${add ? 'pr-1.5' : 'pr-4'} ${onClick ? press : ''}`}>
      <div className="min-w-0 flex-1">
        <h2 className="flex">{onClick ? <button type="button" aria-expanded={expanded} className={`${type} ${target}`} onClick={onClick}>{words}</button> : <span className={type}>{words}</span>}</h2>
        {(meta || amount != null) && (
          <p className={`truncate text-sm ${muted}`}>
            {amount != null && <span className="font-mono font-medium text-navy-900 dark:text-slate-50">{amount}</span>}{amount != null && meta && ' · '}{meta}
          </p>
        )}
      </div>
      {add && <button type="button" className="bar-btn group relative z-[1] active:bg-transparent dark:active:bg-transparent" onClick={add.run} aria-label={add.label} title={add.label}>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--pocket,#f1f5f9)] group-active:opacity-70"><Plus size={18} aria-hidden /></span>
      </button>}
    </div>
  )
}

/** One line of a record: what it is on the left, how it stands on the right,
 *  and an arrow when a tap changes or opens it. */
export function PhoneFact({ label, value, to, onClick, opens }: {
  label: React.ReactNode
  value: React.ReactNode
  to?: string
  onClick?: () => void
  opens?: 'dialog'
}) {
  // A long value folds first; one that can't (an amount) makes the label fold.
  const type = `min-w-0 ${muted}`
  const acts = !!(to || onClick)
  return (
    <li data-row className={`relative flex min-h-[3rem] items-center gap-4 px-4 py-2 text-base ${acts ? press : ''}`}>
      {to ? <Link to={to} className={`${type} ${target}`}>{label}</Link>
        : onClick ? <button type="button" aria-haspopup={opens} className={`${type} ${target}`} onClick={onClick}>{label}</button>
        : <span className={type}>{label}</span>}
      <span className="ml-auto shrink-[9999] text-right text-navy-900 [overflow-wrap:anywhere] dark:text-slate-50">{value}</span>
      {acts && <ChevronRight size={18} aria-hidden className="-ml-2 -mr-1 shrink-0 text-slate-400 dark:text-slate-500" />}
    </li>
  )
}

/** What's looked at now and then: its heading and one line of it, and a tap
 *  for the rest. */
export function PhoneFold({ title, summary, children, open: startOpen = false, onToggle, id }: {
  title: React.ReactNode
  summary?: React.ReactNode
  children: React.ReactNode
  open?: boolean
  /** The page keeps it open or shut itself (`open` then says which). */
  onToggle?: () => void
  id?: string
}) {
  const [openHere, setOpenHere] = useState(startOpen)
  const open = onToggle ? startOpen : openHere
  const own = useId()
  const listId = id ?? own
  return (
    <section>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={listId} onClick={onToggle ?? (() => setOpenHere(o => !o))}
          className={`-mx-4 flex min-h-[3.25rem] w-[calc(100%+2rem)] items-center gap-4 px-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-400 ${press}`}>
          <span className="section-title shrink-0">{title}</span>
          <span className={`ml-auto min-w-0 truncate text-right text-sm ${muted}`}>{!open && summary}</span>
          <ChevronDown size={18} aria-hidden className={`-ml-2 -mr-1 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none dark:text-slate-500 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <div id={listId} hidden={!open} className="pb-3">{open && children}</div>
    </section>
  )
}

const TINT = {
  red: 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-200',
  gold: 'bg-[#fde7ad] text-navy-900 dark:bg-gold-500/20 dark:text-gold-50',
  sage: 'bg-[#d8ecdf] text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100',
  sky: 'bg-[#d5ebf5] text-navy-900 dark:bg-sky-500/20 dark:text-sky-50',
  plain: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
}

/** How something stands, in a few words on its colour: red is late. */
export function PhoneTag({ tint, icon: Icon, children }: { tint: keyof typeof TINT; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <span className={`inline-flex min-h-[1.625rem] items-center gap-1.5 rounded-full px-2.5 text-sm font-medium leading-5 ${TINT[tint]}`}>
      {Icon && <Icon size={13} strokeWidth={2.5} aria-hidden className="shrink-0" />}{children}
    </span>
  )
}

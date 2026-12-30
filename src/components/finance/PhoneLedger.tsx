import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, History, Plus } from 'lucide-react'
import { PictureTile } from '@/components/ui/PictureTile'
import { ScrollX } from '@/components/ui/ScrollX'
import { formatRp } from '@/utils/money'
import type { CostLook } from './costPictures'

/* Produksi and Operasional on a phone: where the money went as a row of
 * pictures, then each Kas Bon on one row (its lines a tap away), or, for a
 * year, each month as a bar. */

const press = 'active:bg-slate-50 dark:active:bg-white/5'
const muted = 'text-slate-600 dark:text-slate-300'
const target = "min-w-0 text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-navy-400"

export interface SpendTile { key: string; name: string; sum: number; look: CostLook }

/** Each supplier (or kind of cost) with what went to it, most first. A tap
 *  shows only its lines; another tap shows everything again. */
export function SpendTiles({ tiles, value, onPick, label }: { tiles: SpendTile[]; value: string; onPick: (key: string) => void; label: string }) {
  return (
    <ScrollX className="-mx-4 mt-3">
      <div role="group" aria-label={label} className="flex w-max gap-2 px-4 pb-3 pt-1">
        {tiles.map(s => {
          const on = value === s.key
          return (
            <button key={s.key || 'none'} type="button" aria-pressed={on} onClick={() => onPick(on ? '' : s.key)}
              className={`flex min-h-[2.75rem] items-center gap-2 rounded-full py-1 pl-1.5 pr-3.5 text-left shadow-soft outline-none transition-colors focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-2 dark:shadow-none dark:focus-visible:ring-gold-400 dark:focus-visible:ring-offset-navy-950 ${on ? 'bg-navy-900 text-white dark:bg-gold-500 dark:text-navy-950' : 'bg-white text-navy-900 active:bg-slate-50 dark:bg-navy-900 dark:text-white dark:active:bg-navy-800'}`}>
              <PictureTile name={s.look.picture} look={s.look.look} size={32} className="!rounded-full" />
              <span className={`max-w-[8rem] truncate text-sm ${on ? '' : muted}`}>{s.name}</span>
              <span className="whitespace-nowrap font-mono text-sm font-semibold">{formatRp(s.sum)}</span>
            </button>
          )
        })}
      </div>
    </ScrollX>
  )
}

/** One Kas Bon (or one supplier, category or order, when the list is grouped
 *  by that) over its lines. A Kas Bon's number and total are the largest thing
 *  on the page's list, larger than its lines and the kinds of cost. */
export function CostCard({ id, lead, count, name, meta, amount, open, onToggle, children, foot }: {
  /** A Kas Bon's number: its heading, with `name` (what it's for) under it. */
  id?: string
  lead?: React.ReactNode
  /** How many lines it has, on its picture's corner while it's closed. */
  count: { n: number; label: string }
  name: string
  meta?: string
  amount: number
  open: boolean
  /** Left out where the lines are what was asked for (a search, a filter). */
  onToggle?: () => void
  children?: React.ReactNode
  /** Under its lines: one more, who entered it. */
  foot?: React.ReactNode
}) {
  const type = `block min-w-0 text-navy-900 dark:text-white ${id ? 'text-xl font-bold leading-7 tracking-[-0.01em]' : 'text-base font-semibold'}`
  const words = <span className="block truncate">{id ?? name}</span>
  const total = <span className={`ml-auto shrink-0 whitespace-nowrap font-mono font-bold text-navy-900 dark:text-white ${id ? 'text-lg leading-7' : 'text-base'}`}>{formatRp(amount)}</span>
  const heading = (
    <h2 className="flex min-w-0">
      {onToggle ? <button type="button" aria-expanded={open} onClick={onToggle} className={`${type} ${target}`}>{words}{!open && <span className="sr-only">, {count.label}</span>}</button> : <span className={type}>{words}</span>}
    </h2>
  )
  return (
    <div className="soft-card overflow-hidden">
      <div className={`relative flex items-center gap-3 px-4 py-3 ${onToggle ? press : ''}`}>
        {lead && (
          <span className="relative shrink-0">
            {lead}
            {!open && count.n > 1 && <span aria-hidden className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-navy-900 px-1 text-xs font-semibold leading-none text-white ring-2 ring-white dark:bg-slate-100 dark:text-navy-950 dark:ring-navy-900">{count.n}</span>}
          </span>
        )}
        <div className="min-w-0 flex-1">
          {id ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3">{heading}{total}</div>
              <p className={`flex items-start justify-between gap-3 text-sm leading-5 ${muted}`}><span className="line-clamp-2">{name}</span><span className="shrink-0 whitespace-nowrap">{meta}</span></p>
            </>
          ) : (
            <>
              {heading}
              <p className="mt-0.5 flex items-baseline justify-between gap-3"><span className={`min-w-0 truncate text-sm ${muted}`}>{meta}</span>{total}</p>
            </>
          )}
        </div>
        {onToggle && <ChevronDown size={18} aria-hidden className={`-mr-1 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none dark:text-slate-500 ${open ? 'rotate-180' : ''}`} />}
      </div>
      {open && <div className="bg-[#f8f9fd] pb-1 dark:bg-white/[0.04]">{children}{foot}</div>}
    </div>
  )
}

/** One line of a Kas Bon: its picture, what it is, what it came to. */
export function CostRow({ lead, name, meta, move, note, amount, onClick, opens, pressed }: {
  lead: React.ReactNode
  name: string
  meta?: string
  /** ▲ or ▼ beside the price. */
  move?: React.ReactNode
  /** Who it's from and what it's for, where the Kas Bon doesn't say. */
  note?: string[]
  amount: number
  onClick: () => void
  opens?: 'dialog'
  pressed?: boolean
}) {
  return (
    <li data-row className={`relative flex items-center gap-3 px-4 py-2.5 ${pressed ? 'bg-navy-50 dark:bg-navy-800' : ''} active:bg-slate-100 dark:active:bg-white/5`}>
      <span className="shrink-0">{lead}</span>
      <div className="min-w-0 flex-1">
        <button type="button" aria-haspopup={opens} aria-pressed={pressed} onClick={onClick} className={`block w-full text-[0.9375rem] font-medium leading-5 text-navy-900 dark:text-slate-50 ${target}`}>
          <span className="line-clamp-2 [overflow-wrap:anywhere]">{name}</span>
        </button>
        <p className="mt-0.5 flex items-baseline justify-between gap-3">
          <span className={`min-w-0 truncate text-[0.8125rem] ${muted}`}>{meta}{move && <> {move}</>}</span>
          <span className="shrink-0 whitespace-nowrap font-mono text-[0.9375rem] font-medium text-navy-900 dark:text-slate-50">{formatRp(amount)}</span>
        </p>
        {!!note?.length && <p className={`flex flex-wrap gap-x-3 text-sm ${muted}`}>{note.map(n => <span key={n} className="min-w-0 [overflow-wrap:normal]">{n}</span>)}</p>}
      </div>
    </li>
  )
}

const FOOT = 'relative inline-flex min-h-[2.75rem] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy-900 outline-none focus-visible:ring-2 focus-visible:ring-navy-400 dark:text-white'

/** Under an open Kas Bon: one more line, who entered it, and its lines on the
 *  other page (Operasional or Produksi). */
export function CostFoot({ id, onAdd, onHistory, other }: { id: string; onAdd: () => void; onHistory: () => void; other?: { to: string; label: string } }) {
  const { t } = useTranslation()
  return (
    <div className="px-4 pb-3 pt-1.5">
      {other && (
        <Link to={other.to} className={`${FOOT} -mx-1 !px-1 !font-medium underline decoration-gold-500 decoration-2 underline-offset-4`}>{other.label}</Link>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onAdd} aria-label={t('ledger.addLinesTo', { id })} className={`${FOOT} flex-1 justify-center bg-[var(--pocket,#f1f5f9)] active:opacity-80`}><Plus size={18} aria-hidden /> {t('ledger.addLines')}</button>
        <button type="button" onClick={onHistory} aria-haspopup="dialog" className={`${FOOT} justify-center bg-white shadow-soft active:bg-slate-50 dark:bg-white/10 dark:shadow-none dark:active:bg-white/15`}><History size={16} aria-hidden /> {t('history.open')}</button>
      </div>
    </div>
  )
}

export interface MonthSpend { key: string; label: string; total: number; count: number }

/** A year on one card: each month's name, total and bar. A tap opens it. */
export function MonthSpends({ months, bar, onOpen }: { months: MonthSpend[]; bar: string; onOpen: (key: string) => void }) {
  const { t } = useTranslation()
  const top = Math.max(1, ...months.map(m => m.total))
  return (
    <ul className="soft-card mt-3 overflow-hidden py-1.5" data-months>
      {months.map(m => (
        <li key={m.key} data-row className={`relative flex items-center gap-3 px-4 py-3 ${press}`}>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <button type="button" onClick={() => onOpen(m.key)} className={`text-base font-semibold text-navy-900 dark:text-white ${target}`}>{m.label}<span className={`ml-2 text-sm font-normal ${muted}`}>{t('ledgerPhone.kasBons', { count: m.count })}</span></button>
              <span className="shrink-0 whitespace-nowrap font-mono text-base font-bold text-navy-900 dark:text-white">{formatRp(m.total)}</span>
            </div>
            <div aria-hidden className="mt-2 h-2 rounded-full bg-slate-100 dark:bg-white/10"><div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.max(2, (m.total / top) * 100)}%` }} /></div>
          </div>
          <ChevronRight size={18} aria-hidden className="-mr-1 shrink-0 text-slate-400 dark:text-slate-500" />
        </li>
      ))}
    </ul>
  )
}

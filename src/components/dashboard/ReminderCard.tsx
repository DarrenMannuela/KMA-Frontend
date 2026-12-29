import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { Check, Plus, Undo2 } from 'lucide-react'
import { ApiError } from '@/api'
import { ErrorState } from '@/components/ui/Page'
import { TILE_LOOK } from '@/components/ui/tileLook'
import { ReminderDialog } from '@/components/dashboard/ReminderDialog'
import { reminderHooks } from '@/hooks'
import { useDateLocale } from '@/i18n/dateLocale'
import type { Order, Reminder } from '@/types'
import { daysFromToday } from '@/utils/MonthUtils'
import { niceName } from '@/utils/niceName'
import { dayDate } from '@/utils/shopCalendar'
import { undoToast } from '@/utils/undoToast'

/** Shown before "Show all": two rows on a computer; on a phone the page stays
 *  about a screen. */
const SHOWN = { phone: 3, computer: 6 }
/** Of the ones ticked off lately (the server keeps listing them a month). */
const DONE_SHOWN = 10
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-400'
/** Where the bell and "Lompat ke" send people. */
const HASH = '#pengingat'

/** What the team wrote down to follow up, soonest first: ticked off with the
 *  circle, changed by clicking its words. One list for everyone, so each says
 *  who wrote it. Cards on a computer, coloured once it's their day; rows in
 *  one card on a phone, where with none it's just its heading. */
export function ReminderCard({ orders, phone = false }: { orders: Order[]; phone?: boolean }) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const { hash, key } = useLocation()
  const { data = [], isLoading, isError, error, refetch } = reminderHooks.useList()
  const { mutate, isPending, variables } = reminderHooks.useUpdate({ quiet: true })
  const [editing, setEditing] = useState<Reminder | 'new' | null>(null)
  const [all, setAll] = useState(false)
  const [showDone, setShowDone] = useState(false)
  const box = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  // Come here for the reminders: into view, wherever the page was.
  useEffect(() => {
    if (hash !== HASH || isLoading) return
    const wait = setTimeout(() => box.current?.scrollIntoView({ block: 'center' }), 80)
    return () => clearTimeout(wait)
  }, [hash, key, isLoading])

  if (isError) {
    // A server from before reminders: there's nothing to show yet.
    if (error instanceof ApiError && error.status === 404) return null
    return <div className="soft-card"><ErrorState what={t('reminders.title').toLowerCase()} onRetry={refetch} /></div>
  }

  const open = data.filter(r => !r.done_at), done = data.filter(r => r.done_at).slice(0, DONE_SHOWN)
  const limit = SHOWN[phone ? 'phone' : 'computer']
  // One over is shown rather than a button saying there's one more.
  const cut = open.length > limit + 1
  const shown = cut && !all ? open.slice(0, limit) : open

  const tick = (r: Reminder, on: boolean) => {
    // Its row goes: the keyboard carries on from the heading.
    if (document.activeElement?.matches(':focus-visible')) heading.current?.focus()
    mutate({ id: r.id, body: { done: on } }, {
      onSuccess: () => { if (on) undoToast(t('reminders.doneToast', { text: r.text.length > 60 ? `${r.text.slice(0, 58)}…` : r.text }), () => mutate({ id: r.id, body: { done: false } })) },
    })
  }
  const busy = (r: Reminder) => isPending && variables?.id === r.id
  const companyOf = (id: string) => niceName(orders.find(o => o.id === id)?.company ?? '')

  const row = (r: Reminder) => {
    const away = r.due ? daysFromToday(r.due) : null
    const late = away != null && away < 0, today = away === 0
    const look = phone ? '' : `rounded-3xl p-3 ${late ? TILE_LOOK.rose.tile : today ? TILE_LOOK.gold.tile : 'soft-card'}`
    const company = r.order_id ? companyOf(r.order_id) : ''
    return (
      <li key={r.id} data-reminder={r.id} className={`flex items-start gap-1.5 ${look.replace(/\bactive:\S+/g, '')} ${busy(r) ? 'opacity-50' : ''}`}>
        <button type="button" disabled={busy(r)} onClick={() => tick(r, true)} aria-label={t('reminders.tick', { text: r.text })} title={t('reminders.tickShort')}
          className={`group grid h-11 w-11 shrink-0 place-items-center rounded-full ${FOCUS}`}>
          <span className="grid h-6 w-6 place-items-center rounded-full bg-white ring-2 ring-inset ring-navy-400 transition-colors group-hover:bg-emerald-600 group-hover:ring-emerald-600 group-active:bg-emerald-600 dark:bg-transparent dark:ring-navy-200">
            <Check size={14} strokeWidth={3} aria-hidden className="text-white opacity-0 group-hover:opacity-100 group-active:opacity-100" />
          </span>
        </button>
        <div className="min-w-0 flex-1 pb-1 pt-1">
          <button type="button" onClick={() => setEditing(r)} aria-haspopup="dialog" className={`-my-1 block w-full rounded-lg py-1.5 text-left font-semibold leading-5 text-navy-900 [overflow-wrap:anywhere] hover:underline dark:text-white ${phone ? 'text-base' : 'text-sm'} ${FOCUS}`}>
            <span className="line-clamp-3">{r.text}</span>
          </button>
          <p className={`flex flex-wrap items-baseline gap-x-2 text-sm leading-5 ${late || today ? '' : 'text-slate-600 dark:text-slate-300'}`}>
            {r.due && (
              <span className={`whitespace-nowrap font-medium first-letter:uppercase ${phone && late ? 'text-red-700 dark:text-red-300' : ''} ${phone && today ? 'text-amber-700 dark:text-amber-400' : ''} inline-block`}>
                {late ? t('calendar.dueLate', { count: -away }) : today ? t('deliveryDate.away.today') : away === 1 ? t('deliveryDate.away.tomorrow') : format(dayDate(r.due), 'EEE, d MMM', { locale })}
              </span>
            )}
            {r.order_id && (
              <Link to={`/orders/${encodeURIComponent(r.order_id)}`} className={`-my-1 min-w-0 truncate rounded py-1 underline-offset-2 hover:underline ${FOCUS}`} title={[r.order_id, company].filter(Boolean).join(' · ')}>
                <span className="font-mono">{r.order_id}</span>{company && !phone && <> · {company}</>}
              </Link>
            )}
            {r.created_by && <span className="whitespace-nowrap">{t('reminders.by', { name: r.created_by })}</span>}
          </p>
        </div>
      </li>
    )
  }

  const more = (cut || done.length > 0) && (
    <div className="mt-1 flex flex-wrap items-center gap-x-5">
      {cut && <button type="button" aria-expanded={all} className="gold-link" onClick={() => setAll(v => !v)}>{all ? t('calendar.fewer') : t('calendar.allUndated', { count: open.length })}</button>}
      {done.length > 0 && <button type="button" aria-expanded={showDone} className="text-btn !text-slate-600 dark:!text-slate-300" onClick={() => setShowDone(v => !v)}>{t('reminders.done', { count: done.length })}</button>}
    </div>
  )
  return (
    <section ref={box} aria-labelledby="reminders-title" className="fade-up">
      <div className="flex min-h-[2.75rem] items-center justify-between gap-3">
        <h2 id="reminders-title" ref={heading} tabIndex={-1} className="rounded text-lg font-bold tracking-[-0.01em] text-navy-900 outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-white dark:focus-visible:ring-gold-400">{t('reminders.title')}</h2>
        {!isLoading && (phone || open.length > 0) && <button type="button" aria-haspopup="dialog" className="gold-link" onClick={() => setEditing('new')}>{t(open.length ? 'reminders.add' : 'reminders.write')}</button>}
      </div>
      {isLoading ? <div aria-hidden className="h-16 rounded-3xl bg-slate-200/60 motion-safe:animate-pulse dark:bg-white/5" />
        : !open.length ? !phone && (
          <button type="button" aria-haspopup="dialog" onClick={() => setEditing('new')} className={`soft-card flex w-full items-center gap-3 p-3 text-left hover:bg-slate-50 active:bg-slate-50 dark:hover:bg-white/10 ${FOCUS}`}>
            <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold-500 text-navy-950"><Plus size={20} /></span>
            <span className="min-w-0">
              <span className="block text-base font-semibold leading-5 text-navy-900 dark:text-white">{t('reminders.write')}</span>
              <span className="block text-sm text-slate-600 dark:text-slate-300">{t('reminders.hint')}</span>
            </span>
          </button>
        ) : phone ? <ul className="soft-card space-y-1 p-2">{shown.map(row)}</ul>
        : <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{shown.map(row)}</ul>}
      {more}
      {showDone && done.length > 0 && (
        <ul className="soft-card fade-in space-y-1 p-2">
          {done.map(r => (
            <li key={r.id} className={`flex items-center gap-1.5 ${busy(r) ? 'opacity-50' : ''}`}>
              <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center"><span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-700 text-white"><Check size={14} strokeWidth={3} /></span></span>
              <span className="min-w-0 flex-1 text-sm leading-5 text-slate-600 dark:text-slate-300">
                <span className="line-clamp-2 [overflow-wrap:anywhere]">{r.text}</span>
                <span className="block text-xs">{[r.done_by, format(new Date(r.done_at!), 'd MMM, HH:mm', { locale })].filter(Boolean).join(' · ')}</span>
              </span>
              <button type="button" disabled={busy(r)} onClick={() => tick(r, false)} aria-label={t('reminders.untick', { text: r.text })} title={t('reminders.untickShort')}
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 ${FOCUS}`}><Undo2 size={17} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      {editing && <ReminderDialog reminder={editing === 'new' ? null : editing} orders={orders} onClose={() => setEditing(null)} />}
    </section>
  )
}

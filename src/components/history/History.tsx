import { useId, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { Locale } from 'date-fns'
import { format, isToday, isYesterday } from 'date-fns'
import { ChevronDown, History as HistoryIcon } from 'lucide-react'
import { historyApi, type HistoryChange, type HistoryEntry, type HistoryKind } from '@/api'
import { useAuth } from '@/contexts/auth'
import { useDateLocale } from '@/i18n/dateLocale'
import { formatRp } from '@/utils/money'
import { PersonAvatar } from '@/components/presence/Presence'
import { PhoneFold } from '@/components/ui/phone'
import { Modal } from '@/components/ui/Modal'
import { useIsMobile } from '@/hooks/useIsMobile'

/* Who changed what on an order, invoice, delivery, Kas Bon or Bukti Kas, newest first: "Budi
 * changed Kaos L · Qty: 50 → 60 · 14:32". The server writes an entry with
 * every change (see the backend's HistoryHandler.go); an order's history
 * takes in its invoices and deliveries. */

const MONEY = new Set(['total', 'down_payment', 'discount', 'remaining', 'ar_receivable', 'price', 'money'])
const DATES = new Set(['date', 'deadline', 'delivered_at', 'tanggal', 'due_date', 'paid_date'])
const TYPES: Record<string, string> = { dp: 'DP', pelunasan: 'Pelunasan', do: 'DO', sj: 'SJ' }

function useHistory(kind: HistoryKind, id: string) {
  return useInfiniteQuery({
    queryKey: ['history', kind, id],
    queryFn: ({ pageParam }) => historyApi.list(kind, id, pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: last => (last.more && last.entries.length ? last.entries[last.entries.length - 1].id : undefined),
    // Always asked again when shown: someone may have changed it a moment ago.
    staleTime: 0,
    enabled: !!id,
  })
}

/** A value as the page shows it: Rupiah, a date, a status in words. */
function shown(t: TFunction, locale: Locale, field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (MONEY.has(field) && typeof value === 'number') return formatRp(value)
  if (DATES.has(field) && typeof value === 'string') {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? value : format(d, 'd MMM yyyy', { locale })
  }
  if (field === 'status') return t(`history.status.${String(value)}`, { defaultValue: String(value) })
  if (field === 'type') return TYPES[String(value).toLowerCase()] ?? String(value)
  if (typeof value === 'number') return value.toLocaleString('id-ID')
  return String(value)
}

function when(t: TFunction, locale: Locale, at: string) {
  const d = new Date(at)
  if (isToday(d)) return format(d, 'HH:mm')
  if (isYesterday(d)) return t('history.yesterday', { time: format(d, 'HH:mm') })
  return format(d, 'd MMM yyyy, HH:mm', { locale })
}

/** The entry as one sentence: "Budi changed Kaos L". */
function sentence(t: TFunction, e: HistoryEntry, who: string) {
  const line = e.subject
  switch (e.action) {
    case 'created': return t(`history.created.${e.kind}`, { who })
    case 'updated': return t(`history.updated.${e.kind}`, { who })
    case 'renamed': return t('history.renamed', { who, from: String(e.changes[0]?.from ?? ''), to: String(e.changes[0]?.to ?? '') })
    case 'cancelled': return t(`history.cancelled.${e.kind === 'invoice' ? 'invoice' : 'order'}`, { who })
    case 'reactivated': return t(`history.reactivated.${e.kind === 'invoice' ? 'invoice' : 'order'}`, { who })
    case 'deleted': return t(`history.deleted.${e.kind}`, { who })
    case 'restored': return t(`history.restored.${e.kind}`, { who })
    case 'line_added': return t('history.lineAdded', { who, line })
    case 'lines_added': return t('history.linesAdded', { who, count: Number(line) || 0 })
    case 'line_changed': return t('history.lineChanged', { who, line })
    case 'line_removed': return t('history.lineRemoved', { who, line })
    case 'line_restored': return t('history.lineRestored', { who, line })
    case 'photo_added': return t('history.photoAdded', { who })
    case 'photo_removed': return t('history.photoRemoved', { who })
    case 'photo_restored': return t('history.photoRestored', { who })
    case 'formatted': return t('history.formatted', { who })
    case 'recalculated': return t('history.recalculated', { who })
    default: return t('history.changed', { who })
  }
}

/** What changed, a line each: "Qty: 50 → 60"; for a line added or removed,
 *  its values ("Qty: 50 · Price: Rp 20.000"). */
function details(t: TFunction, locale: Locale, e: HistoryEntry): string[] {
  const label = (c: HistoryChange) => t(`history.fields.${c.field}`, { defaultValue: c.field })
  switch (e.action) {
    case 'renamed':
      return []
    case 'cancelled': {
      const reason = e.changes.find(c => c.field === 'cancel_reason')?.to
      return reason ? [t('history.reason', { reason: String(reason) })] : []
    }
    case 'line_added':
    case 'line_restored':
      return [e.changes.map(c => `${label(c)}: ${shown(t, locale, c.field, c.to)}`).join(' · ')].filter(Boolean)
    case 'deleted': // what it was
    case 'line_removed':
      return [e.changes.map(c => `${label(c)}: ${shown(t, locale, c.field, c.from)}`).join(' · ')].filter(Boolean)
    default:
      return e.changes.map(c => `${label(c)}: ${shown(t, locale, c.field, c.from)} → ${shown(t, locale, c.field, c.to)}`)
  }
}

function useWho() {
  const { t } = useTranslation()
  const { user } = useAuth()
  return (e: HistoryEntry) => (user && e.user_id === user.id ? t('history.you') : e.user_name || t('history.someone'))
}

function Entry({ e, pageKind }: { e: HistoryEntry; pageKind: HistoryKind }) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const who = useWho()(e)
  const lines = details(t, locale, e)
  return (
    <li className="flex items-start gap-3 py-2.5">
      <PersonAvatar userId={e.user_id} name={e.user_name || '?'} />
      <div className="flex-1 min-w-0 text-sm">
        {/* An order's history takes in its invoices and deliveries: say which. */}
        {e.kind !== pageKind && (
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            {t(`history.about.${e.kind}`)} <span className="font-mono">{e.record_id}</span>
          </span>
        )}
        <span className="text-slate-800 [overflow-wrap:anywhere] dark:text-slate-200">{sentence(t, e, who)}</span>
        {lines.map((l, i) => (
          <span key={i} className="block text-xs text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{l}</span>
        ))}
      </div>
      <time dateTime={e.at} title={format(new Date(e.at), 'PPpp', { locale })}
        className="shrink-0 text-xs text-slate-500 whitespace-nowrap pt-0.5 dark:text-slate-400">
        {when(t, locale, e.at)}
      </time>
    </li>
  )
}

/** The list itself, with "Show earlier changes" while there are more. */
export function HistoryList({ kind, id }: { kind: HistoryKind; id: string }) {
  const { t } = useTranslation()
  const q = useHistory(kind, id)
  if (q.isPending) return <p className="text-sm text-slate-500 dark:text-slate-400" role="status">{t('history.loading')}</p>
  if (q.isError) {
    return (
      <p className="text-sm text-slate-600 dark:text-slate-300" role="alert">
        {t('history.loadError')}{' '}
        <button type="button" className="text-navy-600 underline dark:text-navy-200" onClick={() => q.refetch()}>{t('common.retry')}</button>
      </p>
    )
  }
  const entries = q.data.pages.flatMap(p => p.entries)
  if (!entries.length) return <p className="text-sm text-slate-500 dark:text-slate-400">{t('history.empty')}</p>
  return (
    <>
      <ol>
        {entries.map(e => <Entry key={e.id} e={e} pageKind={kind} />)}
      </ol>
      {q.hasNextPage && (
        <button type="button" className="btn-secondary btn-sm mt-2" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
          {q.isFetchingNextPage ? t('history.loading') : t('history.older')}
        </button>
      )}
    </>
  )
}

/** The whole list in a dialog. */
export function HistoryDialog({ kind, id, onClose }: { kind: HistoryKind; id: string; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Modal title={t('history.dialogTitle', { id })} onClose={onClose} guard={false}>
      <HistoryList kind={kind} id={id} />
    </Modal>
  )
}

/** In a Kas Bon's or Bukti Kas's form: who last did what to it in one line,
 *  which opens the whole list. Nothing for one entered before this was kept. */
export function HistoryLine({ kind, id }: { kind: HistoryKind; id: string }) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const who = useWho()
  const [open, setOpen] = useState(false)
  const latest = useHistory(kind, id).data?.pages[0]?.entries[0]
  if (!latest) return null
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}
        className="tap flex w-full items-start gap-2 text-left text-xs text-slate-500 dark:text-slate-400">
        <HistoryIcon size={14} aria-hidden className="mt-px shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {t('history.latest', { text: sentence(t, latest, who(latest)), time: when(t, locale, latest.at) })}{' '}
          <span className="font-medium text-navy-700 underline underline-offset-2 dark:text-navy-200">{t('history.open')}</span>
        </span>
      </button>
      {open && <HistoryDialog kind={kind} id={id} onClose={() => setOpen(false)} />}
    </>
  )
}

/** On an order's or delivery's page: closed, it shows the latest change in
 *  one line; open, the whole list. Its heading is words alone, like the
 *  page's other cards (Pembayaran, Barang Pesanan). */
export function HistoryPanel({ kind, id }: { kind: HistoryKind; id: string }) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const who = useWho()
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const listId = useId()
  const q = useHistory(kind, id)
  const latest = q.data?.pages[0]?.entries[0]
  if (isMobile) {
    return <PhoneFold title={t('history.title')} summary={latest && when(t, locale, latest.at)}><HistoryList kind={kind} id={id} /></PhoneFold>
  }
  return (
    <section className="card p-5">
      <h2 className="text-sm">
        <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(o => !o)}
          className="tap w-full flex items-center gap-2 text-left">
          <span className="section-title shrink-0">{t('history.title')}</span>
          {!open && latest && (
            <span className="flex-1 min-w-0 truncate text-xs font-normal text-slate-500 dark:text-slate-400">
              {t('history.latest', { text: sentence(t, latest, who(latest)), time: when(t, locale, latest.at) })}
            </span>
          )}
          <ChevronDown size={16} aria-hidden className={`ml-auto shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      {open && <div id={listId} className="mt-3"><HistoryList kind={kind} id={id} /></div>}
    </section>
  )
}

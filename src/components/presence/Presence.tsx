import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Pencil, Eye } from 'lucide-react'
import type { PresenceEntry, PresenceKind } from '@/api'
import { useAuth } from '@/contexts/auth'
import { startPresence, usePresenceOn } from '@/utils/presence'

/* "Budi is editing this": who else has the record open, on its page and
 * beside it in the lists. The data comes from utils/presence. */

// White text on each passes 4.5:1; one per person, the same everywhere.
const COLOURS = ['bg-sky-700', 'bg-emerald-700', 'bg-violet-700', 'bg-rose-700', 'bg-teal-700', 'bg-indigo-700', 'bg-amber-800', 'bg-fuchsia-700']

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

/** Reports where this tab is while someone is signed in (mounted once). */
export function PresenceLoop() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const uid = user?.id
  useEffect(() => (uid ? startPresence(qc) : undefined), [uid, qc])
  return null
}

/** A person's initials in their colour (the same colour everywhere: here,
 *  in the lists and in a record's history). */
export function PersonAvatar({ userId, name, small, editing }: { userId: number; name: string; small?: boolean; editing?: boolean }) {
  return (
    <span aria-hidden
      className={`inline-flex items-center justify-center shrink-0 rounded-full font-semibold text-white ring-2 ${
        editing ? 'ring-amber-400' : 'ring-white dark:ring-navy-900'} ${
        COLOURS[Math.abs(userId) % COLOURS.length]} ${small ? 'w-5 h-5 text-[9px]' : 'w-6 h-6 text-[10px]'}`}>
      {initials(name)}
    </span>
  )
}

/** Someone on a record: an amber ring while they edit. */
export function PresenceAvatar({ who, small }: { who: PresenceEntry; small?: boolean }) {
  return <PersonAvatar userId={who.user_id} name={who.name} small={small} editing={who.editing} />
}

function names(t: TFunction, list: PresenceEntry[]) {
  const n = list.map(o => o.name)
  if (n.length === 1) return n[0]
  if (n.length === 2) return t('presence.two', { a: n[0], b: n[1] })
  return t('presence.more', { a: n[0], b: n[1], count: n.length - 2 })
}

/** One sentence for everyone on a record: "Budi is editing this · Sari also has it open". */
function presenceSentence(t: TFunction, list: PresenceEntry[]) {
  const editing = list.filter(o => o.editing)
  const viewing = list.filter(o => !o.editing)
  return [
    editing.length > 0 && t('presence.editing', { names: names(t, editing), count: editing.length }),
    viewing.length > 0 && t('presence.viewing', { names: names(t, viewing), count: viewing.length }),
  ].filter(Boolean).join(' · ')
}

/** On a record's own page: who else has it open. The status region is
 *  always there, so a screen reader hears when someone comes or goes. */
export function PresenceNotice({ kind, id, className = '' }: { kind: PresenceKind; id: string | undefined; className?: string }) {
  const { t } = useTranslation()
  const list = usePresenceOn(kind, id)
  const editing = list.some(o => o.editing)
  return (
    <div role="status" className={`print:hidden ${list.length ? className : 'sr-only'}`}>
      {list.length > 0 && (
        <div data-presence-notice
          className={`inline-flex max-w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${editing
            ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200'
            : 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200'}`}>
          <span className="flex -space-x-1.5">
            {list.slice(0, 3).map(o => <PresenceAvatar key={o.user_id} who={o} />)}
          </span>
          {editing ? <Pencil size={12} aria-hidden className="shrink-0" /> : <Eye size={12} aria-hidden className="shrink-0" />}
          <span className="min-w-0">{presenceSentence(t, list)}</span>
        </div>
      )}
    </div>
  )
}

/** Beside a record's number in a list: the faces of whoever has it open. */
export function PresenceDots({ kind, id }: { kind: PresenceKind; id: string }) {
  const { t } = useTranslation()
  const list = usePresenceOn(kind, id)
  if (!list.length) return null
  const label = list.map(o => t(o.editing ? 'presence.rowEditing' : 'presence.rowViewing', { name: o.name })).join(', ')
  return (
    <span data-presence-dots className="inline-flex items-center -space-x-1 align-middle ml-1.5" title={label}>
      {list.slice(0, 2).map(o => <PresenceAvatar key={o.user_id} who={o} small />)}
      {list.length > 2 && <span aria-hidden className="pl-1.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">+{list.length - 2}</span>}
      <span className="sr-only">{label}</span>
    </span>
  )
}

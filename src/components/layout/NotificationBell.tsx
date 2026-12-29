import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AlarmClock, Bell, CalendarClock, CheckCheck, Clock, FileSignature, FileWarning, FilePlus2, Repeat, Scale, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useName } from '@/hooks/useName'
import { useDialog } from '@/hooks/useDialog'
import { useNotifications, type AppNotification } from '@/hooks/useNotifications'

const ICONS: Record<AppNotification['kind'], LucideIcon> = {
  deadline: CalendarClock,
  overdue: FileWarning,
  dueSoon: Clock,
  notInvoiced: FilePlus2,
  quotation: FileSignature,
  budget: Scale,
  recurring: Repeat,
  reminder: AlarmClock,
}
// The icon alone in its colour: a tinted square on every row was a column
// of boxes, fourteen red ones when that many invoices are late.
const TONE: Record<AppNotification['tone'], string> = {
  danger: 'text-red-600 dark:text-red-400',
  warning: 'text-amber-600 dark:text-amber-400',
  info: 'text-slate-500 dark:text-slate-400',
}
const ORDER: Record<AppNotification['tone'], number> = { danger: 0, warning: 1, info: 2 }

/** The bell in the top bar: what needs attention (reminders whose day has
 *  come, orders near or past their deadline, overdue and due-soon invoices, orders not invoiced, budgets running out, recurring costs to
 *  post), with a count of the ones not read yet. A dropdown on a computer,
 *  a sheet from the bottom on a phone. Opening one goes to it and marks it
 *  read; read ones stay listed, dimmed, while the situation lasts. */
export function NotificationBell() {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const nameOf = useName()
  const navigate = useNavigate()
  const { list, unread, isRead, markRead } = useNotifications()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  // Desktop dropdown: an outside click or Esc closes it.
  useEffect(() => {
    if (!open || isMobile) return
    const onDown = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey) }
  }, [open, isMobile])

  const sorted = [...list].sort((a, b) => Number(isRead(a.id)) - Number(isRead(b.id)) || ORDER[a.tone] - ORDER[b.tone])
  const go = (n: AppNotification) => { markRead([n.id]); setOpen(false); navigate(n.href) }
  const count = unread.length

  const panel = (
    <>
      {/* One line even on a phone: the count is a small pill by the title
          and "Mark all as read" doesn't wrap (both used to fold onto two
          lines each). */}
      <div className={`flex items-center gap-2 pr-2 py-1.5 min-h-[3.25rem] ${isMobile ? 'pl-5 pt-2.5' : 'pl-4 pt-2.5'}`}>
        <h2 className={`font-semibold text-navy-900 whitespace-nowrap dark:text-slate-50 ${isMobile ? 'text-lg' : 'text-sm'}`}>{t('notifications.title')}</h2>
        {count > 0 && (
          <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-red-700 dark:bg-red-500/10 dark:text-red-300" title={t('notifications.unreadCount', { count })}>
            <span aria-hidden>{count}</span><span className="sr-only">{t('notifications.unreadCount', { count })}</span>
          </span>
        )}
        {count > 0 && (
          <button type="button" onClick={() => markRead(unread.map(n => n.id))}
            className="tap ml-auto inline-flex items-center gap-1 px-2 rounded-lg whitespace-nowrap text-xs font-medium text-navy-600 hover:text-navy-800 hover:bg-slate-50 dark:text-navy-200 dark:hover:text-slate-100 dark:hover:bg-white/5">
            {!isMobile && <CheckCheck size={14} aria-hidden />} {t('notifications.markAllRead')}
          </button>
        )}
        {isMobile && <button type="button" onClick={() => setOpen(false)} className={`bar-btn ${count > 0 ? '' : 'ml-auto'}`} aria-label={t('common.close')}><X size={20} aria-hidden /></button>}
      </div>
      {sorted.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <CheckCheck className="w-7 h-7 mx-auto text-green-600 dark:text-green-400" aria-hidden />
          <p className="mt-2 text-sm font-medium text-navy-900 dark:text-slate-50">{t('notifications.allClear')}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('notifications.allClearHint')}</p>
        </div>
      ) : (
        <ul className={isMobile ? '' : 'py-1'}>
          {sorted.map(n => {
            const Icon = ICONS[n.kind]
            const seen = isRead(n.id)
            return (
              <li key={n.id}>
                <button type="button" onClick={() => go(n)}
                  className={`w-full flex items-start gap-3 ${isMobile ? 'px-5 py-3' : 'px-4 py-2.5'} text-left hover:bg-slate-50 focus-visible:bg-slate-50 outline-none dark:hover:bg-white/5 dark:focus-visible:bg-white/5 ${seen ? 'opacity-60' : ''}`}>
                  {/* On a phone the words say it; a column of icons said it twice. */}
                  {!isMobile && <Icon size={16} aria-hidden className={`mt-0.5 shrink-0 ${TONE[n.tone]}`} />}
                  <span className="flex-1 min-w-0">
                    <span className={`block leading-snug text-navy-900 dark:text-slate-50 ${isMobile ? 'text-base' : 'text-sm'} ${seen ? '' : 'font-medium'}`}>{n.title}</span>
                    {(n.detail || n.amount) && (
                      <span className={`flex gap-1 text-slate-500 dark:text-slate-400 ${isMobile ? 'mt-0.5 text-sm' : 'text-xs'}`}>
                        {n.detail && <span className="truncate min-w-0">{nameOf(n.detail)}</span>}
                        {n.amount && <span className="shrink-0 whitespace-nowrap">{n.detail ? '· ' : ''}{n.amount}</span>}
                      </span>
                    )}
                  </span>
                  {!seen && <span className="mt-2 w-2 h-2 shrink-0 rounded-full bg-navy-600 dark:bg-navy-300" aria-label={t('notifications.unread')} />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={t('notifications.title')}
        className="btn-ghost tap-square relative !p-0 w-10 h-10 justify-center"
      >
        {/* Named by text inside, not an aria-label: the visible count must be
            part of the name (axe: label-content-name-mismatch). */}
        <span className="sr-only">{count ? t('notifications.bellLabelCount', { count }) : t('notifications.title')}</span>
        <Bell className="w-[18px] h-[18px]" aria-hidden />
        {count > 0 && (
          // The real number (it was capped at "9+", which with a dozen
          // overdue invoices was all it ever showed); 99+ past that. Set on
          // the bell's top-right corner, growing away from it: over the
          // middle, two digits hid the bell.
          <span aria-hidden className="absolute top-0.5 left-[calc(50%+1px)] min-w-[1.05rem] h-[1.05rem] px-1 rounded-full bg-red-600 text-white text-[10px] font-semibold leading-[1.05rem] text-center tabular-nums ring-2 ring-white dark:ring-navy-900">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && !isMobile && (
        <div role="dialog" aria-label={t('notifications.title')} className="absolute right-0 top-[calc(100%+8px)] z-40 w-[24rem] max-h-[70vh] overflow-y-auto bg-white rounded-2xl border border-transparent shadow-[0_16px_40px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)] dark:bg-navy-900 dark:border-navy-700">
          {panel}
        </div>
      )}
      {open && isMobile && <NotificationSheet onClose={() => setOpen(false)}>{panel}</NotificationSheet>}
    </div>
  )
}

function NotificationSheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  useDialog(ref, onClose)
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-navy-950/40 fade-in" onClick={e => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={t('notifications.title')} tabIndex={-1}
        className="w-full max-h-[80vh] overflow-y-auto bg-white rounded-t-3xl shadow-2xl slide-up outline-none pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:bg-navy-900">
        {children}
      </div>
    </div>
  )
}

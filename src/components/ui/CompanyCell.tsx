import { Building2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

/** A company's name in a list (orders, deliveries), with the client-record link
 *  right after its last word. The last word and the icon are kept together, so
 *  when a long name wraps the icon follows the text instead of sitting out at
 *  the cell's edge, and it never ends up alone on a line. */
export function CompanyCell({ name, clientId, label, className = '' }: {
  name: string | null | undefined
  /** Leave out (or null) for no link: not tied to a client record. */
  clientId?: number | null
  /** The link's name for screen readers and its tooltip. */
  label: string
  className?: string
}) {
  const navigate = useNavigate()
  const text = name?.trim() || '—'
  const cut = text.lastIndexOf(' ')
  return (
    <span className={`block font-medium text-navy-900 dark:text-slate-50 ${className}`}>
      {cut > 0 && text.slice(0, cut + 1)}
      <span className="whitespace-nowrap">
        {cut > 0 ? text.slice(cut + 1) : text}
        {clientId != null && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); navigate(`/clients/${clientId}`) }}
            className="ml-1 -my-1 inline-flex align-middle rounded p-1 text-navy-500 hover:text-navy-800 hover:bg-navy-50 dark:text-navy-300 dark:hover:text-slate-100 dark:hover:bg-white/10"
            title={label}
            aria-label={label}
          >
            <Building2 size={13} aria-hidden />
          </button>
        )}
      </span>
    </span>
  )
}

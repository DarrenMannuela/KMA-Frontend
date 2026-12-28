import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

/** A record's number that opens it, in a list whose rows don't (they're for
 *  typing in): a small tinted button with an arrow, so it's plain without
 *  pointing at it. */
export function OpenLink({ to, title, children }: { to: string; title: string; children: React.ReactNode }) {
  return (
    <Link to={to} title={title} className="id-open">
      {children}<ArrowRight size={12} aria-hidden className="shrink-0" />
    </Link>
  )
}

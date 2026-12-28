import { ChevronDown } from 'lucide-react'

/** A list's filter on a phone: the choice it's on as a word and an arrow, over
 *  the phone's own picker (a <select> it can't be told from), which lists
 *  every choice with how many there are. */
export function PhoneSelect<V extends string>({ label, value, options, onChange, className = 'max-w-[45%]' }: {
  label: string
  value: V
  options: { value: V; label: string; count?: number }[]
  onChange: (v: V) => void
  className?: string
}) {
  const on = options.find(o => o.value === value)
  return (
    <span className={`relative inline-flex h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-medium text-navy-900 focus-within:ring-2 focus-within:ring-navy-400 dark:text-slate-100 ${className}`}>
      <span className="truncate" aria-hidden>{on?.label}</span>
      <ChevronDown size={16} aria-hidden className="shrink-0 text-slate-500 dark:text-slate-400" />
      <select aria-label={label} value={value} onChange={e => onChange(e.target.value as V)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}{o.count != null ? ` (${o.count})` : ''}</option>)}
      </select>
    </span>
  )
}

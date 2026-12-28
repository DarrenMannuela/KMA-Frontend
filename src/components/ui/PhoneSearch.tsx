import { Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** The search over a phone's list; `children` (the filter) sits beside it. */
export function PhoneSearch({ label, value, onChange, inputRef, children }: {
  label: string
  value: string
  onChange: (v: string) => void
  inputRef?: React.Ref<HTMLInputElement>
  children?: React.ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-1">
      <div className="relative min-w-0 flex-1">
        <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
        <input ref={inputRef} data-kbd="search" className="field !pl-9 !pr-10 text-ellipsis" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} />
        {value && <button type="button" className="bar-btn absolute right-0 top-0 text-slate-500 dark:text-slate-400" onClick={() => onChange('')} aria-label={t('ledger.clearSearch')}><X size={18} aria-hidden /></button>}
      </div>
      {children}
    </div>
  )
}

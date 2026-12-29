import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil } from 'lucide-react'
import { PictureTile } from '@/components/ui/PictureTile'
import { operationHooks } from '@/hooks'
import { niceName } from '@/utils/niceName'
import { expenseLook } from './costPictures'

// Offered before any have been used.
const USUAL = ['TRANSPORT', 'LISTRIK', 'GAJI', 'KONSUMSI', 'SEWA', 'INTERNET', 'ATK']
const SHOWN = 7

/** A running cost's category on a phone, as pictures: the ones used most, then
 *  "Lainnya" for typing another. */
export function CategoryPick({ value, onChange, first = false }: {
  value: string
  onChange: (v: string) => void
  /** The form moves the cursor to a line by this mark. */
  first?: boolean
}) {
  const { t } = useTranslation()
  const { data: rows } = operationHooks.useList()
  const choices = useMemo(() => {
    const used = new Map<string, number>()
    for (const r of rows) if (r.category) used.set(r.category, (used.get(r.category) ?? 0) + 1)
    return [...new Set([...[...used].sort((a, b) => b[1] - a[1]).map(([c]) => c), ...USUAL])].slice(0, SHOWN)
  }, [rows])
  const [typing, setTyping] = useState(false)
  const own = value !== '' && !choices.includes(value)
  const inputRef = useRef<HTMLInputElement>(null)
  const tile = (on: boolean) => `flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 pb-2 pt-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:focus-visible:ring-gold-400 ${on ? 'bg-navy-900 font-semibold text-white dark:bg-gold-500 dark:text-navy-950' : 'text-navy-900 active:bg-slate-100 dark:text-slate-100 dark:active:bg-white/10'}`
  const pick = (e: React.MouseEvent<HTMLButtonElement>, v: string) => {
    onChange(v)
    // Counts as an edit, for the sheet's "discard changes?".
    e.currentTarget.dispatchEvent(new Event('change', { bubbles: true }))
  }
  return (
    <>
      <div role="group" aria-label={t('ledger.columns.category')} className="-mx-1 grid grid-cols-4 gap-1">
        {choices.map((c, i) => {
          const on = value === c && !typing
          const look = expenseLook(c)
          return (
            <button key={c} type="button" aria-pressed={on} {...(first && i === 0 ? { 'data-line-first': '' } : {})} className={tile(on)} onClick={e => { setTyping(false); pick(e, c) }}>
              <PictureTile name={look.picture} look={look.look} size={44} />
              <span className="w-full truncate text-center">{niceName(c)}</span>
            </button>
          )
        })}
        <button type="button" aria-pressed={typing || own} className={tile(typing || own)} onClick={e => { if (!own) pick(e, ''); setTyping(true); requestAnimationFrame(() => inputRef.current?.focus()) }}>
          <span aria-hidden className="grid h-11 w-11 place-items-center rounded-[32%] bg-slate-100 text-navy-700 dark:bg-white/10 dark:text-white"><Pencil size={18} /></span>
          <span className="w-full truncate text-center">{t('kasBon.otherCategory')}</span>
        </button>
      </div>
      {(typing || own) && (
        <input ref={inputRef} className="field mt-2" aria-label={t('ledger.columns.category')} placeholder={t('kasBon.categoryPlaceholder')} maxLength={60}
          value={value} onChange={e => onChange(e.target.value.toUpperCase())} />
      )}
    </>
  )
}

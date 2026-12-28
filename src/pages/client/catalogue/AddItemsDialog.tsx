import { useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/ui/Modal'
import { Form, FormField, UppercaseField, YearInput } from '@/components/ui'
import { useCatalogueBatch } from '@/hooks/catalogue'
import { groupDigits, onAmountPaste, stripCommas } from '@/utils/NumberFormat'
import { MAX_UNIT_PRICE } from '@/utils/limits'
import type { ClientItem } from '@/types'
import { compareSizes, PRESET_SIZES, yearStart } from './catalogueModel'

/** An item with all its sizes at once, each with its price for a year. Adding
 *  a size that's already in the catalogue sets its price instead. */
export function AddItemsDialog({ clientId, catalogue, year, initialName = '', initialNotes = null, onClose }: {
  clientId: number
  catalogue: ClientItem[]
  year: number
  /** Adding sizes to an item that's already there. */
  initialName?: string
  initialNotes?: string | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const save = useCatalogueBatch()
  const [name, setName] = useState(initialName)
  const [notes, setNotes] = useState<string | null>(initialNotes)
  const [sizes, setSizes] = useState<string[]>([])
  const [custom, setCustom] = useState('')
  const [priceYear, setPriceYear] = useState(year)
  const [allPrice, setAllPrice] = useState('')
  // A size's own price, when it differs from the one for all.
  const [own, setOwn] = useState<Record<string, string>>({})

  // Exactly as the server matches them: same name and size.
  const exact = (n: string, size: string | null) => `${n.trim().toUpperCase()}|${(size ?? '').trim().toUpperCase()}`
  const existing = new Set(catalogue.map(i => exact(i.item_name, i.size)))
  const toggle = (s: string) => setSizes(p => (p.includes(s) ? p.filter(x => x !== s) : [...p, s].sort(compareSizes)))
  const addCustom = () => {
    const extra = custom.split(/[,\s]+/).map(s => s.trim().toUpperCase()).filter(Boolean)
    setSizes(p => [...new Set([...p, ...extra])].sort(compareSizes))
    setCustom('')
  }
  // No size picked: one item without a size.
  const rows = sizes.length ? sizes : ['']
  const priceOf = (s: string) => own[s] ?? allPrice
  // Said under the price before saving: the server refused it only after.
  // Each said under its own field: the one for all sizes, or the size list.
  const tooBig = (v: string | undefined) => Number(v || 0) > MAX_UNIT_PRICE
  const allTooBig = tooBig(allPrice)
  const sizeTooBig = sizes.length > 1 && sizes.some(s => tooBig(own[s]))
  const priceTooBig = allTooBig || sizeTooBig

  const submit = () => !priceTooBig && save.mutate({
    label: sizes.length ? t('catalogue.add.addedSizes', { name: name.trim(), count: sizes.length }) : t('catalogue.add.added', { name: name.trim() }),
    batch: {
      client_id: clientId,
      upsert_items: rows.map(size => ({
        item_name: name, size, notes,
        prices: priceOf(size) ? [{ year: priceYear, price: Number(priceOf(size)), effective_date: yearStart(priceYear) }] : [],
      })),
    },
  }, { onSuccess: onClose })

  return (
    <Modal title={initialName ? t('catalogue.add.addSizesTitle', { name: initialName }) : t('catalogue.addItem')} onClose={onClose} size="md">
      <Form onSubmit={submit} className="space-y-4">
        <FormField label={t('catalogue.add.itemName')} required>
          <UppercaseField className="field" placeholder={t('catalogue.add.itemNamePlaceholder')} value={name} onChange={setName} />
        </FormField>
        {!initialName && (
          <FormField label={t('catalogue.item.notes')}>
            <UppercaseField className="field" placeholder={t('catalogue.add.notesPlaceholder')} value={notes ?? ''} onChange={v => setNotes(v || null)} />
          </FormField>
        )}

        <div>
          <span className="field-label">{t('catalogue.add.sizes')}</span>
          <div className="flex flex-wrap gap-1.5 mt-1">
            {[...new Set([...PRESET_SIZES, ...sizes])].map(s => (
              <button key={s} type="button" onClick={() => toggle(s)} aria-pressed={sizes.includes(s)}
                className={`tap justify-center min-w-[2.75rem] px-3 py-1 rounded-lg text-sm border ${sizes.includes(s) ? 'bg-navy-900 text-white border-navy-900 dark:bg-navy-600 dark:border-navy-500' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 dark:bg-navy-900 dark:text-slate-300 dark:border-navy-700 dark:hover:border-navy-600'}`}>
                {s}
              </button>
            ))}
            <input className="field !w-40 !py-1 text-sm" placeholder={t('catalogue.add.otherSizes')} aria-label={t('catalogue.add.otherSizes')} value={custom}
              onChange={e => setCustom(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }}
              onBlur={addCustom} />
          </div>
          {!sizes.length && <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">{t('catalogue.add.noSizePicked')}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <FormField label={sizes.length > 1 ? t('catalogue.add.priceEverySize') : t('orders.detail.price')}>
            <input className="field font-mono" inputMode="numeric" placeholder={t('catalogue.add.optional')}
              value={groupDigits(allPrice)} onChange={e => setAllPrice(stripCommas(e.target.value).slice(0, 10))}
              // "1.500.000,50" or "1,500,000" pasted: the rupiah, not 150.000.050.
              onPaste={onAmountPaste(d => setAllPrice(d.slice(0, 10)))}
              aria-invalid={allTooBig || undefined} />
            {allTooBig && <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{t('serverErrors.badPrice')}</p>}
          </FormField>
          <FormField label={t('catalogue.add.forYear')} invalid={t('formCheck.year')}>
            <YearInput value={priceYear} onChange={setPriceYear} />
          </FormField>
        </div>

        {sizes.length > 1 && (
          // A price per size, one hairline-split row each (no box inside the dialog).
          <div className="border-y border-slate-100 divide-y divide-slate-100 dark:border-navy-800 dark:divide-navy-800">
            {sizes.map(s => (
              <div key={s} className="flex items-center gap-3 py-1.5 text-sm">
                <span className="w-14 font-medium text-navy-900 dark:text-slate-100">{s}</span>
                <input className="field !py-1 font-mono flex-1 min-w-0" inputMode="numeric" aria-label={t('qOrders.priceForSize', { size: s })} placeholder={allPrice ? groupDigits(allPrice) : t('catalogue.item.pricePlaceholder')}
                  value={own[s] != null ? groupDigits(own[s]) : ''}
                  onChange={e => { const v = stripCommas(e.target.value).slice(0, 10); setOwn(p => ({ ...p, [s]: v })) }}
                  onPaste={onAmountPaste(d => setOwn(p => ({ ...p, [s]: d.slice(0, 10) })))}
                  aria-invalid={tooBig(own[s]) || undefined}
                  onBlur={() => setOwn(p => { const n = { ...p }; if (!n[s]) delete n[s]; return n })} />
                {existing.has(exact(name, s)) && <span className="badge-amber text-[11px]">{t('catalogue.add.alreadyThere')}</span>}
                <button type="button" className="btn-ghost !p-1" title={t('catalogue.add.leaveOut')} aria-label={`${t('catalogue.add.leaveOut')}: ${s}`} onClick={() => toggle(s)}><X size={13} aria-hidden /></button>
              </div>
            ))}
          </div>
        )}
        {sizeTooBig && (
          <p role="alert" className="-mt-2 text-xs font-medium text-red-600 dark:text-red-400">
            {t('catalogue.add.sizePriceTooBig', { sizes: sizes.filter(s => tooBig(own[s])).join(', ') })} {t('serverErrors.badPrice')}
          </p>
        )}
        {sizes.length <= 1 && name && existing.has(exact(name, sizes[0] ?? '')) && (
          <p className="text-xs text-amber-700 dark:text-amber-400">{t('catalogue.add.alreadyInCatalogue', { year: priceYear })}</p>
        )}

        {/* An empty name is said under the field on save (see Form). */}
        <div className="form-actions flex gap-2 pt-1">
          <button type="submit" className="btn-primary" disabled={save.isPending || priceTooBig}>
            {save.isPending ? t('common.saving') : sizes.length > 1 ? t('catalogue.add.addSizesButton', { count: sizes.length }) : t('catalogue.addItem')}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </Form>
    </Modal>
  )
}

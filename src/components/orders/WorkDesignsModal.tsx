import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Search } from 'lucide-react'
import { DesignThumb } from '@/components/finance/DesignPicker'
import { Modal } from '@/components/ui/Modal'
import { designLabel } from '@/data/designs'
import { supplierHooks } from '@/hooks'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useVisualViewportHeight } from '@/hooks/useVisualViewportHeight'
import type { SupplierDesign } from '@/types'

/** Which bordir and sablon designs go on an order's work sheet. */
export function WorkDesignsModal({ designs, selected, fromKasBon, saving, onSave, onClose }: {
  designs: SupplierDesign[]
  selected: number[]
  /** The ones its Kas Bon lines name; null when that's what is shown now. */
  fromKasBon: number[] | null
  saving: boolean
  /** null goes back to following the Kas Bon. */
  onSave: (ids: number[] | null) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const viewportHeight = useVisualViewportHeight()
  const { data: suppliers = [] } = supplierHooks.useList()
  const [picked, setPicked] = useState<number[]>(selected)
  const [query, setQuery] = useState('')
  const supplier = useMemo(() => new Map(suppliers.map(s => [s.id, s.supplier_name])), [suppliers])
  // The ones already on the sheet first, as they were on opening.
  const sorted = useMemo(() => [...designs].sort((a, b) =>
    Number(selected.includes(b.id)) - Number(selected.includes(a.id)) || designLabel(a).localeCompare(designLabel(b))), [designs, selected])
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = sorted.filter(d => {
    const text = `${designLabel(d)} ${supplier.get(d.supplier_id) ?? ''}`.toLowerCase()
    return words.every(w => text.includes(w))
  })
  const toggle = (id: number) => setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])

  return (
    <Modal title={t('spk.designs.title')} onClose={onClose} size="lg" guard={false}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('spk.designs.hint')}</p>
        {designs.length > 6 && (
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden />
            <input autoFocus={!isMobile} type="text" value={query} onChange={e => setQuery(e.target.value)}
              placeholder={t('designs.search')} aria-label={t('designs.search')} className="field !pl-9" />
          </div>
        )}
        <div className="-mr-1 grid grid-cols-2 gap-3 overflow-y-auto p-0.5 pr-1 sm:grid-cols-4" style={{ maxHeight: Math.max(200, viewportHeight * 0.5) }}>
          {shown.map(d => {
            const on = picked.includes(d.id)
            return (
              <button key={d.id} type="button" aria-pressed={on} onClick={() => toggle(d.id)}
                className={`relative overflow-hidden rounded-xl border text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-400 ${on ? 'border-navy-700 ring-1 ring-navy-700 dark:border-navy-300 dark:ring-navy-300' : 'border-slate-200 hover:border-navy-400 dark:border-navy-700'}`}>
                <DesignThumb design={d} className="aspect-[4/3] w-full" />
                {on && <span aria-hidden className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-white dark:bg-gold-500 dark:text-navy-950"><Check size={14} /></span>}
                <span className="block px-2.5 py-2">
                  <span className="block text-sm font-medium leading-snug text-navy-900 dark:text-slate-50">{d.name}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{[d.placement, d.size].filter(Boolean).join(' · ') || supplier.get(d.supplier_id)}</span>
                </span>
              </button>
            )
          })}
          {!shown.length && <p className="col-span-full py-8 text-center text-sm text-slate-500 dark:text-slate-400">{designs.length ? t('ledger.colourPicker.noMatch', { query }) : t('spk.designs.noneYet')}</p>}
        </div>
        <div className="form-actions flex flex-wrap items-center gap-2 pt-1">
          <button type="button" className="btn-primary" disabled={saving} onClick={() => onSave(picked)}>{saving ? t('common.saving') : t('spk.designs.save', { count: picked.length })}</button>
          <button type="button" className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
          {fromKasBon && <button type="button" className="btn-ghost sm:ml-auto" disabled={saving} onClick={() => onSave(null)}>{t('spk.designs.followKasBon')}</button>}
        </div>
      </div>
    </Modal>
  )
}

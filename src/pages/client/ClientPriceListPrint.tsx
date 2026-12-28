import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { X, Printer } from 'lucide-react'
import { useDialog } from '@/hooks/useDialog'
import { format } from 'date-fns'
import { formatRp } from '@/utils/money'
import { priceForYear, sortPricesByRecency } from '@/utils/PriceHistory'
import type { Client, ClientItem, ClientItemPrice } from '@/types'

interface ClientPriceListPrintProps {
  client: Client
  /** Prices as they are in this year (a later year's aren't shown). */
  year: number
  items: ClientItem[]
  /** ClientItem.id -> that item's full price history (any order). */
  pricesByItem: Record<number, ClientItemPrice[]>
  onClose: () => void
}

// A client's price list to hand out when prices go up: each item's latest
// price next to the one before.

// Hides a broken photo instead of printing a broken-image icon; one per row.
function PrintPhotoCell({ item }: { item: ClientItem }) {
  const [imgFailed, setImgFailed] = useState(false)
  if (!item.photo_path || imgFailed) {
    return <div className="w-10 h-10 rounded bg-slate-50 border border-slate-100" />
  }
  return (
    <img
      src={item.photo_path}
      alt=""
      className="w-10 h-10 rounded object-cover border border-slate-200"
      onError={() => setImgFailed(true)}
    />
  )
}

export function ClientPriceListPrint({ client, year, items, pricesByItem, onClose }: ClientPriceListPrintProps) {
  const { t } = useTranslation()
  // A window like the app's others: Tab stays inside, Esc closes it, and
  // focus goes back to Print Price List afterwards.
  const panelRef = useRef<HTMLDivElement>(null)
  useDialog(panelRef, onClose)
  type Row = { item: ClientItem; latest: ClientItemPrice | undefined; previous: ClientItemPrice | undefined }

  const allRows = useMemo(() => {
    return items
      .map((item): Row => {
        const history = pricesByItem[item.id] ?? []
        const latest = priceForYear(history, year)
        const previous = latest && sortPricesByRecency(history, 'desc').find(p => p.year < latest.year)
        return { item, latest, previous }
      })
      .filter((r): r is { item: ClientItem; latest: ClientItemPrice; previous: ClientItemPrice | undefined } => !!r.latest)
      .sort((a, b) => a.item.item_name.localeCompare(b.item.item_name))
  }, [items, pricesByItem, year])

  // Which items go on this list; all at first. Prices load separately, so new
  // rows keep being selected until the user changes a checkbox.
  const [selected, setSelected] = useState<Set<number>>(() => new Set(allRows.map(r => r.item.id)))
  const [touched, setTouched] = useState(false)
  useEffect(() => {
    if (!touched) setSelected(new Set(allRows.map(r => r.item.id)))
  }, [allRows, touched])
  const toggle = (itemId: number) => {
    setTouched(true)
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(itemId)) next.delete(itemId); else next.add(itemId)
      return next
    })
  }
  const allChecked = selected.size === allRows.length && allRows.length > 0
  const toggleAll = () => {
    setTouched(true)
    setSelected(allChecked ? new Set() : new Set(allRows.map(r => r.item.id)))
  }

  const rows = allRows.filter(r => selected.has(r.item.id))
  const today = format(new Date(), 'd MMMM yyyy')

  return (
    <div className="paper-type fixed inset-0 z-50 [font-synthesis-weight:auto] bg-slate-900/40 flex items-start justify-center overflow-y-auto py-8 print:bg-white print:py-0">
      {/* Self-contained print rule — hides everything except .print-area
          without needing to touch global CSS or add a dedicated route. */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .print-area, .print-area * { visibility: visible; }
          .print-area { position: absolute; top: 0; left: 0; width: 100%; }
        }
      `}</style>

      {/* The window stays white in dark mode too: it's the sheet that prints. */}
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="price-list-title" tabIndex={-1}
        className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl outline-none print:shadow-none print:rounded-none print:max-w-none">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 app-type print:hidden">
          {/* Screen only, in the app's language; the sheet's own heading below prints unchanged. */}
          <h2 id="price-list-title" className="font-display font-semibold text-navy-900 min-w-0">{t('priceListPrint.title', { year, client: client.client_name })}</h2>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => window.print()} className="btn-primary !py-1.5 !px-3 text-sm inline-flex items-center gap-1.5">
              <Printer size={15} aria-hidden /> {t('priceListPrint.print')}
            </button>
            <button onClick={onClose} className="tap-square p-1.5 rounded-md hover:bg-slate-100 text-slate-500" aria-label={t('common.close')} title={t('common.close')}>
              <X size={18} aria-hidden />
            </button>
          </div>
        </div>

        {/* Item picker — screen only, not part of the printed sheet. Pick
            just what this client is currently ordering rather than
            dumping the whole catalogue on every handout. */}
        {allRows.length > 0 && (
          <div className="app-type px-6 py-3 border-b border-slate-100 print:hidden">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-slate-600">{t('priceListPrint.itemsOnList')}</p>
              <button onClick={toggleAll} className="tap text-xs text-navy-600 hover:underline">
                {allChecked ? t('priceListPrint.uncheckAll') : t('priceListPrint.checkAll')}
              </button>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 max-h-32 overflow-y-auto">
              {allRows.map(r => (
                <label key={r.item.id} className="flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={selected.has(r.item.id)} onChange={() => toggle(r.item.id)} />
                  {r.item.item_name}{r.item.size ? ` (${r.item.size})` : ''}
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="print-area px-8 py-8">
          <div className="text-center mb-8">
            <p className="text-xs uppercase tracking-widest text-slate-500 font-mono">Kreasi Makmur Abadi</p>
            <h1 className="text-xl font-display font-bold text-navy-900 mt-1">Price List {year} — {client.client_name}</h1>
            <p className="text-sm text-slate-500 mt-1">{today}</p>
          </div>

          {allRows.length === 0 ? (
            <p className="text-center text-slate-500 text-sm py-8">{t('priceListPrint.noPriced')}</p>
          ) : rows.length === 0 ? (
            <p className="text-center text-slate-500 text-sm py-8">{t('priceListPrint.noneChecked')}</p>
          ) : (
            // Only the table scrolls on a narrow screen; printing is unaffected.
            <div className="overflow-x-auto print:overflow-visible" tabIndex={0} role="region" aria-label={t('priceListPrint.title', { year, client: client.client_name })}>
            <table className="w-full text-sm min-w-[480px] print:min-w-0">
              <thead>
                <tr className="border-b-2 border-navy-900">
                  <th className="text-left  py-2 font-semibold text-navy-900 w-14"></th>
                  <th className="text-left  py-2 font-semibold text-navy-900">Item</th>
                  <th className="text-right py-2 font-semibold text-navy-900">Previous</th>
                  <th className="text-right py-2 font-semibold text-navy-900">Current Price</th>
                  <th className="text-right py-2 font-semibold text-navy-900">Effective Date</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ item, latest, previous }) => {
                  const changed = previous && previous.price !== latest.price
                  return (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="py-2 pr-2">
                        <PrintPhotoCell item={item} />
                      </td>
                      <td className="py-2 text-navy-900">
                        {item.item_name}
                        {item.size && <span className="text-slate-500"> ({item.size})</span>}
                      </td>
                      <td className="py-2 text-right text-slate-500 font-mono">
                        {previous ? formatRp(previous.price) : '—'}
                        {previous && <span className="block text-[10px] font-normal">{previous.year}</span>}
                      </td>
                      <td className={`py-2 text-right font-mono font-semibold ${changed ? 'text-red-600' : 'text-navy-900'}`}>
                        {formatRp(latest.price)}
                        <span className="block text-[10px] text-slate-500 font-normal">{latest.year}</span>
                      </td>
                      <td className="py-2 text-right text-slate-500 font-mono">
                        {latest.effective_date ? format(new Date(latest.effective_date), 'd MMM yyyy') : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          )}

          <p className="text-xs text-slate-500 mt-8">
            Prices are subject to change based on material costs. Please contact us for the latest quotation.
          </p>
        </div>
      </div>
    </div>
  )
}
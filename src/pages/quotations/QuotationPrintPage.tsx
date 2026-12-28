import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Ban, Camera, MessageCircle, Pencil, RotateCcw, ShoppingBag } from 'lucide-react'
import { OrderForm } from '@/components/orders/OrderForm'
import { Field, LetterHead } from '@/components/print/LetterHead'
import { PrintLayoutPanel, PANEL_ROOM_CLASS } from '@/components/print/PrintLayoutPanel'
import { PrintToolbar, ZoomButton } from '@/components/print/PrintToolbar'
import { QuotationForm } from '@/components/quotations/QuotationForm'
import { QuotationStatus } from '@/components/quotations/QuotationStatus'
import { Modal } from '@/components/ui/Modal'
import { ErrorState, LoadingState } from '@/components/ui/Page'
import { clientContactHooks, quotationHooks, useItemPhotos } from '@/hooks'
import { useBack } from '@/hooks/useBack'
import { usePreviewZoom } from '@/hooks/usePreviewZoom'
import { usePrintLayout } from '@/hooks/usePrintLayout'
import { usePrintLightBody } from '@/hooks/usePrintLightBody'
import { useScaleToFit } from '@/hooks/useScaleToFit'
import type { QuotationItem } from '@/types'
import { groupDigits } from '@/utils/NumberFormat'
import { formatRp } from '@/utils/money'
import { printFontStacks } from '@/utils/printLayout'
import { isOpenQuotation, paperDate, quotationMessage, quotationPhone, quotationTotal } from '@/utils/quotation'
import { waLink } from '@/utils/whatsapp'

const LINE = '1px solid #000'
const PHOTOS_KEY = 'kma-quotation-photos'

/** Lines of the same item one after another print its name once, with its
 *  sizes under it, as a DO does. */
function grouped(items: QuotationItem[]): { name: string; lines: QuotationItem[] }[] {
  const out: { name: string; lines: QuotationItem[] }[] = []
  for (const l of items) {
    const last = out[out.length - 1]
    if (last && last.name === l.item_name) last.lines.push(l)
    else out.push({ name: l.item_name, lines: [l] })
  }
  return out
}

/** A price offer on the company's letterhead, the Surat Penawaran Harga, and
 *  what can be done with it: send it, change it, make it an order. The paper
 *  is in Indonesian whatever the app's language. */
export function QuotationPrintPage() {
  usePrintLightBody()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const quotationId = decodeURIComponent(id ?? '')
  const back = useBack('/quotations')
  const { data: q, isLoading, isError, error, refetch } = quotationHooks.useGet(quotationId)
  const { data: contacts = [] } = clientContactHooks.useByClient(q?.client_id ?? undefined)
  const update = quotationHooks.useUpdate()
  const photoOf = useItemPhotos(q?.client_id)
  const [form, setForm] = useState<'edit' | 'order' | null>(null)
  const [photosOn, setPhotosState] = useState(() => { try { return localStorage.getItem(PHOTOS_KEY) !== '0' } catch { return true } })
  const setPhotosOn = (on: boolean) => {
    setPhotosState(on)
    try { localStorage.setItem(PHOTOS_KEY, on ? '1' : '0') } catch { /* it just won't persist */ }
  }

  const zoom = usePreviewZoom()
  const { containerRef, docRef, scale, scaledWidth, scaledHeight } = useScaleToFit(zoom.fit)
  const printLayout = usePrintLayout('sph')
  const [layoutOpen, setLayoutOpen] = useState(false)

  if (isLoading) return <div role="main" className="print-shell p-8"><LoadingState /></div>
  if (isError || !q) return <div role="main" className="print-shell p-8"><ErrorState what={t('quotations.errorWhat')} onRetry={() => refetch()} error={error} back={{ to: '/quotations' }} /></div>

  const L = printLayout.layout
  const gap = (px: number) => `${Math.round(px * L.spacing)}px`
  const groups = grouped(q.items)
  const hasPhotos = groups.some(g => photoOf(g.name))
  const withPhotos = hasPhotos && photosOn
  const open = isOpenQuotation(q)
  // No number on file: WhatsApp opens its own list of people to send it to.
  const message = quotationMessage(q)
  const wa = waLink(quotationPhone(q, contacts), message) ?? `https://wa.me/?text=${encodeURIComponent(message)}`
  const phone = zoom.isMobile
  const btn = phone ? 'menu-item' : 'btn-secondary'
  const icon = phone ? 16 : 14
  const th: React.CSSProperties = { border: LINE, padding: '5px 7px', fontWeight: 'bold' }
  const td: React.CSSProperties = { borderLeft: LINE, borderRight: LINE, padding: '4px 7px', verticalAlign: 'top' }
  const right: React.CSSProperties = { textAlign: 'right', whiteSpace: 'nowrap' }
  const terms = (q.notes ?? '').split('\n').map(s => s.trim()).filter(Boolean)

  return (
    <div role="main" className="print-shell">
      <PrintToolbar
        title={<>{phone ? '' : `${t('quotations.one')} — `}{q.id} {!phone && <QuotationStatus quotation={q} />}</>}
        onBack={back}
        onPrint={() => window.print()}
        layout={{ state: printLayout, open: layoutOpen, onToggle: () => setLayoutOpen(v => !v) }}
        tools={<>
          {q.order_id ? (
            <button type="button" className={btn} onClick={() => navigate(`/orders/${encodeURIComponent(q.order_id!)}`)}><ShoppingBag size={icon} aria-hidden /> {t('quotations.openOrder', { id: q.order_id })}</button>
          ) : <>
            <button type="button" data-close-tools className={btn} onClick={() => setForm('edit')}><Pencil size={icon} aria-hidden /> {t('common.edit')}</button>
            <button type="button" data-close-tools className={btn} onClick={() => setForm('order')}><ShoppingBag size={icon} aria-hidden /> {t('quotations.convert.button')}</button>
          </>}
        </>}
        menu={<>
          <a href={wa} target="_blank" rel="noopener noreferrer" data-close-tools className="menu-item min-h-[2.75rem] dock:min-h-0"><MessageCircle size={16} aria-hidden /> {t('quotations.whatsapp')}</a>
          {hasPhotos && (
            <button type="button" className="menu-item" aria-pressed={photosOn} onClick={() => setPhotosOn(!photosOn)}><Camera size={16} aria-hidden /> {t(photosOn ? 'quotations.hidePhotos' : 'quotations.showPhotos')}</button>
          )}
          {!q.order_id && (
            <button type="button" data-close-tools className="menu-item" disabled={update.isPending}
              onClick={() => update.mutate({ id: q.id, body: { declined_at: open ? new Date().toISOString() : null } })}>
              {open ? <Ban size={16} aria-hidden /> : <RotateCcw size={16} aria-hidden />} {t(open ? 'quotations.decline' : 'quotations.reopen')}
            </button>
          )}
        </>}
      />
      <PrintLayoutPanel docType="sph" state={printLayout} open={layoutOpen} onClose={() => setLayoutOpen(false)} />

      {form === 'edit' && (
        <Modal title={t('quotations.form.titleEdit')} size="xl" onClose={() => setForm(null)}>
          <QuotationForm editing={q} onClose={() => setForm(null)}
            onSaved={saved => { if (saved.id !== q.id) navigate(`/quotations/${encodeURIComponent(saved.id)}`, { replace: true }) }} />
        </Modal>
      )}
      {form === 'order' && (
        <Modal title={t('quotations.convert.title')} onClose={() => setForm(null)}>
          <OrderForm editing={null} quotation={q} onClose={() => setForm(null)} />
        </Modal>
      )}

      <div ref={containerRef} className={`p-3 dock:p-8 print:p-0 overflow-x-auto print:overflow-visible ${layoutOpen ? `${PANEL_ROOM_CLASS} pb-[57vh] lg:pb-8` : ''}`}>
        <div className="scale-wrap mx-auto" style={{ width: scaledWidth || undefined, height: scaledHeight || undefined, overflow: 'hidden' }}>
          <div ref={docRef} id="quotation-sheet" className="bg-white shadow-lg print:shadow-none"
            style={{ width: '210mm', minHeight: '297mm', padding: '14mm 16mm', color: '#000', lineHeight: 1.45, fontFamily: printFontStacks(L).main, fontSize: `${L.bodySize}px`, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <LetterHead layout={L} title="SURAT PENAWARAN HARGA" marginBottom={gap(6)} />
            <div style={{ textAlign: 'center', fontSize: `${L.footerSize - 2}px`, lineHeight: 1.35, borderBottom: '2px solid #000', paddingBottom: gap(8), marginBottom: gap(16) }}>
              <div>MUARA KARANG BLOK 9 SELATAN NO. 52 - 55 , JAKARTA UTARA 14450</div>
              <div>TELP. 021.300.253.99 / Hp. 0811.857.372 · Email : fifi67@yahoo.com</div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '24px', marginBottom: gap(16), fontSize: `${L.detailsSize}px` }}>
              <div style={{ minWidth: 0 }}>
                <div>Kepada Yth.</div>
                <div style={{ fontWeight: 'bold' }}>{q.company}</div>
                {q.attention && <div>U.P. {q.attention}</div>}
              </div>
              <div style={{ flexShrink: 0, ['--field-label' as string]: `${Math.round(104 * L.detailsSize / 12.5)}px` }}>
                <Field label="NO." value={q.id} />
                <Field label="TANGGAL" value={paperDate(q.date)} />
                {q.valid_until && <Field label="BERLAKU S/D" value={paperDate(q.valid_until)} />}
              </div>
            </div>

            <p style={{ margin: 0 }}>Dengan hormat,</p>
            <p style={{ margin: `0 0 ${gap(10)}` }}>Bersama surat ini kami sampaikan penawaran harga sebagai berikut:</p>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: `${L.bodySize}px`, borderBottom: LINE }}>
              <thead>
                <tr>
                  <th style={{ ...th, width: '34px' }}>NO</th>
                  {withPhotos && <th style={{ ...th, width: '96px' }}>FOTO</th>}
                  <th style={{ ...th, textAlign: 'left' }}>BARANG</th>
                  <th style={{ ...th, width: '74px' }}>UKURAN</th>
                  <th style={{ ...th, width: '62px' }}>QTY</th>
                  <th style={{ ...th, width: '104px' }}>HARGA</th>
                  <th style={{ ...th, width: '122px' }}>JUMLAH</th>
                </tr>
              </thead>
              {/* A tbody per item, so its sizes aren't split over two pages. */}
              {groups.map((g, i) => (
                <tbody key={i} style={{ borderTop: LINE, breakInside: 'avoid' }}>
                  {/* Beside a photo the sizes stay together at the top: only
                      the last row takes the height that's left. */}
                  {g.lines.map((l, li) => (
                    <tr key={li} style={li < g.lines.length - 1 ? { height: '1px' } : undefined}>
                      {li === 0 && <td rowSpan={g.lines.length} style={{ ...td, textAlign: 'center' }}>{i + 1}</td>}
                      {li === 0 && withPhotos && (
                        <td rowSpan={g.lines.length} style={{ ...td, padding: '5px' }}>
                          {photoOf(g.name) && <img src={photoOf(g.name)!} alt="" style={{ display: 'block', width: '84px', height: '84px', objectFit: 'contain' }} />}
                        </td>
                      )}
                      {li === 0 && <td rowSpan={g.lines.length} style={{ ...td, fontWeight: 'bold' }}>{g.name}</td>}
                      <td style={{ ...td, textAlign: 'center' }}>{l.size || '—'}</td>
                      <td style={{ ...td, ...right }}>{groupDigits(String(l.amount))}</td>
                      <td style={{ ...td, ...right }}>{formatRp(l.price)}</td>
                      <td style={{ ...td, ...right }}>{formatRp(l.amount * l.price)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
              <tbody>
                <tr>
                  <td colSpan={withPhotos ? 6 : 5} style={{ ...th, textAlign: 'right' }}>TOTAL</td>
                  <td style={{ ...th, ...right }}>{formatRp(quotationTotal(q))}</td>
                </tr>
              </tbody>
            </table>

            {terms.length > 0 && (
              <div style={{ marginTop: gap(14) }}>
                <div style={{ fontWeight: 'bold' }}>KETERANGAN :</div>
                {terms.length === 1 ? <div>{terms[0]}</div> : (
                  <ol style={{ margin: 0, paddingLeft: '20px', listStyle: 'decimal' }}>{terms.map((s, i) => <li key={i}>{s.replace(/^(\d+[.)]|[-•])\s*/, '')}</li>)}</ol>
                )}
              </div>
            )}

            <div style={{ marginTop: gap(16), breakInside: 'avoid' }}>
              <p style={{ margin: 0 }}>Demikian penawaran ini kami sampaikan. Atas perhatian dan kerja samanya kami ucapkan terima kasih.</p>
              <div style={{ marginTop: gap(18), width: '230px', fontSize: `${L.footerSize}px` }}>
                <div>Hormat kami,</div>
                <div style={{ height: gap(68), borderBottom: LINE }} />
                <div style={{ fontWeight: 'bold', marginTop: '3px' }}>KREASI MAKMUR ABADI</div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <ZoomButton zoom={zoom} hidden={layoutOpen} />

      <style>{`
        @media print {
          body { margin: 0; background: white; }
          #quotation-sheet { width: 100% !important; min-height: 0 !important; padding: 0 !important; transform: none !important; }
          .scale-wrap { width: auto !important; height: auto !important; overflow: visible !important; }
          #quotation-sheet thead { display: table-header-group; }
          @page { size: A4; margin: 14mm 16mm; }
        }
      `}</style>
    </div>
  )
}

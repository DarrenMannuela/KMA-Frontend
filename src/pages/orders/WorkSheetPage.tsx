import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { id as idLocale } from 'date-fns/locale'
import { Shirt } from 'lucide-react'
import { itemsApi } from '@/api'
import { WorkDesignsModal } from '@/components/orders/WorkDesignsModal'
import { CancelledStamp } from '@/components/print/CancelledStamp'
import { Field, LetterHead } from '@/components/print/LetterHead'
import { PrintLayoutPanel, PANEL_ROOM_CLASS } from '@/components/print/PrintLayoutPanel'
import { PrintToolbar, ZoomButton } from '@/components/print/PrintToolbar'
import { ErrorState, LoadingState } from '@/components/ui/Page'
import { clientItemHooks, orderHooks, productionHooks, supplierDesignHooks, useItemPhotos } from '@/hooks'
import { useBack } from '@/hooks/useBack'
import { usePresenceHere } from '@/utils/presence'
import { usePreviewZoom } from '@/hooks/usePreviewZoom'
import { usePrintLayout } from '@/hooks/usePrintLayout'
import { usePrintLightBody } from '@/hooks/usePrintLightBody'
import { useScaleToFit } from '@/hooks/useScaleToFit'
import type { SupplierDesign } from '@/types'
import { groupDigits } from '@/utils/NumberFormat'
import { printFontStacks, workSteps, type PrintLayout } from '@/utils/printLayout'
import { designsOnKasBon, workItems, type WorkItem } from '@/utils/workSheet'

const LINE = '1px solid #000'
const day = (d: string) => format(new Date(d), 'd MMMM yyyy', { locale: idLocale }).toUpperCase()
const num = (n: number) => groupDigits(String(n))
const NO_DESIGNS: SupplierDesign[] = []

/** An order's work sheet, the Surat Perintah Kerja: what to make, by size,
 *  the bordir and sablon that go on it, when it's due, and boxes the
 *  workshop signs as each step is done. No prices: it goes up on the wall.
 *  In Indonesian whatever the app's language, like every printed page. */
export function WorkSheetPage() {
  usePrintLightBody()
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const orderId = decodeURIComponent(id ?? '')
  const back = useBack(`/orders/${encodeURIComponent(orderId)}`)
  usePresenceHere('order', orderId || undefined)

  const order = orderHooks.useGet(orderId)
  const items = useQuery({ queryKey: ['items', orderId], queryFn: () => itemsApi.getByOrder(orderId), enabled: !!orderId })
  const photoOf = useItemPhotos(order.data?.client_id)
  const { data: catalogue = [] } = clientItemHooks.useByClient(order.data?.client_id ?? undefined)
  const { data: designs = NO_DESIGNS, isSuccess: designsReady } = supplierDesignHooks.useList()
  const { data: production = [] } = productionHooks.useList()
  const update = orderHooks.useUpdate({ quiet: true })
  const [picking, setPicking] = useState(false)

  const zoom = usePreviewZoom()
  const { containerRef, docRef, scale, scaledWidth, scaledHeight } = useScaleToFit(zoom.fit)
  const printLayout = usePrintLayout('spk')
  const [layoutOpen, setLayoutOpen] = useState(false)

  const work = useMemo(() => workItems(items.data ?? []), [items.data])
  const onKasBon = useMemo(() => designsOnKasBon(orderId, production, designs), [orderId, production, designs])

  if (order.isLoading || items.isLoading) return <div role="main" className="print-shell p-8"><LoadingState /></div>
  if (order.isError || items.isError || !order.data) {
    return (
      <div role="main" className="print-shell p-8">
        <ErrorState what={t('orders.detail.errorWhat')} onRetry={() => { order.refetch(); items.refetch() }} error={order.error} back={{ to: '/orders' }} />
      </div>
    )
  }
  const o = order.data
  const chosen = o.work_designs
  // Chosen ones as chosen; one deleted since is simply gone.
  const shown = chosen ? chosen.map(d => designs.find(x => x.id === d)).filter((d): d is SupplierDesign => !!d) : onKasBon
  const L = printLayout.layout
  const gap = (px: number) => `${Math.round(px * L.spacing)}px`
  const total = work.reduce((n, w) => n + w.total, 0)
  const notesOf = (name: string) => catalogue.find(c => c.notes?.trim() && c.item_name.trim().toUpperCase() === name.trim().toUpperCase())?.notes?.trim()
  const anyPhoto = work.some(w => photoOf(w.name))
  const heading: React.CSSProperties = { fontWeight: 'bold', fontSize: `${L.bodySize}px`, marginBottom: gap(5) }
  const cell: React.CSSProperties = { border: LINE, padding: '4px 6px' }

  return (
    <div role="main" className="print-shell">
      <PrintToolbar
        title={<>SPK {zoom.isMobile ? '' : '— '}{o.id}</>}
        onBack={back}
        onPrint={() => window.print()}
        layout={{ state: printLayout, open: layoutOpen, onToggle: () => setLayoutOpen(v => !v) }}
        tools={o.cancelled_at ? undefined : (
          <button type="button" data-close-tools className={zoom.isMobile ? 'menu-item' : 'btn-secondary'} onClick={() => setPicking(true)}>
            <Shirt size={zoom.isMobile ? 16 : 14} aria-hidden /> {t('spk.designs.button', { count: shown.length })}
          </button>
        )}
      />
      <PrintLayoutPanel docType="spk" state={printLayout} open={layoutOpen} onClose={() => setLayoutOpen(false)} />
      {picking && designsReady && (
        <WorkDesignsModal designs={designs} selected={shown.map(d => d.id)} fromKasBon={chosen ? onKasBon.map(d => d.id) : null}
          saving={update.isPending} onClose={() => setPicking(false)}
          onSave={ids => update.mutate({ id: o.id, body: { work_designs: ids } }, { onSuccess: () => setPicking(false) })} />
      )}

      <div ref={containerRef} className={`p-3 dock:p-8 print:p-0 overflow-x-auto print:overflow-visible ${layoutOpen ? `${PANEL_ROOM_CLASS} pb-[57vh] lg:pb-8` : ''}`}>
        <div className="scale-wrap mx-auto" style={{ width: scaledWidth || undefined, height: scaledHeight || undefined, overflow: 'hidden' }}>
          <div ref={docRef} id="work-sheet" className="relative bg-white shadow-lg print:shadow-none"
            style={{ width: '210mm', minHeight: '297mm', padding: '12mm', color: '#000', fontFamily: printFontStacks(L).main, fontSize: `${L.bodySize}px`, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <CancelledStamp show={!!o.cancelled_at} />
            <LetterHead layout={L} title="SURAT PERINTAH KERJA" marginBottom={gap(14)}
              extra={<div style={{ fontSize: `${L.detailsSize}px`, marginTop: '2px' }}>NO. {o.id}</div>} />

            {/* When it's due and how many, the two things looked for across
                a workshop, in a box of their own. */}
            <div style={{ display: 'flex', gap: '16px', alignItems: 'stretch', marginBottom: gap(16) }}>
              <div style={{ flex: 1, display: 'grid', rowGap: '4px', alignContent: 'center', fontSize: `${L.detailsSize}px`, ['--field-label' as string]: `${Math.round(125 * L.detailsSize / 13)}px` }}>
                <Field label="KLIEN" value={o.company ?? '—'} />
                {o.po_number && <Field label="PO NO" value={o.po_number} />}
                <Field label="TANGGAL PESAN" value={o.date ? day(o.date) : '—'} />
              </div>
              <div style={{ display: 'flex', border: '2px solid #000', textAlign: 'center', fontSize: `${L.detailsSize}px` }}>
                <div style={{ padding: '8px 14px', borderRight: LINE, minWidth: '150px' }}>
                  <div>TENGGAT KIRIM</div>
                  <div style={{ fontWeight: 'bold', fontSize: `${Math.round(L.detailsSize * 1.3)}px`, marginTop: '3px', whiteSpace: 'nowrap' }}>{o.deadline ? day(o.deadline) : <span style={{ fontWeight: 'normal' }}>…………………</span>}</div>
                </div>
                <div style={{ padding: '8px 14px' }}>
                  <div>JUMLAH</div>
                  <div style={{ fontWeight: 'bold', fontSize: `${Math.round(L.detailsSize * 1.3)}px`, marginTop: '3px', whiteSpace: 'nowrap' }}>{num(total)} PCS</div>
                </div>
              </div>
            </div>

            <div style={{ borderTop: '2px solid #000' }}>
              {work.map((w, i) => <WorkItemBlock key={w.name} n={i + 1} item={w} photo={photoOf(w.name)} photoRoom={anyPhoto} notes={notesOf(w.name)} layout={L} />)}
              {!work.length && <p style={{ padding: '16px 0', textAlign: 'center', color: '#555' }}>BELUM ADA BARANG</p>}
            </div>

            {shown.length > 0 && (
              <div style={{ marginTop: gap(16) }}>
                <div style={{ ...heading, breakAfter: 'avoid' }}>BORDIR / SABLON</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                  {shown.map(d => (
                    <div key={d.id} style={{ border: LINE, breakInside: 'avoid' }}>
                      {d.photo_path && <img src={d.photo_path} alt="" style={{ display: 'block', width: '100%', aspectRatio: '4 / 3', objectFit: 'contain', borderBottom: LINE }} />}
                      <div style={{ padding: '5px 7px', fontSize: `${L.bodySize - 1.5}px`, lineHeight: 1.35 }}>
                        <div style={{ fontWeight: 'bold' }}>{d.name}</div>
                        {(d.placement || d.size) && <div>{[d.placement, d.size].filter(Boolean).join(' · ')}</div>}
                        {d.notes && <div>{d.notes}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ marginTop: gap(16), breakInside: 'avoid' }}>
              <div style={heading}>CATATAN</div>
              <WorkNotes key={o.id} value={o.work_notes ?? ''} locked={!!o.cancelled_at} fontSize={L.bodySize}
                onSave={v => update.mutateAsync({ id: o.id, body: { work_notes: v || null } })} />
            </div>

            {workSteps(L).length > 0 && (
              <table style={{ width: '100%', marginTop: gap(16), borderCollapse: 'collapse', fontSize: `${L.bodySize}px`, breakInside: 'avoid' }}>
                <thead>
                  <tr>
                    <th style={{ ...cell, textAlign: 'left' }}>PROSES</th>
                    {['MULAI', 'SELESAI', 'JUMLAH', 'PARAF'].map(h => <th key={h} style={{ ...cell, width: '17%' }}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {workSteps(L).map((s, i) => (
                    <tr key={i} style={{ height: gap(30) }}>
                      <td style={cell}>{s.toUpperCase()}</td>
                      <td style={cell} /><td style={cell} /><td style={cell} /><td style={cell} />
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: gap(24), fontSize: `${L.footerSize}px`, breakInside: 'avoid' }}>
              {['DI BUAT OLEH :', 'DI TERIMA OLEH :'].map(s => (
                <div key={s} style={{ width: '34%' }}>
                  <div>{s}</div>
                  <div style={{ height: gap(52), borderBottom: LINE }} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <ZoomButton zoom={zoom} hidden={layoutOpen} />

      <style>{`
        @media print {
          body { margin: 0; background: white; }
          #work-sheet { width: 100% !important; min-height: 0 !important; padding: 0 !important; transform: none !important; }
          .scale-wrap { width: auto !important; height: auto !important; overflow: visible !important; }
          @page { size: A4; margin: 12mm; }
        }
      `}</style>
    </div>
  )
}

// Past this many sizes the row would be too narrow to read: the rest go on
// another row under it.
const SIZES_PER_ROW = 9

/** One item: its photo and name, then how many of each size. */
function WorkItemBlock({ n, item, photo, photoRoom, notes, layout: L }: { n: number; item: WorkItem; photo: string | null; photoRoom: boolean; notes?: string; layout: PrintLayout }) {
  const plain = item.sizes.length === 1 && !item.sizes[0].size
  const rows: WorkItem['sizes'][] = []
  if (!plain) for (let i = 0; i < item.sizes.length; i += SIZES_PER_ROW) rows.push(item.sizes.slice(i, i + SIZES_PER_ROW))
  const box: React.CSSProperties = { border: LINE, padding: '3px 4px', textAlign: 'center', minWidth: '46px' }
  const big: React.CSSProperties = { ...box, fontWeight: 'bold', fontSize: `${Math.round(L.bodySize * 1.25)}px` }
  return (
    <div style={{ display: 'flex', gap: '14px', padding: `${Math.round(10 * L.spacing)}px 0`, borderBottom: LINE, breakInside: 'avoid' }}>
      {photoRoom && (
        <div style={{ width: '92px', flexShrink: 0 }}>
          {photo && <img src={photo} alt="" style={{ display: 'block', width: '92px', height: '92px', objectFit: 'contain', border: '1px solid #999' }} />}
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 'bold', fontSize: `${L.bodySize + 1}px` }}>{n}. {item.name}</div>
        {notes && <div style={{ whiteSpace: 'pre-wrap', marginTop: '1px' }}>{notes}</div>}
        {plain ? <div style={{ marginTop: '6px' }}>JUMLAH : <b style={{ fontSize: big.fontSize }}>{num(item.total)}</b> PCS</div> : rows.map((row, r) => (
          <table key={r} style={{ borderCollapse: 'collapse', marginTop: r ? '-1px' : '6px', fontSize: `${L.bodySize}px` }}>
            <tbody>
              <tr>
                {row.map(s => <td key={s.size} style={box}>{s.size || '—'}</td>)}
                {r === rows.length - 1 && <td style={{ ...box, padding: '3px 10px' }}>JUMLAH</td>}
              </tr>
              <tr>
                {row.map(s => <td key={s.size} style={big}>{num(s.qty)}</td>)}
                {r === rows.length - 1 && <td style={{ ...big, padding: '3px 10px' }}>{num(item.total)}</td>}
              </tr>
            </tbody>
          </table>
        ))}
      </div>
    </div>
  )
}

/** Notes for the workshop, typed on the sheet and saved on leaving the box.
 *  Someone else's change shows here until this person starts typing. */
function WorkNotes({ value, locked, fontSize, onSave }: { value: string; locked: boolean; fontSize: number; onSave: (v: string) => Promise<unknown> }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const text = draft ?? value
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text, fontSize])

  const pending = useRef<{ draft: string | null; value: string; onSave: typeof onSave }>({ draft, value, onSave })
  pending.current = { draft, value, onSave }
  const save = async () => {
    if (draft == null) return
    if (draft.trim() === value.trim()) { setDraft(null); return }
    setState('saving')
    try {
      await onSave(draft.trim())
      setState('saved')
      // Typed on meanwhile: that stays, for the next save.
      setDraft(d => (d === draft ? null : d))
    } catch {
      setState('idle') // told by a toast; the words stay in the box
    }
  }
  // Leaving the page by the browser's Back never blurs the box.
  useEffect(() => () => {
    const { draft: d, value: v, onSave: f } = pending.current
    if (d != null && d.trim() !== v.trim()) void f(d.trim()).catch(() => {})
  }, [])

  const paper: React.CSSProperties = { border: LINE, padding: '7px 9px', minHeight: '76px', width: '100%', lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }
  return (
    <>
      <textarea ref={ref} value={text} readOnly={locked} maxLength={5000} rows={3}
        aria-label={t('spk.notes.label')} placeholder={locked ? '' : t('spk.notes.placeholder')}
        onChange={e => { setDraft(e.target.value); setState('idle') }} onBlur={() => void save()}
        className="block resize-none overflow-hidden bg-white text-black outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-navy-400 print:hidden"
        style={{ ...paper, fontFamily: 'inherit', fontSize: `${fontSize}px` }} />
      {/* What prints: a plain box, so long notes are never cut off. */}
      <div className="hidden print:block" style={paper}>{text}</div>
      <p role="status" className="print:hidden mt-1 h-4 text-xs text-slate-500">{state === 'saving' ? t('common.saving') : state === 'saved' && draft == null ? t('spk.notes.saved') : ''}</p>
    </>
  )
}

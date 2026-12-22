import { invoiceAmount, liveDownPayment, balanceDue } from '@/utils/invoiceAmount'
import { CancelledStamp } from '@/components/print/CancelledStamp'
import { useState, useEffect, useLayoutEffect } from 'react'
import type { CSSProperties } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LoadingState, ErrorState } from '@/components/ui/Page'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { invoicesApi, ordersApi } from '@/api'
import { invoiceHooks } from '@/hooks'
import { useScaleToFit } from '@/hooks/useScaleToFit'
import { usePrintLightBody } from '@/hooks/usePrintLightBody'
import { usePrintLayout } from '@/hooks/usePrintLayout'
import { PrintLayoutPanel, PANEL_ROOM_CLASS } from '@/components/print/PrintLayoutPanel'
import { PrintToolbar, ZoomButton } from '@/components/print/PrintToolbar'
import { usePreviewZoom } from '@/hooks/usePreviewZoom'
import { printFontStacks } from '@/utils/printLayout'
import { useRekening } from '@/utils/RekeningStore'
import { numberToWordsID } from '@/utils/NumberToWordsID'

type PaymentMethod = 'transfer' | 'cheque' | 'bilyet_giro'

// Sizes an inline input to its text's real width (measured on a canvas in the
// input's own font), so long all-caps names aren't clipped.
let measureCanvas: HTMLCanvasElement | null = null
function measureTextWidth(text: string, font: string): number {
  if (!measureCanvas) measureCanvas = document.createElement('canvas')
  const ctx = measureCanvas.getContext('2d')
  if (!ctx) return text.length * 8 // crude fallback if canvas is ever unavailable
  ctx.font = font
  return ctx.measureText(text).width
}

function useAutoWidthInput(text: string, font: string, minWidthPx = 60) {
  const [width, setWidth] = useState(minWidthPx)
  useLayoutEffect(() => {
    // +6px slack so the caret/last character never sits flush against the
    // box edge (and so a freshly-typed character has room before the next
    // measurement pass catches up).
    setWidth(Math.max(minWidthPx, measureTextWidth(text, font) + 6))
  }, [text, font, minWidthPx])
  return width
}

// ── Print-critical layout: the company's paper kwitansi (A4, exact mm) ──
const PAGE_STYLE: CSSProperties = {
  width: '210mm', minHeight: '148mm', padding: '18mm 20mm',
  fontFamily: 'Arial, sans-serif', fontSize: '13px', color: '#000',
}

// One label width for every "label : value" row, so the colons line up; it
// grows with the text size (--kw-label, set from the layout).
const LABEL_COL_W = 'w-[var(--kw-label,150px)]'

// A "Label : value" row on the shared label column.
function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex mb-2.5 last:mb-0">
      <span className={`${LABEL_COL_W} shrink-0`}>{label}</span>
      <span>: {children}</span>
    </div>
  )
}

// One editable line in the bank-details block (BANK / NAMA / NO REK).
// Value + onChange come straight from the shared RekeningStore, so
// whatever's typed here is remembered across kwitansi prints.
function RekeningField({ label, value, onChange }: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="flex mb-1 last:mb-0">
      <span className={`${LABEL_COL_W} shrink-0`}>{label}</span>
      <span>
        {': '}
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          // font: inherit has no Tailwind utility — without it the input
          // falls back to the browser's default form-control font instead
          // of matching the surrounding Arial receipt text.
          style={{ font: 'inherit' }}
          className="border-none bg-transparent w-[260px] p-0"
        />
      </span>
    </div>
  )
}

// One Transfer/Cheque/Giro option — an "✕" appears in the box when
// selected, matching the paper template's checkbox.
function PaymentMethodOption({ label, active, onClick }: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ font: 'inherit' }}
      className="flex items-center gap-2 bg-transparent border-none p-0 cursor-pointer"
    >
      <span className="w-[18px] h-[18px] border-2 border-black flex items-center justify-center font-bold">
        {active ? '✕' : ''}
      </span>
      {label}
    </button>
  )
}

// "Label : value" for the short header fields (No / INV / TGL).
function HeaderField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex font-bold">
      <span className="w-[2.6em] shrink-0">{label}</span>
      <span>: {children}</span>
    </div>
  )
}

// An editable header field, for the receipt book's own number, which isn't
// stored anywhere.
function EditableHeaderField({ label, value, onChange, placeholder, font }: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  /** The row's own font (bold, at the layout's size), for measuring. */
  font: string
}) {
  // This row is font-bold, so the width has to be measured in a bold font
  // too — a regular-weight measurement would under-size a bold-rendered
  // string and clip it the same way the old `size` attribute did.
  const width = useAutoWidthInput(value || placeholder || '', font)
  return (
    <div className="flex font-bold">
      <span className="w-[2.6em] shrink-0">{label}</span>
      <span>
        {': '}
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          style={{ font: 'inherit', width }}
          className="border-none bg-transparent p-0 placeholder:font-normal placeholder:text-slate-300"
        />
      </span>
    </div>
  )
}

// The receipt for an invoice, made from the invoice and order; only printed.
export function KwitansiPrintPage() {
  usePrintLightBody()
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const invoiceId = decodeURIComponent(id ?? '')
  const { rekening, setRekening } = useRekening()
  const [method, setMethod] = useState<PaymentMethod>('transfer')

  // Shrinks the preview to fit the screen; printing is unaffected.
  // Phones: fit the screen, or the real size (ZoomButton).
  const zoom = usePreviewZoom()
  const { containerRef: scaleContainerRef, docRef: scaleDocRef, scale, scaledWidth, scaledHeight } = useScaleToFit(zoom.fit)

  // Font, logo, sizes and spacing from the kwitansi's layout (Layout panel).
  const printLayout = usePrintLayout('kwitansi')
  const L = printLayout.layout
  const fonts = printFontStacks(L)
  const [layoutOpen, setLayoutOpen] = useState(false)
  const fontAt = (weight: string, px: number) => `${weight} ${px}px ${fonts.main}`
  const gap = (px: number) => Math.round(px * L.spacing)

  const { data: invoice, isLoading, isError, error: invoiceFetchError, refetch } = useQuery({
    queryKey: ['invoice', invoiceId],
    queryFn: () => invoicesApi.get(invoiceId),
    enabled: !!invoiceId,
  })

  const { data: order, isError: isOrderError, refetch: refetchOrder } = useQuery({
    queryKey: ['order', invoice?.order_id],
    queryFn: () => ordersApi.get(invoice!.order_id),
    enabled: !!invoice?.order_id,
  })

  // All invoices, to find this order's other half (DP or Pelunasan) by order_id.
  const { data: allInvoices = [], isError: isAllInvoicesError, refetch: refetchAllInvoices } = invoiceHooks.useList()
  const dpInvoice = invoice?.type === 'dp'
    ? invoice
    : allInvoices.find(i => i.order_id === invoice?.order_id && i.type === 'dp')
  const pelunasanInvoice = invoice?.type === 'pelunasan'
    ? invoice
    : allInvoices.find(i => i.order_id === invoice?.order_id && i.type === 'pelunasan')

  // ── Typed by hand for each print: receipt number, purpose and signer ──
  const [kwitansiNo, setKwitansiNo] = useState('')
  const [signerName, setSignerName] = useState('')
  // font-semibold ≈ weight 600 — measuring at the same weight the field
  // actually renders in, same reasoning as EditableHeaderField's bold
  // measurement above.
  const signerWidth = useAutoWidthInput(signerName || 'NAMA PENERIMA', fontAt('600', L.footerSize))
  // The signer's job title, under their name — same idea as the invoice
  // print's signatoryTitle, missing here until now.
  const [signerTitle, setSignerTitle] = useState('')
  const signerTitleWidth = useAutoWidthInput(signerTitle || 'JABATAN', fontAt('400', L.footerSize))
  const [purposeText, setPurposeText] = useState('')
  const [purposeTouched, setPurposeTouched] = useState(false)
  useEffect(() => {
    if (!purposeTouched && order && invoice) {
      setPurposeText(`PEMESANAN ${(order.company ?? invoice.kepada_yth).toUpperCase()}`)
    }
  }, [order, invoice, purposeTouched])
  const purposeWidth = useAutoWidthInput(purposeText || 'PEMESANAN SERAGAM …', fontAt('400', L.bodySize))

  // "Sudah terima dari" defaults to the invoice's client, editable for this
  // printed copy only — e.g. when the actual payer named on the receipt
  // differs slightly from the invoice's own client name.
  const [receivedFrom, setReceivedFrom] = useState('')
  const [receivedFromTouched, setReceivedFromTouched] = useState(false)
  useEffect(() => {
    if (!receivedFromTouched && invoice) setReceivedFrom(invoice.kepada_yth)
  }, [invoice, receivedFromTouched])
  const receivedFromWidth = useAutoWidthInput(receivedFrom, fontAt('400', L.detailsSize), 120)

  // The auto-generated terbilang (amount in words) is editable too, for the
  // rare case it needs a human correction — same "trust it until touched"
  // pattern as the fields above.
  const [amountWords, setAmountWords] = useState('')
  const [amountWordsTouched, setAmountWordsTouched] = useState(false)
  useEffect(() => {
    if (amountWordsTouched || !invoice) return
    const amt = invoice.total || invoiceAmount(invoice, allInvoices)
    setAmountWords(numberToWordsID(amt).toUpperCase())
  }, [invoice, allInvoices, amountWordsTouched])
  // A plain CSS width:100% doesn't resolve sensibly on a child of the
  // InfoRow's inline <span> (no block-level containing block to measure
  // against), so — same as every other field on this page — this is sized
  // by measuring the actual text instead.
  const amountWordsWidth = useAutoWidthInput(amountWords, fontAt('400', L.detailsSize), 300)

  // Extra TERLAMPIR (attachment) lines, on top of the fixed ones below —
  // for anything attached to this particular receipt that isn't already
  // covered (e.g. a packing list, a signed PO copy). Print-only for this
  // copy, nothing saved.
  const [extraTerlampir, setExtraTerlampir] = useState<string[]>([])
  const updateTerlampir = (idx: number, value: string) => {
    setExtraTerlampir(prev => prev.map((t, i) => (i === idx ? value : t)))
  }
  const removeTerlampir = (idx: number) => {
    setExtraTerlampir(prev => prev.filter((_, i) => i !== idx))
  }
  const addTerlampir = () => setExtraTerlampir(prev => [...prev, ''])

  if (isLoading) return <div className="print-shell p-8"><LoadingState /></div>
  // A failed fetch shows Retry rather than "not found" or a wrong payment status.
  if (isError || isOrderError || isAllInvoicesError) {
    return (
      <div className="print-shell p-8">
        <ErrorState what={t('printSheet.thisInvoice')} onRetry={() => { refetch(); refetchOrder(); refetchAllInvoices() }} error={invoiceFetchError} back={{ to: '/invoice' }} />
      </div>
    )
  }
  if (!invoice) return <div className="print-shell p-8"><ErrorState what={t('printSheet.thisInvoice')} notFound back={{ to: '/invoice' }} /></div>

  // What this receipt is for (see invoiceAmount: a 0% DP is a full payment).
  const isFullInvoice = invoice.type === 'dp' && (invoice.down_payment ?? 0) === 0
  const amount = invoiceAmount(invoice, allInvoices)
  const purposeLabel = invoice.type === 'dp' && !isFullInvoice ? 'DOWN PAYMENT (D/P)' : 'PELUNASAN'

  // The big figure is the order's full total, with the DP/Pelunasan split below.
  const printAmount = invoice.total || amount

  // ── D/P line — live, not dpInvoice's own field read directly, so this
  //    still works out even if dpInvoice itself couldn't be resolved above. ──
  const dpAmount = liveDownPayment(invoice, allInvoices)
  const dpPercent = dpInvoice?.total ? Math.round((dpAmount / dpInvoice.total) * 100) : null
  const dpPaidLabel = !dpInvoice
    ? null
    : dpInvoice.status === 'paid' && dpInvoice.paid_date
      ? `LUNAS - ${format(new Date(dpInvoice.paid_date), 'd MMMM yyyy').toUpperCase()}`
      : 'BELUM LUNAS'

  // ── Sisa: the Pelunasan invoice's balance, or total minus DP before one
  //    exists. balanceDue recomputes it live from dpAmount above rather than
  //    trusting the Pelunasan's own stored remaining/ar_receivable — that's a
  //    snapshot from when it was created (or last saved), which goes stale if
  //    the DP invoice is corrected afterwards. ──
  const sisaAmount = pelunasanInvoice
    ? balanceDue(pelunasanInvoice, allInvoices)
    : (invoice.total ?? 0) - dpAmount
  // A full invoice's own status and dates, there being no Pelunasan.
  const sisaDueLabel = isFullInvoice
    ? (invoice.status === 'paid' && invoice.paid_date
        ? `LUNAS - ${format(new Date(invoice.paid_date), 'd MMMM yyyy').toUpperCase()}`
        : invoice.due_date
          ? `J/T - ${format(new Date(invoice.due_date), 'd MMMM yyyy').toUpperCase()}`
          : null)
    : pelunasanInvoice?.due_date
      ? `J/T - ${format(new Date(pelunasanInvoice.due_date), 'd MMMM yyyy').toUpperCase()}`
      : pelunasanInvoice
        ? null
        : 'PELUNASAN BELUM DITERBITKAN'

  return (
    <div className="print-shell">
      {/* Toolbar — hidden when printing */}
      <PrintToolbar
        title={`Kwitansi — ${invoice.id}`}
        onBack={() => navigate(-1)}
        onPrint={() => window.print()}
        layout={{ state: printLayout, open: layoutOpen, onToggle: () => setLayoutOpen(o => !o) }}
      />
      <PrintLayoutPanel docType="kwitansi" state={printLayout} open={layoutOpen} onClose={() => setLayoutOpen(false)} />

      {/* The page is a fixed physical width: it scrolls (and is scaled to fit) here
         so it doesn't widen the toolbar. Printing uses the real size. */}
      <div className={`p-3 dock:p-8 print:p-0 overflow-x-auto print:overflow-visible ${layoutOpen ? `${PANEL_ROOM_CLASS} pb-[57vh] lg:pb-8` : ''}`} ref={scaleContainerRef}>
        <div
          className="scale-wrap mx-auto"
          style={{ width: scaledWidth || undefined, height: scaledHeight || undefined, overflow: 'hidden' }}
        >
        <div
          id="kwitansi"
          ref={scaleDocRef}
          className="bg-white mx-auto shadow-lg print:shadow-none relative"
          style={{ ...PAGE_STYLE, fontFamily: fonts.main, fontSize: `${L.bodySize}px`, ['--kw-label' as string]: `${Math.round(150 * L.bodySize / 13)}px`, transform: `scale(${scale})`, transformOrigin: 'top left' }}
        >
          <CancelledStamp show={invoice.status === 'cancelled'} />
          {/* Header: the logo over the company name, KWITANSI, and the receipt's
              number, invoice and date. The layout puts the logo block left,
              right, centred above the title, or leaves the logo out (the
              name stays). */}
          {(() => {
            const logoBlock = (
              // Shrinks (the name wraps) rather than pushing the header off the
              // page when large sizes don't fit beside KWITANSI and the fields.
              <div className="flex flex-col items-center min-w-0">
                {L.logoPosition !== 'none' && (
                  <img src="/Logo.png" alt="KMA Logo" style={{ width: `${L.logoSize}px`, height: 'auto', display: 'block', marginBottom: '4px' }} />
                )}
                <div style={{ fontWeight: 'bold', fontSize: `${L.companySize}px`, letterSpacing: '2px', textAlign: 'center' }}>KREASI MAKMUR ABADI</div>
              </div>
            )
            const title = (
              <div style={{ fontWeight: 'bold', fontSize: `${L.titleSize}px`, letterSpacing: '4px', textDecoration: 'underline', textUnderlineOffset: '4px', textAlign: 'center' }}>
                KWITANSI
              </div>
            )
            const fields = (
              <div className="min-w-[200px] space-y-1" style={{ fontSize: `${L.detailsSize}px` }}>
                <EditableHeaderField label="No" value={kwitansiNo} onChange={setKwitansiNo} placeholder="052/KMA/08/26" font={fontAt('bold', L.detailsSize)} />
                <HeaderField label="INV">{invoice.id}</HeaderField>
                <HeaderField label="TGL">{format(new Date(invoice.tanggal), 'd MMM yyyy').toUpperCase()}</HeaderField>
              </div>
            )
            if (L.logoPosition === 'center') {
              return (
                <div style={{ marginBottom: `${gap(28)}px` }}>
                  <div className="flex justify-center" style={{ marginBottom: `${gap(10)}px` }}>{logoBlock}</div>
                  <div className="grid items-start" style={{ gridTemplateColumns: '1fr auto 1fr' }}>
                    <span />
                    {title}
                    <div className="justify-self-end">{fields}</div>
                  </div>
                </div>
              )
            }
            const right = L.logoPosition === 'right'
            return (
              <div className="flex items-start justify-between" style={{ marginBottom: `${gap(28)}px` }}>
                {right ? fields : logoBlock}
                <div className="flex-1">{title}</div>
                {right ? logoBlock : fields}
              </div>
            )
          })()}

          {/* Bordered body */}
          <div className="border-2 border-black">
            <div className="px-4 border-b border-black" style={{ paddingTop: `${gap(14)}px`, paddingBottom: `${gap(14)}px`, fontSize: `${L.detailsSize}px`, ['--kw-label' as string]: `${Math.round(150 * L.detailsSize / 13)}px` }}>
              <InfoRow label="Sudah terima dari">
                <input
                  value={receivedFrom}
                  onChange={e => { setReceivedFromTouched(true); setReceivedFrom(e.target.value.toUpperCase()) }}
                  style={{ font: 'inherit', width: receivedFromWidth }}
                  className="border-none bg-transparent p-0"
                />
              </InfoRow>
              <InfoRow label="Banyaknya Uang">
                <input
                  value={amountWords}
                  onChange={e => { setAmountWordsTouched(true); setAmountWords(e.target.value.toUpperCase()) }}
                  style={{ font: 'inherit', width: amountWordsWidth }}
                  className="border-none bg-transparent p-0"
                />
              </InfoRow>
            </div>

            <div className="px-4 border-b border-black min-h-[70px]" style={{ paddingTop: `${gap(14)}px`, paddingBottom: `${gap(14)}px` }}>
              <div className="mb-1.5">
                {purposeLabel} UNTUK{' '}
                <input
                  value={purposeText}
                  onChange={e => { setPurposeTouched(true); setPurposeText(e.target.value.toUpperCase()) }}
                  placeholder="PEMESANAN SERAGAM …"
                  style={{ font: 'inherit', width: purposeWidth }}
                  className="border-none bg-transparent p-0 placeholder:font-normal placeholder:text-slate-300"
                />
                , TERLAMPIR:
              </div>
              <ul className="list-disc m-0 pl-5 space-y-0.5">
                <li>ASLI SURAT JALAN</li>
                {isFullInvoice ? (
                  <li>ASLI INVOICE NO {invoice.id}</li>
                ) : (
                  <li>
                    ASLI INVOICE NO {dpInvoice?.id ?? '—'} (D/P) & {pelunasanInvoice?.id ?? '—'} (PELUNASAN)
                  </li>
                )}
                {/* No D/P line for a 0% DP; the Sisa line is always shown. */}
                {!isFullInvoice && (
                  <li className="font-bold">
                    D/P{dpPercent != null ? ` ${dpPercent}%` : ''} : Rp {Math.round(dpAmount).toLocaleString('id-ID')}
                    {dpPaidLabel ? ` (${dpPaidLabel})` : ''}
                  </li>
                )}
                <li className="font-bold">
                  SISA YANG HARUS DI LUNASI : Rp {Math.round(sisaAmount).toLocaleString('id-ID')}
                  {sisaDueLabel ? ` (${sisaDueLabel})` : ''}
                </li>
                {extraTerlampir.map((line, idx) => (
                  // Empty stays editable on screen but doesn't print as a bare bullet.
                  <li key={idx} className={`flex items-center gap-1.5 ${line.trim() === '' ? 'print:hidden' : ''}`}>
                    <input
                      value={line}
                      onChange={e => updateTerlampir(idx, e.target.value.toUpperCase())}
                      placeholder={t('printSheet.attachmentPlaceholder')}
                      style={{ border: 'none', background: 'transparent', font: 'inherit', width: '100%', padding: 0 }}
                      className="placeholder:font-normal placeholder:text-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() => removeTerlampir(idx)}
                      className="print:hidden"
                      title={t('printSheet.removeLine')}
                      aria-label={t('printSheet.removeLine')}
                      style={{ flexShrink: 0, width: '16px', height: '16px', lineHeight: '16px', textAlign: 'center', borderRadius: '999px', border: 'none', background: '#e2e8f0', color: '#64748b', fontSize: '11px', cursor: 'pointer' }}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={addTerlampir}
                className="print:hidden sheet-btn flex items-center gap-1.5"
                style={{ marginTop: '6px', fontSize: '11px', padding: '3px 8px' }}
              >
                {t('printSheet.addAttachment')}
              </button>
            </div>

            <div className="px-4" style={{ paddingTop: `${gap(16)}px`, paddingBottom: `${gap(16)}px` }}>
              {/* The amount follows the title's size. */}
              <div className="font-bold" style={{ fontSize: `${L.titleSize}px`, marginBottom: `${gap(14)}px` }}>
                RP. {Math.round(printAmount).toLocaleString('id-ID')},-
              </div>

              <div className="flex gap-7 items-center mb-3">
                <PaymentMethodOption label="TRANSFER" active={method === 'transfer'} onClick={() => setMethod('transfer')} />
                <PaymentMethodOption label="CHEQUE" active={method === 'cheque'} onClick={() => setMethod('cheque')} />
                <PaymentMethodOption label="BILYET GIRO" active={method === 'bilyet_giro'} onClick={() => setMethod('bilyet_giro')} />
              </div>

              <div>
                <RekeningField label="BANK" value={rekening.bankBranch} onChange={v => setRekening({ bankBranch: v })} />
                <RekeningField label="NAMA" value={rekening.accountName} onChange={v => setRekening({ accountName: v })} />
                <RekeningField label="NO REK" value={rekening.accountNumber} onChange={v => setRekening({ accountNumber: v })} />
              </div>

              {/* The signer's name and title, right-aligned below the bank block with room to sign. */}
              <div className="flex flex-col items-end" style={{ marginTop: `${gap(32)}px`, fontSize: `${L.footerSize}px` }}>
                <input
                  value={signerName}
                  onChange={e => setSignerName(e.target.value.toUpperCase())}
                  placeholder="NAMA PENERIMA"
                  style={{ font: 'inherit', width: signerWidth }}
                  className="border-none bg-transparent p-0 text-center font-semibold placeholder:font-normal placeholder:text-slate-300"
                />
                <input
                  value={signerTitle}
                  onChange={e => setSignerTitle(e.target.value.toUpperCase())}
                  placeholder="JABATAN"
                  style={{ font: 'inherit', width: signerTitleWidth }}
                  className="border-none bg-transparent p-0 text-center text-slate-500 mt-0.5 placeholder:text-slate-300"
                />
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>

      <ZoomButton zoom={zoom} hidden={layoutOpen} />

      {/* Print styles */}
      <style>{`
        @media print {
          body { margin: 0; background: white; }
          .print\\:hidden { display: none !important; }
          .print\\:shadow-none { box-shadow: none !important; }
          .print\\:p-0 { padding: 0 !important; }
          #kwitansi { width: 100% !important; margin: 0 !important; transform: none !important; }
          /* Undo the on-screen scaling when printing. */
          .scale-wrap { width: auto !important; height: auto !important; overflow: visible !important; }
          @page { size: A4; margin: 0; }
          aside { display: none !important; }
          header { display: none !important; }
          .ml-\\[240px\\] { margin-left: 0 !important; }
          nav { display: none !important; }
        }
      `}</style>
    </div>
  )
}
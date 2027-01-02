import { invoiceAmount, liveDownPayment, balanceDue } from '@/utils/invoiceAmount'
import { CancelledStamp } from '@/components/print/CancelledStamp'
import { MovableBullets, type BulletLine } from '@/components/print/MovableBullets'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { useParams } from 'react-router-dom'
import { useBack } from '@/hooks/useBack'
import { useTranslation } from 'react-i18next'
import { LoadingState, ErrorState } from '@/components/ui/Page'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { invoicesApi, ordersApi } from '@/api'
import { invoiceHooks, buktiKasHooks } from '@/hooks'
import { formatRp } from '@/utils/money'
import { formatDateShort } from '@/utils/MonthUtils'
import { useScaleToFit } from '@/hooks/useScaleToFit'
import { usePrintLightBody } from '@/hooks/usePrintLightBody'
import { useLineOrder } from '@/hooks/useLineOrder'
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

// The purpose line's room: the page's 170mm between its margins, less the
// box's own 16px padding each side.
const PURPOSE_LINE_PX = (170 * 96) / 25.4 - 32

// ── Print-critical layout: the company's paper kwitansi (A4, exact mm) ──
const PAGE_STYLE: CSSProperties = {
  width: '210mm', minHeight: '148mm', padding: '18mm 20mm',
  fontFamily: 'Arial, sans-serif', fontSize: '13px', color: '#000',
}

// The receipt's own TERLAMPIR lines, in their usual order.
const OWN_LINES = ['sj', 'invoice', 'dp', 'sisa'] as const

const headerDate = (d: string) => format(new Date(d), 'd MMM yyyy').toUpperCase()

// One label width for every "label : value" row, so the colons line up; it
// grows with the text size (--kw-label, set from the layout).
const LABEL_COL_W = 'w-[var(--kw-label,150px)]'

// A "Label : value" row on the shared label column.
function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex mb-2.5 last:mb-0">
      <span className={`${LABEL_COL_W} shrink-0`}>{label}</span>
      <span className="shrink-0 whitespace-pre">: </span>
      <span className="flex-1 min-w-0">{children}</span>
    </div>
  )
}

/** A one-line field that wraps onto more lines instead of running past the
 *  box (a long client name, the amount in words), on screen and on paper. */
function WrapField({ label, value, onChange, caret }: {
  label: string; value: string; onChange: (v: string) => void
  /** Where the caret is while typing here (null when elsewhere); given a
   *  place on mount, typing carries on there (this took the place of a
   *  one-line field mid-word). */
  caret?: React.MutableRefObject<number | null>
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const at = caret?.current
    if (el && at != null) { el.focus(); el.setSelectionRange(at, at); if (caret) caret.current = at }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const track = caret && ((e: React.SyntheticEvent<HTMLTextAreaElement>) => { caret.current = e.currentTarget.selectionStart })
  // Every render: the text, the font size or the width may have changed.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  })
  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={label}
      value={value}
      onChange={e => { track?.(e); onChange(e.target.value.replace(/\s*\n\s*/g, ' ')) }}
      onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}
      onFocus={track} onSelect={track}
      onBlur={caret && (() => { caret.current = null })}
      style={{ font: 'inherit' }}
      className="block w-full resize-none overflow-hidden border-none bg-transparent p-0"
    />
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
          aria-label={label}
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
          aria-label={label}
          style={{ font: 'inherit', width }}
          className="border-none bg-transparent p-0 placeholder:font-normal placeholder:text-slate-300"
        />
      </span>
    </div>
  )
}

// "RP. 4.000.000,-": the figure can be typed over for this copy.
function AmountField({ value, onChange, font, label }: { value: string; onChange: (digits: string) => void; font: string; label: string }) {
  const text = value ? Number(value).toLocaleString('id-ID') : ''
  // The field's own slack is taken back after it, so ",-" stays against the figure.
  const width = useAutoWidthInput(text || '0', font, 20)
  return (
    <>
      RP.{' '}
      <input
        value={text}
        onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, 12))}
        inputMode="numeric"
        aria-label={label}
        style={{ font: 'inherit', letterSpacing: 'inherit', width, marginRight: '-6px' }}
        className="border-none bg-transparent p-0"
      />
      <span className="relative">,-</span>
    </>
  )
}

// The receipt for an invoice, made from the invoice and order; only printed.
export function KwitansiPrintPage() {
  usePrintLightBody()
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const back = useBack(`/invoice/${encodeURIComponent(id ?? '')}`)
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

  // ── What was paid, and when ──
  // The receipt is for the money: a paid invoice's amount on the day it was
  // paid; one being paid in instalments (Bukti Kas lines), what has come in
  // so far, or any one of them. Not paid yet, what it asks for, dated as the
  // invoice (the kwitansi often goes along with it). It used to be the
  // order's full total with the invoice's date, whatever was paid.
  const { data: receivedLines = [], isLoading: receivedLoading, isError: isReceivedError, refetch: refetchReceived } = buktiKasHooks.useList()
  const payments = receivedLines.filter(l => l.invoice_id === invoiceId).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  const [paymentId, setPaymentId] = useState<number | null>(null)
  const onePayment = payments.find(p => p.id === paymentId)
  const soFar = payments.reduce((n, p) => n + p.price, 0)
  const partPaid = !!invoice && invoice.status !== 'paid' && soFar > 0
  const asked = invoice ? invoiceAmount(invoice, allInvoices) : 0
  const received = onePayment ? onePayment.price : partPaid ? soFar : asked
  const receivedOn = onePayment?.date ?? (partPaid ? payments[payments.length - 1].date : (invoice?.status === 'paid' && invoice.paid_date) || invoice?.tanggal)
  // Typed over for this copy; null follows the above.
  const [typedAmount, setTypedAmount] = useState<string | null>(null)
  const [typedDate, setTypedDate] = useState<string | null>(null)
  const amount = typedAmount === null ? received : Number(typedAmount)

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
  // Where the purpose is being typed (null when it isn't): it moves between
  // a one-line field and a wrapping one as it grows past the line, and the
  // typing carries on at the same place.
  const purposeCaret = useRef<number | null>(null)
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

  // The auto-generated terbilang (amount in words) is editable too, for the
  // rare case it needs a human correction; a new amount has its own words.
  const [typedWords, setTypedWords] = useState<string | null>(null)
  const amountWords = typedWords ?? numberToWordsID(Math.round(amount)).toUpperCase()
  const pickPayment = (id: number | null) => { setPaymentId(id); setTypedAmount(null); setTypedDate(null); setTypedWords(null) }

  // Extra TERLAMPIR (attachment) lines, besides the receipt's own — for
  // anything attached to this particular receipt that isn't already covered
  // (e.g. a packing list, a signed PO copy). Print-only for this copy,
  // nothing saved. All of them can be moved (see `terlampir` below).
  const lineOrder = useLineOrder('kma-kwitansi-terlampir', OWN_LINES)
  const [extraTerlampir, setExtraTerlampir] = useState<Record<string, string>>({})
  const added = useRef(0)
  const addTerlampir = () => {
    const key = `x${added.current++}`
    setExtraTerlampir(prev => ({ ...prev, [key]: '' }))
    lineOrder.add(key)
  }

  if (isLoading || receivedLoading) return <div role="main" className="print-shell p-8"><LoadingState /></div>
  // A failed fetch shows Retry rather than "not found" or a wrong payment status.
  if (isError || isOrderError || isAllInvoicesError || isReceivedError) {
    return (
      <div role="main" className="print-shell p-8">
        <ErrorState what={t('printSheet.thisInvoice')} onRetry={() => { refetch(); refetchOrder(); refetchAllInvoices(); refetchReceived() }} error={invoiceFetchError} back={{ to: '/invoice' }} />
      </div>
    )
  }
  if (!invoice) return <div role="main" className="print-shell p-8"><ErrorState what={t('printSheet.thisInvoice')} notFound back={{ to: '/invoice' }} /></div>

  // What this receipt is for (see invoiceAmount: a 0% DP is a full payment).
  const isFullInvoice = invoice.type === 'dp' && (invoice.down_payment ?? 0) === 0
  const purposeLabel = `${received < asked ? 'ANGSURAN ' : ''}${invoice.type === 'dp' && !isFullInvoice ? 'DOWN PAYMENT (D/P)' : 'PELUNASAN'}`

  // ── D/P line — live, not dpInvoice's own field read directly, so this
  //    still works out even if dpInvoice itself couldn't be resolved above. ──
  const dpAmount = liveDownPayment(invoice, allInvoices)
  const dpPercent = dpInvoice?.total ? Math.round((dpAmount / dpInvoice.total) * 100) : null
  // "LUNAS - 5 FEBRUARY 2026", or plain "LUNAS" when no paid date was kept
  // (a paid invoice never reads BELUM LUNAS or shows a due date).
  const paidLabel = (paidDate?: string | null) =>
    paidDate ? `LUNAS - ${format(new Date(paidDate), 'd MMMM yyyy').toUpperCase()}` : 'LUNAS'
  const dpPaidLabel = !dpInvoice
    ? null
    : dpInvoice.status === 'paid' ? paidLabel(dpInvoice.paid_date) : 'BELUM LUNAS'

  // ── Sisa: the Pelunasan invoice's balance, or total minus DP before one
  //    exists. balanceDue recomputes it live from dpAmount above rather than
  //    trusting the Pelunasan's own stored remaining/ar_receivable — that's a
  //    snapshot from when it was created (or last saved), which goes stale if
  //    the DP invoice is corrected afterwards. ──
  // A full invoice is its own balance, discount and all. On the receipt of
  // an instalment, what's left after it (and those before it).
  const paidUpTo = invoice.type === 'dp' && !isFullInvoice ? 0
    : onePayment ? payments.slice(0, payments.indexOf(onePayment) + 1).reduce((n, p) => n + p.price, 0)
    : partPaid ? soFar : 0
  const sisaAmount = Math.max(0, (pelunasanInvoice
    ? balanceDue(pelunasanInvoice, allInvoices)
    : isFullInvoice ? balanceDue(invoice, allInvoices) : (invoice.total ?? 0) - dpAmount) - paidUpTo)
  // A full invoice's own status and dates, there being no Pelunasan. A paid
  // Pelunasan reads LUNAS like the D/P line, not its due date as if still owed.
  const sisaDueLabel = isFullInvoice
    ? (invoice.status === 'paid'
        ? paidLabel(invoice.paid_date)
        : invoice.due_date
          ? `J/T - ${format(new Date(invoice.due_date), 'd MMMM yyyy').toUpperCase()}`
          : null)
    : pelunasanInvoice?.status === 'paid'
      ? paidLabel(pelunasanInvoice.paid_date)
      : pelunasanInvoice?.due_date
        ? `J/T - ${format(new Date(pelunasanInvoice.due_date), 'd MMMM yyyy').toUpperCase()}`
        : pelunasanInvoice
          ? null
          : 'PELUNASAN BELUM DITERBITKAN'

  // ── The TERLAMPIR points, in the order they were put in ──
  const ownLine: Record<string, string | null> = {
    sj: 'ASLI SURAT JALAN',
    invoice: isFullInvoice
      ? `ASLI INVOICE NO ${invoice.id}`
      : `ASLI INVOICE NO ${dpInvoice?.id ?? '—'} (D/P) & ${pelunasanInvoice?.id ?? '—'} (PELUNASAN)`,
    // No D/P line for a 0% DP; the Sisa line is always shown.
    dp: isFullInvoice ? null
      : `D/P${dpPercent != null ? ` ${dpPercent}%` : ''} : Rp ${Math.round(dpAmount).toLocaleString('id-ID')}${dpPaidLabel ? ` (${dpPaidLabel})` : ''}`,
    sisa: `SISA YANG HARUS DI LUNASI : Rp ${Math.round(sisaAmount).toLocaleString('id-ID')}${sisaDueLabel ? ` (${sisaDueLabel})` : ''}`,
  }
  const terlampir = lineOrder.order.flatMap((key): BulletLine[] => {
    const text = ownLine[key]
    if (text === null) return []
    if (text !== undefined) return [{ key, name: text, content: text, className: key === 'dp' || key === 'sisa' ? 'font-bold' : '' }]
    const line = extraTerlampir[key] ?? ''
    return [{
      key, name: line || t('printSheet.attachmentPlaceholder'),
      // Empty stays editable on screen but doesn't print as a bare bullet.
      className: line.trim() === '' ? 'print:hidden' : '',
      content: (
        <span className="flex items-center gap-1.5">
          <input
            value={line}
            onChange={e => { const text = e.target.value.toUpperCase(); setExtraTerlampir(prev => ({ ...prev, [key]: text })) }}
            placeholder={t('printSheet.attachmentPlaceholder')}
            aria-label={t('printSheet.attachmentPlaceholder')}
            style={{ border: 'none', background: 'transparent', font: 'inherit', width: '100%', padding: 0 }}
            className="placeholder:font-normal placeholder:text-slate-300"
          />
          <button
            type="button"
            onClick={() => lineOrder.remove(key)}
            className="print:hidden"
            title={t('printSheet.removeLine')}
            aria-label={t('printSheet.removeLine')}
            style={{ flexShrink: 0, width: '16px', height: '16px', lineHeight: '16px', textAlign: 'center', borderRadius: '999px', border: 'none', background: '#e2e8f0', color: '#64748b', fontSize: '11px', cursor: 'pointer' }}
          >
            ×
          </button>
        </span>
      ),
    }]
  })

  return (
    <div role="main" className="print-shell">
      {/* Toolbar — hidden when printing */}
      <PrintToolbar
        title={`Kwitansi — ${invoice.id}`}
        onBack={back}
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
          className="paper bg-white mx-auto shadow-lg print:shadow-none relative"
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
                <EditableHeaderField label="TGL" value={typedDate ?? headerDate(receivedOn ?? invoice.tanggal)} onChange={v => setTypedDate(v.toUpperCase())} font={fontAt('bold', L.detailsSize)} />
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
                <WrapField label="Sudah terima dari" value={receivedFrom} onChange={v => { setReceivedFromTouched(true); setReceivedFrom(v.toUpperCase()) }} />
              </InfoRow>
              <InfoRow label="Banyaknya Uang">
                <WrapField label="Banyaknya Uang" value={amountWords} onChange={v => setTypedWords(v.toUpperCase())} />
              </InfoRow>
            </div>

            <div className="px-4 border-b border-black min-h-[70px]" style={{ paddingTop: `${gap(14)}px`, paddingBottom: `${gap(14)}px` }}>
              {/* A name too long for the line wraps inside the box (on one
                  line it ran past the border, and a longer one was cut off
                  on paper). */}
              {measureTextWidth(`${purposeLabel} UNTUK ${purposeText}, TERLAMPIR:`, fontAt('400', L.bodySize)) > PURPOSE_LINE_PX ? (
                <div className="mb-1.5">
                  {purposeLabel} UNTUK
                  <WrapField label={`${purposeLabel} UNTUK`} value={purposeText} onChange={v => { setPurposeTouched(true); setPurposeText(v.toUpperCase()) }} caret={purposeCaret} />
                  TERLAMPIR:
                </div>
              ) : (
              <div className="mb-1.5">
                {purposeLabel} UNTUK{' '}
                <input
                  value={purposeText}
                  // Read before focusing: focus's own handler moves it to the end.
                  ref={el => { const at = purposeCaret.current; if (el && at != null && document.activeElement !== el) { el.focus(); el.setSelectionRange(at, at); purposeCaret.current = at } }}
                  onChange={e => { purposeCaret.current = e.target.selectionStart; setPurposeTouched(true); setPurposeText(e.target.value.toUpperCase()) }}
                  onFocus={e => { purposeCaret.current = e.target.selectionStart }}
                  onSelect={e => { purposeCaret.current = e.currentTarget.selectionStart }}
                  onBlur={() => { purposeCaret.current = null }}
                  placeholder="PEMESANAN SERAGAM …"
                  // The field's own slack is taken back, so the comma stays against the name.
                  style={{ font: 'inherit', width: purposeWidth, marginRight: '-6px' }}
                  className="border-none bg-transparent p-0 placeholder:font-normal placeholder:text-slate-300"
                />
                <span className="relative">, TERLAMPIR:</span>
              </div>
              )}
              <MovableBullets lines={terlampir} onMove={(key, to) => lineOrder.move(key, to, terlampir.map(l => l.key))} />
              <div className="print:hidden mt-1.5 flex gap-1.5">
                <button type="button" onClick={addTerlampir} className="sheet-btn" style={{ fontSize: '11px', padding: '3px 8px' }}>
                  {t('printSheet.addAttachment')}
                </button>
                {lineOrder.moved && (
                  <button type="button" onClick={lineOrder.reset} className="sheet-btn" style={{ fontSize: '11px', padding: '3px 8px' }}>
                    {t('printSheet.resetOrder')}
                  </button>
                )}
              </div>
            </div>

            <div className="px-4" style={{ paddingTop: `${gap(16)}px`, paddingBottom: `${gap(16)}px` }}>
              {/* On screen only: which payment it's for, or that there's none yet. */}
              {payments.length > 1 && (
                <div role="group" aria-label={t('printSheet.whichPayment')} className="print:hidden mb-2 flex flex-wrap gap-1.5">
                  {[null, ...payments].map(p => (
                    <button key={p?.id ?? 'all'} type="button" aria-pressed={paymentId === (p?.id ?? null)} onClick={() => pickPayment(p?.id ?? null)}
                      className="sheet-btn aria-pressed:!bg-navy-900 aria-pressed:!text-white" style={{ fontSize: '11px', padding: '3px 8px' }}>
                      {p ? `${formatDateShort(p.date)} · ${formatRp(p.price)}` : t('printSheet.allPayments', { amount: formatRp(invoice.status === 'paid' ? asked : soFar) })}
                    </button>
                  ))}
                </div>
              )}
              {invoice.status === 'unpaid' && !payments.length && (
                <p className="print:hidden mb-2 text-xs text-amber-700">{t('printSheet.notPaidYet')}</p>
              )}
              {/* The amount follows the title's size. */}
              <div className="font-bold" style={{ fontSize: `${L.titleSize}px`, marginBottom: `${gap(14)}px` }}>
                <AmountField value={typedAmount ?? String(Math.round(received))} font={fontAt('bold', L.titleSize)} label={t('printSheet.receiptAmount')}
                  onChange={d => { setTypedAmount(d); setTypedWords(null) }} />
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
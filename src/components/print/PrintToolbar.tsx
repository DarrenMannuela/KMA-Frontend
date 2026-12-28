import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ChevronDown, Printer, Settings2, X, ZoomIn, ZoomOut, SlidersHorizontal } from 'lucide-react'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useDialog } from '@/hooks/useDialog'
import type { PrintLayoutState } from '@/hooks/usePrintLayout'
import { PrintLayoutToggle } from './PrintLayoutPanel'
import type { PreviewZoom } from '@/hooks/usePreviewZoom'

/** The bar above every print page (invoice, kwitansi, SJ/DO, reports).
 *  On a computer: Back, the title, the page's own tools, Layout and Print in
 *  one row. On a phone one short row only — back arrow, title, Layout,
 *  Tools, Print — with the page's tools in a sheet from the bottom, so the
 *  page itself keeps the screen instead of five rows of buttons. */
export function PrintToolbar({ title, onBack, onPrint, layout, tools, menu, pinned, below, leading, notice }: {
  title: React.ReactNode
  /** Computer: a control right after Back (the invoice list's toggle). */
  leading?: React.ReactNode
  onBack: () => void
  onPrint: () => void
  layout?: { state: PrintLayoutState; open: boolean; onToggle: () => void }
  /** The page's own controls: inline on a computer, in Tools on a phone. */
  tools?: React.ReactNode
  /** Computer: the page's less-used controls, under an Alat (Tools) menu
   *  on the bar, so the bar stays one row; each a `menu-item` row. (On a
   *  phone they join the Tools sheet.) One marked data-close-tools closes
   *  the menu as it does its job. */
  menu?: React.ReactNode
  /** Computer: a row that stays stuck under the bar while the page scrolls
   *  (the invoice's Format bar). */
  pinned?: React.ReactNode
  /** A second row of controls (the invoice's page breaks): under the bar on
   *  a computer, scrolling with the page, and at the end of Tools on a phone. */
  below?: React.ReactNode
  /** A line under the bar that's never in Tools (who else has the invoice
   *  open); empty when there's nothing to say. */
  notice?: React.ReactNode
}) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const [toolsOpen, setToolsOpen] = useState(false)
  const hasTools = !!(tools || menu || below)
  // The bar's height as --print-toolbar-h, for panels fixed just under it
  // (the invoice list); it's the first thing on the page, so its bottom.
  const barRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const root = document.documentElement
    const update = () => root.style.setProperty('--print-toolbar-h', `${Math.round(bar.offsetHeight)}px`)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(bar)
    return () => { ro.disconnect(); root.style.removeProperty('--print-toolbar-h') }
  }, [isMobile])

  if (!isMobile) {
    return (
      <>
        <div ref={barRef} data-print-toolbar className="app-type print:hidden sticky top-0 z-10">
        <div className="bg-white dark:bg-navy-900 border-b border-slate-200 dark:border-navy-700 px-6 py-3 flex items-center gap-3 flex-wrap">
          <button onClick={onBack} className="btn-secondary flex items-center gap-1.5 text-sm">
            <ArrowLeft size={14} /> {t('printToolbar.back')}
          </button>
          {leading}
          <h1 className="text-sm font-medium text-navy-900 dark:text-slate-100 flex-1 flex items-center gap-1.5 min-w-0 whitespace-nowrap">{title}</h1>
          {menu && <ToolsMenu>{menu}</ToolsMenu>}
          {tools}
          {layout && <PrintLayoutToggle state={layout.state} open={layout.open} onToggle={layout.onToggle} />}
          <button onClick={onPrint} className="btn-primary flex items-center gap-2">
            <Printer size={14} /> {t('printLayout.print')}
          </button>
        </div>
        {notice}
        {pinned}
        </div>
        {below}
      </>
    )
  }

  return (
    <>
      <div data-print-toolbar className="app-type print:hidden sticky top-0 z-10 bg-white dark:bg-navy-900 border-b border-slate-200 dark:border-navy-700 px-1.5 py-1.5 flex items-center gap-1">
        <button onClick={onBack} className="btn-ghost !px-0" aria-label={t('printToolbar.back')} title={t('printToolbar.back')}>
          <ArrowLeft size={20} />
        </button>
        {/* The text in a span of its own: a flex box's bare text can't end in
            "…", so a long title was cut off mid-number behind the buttons. */}
        <h1 className="flex-1 min-w-0 text-sm font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5"><span className="truncate">{title}</span></h1>
        {/* Every button here says what it is. With tools, Layout is the
            first of them; without, it has the bar to itself. */}
        {hasTools ? (
          <button onClick={() => setToolsOpen(true)} className="btn-secondary !px-3 flex items-center gap-1.5 relative">
            <Settings2 size={17} aria-hidden /> {t('printToolbar.tools')}
            {layout?.state.dirty && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" aria-label={t('printLayout.unsavedShort')} />}
          </button>
        ) : layout && <PrintLayoutToggle compact state={layout.state} open={layout.open} onToggle={layout.onToggle} />}
        <button onClick={onPrint} className="btn-primary !px-3 flex items-center gap-1.5">
          <Printer size={16} /> {t('printToolbar.print')}
        </button>
      </div>
      {notice}
      {toolsOpen && (
        <ToolsSheet onClose={() => setToolsOpen(false)}>
          {layout && (
            <button type="button" className="menu-item relative" onClick={() => { setToolsOpen(false); layout.onToggle() }}>
              <SlidersHorizontal size={16} aria-hidden /> {t('printLayout.button')}
              {layout.state.dirty && <span className="ml-auto w-2 h-2 rounded-full bg-amber-500" aria-label={t('printLayout.unsavedShort')} />}
            </button>
          )}
          {tools}{menu}{below}
        </ToolsSheet>
      )}
    </>
  )
}

/** Computer: the Alat button and its menu, under the bar's right side.
 *  Closes on a click outside it, Escape, or an item marked data-close-tools. */
function ToolsMenu({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  return (
    <div ref={boxRef} className="relative">
      <button ref={buttonRef} type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="btn-secondary flex items-center gap-1.5 text-sm">
        <Settings2 size={14} aria-hidden /> {t('printToolbar.tools')}
        <ChevronDown size={14} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          className="absolute right-0 top-[calc(100%+0.5rem)] z-30 w-80 rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.28)] fade-in dark:border-navy-700 dark:bg-navy-900 dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)]"
          onClick={e => { if ((e.target as HTMLElement).closest('[data-close-tools]')) setOpen(false) }}
        >
          {children}
        </div>
      )}
    </div>
  )
}

function ToolsSheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const { t } = useTranslation()
  const panelRef = useRef<HTMLDivElement>(null)
  useDialog(panelRef, onClose)
  return (
    <div className="app-type print:hidden fixed inset-0 z-40 flex items-end bg-navy-950/40 fade-in" onClick={e => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={t('printToolbar.tools')} tabIndex={-1}
        className="w-full max-h-[75vh] overflow-y-auto bg-white dark:bg-navy-900 rounded-t-2xl shadow-2xl slide-up outline-none pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="sticky top-0 bg-white dark:bg-navy-900 flex items-center justify-between px-4 pt-3 pb-2 border-b border-slate-100 dark:border-navy-800">
          <h2 className="text-sm font-semibold text-navy-900 dark:text-slate-50">{t('printToolbar.tools')}</h2>
          <button onClick={onClose} className="btn-ghost !px-0" aria-label={t('common.close')}><X size={18} /></button>
        </div>
        {/* The page's own controls, a list of full-width rows to tap (the
            same .menu-item rows as the computer's Alat menu). One marked
            data-close-tools closes the sheet as it does its job. */}
        <div onClick={e => { if ((e.target as HTMLElement).closest('[data-close-tools]')) onClose() }} className="px-2 pt-2 flex flex-col gap-0.5 [&_button]:min-h-[2.75rem] [&_select]:min-h-[2.75rem] [&>div]:flex-wrap">
          {children}
        </div>
      </div>
    </div>
  )
}

/** Phones: switches the page preview between fitting the screen and its real size. */
export function ZoomButton({ zoom, hidden }: { zoom: PreviewZoom; hidden?: boolean }) {
  const { t } = useTranslation()
  if (!zoom.isMobile || hidden) return null
  // Room under the last page, so its bottom (a DO's GRAND TOTAL) can scroll
  // up clear of the button instead of sitting under it.
  return (<>
    <div aria-hidden className="h-20 print:hidden" />
    <button
      type="button"
      onClick={zoom.toggle}
      // A round magnifier alone, named for screen readers: the labelled pill
      // ("Ukuran asli") sat on the page's QTY column and box footers while
      // scrolling, upright as well as sideways.
      aria-label={zoom.actual ? t('printToolbar.zoomFit') : t('printToolbar.zoomActual')}
      className="print:hidden fixed z-20 right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] inline-flex items-center justify-center w-12 h-12 rounded-full bg-navy-900 dark:bg-navy-600 text-white shadow-[0_8px_24px_-6px_rgba(15,23,42,0.45)] active:scale-95 transition-transform"
    >
      {zoom.actual ? <ZoomOut size={20} aria-hidden /> : <ZoomIn size={20} aria-hidden />}
    </button>
  </>)
}

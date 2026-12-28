import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, ExternalLink, ImageOff, Trash2, X } from 'lucide-react'
import { useDialog } from '@/hooks/useDialog'

export interface ViewerPhoto { id: string | number; src: string; title: string; note?: string }

/** A photo over the whole screen, dark in both themes so the photo is what's
 *  seen. With several: ‹ ›, the arrow keys or a sideways swipe. Its own file
 *  opens in a tab, where the browser zooms it. */
export function PhotoViewer({ photos, start = 0, onClose, onDelete }: {
  photos: ViewerPhoto[]
  start?: number
  onClose: () => void
  onDelete?: (photo: ViewerPhoto) => void
}) {
  const { t } = useTranslation()
  const [index, setIndex] = useState(start)
  const [failed, setFailed] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const swipeFrom = useRef<number | null>(null)
  useDialog(panelRef, onClose)
  // One deleted elsewhere (or here) leaves the list: stay inside it.
  const at = Math.min(index, photos.length - 1)
  const photo = photos[at]
  const step = (by: number) => setIndex((at + by + photos.length) % photos.length)
  useEffect(() => setFailed(false), [photo?.src])
  useEffect(() => { if (!photos.length) onClose() }, [photos.length, onClose])
  if (!photo) return null

  const round = 'inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'
  return createPortal(
    <div ref={panelRef} role="dialog" aria-modal="true" aria-label={photo.title} tabIndex={-1}
      className="print:hidden fixed inset-0 z-[60] flex flex-col bg-navy-950/95 text-white outline-none fade-in"
      onKeyDown={e => {
        if (photos.length < 2) return
        if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
        if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
      }}>
      <div className="flex items-center gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <div className="min-w-0 flex-1 pl-1">
          <p className="truncate text-sm font-medium">{photo.title}</p>
          {(photo.note || photos.length > 1) && (
            <p className="truncate text-xs text-white/70">{[photos.length > 1 && t('photoViewer.of', { n: at + 1, count: photos.length }), photo.note].filter(Boolean).join(' · ')}</p>
          )}
        </div>
        <a href={photo.src} target="_blank" rel="noopener noreferrer" className={round} title={t('photoViewer.fullSize')} aria-label={t('photoViewer.fullSize')}><ExternalLink size={18} aria-hidden /></a>
        {onDelete && <button type="button" className={round} onClick={() => onDelete(photo)} title={t('common.delete')} aria-label={t('common.delete')}><Trash2 size={18} aria-hidden /></button>}
        <button type="button" className={round} onClick={onClose} title={t('common.close')} aria-label={t('common.close')}><X size={20} aria-hidden /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        onClick={e => { if (e.target === e.currentTarget) onClose() }}
        onTouchStart={e => { swipeFrom.current = e.touches.length === 1 ? e.touches[0].clientX : null }}
        onTouchEnd={e => {
          const from = swipeFrom.current
          swipeFrom.current = null
          if (from == null || photos.length < 2) return
          const moved = e.changedTouches[0].clientX - from
          if (Math.abs(moved) > 60) step(moved < 0 ? 1 : -1)
        }}>
        {failed ? (
          <p className="flex flex-col items-center gap-3 text-sm text-white/80"><ImageOff size={32} aria-hidden /> {t('photoViewer.failed')}</p>
        ) : (
          <img key={photo.src} src={photo.src} alt={photo.title} onError={() => setFailed(true)} className="max-h-full max-w-full rounded-lg object-contain" />
        )}
        {photos.length > 1 && <>
          <button type="button" className={`${round} absolute left-3 top-1/2 -translate-y-1/2 !bg-navy-950/60`} onClick={() => step(-1)} title={t('photoViewer.previous')} aria-label={t('photoViewer.previous')}><ChevronLeft size={22} aria-hidden /></button>
          <button type="button" className={`${round} absolute right-3 top-1/2 -translate-y-1/2 !bg-navy-950/60`} onClick={() => step(1)} title={t('photoViewer.next')} aria-label={t('photoViewer.next')}><ChevronRight size={22} aria-hidden /></button>
        </>}
      </div>
    </div>,
    document.body,
  )
}

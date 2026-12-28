import { useTranslation } from 'react-i18next'

/** An item's photo from the client's catalogue, small, before its name; a
 *  tap shows it whole. One without a photo keeps the place, so the names
 *  stay in one column. */
export function ItemThumb({ src, name, onOpen, className = '' }: { src: string | null; name: string; onOpen: () => void; className?: string }) {
  const { t } = useTranslation()
  const size = `h-10 w-10 shrink-0 rounded-lg ${className}`
  if (!src) return <span aria-hidden className={size} />
  return (
    <button type="button" onClick={e => { e.stopPropagation(); onOpen() }} title={t('photoViewer.open')} aria-label={t('photoViewer.openOf', { name })}
      className={`${size} overflow-hidden border border-slate-200 hover:border-navy-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-500 dark:border-navy-700 dark:hover:border-navy-400 dark:focus-visible:outline-gold-400`}>
      <img src={src} alt="" loading="lazy" className="h-full w-full bg-white object-cover" />
    </button>
  )
}

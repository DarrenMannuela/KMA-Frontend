import { Picture, type PictureName } from '@/components/ui/pictures'

/** The coloured top of a phone's page, joined to the top bar (its colour is
 *  the page's: see phoneBackdrop and usePocket), with a picture of what the
 *  page is about at its right, or something else there (`side`). `overlap`
 *  leaves room for the first card to stand halfway over its edge. */
export function PageHead({ picture, side, overlap = false, children, className = '' }: {
  picture?: PictureName
  side?: React.ReactNode
  overlap?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <div data-pocket-head className={`-mx-4 flex items-start gap-3 rounded-b-[1.75rem] bg-[var(--pocket)] px-4 text-navy-900 dark:text-white ${overlap ? 'pb-14' : 'pb-5'} ${className}`}>
      <div className="min-w-0 flex-1">{children}</div>
      {side ?? (picture && (
        <span aria-hidden className="mr-1 mt-1 grid h-[4.75rem] w-[4.75rem] shrink-0 place-items-center rounded-full bg-white/70 dark:bg-[#dfe4f2]">
          <Picture name={picture} size={52} />
        </span>
      ))}
    </div>
  )
}

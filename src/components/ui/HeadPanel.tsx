import { ArrowLeft } from 'lucide-react'
import { Picture, type PictureName } from '@/components/ui/pictures'
import type { TileLook } from '@/components/ui/tileLook'

/** The coloured top of a computer's page: what it's about, in the colour the
 *  phone's page has (an order's stage, a delivery's, a part of Finance), with
 *  a picture of it. `actions` stand at its right. */
export function HeadPanel({ look, picture, lead, back, title, actions, children, foot }: {
  look: TileLook
  picture?: PictureName
  /** Something else in the picture's place (a delivery's date, a client's letters). */
  lead?: React.ReactNode
  back?: { run: () => void; label: string }
  /** Its name and the line of details under it, with `actions` beside them. */
  title: React.ReactNode
  actions?: React.ReactNode
  /** What comes after (the amount, a bar), as wide as the panel. */
  children?: React.ReactNode
  /** Under it, across the whole width (a list's filters). */
  foot?: React.ReactNode
}) {
  return (
    <div data-pocket={look} className="head-panel fade-up">
      <div className="flex items-start gap-4">
        {back && (
          <button type="button" onClick={back.run} className="btn-secondary h-10 w-10 shrink-0 justify-center !rounded-full !p-0" title={back.label} aria-label={back.label}>
            <ArrowLeft size={17} aria-hidden />
          </button>
        )}
        {lead ?? (picture && (
          <span aria-hidden className="hidden h-[4.5rem] w-[4.5rem] shrink-0 place-items-center rounded-full bg-white/70 lg:grid dark:bg-[#dfe4f2]">
            <Picture name={picture} size={50} />
          </span>
        ))}
        <div className="min-w-0 flex-1">
          {/* The buttons go under the name when there's no room beside it. */}
          <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
            <div className="min-w-0 flex-1 basis-80">{title}</div>
            {actions && <div className="flex flex-wrap items-center gap-2 lg:justify-end">{actions}</div>}
          </div>
          {children}
        </div>
      </div>
      {foot}
    </div>
  )
}

/** A record's number or name at the top of its page. */
export const HEAD_TITLE = 'font-display text-[1.625rem] font-bold leading-8 tracking-[-0.015em] text-navy-900 [overflow-wrap:anywhere] dark:text-white'
/** Its main figure. */
export const HEAD_AMOUNT = 'whitespace-nowrap font-mono text-[1.625rem] font-bold leading-8 tracking-[-0.015em] text-navy-900 dark:text-white'
/** A line of details on the panel's colour. */
export const HEAD_META = 'text-sm text-navy-900/80 dark:text-white/80'
/** A small white pill on it: a deadline, how many boxes. */
export const HEAD_PILL = 'inline-flex min-h-[2.125rem] items-center gap-2 rounded-full bg-white px-3 text-sm font-semibold text-navy-900 dark:bg-white/15 dark:text-white'
/** A link among those details. */
export const HEAD_LINK = 'tap font-medium text-navy-900 underline decoration-gold-500 decoration-2 underline-offset-4 outline-none hover:decoration-navy-900 focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-white dark:hover:decoration-white'

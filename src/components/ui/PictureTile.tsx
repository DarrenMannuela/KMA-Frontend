import type { LucideIcon } from 'lucide-react'
import { Picture, type PictureName } from '@/components/ui/pictures'
import { PICTURE_GROUND, SOLID, type TileLook } from '@/components/ui/tileLook'

/** A picture on a square of its colour, before a row's name. `mark` is a small
 *  round sign on its corner in the same colour: how the thing stands. The
 *  words beside it say both, so it's left out for a screen reader. */
export function PictureTile({ name, look, mark: Mark, size = 44, className = '' }: {
  name: PictureName
  look: TileLook
  mark?: LucideIcon
  size?: number
  className?: string
}) {
  return (
    <span aria-hidden className={`relative grid shrink-0 place-items-center rounded-[32%] ${PICTURE_GROUND[look]} ${className}`} style={{ width: size, height: size }}>
      <Picture name={name} size={Math.round(size * 0.68)} />
      {Mark && (
        <span className={`absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full ring-2 ring-white dark:ring-navy-900 ${SOLID[look]}`}>
          <Mark size={11} strokeWidth={2.75} />
        </span>
      )}
    </span>
  )
}

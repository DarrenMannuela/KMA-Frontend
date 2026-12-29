import { PICTURE_GROUND, type TileLook } from '@/components/ui/tileLook'
import { initialsOf } from '@/utils/niceName'

const LOOKS: TileLook[] = ['gold', 'violet', 'sky', 'sage', 'rose', 'navy', 'sand']

/** A company's letters on a round of its own colour (always the same one, from
 *  its name), before the name itself. */
export function Initials({ name, size = 44, ground }: {
  name: string
  size?: number
  /** On a coloured top: this under the letters instead. */
  ground?: string
}) {
  const n = [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7)
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-bold tracking-tight text-navy-900 ${ground ?? PICTURE_GROUND[LOOKS[n % LOOKS.length]]}`} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initialsOf(name)}
    </span>
  )
}

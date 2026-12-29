import { useLayoutEffect } from 'react'
import type { TileLook } from '@/components/ui/tileLook'

/** Colours the top of a phone's screen (the bar and the page's head) from what
 *  the page shows: an order by its stage, a delivery by whether it arrived.
 *  The colours are in globals.css, for phones only; `null` leaves it plain. */
export function usePocket(look: TileLook | null) {
  useLayoutEffect(() => {
    const shell = document.getElementById('shell')
    if (!shell || !look) return
    shell.dataset.pocket = look
    return () => { delete shell.dataset.pocket }
  }, [look])
}

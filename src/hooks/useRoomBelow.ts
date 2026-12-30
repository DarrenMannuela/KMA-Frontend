import { useLayoutEffect, useState } from 'react'

/** How many pixels a phone has between the top of an element and the bottom
 *  bar, less `keep` for what stands under it (a card's padding). Give the
 *  element the ref. */
export function useRoomBelow(keep: number) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    if (!el) return
    const measure = () => {
      const bar = document.querySelector('[data-bottom-nav]')?.getBoundingClientRect().height ?? 0
      setRoom(Math.floor(window.innerHeight - bar - (el.getBoundingClientRect().top + window.scrollY) - keep))
    }
    measure()
    // What's over it can change height (a longer note, another font size), and
    // so can the screen.
    const ro = new ResizeObserver(measure)
    if (el.parentElement) ro.observe(el.parentElement)
    window.addEventListener('resize', measure)
    return () => { ro.disconnect(); window.removeEventListener('resize', measure) }
  }, [el, keep])
  return [setEl, room] as const
}

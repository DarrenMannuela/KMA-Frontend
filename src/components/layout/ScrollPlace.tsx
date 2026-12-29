import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

// How far down each visited page was, by its place in the history.
const places = new Map<string, number>()
// A list may still be loading when Back returns to it: this long to be tall
// enough again.
const GIVE_UP_MS = 3000
// At once: the page's own scrolling is smooth (globals.css).
const jump = (top: number) => window.scrollTo({ top, behavior: 'instant' })

const REFRESHED = 'kma-scroll-place'
const beforeRefresh = (key: string): number => {
  try {
    const [was, top] = JSON.parse(sessionStorage.getItem(REFRESHED) ?? '[]') as [string?, number?]
    return was === key ? top ?? 0 : 0
  } catch { return 0 }
}

/** A page opens at its top, and Back returns to where it was left. The browser
 *  did neither here: a page opened as far down as the last one had been, and
 *  Back went to the top of a list still loading. */
export function ScrollPlace() {
  const { key, pathname } = useLocation()
  const how = useNavigationType()
  const lastPath = useRef<string | null>(null)
  const keyNow = useRef(key)

  // Kept over a refresh too, which the browser no longer does itself.
  useEffect(() => {
    window.history.scrollRestoration = 'manual'
    const keep = () => { try { sessionStorage.setItem(REFRESHED, JSON.stringify([keyNow.current, window.scrollY])) } catch { /* it opens at the top */ } }
    window.addEventListener('pagehide', keep)
    return () => window.removeEventListener('pagehide', keep)
  }, [])

  useLayoutEffect(() => {
    const samePage = lastPath.current === pathname
    const first = lastPath.current === null
    lastPath.current = pathname
    keyNow.current = key
    const wanted = first ? beforeRefresh(key) : how === 'POP' ? places.get(key) ?? 0 : 0
    // A page changing its own address (a tab, a filter) stays where it is.
    if (samePage && how === 'REPLACE') places.set(key, window.scrollY)
    else jump(wanted)

    let frame = 0
    let settling = wanted > 0 && Math.abs(window.scrollY - wanted) > 2
    const until = performance.now() + GIVE_UP_MS
    const settle = () => {
      if (!settling) return
      jump(wanted)
      if (Math.abs(window.scrollY - wanted) <= 2 || performance.now() > until) settling = false
      else frame = requestAnimationFrame(settle)
    }
    if (settling) frame = requestAnimationFrame(settle)
    // Someone already scrolling or tapping is left alone.
    const stop = () => { settling = false }
    const remember = () => { if (!settling) places.set(key, window.scrollY) }
    window.addEventListener('scroll', remember, { passive: true })
    for (const e of ['wheel', 'touchstart', 'keydown'] as const) window.addEventListener(e, stop, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', remember)
      for (const e of ['wheel', 'touchstart', 'keydown'] as const) window.removeEventListener(e, stop)
    }
  }, [key, pathname, how])

  return null
}

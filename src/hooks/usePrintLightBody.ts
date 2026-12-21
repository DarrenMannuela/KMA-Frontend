import { useEffect } from 'react'

// Print pages render a fixed white A4 sheet regardless of the app's dark
// mode — same as a printed page staying white no matter the room's light —
// on light grey in light mode and the app's dark navy in dark mode. In light
// mode globals.css's body colour isn't that grey, and on a phone,
// pinch-zooming out (or iOS's elastic overscroll) can reveal a sliver of the
// raw body background beyond the page's own content: force it to white for
// as long as a print page is mounted. In dark mode the body's own navy
// (`.dark body`) already matches the page around the sheet.
export function usePrintLightBody() {
  useEffect(() => {
    if (document.documentElement.classList.contains('dark')) return
    const prev = document.body.style.background
    document.body.style.background = '#fff'
    return () => { document.body.style.background = prev }
  }, [])
}

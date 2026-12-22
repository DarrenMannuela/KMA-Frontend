import { ApiError } from '@/api'

// When the app breaks in someone's browser (a page that fails to draw, an
// error nothing caught), tell the server, so it lands in the server's log
// instead of staying on one person's screen. On the server (KMA,
// ClientErrorHandler.go):
//
//   docker logs kma_backend 2>&1 | grep "browser error"
//
// Only in the built app: while developing, the error is on screen already.

type Kind = 'render' | 'error' | 'rejection'

// Not the app's own bugs, and nothing to act on: a dropped connection (the
// report couldn't go then anyway), a request cancelled by moving on, the
// browser's ResizeObserver notice, another site's script that gives no
// detail, and an old tab asking for page files a newer version replaced
// (main.tsx reloads for that).
const IGNORED = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /Failed to fetch|NetworkError|Network Error|Load failed/i,
  /dynamically imported module|Importing a module script failed|Unable to preload CSS/i,
]
const IGNORED_NAMES = new Set(['AbortError', 'CanceledError'])
// Code a browser extension put on the page, not ours.
const EXTENSION = /(chrome|moz|safari(-web)?)-extension:\/\//

// The same error over and over (a page stuck re-drawing) is one report, and
// a page load sends at most a handful; the server limits each person too.
const sent = new Set<string>()
const MAX_PER_LOAD = 10

function describe(error: unknown): { message: string; stack: string; name: string } {
  if (error instanceof Error) {
    const message = error.name && error.name !== 'Error' ? `${error.name}: ${error.message}` : error.message
    return { message, stack: error.stack ?? '', name: error.name }
  }
  let message: string
  try {
    message = typeof error === 'string' ? error : JSON.stringify(error) ?? String(error)
  } catch {
    message = String(error)
  }
  return { message, stack: '', name: '' }
}

const firstLines = (text: string | null | undefined, n: number) =>
  (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, n)

export function reportCrash(kind: Kind, error: unknown, componentStack?: string | null) {
  if (!import.meta.env.PROD) return
  // A refused save or a missing record: the server has its own side of it.
  if (error instanceof ApiError) return
  const { message, stack, name } = describe(error)
  if (!message.trim() || IGNORED_NAMES.has(name) || IGNORED.some((re) => re.test(message))) return
  if (EXTENSION.test(stack)) return

  const where = window.location.pathname
  const key = `${message}\u0000${where}`
  if (sent.has(key) || sent.size >= MAX_PER_LOAD) return
  sent.add(key)

  // Chrome starts a stack with the message again; the server keeps the
  // first few lines, so spend them on where it broke.
  let lines = firstLines(stack, 8)
  if (lines[0] && !/^at |@/.test(lines[0]) && message.endsWith(lines[0].replace(/^\w*Error: /, ''))) lines = lines.slice(1)
  const body = JSON.stringify({
    kind,
    message: message.slice(0, 1000),
    where: where.slice(0, 300),
    stack: [...lines.slice(0, 4), ...firstLines(componentStack, 2)].join('\n').slice(0, 4000),
  })
  // Plain fetch, not the API client: a signed-out page answering 401 here
  // must not start the session-expired handling. keepalive: a crash just
  // before the tab closes still gets through.
  fetch('/api/v1/client-error', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
    credentials: 'same-origin',
  }).catch(() => {})
}

/** Report errors nothing else caught. Errors a page's error screen caught
 *  are reported by ErrorBoundary. */
export function installCrashReporting() {
  if (!import.meta.env.PROD) return
  window.addEventListener('error', (event) => {
    // Another site's script, or an extension's: not ours to report.
    if (event.filename && !event.filename.startsWith(window.location.origin)) return
    reportCrash('error', event.error ?? event.message)
  })
  window.addEventListener('unhandledrejection', (event) => {
    reportCrash('rejection', event.reason)
  })
}

import type { QueryClient } from '@tanstack/react-query'
import { tabId } from '@/utils/tabId'

/* Other people's changes on screen within a second.
 *
 * While the tab is in front it keeps one connection open to /api/v1/events
 * (KMA's internal/live). When someone else saves anything, the server says
 * "change" and this tab fetches what it shows again; the lists that didn't
 * change come back "304, nothing new" (KMA's middleware/etag.go), so that's
 * cheap. "presence" means someone opened, left or started editing a
 * record, and the presence badges are asked for again (utils/presence).
 * The tab's own saves come back marked with its id (X-Tab) and are skipped:
 * it already refreshed after saving.
 *
 * In the background for a while, the tab lets go of its connection (over
 * plain http a browser allows only a few per site, and nobody is looking),
 * and catches up when it's in front again. Whatever goes wrong, the
 * 60-second refresh in main.tsx is still there. */

const HIDDEN_GRACE_MS = 30_000
// A save that is several writes (an order and its items) refreshes once,
// and every tab waits a slightly different time, so the server isn't asked
// by all of them in the same instant.
const REFRESH_DELAY_MS = 150
const REFRESH_SPREAD_MS = 350
// At most one refresh this often: when many people save at once, their
// changes arrive together instead of each fetching everything again. The
// more tabs are listening (the server says how many), the longer: 40 ms
// each, so all of them together ask about 400 times a second at most, which
// the server answers easily however many people are on.
const MIN_GAP_MS = 2_000
const GAP_PER_TAB_MS = 40
// After a refusal (signed out, too many tabs, the server restarting).
const RETRY_MS = [5_000, 15_000, 30_000, 60_000]

let qc: QueryClient | null = null
let source: EventSource | null = null
let connected = false
// False after any gap in hearing: the next hello fetches everything again.
let caughtUp = true
let failures = 0
let hideTimer: ReturnType<typeof setTimeout> | undefined
let retryTimer: ReturnType<typeof setTimeout> | undefined
let refreshTimer: ReturnType<typeof setTimeout> | undefined
let lastRefresh = 0
let gap = MIN_GAP_MS
const presenceListeners = new Set<() => void>()

/** Whether this tab hears others' changes as they happen right now. */
export const isLive = () => connected

/** Calls f when someone else opens, leaves or starts editing a record. */
export function onLivePresence(f: () => void): () => void {
  presenceListeners.add(f)
  return () => { presenceListeners.delete(f) }
}

function refreshSoon() {
  if (refreshTimer) return
  const wait = Math.max(REFRESH_DELAY_MS + Math.random() * REFRESH_SPREAD_MS, lastRefresh + gap - Date.now())
  refreshTimer = setTimeout(() => {
    refreshTimer = undefined
    lastRefresh = Date.now()
    void qc?.invalidateQueries()
  }, wait)
}

type Announcement = { tab?: string; tabs?: number }

function read(e: Event): Announcement {
  try {
    return JSON.parse((e as MessageEvent<string>).data) as Announcement
  } catch {
    return {}
  }
}

function open() {
  if (source || !qc || document.visibilityState !== 'visible' || typeof EventSource === 'undefined') return
  clearTimeout(retryTimer)
  const s = new EventSource('/api/v1/events')
  source = s
  s.addEventListener('hello', () => {
    connected = true
    failures = 0
    if (!caughtUp) refreshSoon()
    caughtUp = true
  })
  s.addEventListener('change', e => {
    const a = read(e)
    if (typeof a.tabs === 'number' && a.tabs >= 0) gap = Math.max(MIN_GAP_MS, a.tabs * GAP_PER_TAB_MS)
    if (a.tab !== tabId) refreshSoon()
  })
  s.addEventListener('presence', e => { if (read(e).tab !== tabId) presenceListeners.forEach(f => f()) })
  s.onerror = () => {
    connected = false
    caughtUp = false
    // A dropped connection the browser retries by itself (in 3 seconds, as
    // the server asks); a refused one it gives up on, so try again later.
    if (s.readyState === EventSource.CLOSED && source === s) {
      source = null
      retryTimer = setTimeout(open, RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)])
    }
  }
}

function close() {
  source?.close()
  source = null
  connected = false
  caughtUp = false
}

const onVisibility = () => {
  clearTimeout(hideTimer)
  if (document.visibilityState === 'visible') open()
  else hideTimer = setTimeout(close, HIDDEN_GRACE_MS)
}

/** Starts listening for a signed-in tab; the returned function stops it. */
export function startLiveUpdates(client: QueryClient): () => void {
  qc = client
  caughtUp = true // the page has only just fetched what it shows
  failures = 0
  open()
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    document.removeEventListener('visibilitychange', onVisibility)
    clearTimeout(hideTimer)
    clearTimeout(retryTimer)
    clearTimeout(refreshTimer)
    refreshTimer = undefined
    close()
    qc = null
  }
}

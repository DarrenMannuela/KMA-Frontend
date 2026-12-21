import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import { presenceApi, type PresenceEntry, type PresenceKind } from '@/api'
import { isLive, onLivePresence } from '@/utils/liveUpdates'
import { tabId } from '@/utils/tabId'

/* Who else is working on which invoice, delivery or order.
 *
 * Each tab tells the server where it is every 15 seconds while it's in
 * front, and at once when it opens another record, makes a change, goes to
 * the background or closes; the answer is where everyone else is. When
 * someone else moves, the server says so at once (utils/liveUpdates) and
 * the tab asks again, so a badge appears within a second. The server
 * forgets a tab 45 seconds after its last word, so a phone that died drops
 * off by itself (see KMA's PresenceHandler.go).
 *
 * "Editing" means this person saved a change to the record in the last two
 * minutes, or is typing in one of its fields right now. */

const HEARTBEAT_MS = 15_000
const EDIT_WINDOW_MS = 2 * 60_000
const STALE_MS = 45_000

type Place = { kind: PresenceKind; id: string }
const placeKey = (p: Place) => `${p.kind}\u0000${p.id}`

let here: (Place & { token: number }) | null = null
let nextToken = 1
let editedKey: string | null = null
let editedAt = 0
let others: PresenceEntry[] = []
let lastAnswer = 0
let lastSentEditing = false
let qc: QueryClient | null = null

const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const snapshot = () => others

/** A field someone is typing in counts as editing; a search box doesn't. */
function typingHere(): boolean {
  const a = document.activeElement as HTMLElement | null
  if (!a || a === document.body || a.closest('[role="search"], [data-presence-ignore]')) return false
  if (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') return true
  if (a.tagName !== 'INPUT') return false
  const type = (a as HTMLInputElement).type
  return !['search', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'].includes(type)
}

function editingNow(): boolean {
  if (!here) return false
  if (editedKey === placeKey(here) && Date.now() - editedAt < EDIT_WINDOW_MS) return true
  return typingHere()
}

let sending = false
let again = false
async function send() {
  if (sending) { again = true; return }
  sending = true
  try {
    const front = document.visibilityState === 'visible'
    const editing = front && editingNow()
    const body = front && here ? { tab: tabId, kind: here.kind, id: here.id, editing } : { tab: tabId }
    lastSentEditing = editing
    others = await presenceApi.report(body)
    lastAnswer = Date.now()
    emit()
    // While someone else is editing the record open here, show their
    // changes every 15 seconds rather than every minute; only needed when
    // this tab isn't hearing changes as they happen (utils/liveUpdates).
    if (front && here && qc && !isLive()) {
      const key = placeKey(here)
      if (others.some(o => o.editing && placeKey(o) === key)) void qc.invalidateQueries({ refetchType: 'active' })
    }
  } catch {
    // Best effort: a missed beat changes nothing, but what we last heard
    // stops showing once it's as old as the server's own memory.
    if (others.length && Date.now() - lastAnswer > STALE_MS) { others = []; emit() }
  } finally {
    sending = false
    if (again) { again = false; void send() }
  }
}

/** On closing or reloading: one last word that outlives the page. */
function sayGoodbye() {
  try {
    void fetch('/api/v1/presence', {
      method: 'POST', keepalive: true, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tab: tabId }),
    }).catch(() => {})
  } catch { /* nothing to do */ }
}

let running = false
let beat: ReturnType<typeof setInterval> | undefined
let focusTimer: ReturnType<typeof setTimeout> | undefined
let movedTimer: ReturnType<typeof setTimeout> | undefined
let stopHearing: (() => void) | undefined
const onVisibility = () => { void send() }
// Someone else opened, left or started editing a record: ask again (once
// for a few at a time), if anyone's looking.
const onOthersMoved = () => {
  clearTimeout(movedTimer)
  movedTimer = setTimeout(() => { if (document.visibilityState === 'visible') void send() }, 200)
}
// Starting or stopping typing changes "editing"; tell the others soon, not
// at the next beat.
const onFocusChange = () => {
  clearTimeout(focusTimer)
  focusTimer = setTimeout(() => { if (here && editingNow() !== lastSentEditing) void send() }, 400)
}

/** Starts the reports for a signed-in tab; the returned function stops them. */
export function startPresence(client: QueryClient): () => void {
  if (running) return () => {}
  running = true
  qc = client
  void send()
  beat = setInterval(() => { if (document.visibilityState === 'visible') void send() }, HEARTBEAT_MS)
  document.addEventListener('visibilitychange', onVisibility)
  document.addEventListener('focusin', onFocusChange)
  document.addEventListener('focusout', onFocusChange)
  window.addEventListener('pagehide', sayGoodbye)
  stopHearing = onLivePresence(onOthersMoved)
  return () => {
    running = false
    clearInterval(beat)
    clearTimeout(focusTimer)
    clearTimeout(movedTimer)
    stopHearing?.()
    document.removeEventListener('visibilitychange', onVisibility)
    document.removeEventListener('focusin', onFocusChange)
    document.removeEventListener('focusout', onFocusChange)
    window.removeEventListener('pagehide', sayGoodbye)
    others = []
    emit()
  }
}

/** A change was saved: the record open here counts as being edited. */
export function notePresenceEdit() {
  if (!here) return
  const wasEditing = editingNow()
  editedKey = placeKey(here)
  editedAt = Date.now()
  if (running && !wasEditing) void send()
}

/** Marks this page as working on one record while it's mounted. */
export function usePresenceHere(kind: PresenceKind, id: string | undefined) {
  useEffect(() => {
    if (!id) return
    const token = nextToken++
    here = { kind, id, token }
    if (running) void send()
    return () => {
      // Only if no other page has taken over meanwhile.
      if (here?.token === token) {
        here = null
        if (running) void send()
      }
    }
  }, [kind, id])
}

/** Everyone else's open records. */
export function usePresenceOthers(): PresenceEntry[] {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

/** The others on one record: editing first, then by when they opened it. */
export function usePresenceOn(kind: PresenceKind, id: string | undefined): PresenceEntry[] {
  const all = usePresenceOthers()
  return useMemo(
    () => all
      .filter(o => o.kind === kind && o.id === id)
      .sort((a, b) => Number(b.editing) - Number(a.editing) || a.since.localeCompare(b.since)),
    [all, kind, id],
  )
}

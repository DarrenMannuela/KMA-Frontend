import { useEffect, useState, useCallback, useMemo } from 'react'
import type { ReactNode } from 'react'
import { authApi, AuthApiError } from '@/api/authApi'
import { endClosedSession, forgetTab, markTabSignedIn, visitIsStillOpen } from '@/utils/tabSession'
import { clearAllDrafts } from '@/hooks/useUnsavedChanges'
import type { AuthUser } from '@/types'
import { AuthContext, type AuthContextValue } from './auth'

// Signing in or out in one tab tells this browser's other KMA tabs, so a
// tab left open doesn't keep showing (and saving as) an account that has
// signed out there, or that someone else has since signed in as.
type AuthMessage = { type: 'signed-out' } | { type: 'signed-in'; userId: number }
const AUTH_CHANNEL = 'kma-auth'

// One channel for sending and hearing: a channel doesn't hear its own
// messages, so a tab never reacts to its own sign-in or sign-out. Without
// BroadcastChannel each tab finds out on its next request instead.
const authChannel: BroadcastChannel | null = (() => {
  try { return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(AUTH_CHANNEL) } catch { return null }
})()

function tellOtherTabs(message: AuthMessage) {
  try { authChannel?.postMessage(message) } catch { /* the others find out on their next request */ }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthContextValue['status']>('loading')
  // Bumped to re-run the effect below on demand (e.g. the route guards'
  // "Retry" button after a network-error status) without duplicating the
  // fetch-and-branch logic outside the effect.
  const [attempt, setAttempt] = useState(0)

  // On load (and retryMe), ask whether the browser still holds a valid session,
  // unless KMA was closed since: then the leftover session is ended (see
  // utils/tabSession.ts).
  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    visitIsStillOpen()
      .then(async (stillOpen) => {
        if (stillOpen) return authApi.me()
        await endClosedSession()
        throw new AuthApiError('KMA was closed: sign in again', 401)
      })
      .then(({ user }) => {
        if (!cancelled) {
          setUser(user)
          setStatus('authenticated')
        }
      })
      .catch((err) => {
        if (cancelled) return
        setUser(null)
        // Only a 401 means logged out; anything else means the check failed.
        setStatus(err instanceof AuthApiError && err.status === 401 ? 'unauthenticated' : 'error')
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const retryMe = useCallback(() => setAttempt(a => a + 1), [])

  // Another tab signed out, or signed in as someone else: this one starts
  // over on the login page (a full load, so nothing of the old session's
  // cached data stays on screen).
  useEffect(() => {
    const ch = authChannel
    if (!ch) return
    ch.onmessage = (e: MessageEvent<AuthMessage>) => {
      const m = e.data
      if (window.location.pathname.startsWith('/login')) {
        // Signed in elsewhere while this tab waited on the login page.
        if (m?.type === 'signed-in') window.location.reload()
        return
      }
      if (m?.type === 'signed-out' || (m?.type === 'signed-in' && user && m.userId !== user.id)) {
        const here = window.location.pathname + window.location.search
        window.location.href = `/login?signedOut=1&next=${encodeURIComponent(here)}`
      }
    }
    return () => { ch.onmessage = null }
  }, [user])

  const login = useCallback(async (email: string, password: string, takeOver = false) => {
    const result = await authApi.login(email, password, takeOver)
    if ('mfa_required' in result) {
      return { mfaRequired: true }
    }
    markTabSignedIn()
    tellOtherTabs({ type: 'signed-in', userId: result.user.id })
    setUser(result.user)
    setStatus('authenticated')
    return { mfaRequired: false }
  }, [])

  const mfaLogin = useCallback(async (code?: string, recoveryCode?: string) => {
    const result = await authApi.mfaLogin(code, recoveryCode)
    markTabSignedIn()
    tellOtherTabs({ type: 'signed-in', userId: result.user.id })
    setUser(result.user)
    setStatus('authenticated')
    return { recoveryCodeUsed: result.recovery_code_used, recoveryCodesRemaining: result.recovery_codes_remaining }
  }, [])

  // Accepting an invite signs the user in, like login.
  const acceptInvite = useCallback(async (token: string, newPassword: string) => {
    const { user } = await authApi.acceptInvite(token, newPassword)
    markTabSignedIn()
    tellOtherTabs({ type: 'signed-in', userId: user.id })
    setUser(user)
    setStatus('authenticated')
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      // Clear local state even if the network call fails — the user
      // clicked logout and expects to land back at the login screen.
      forgetTab()
      clearAllDrafts()
      tellOtherTabs({ type: 'signed-out' })
      setUser(null)
      setStatus('unauthenticated')
    }
  }, [])

  // One object per change, not per render: every useAuth() caller (route
  // guards, the top bar, pages) re-rendered whenever this provider did.
  const value = useMemo(
    () => ({ user, status, login, mfaLogin, acceptInvite, logout, retryMe }),
    [user, status, login, mfaLogin, acceptInvite, logout, retryMe],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

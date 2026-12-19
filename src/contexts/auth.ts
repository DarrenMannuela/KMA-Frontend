import { createContext, useContext } from 'react'
import type { AuthUser } from '@/types'

/* Who is signed in, for every page: the context AuthProvider (AuthContext.tsx)
 * fills, and the hook that reads it. Kept apart from the provider so that
 * file holds components only (React's fast refresh needs that). */

export interface AuthContextValue {
  user: AuthUser | null
  // 'error': the session couldn't be checked (network, 5xx), unlike
  // 'unauthenticated' (a real 401). Route guards offer Retry instead of /login.
  status: 'loading' | 'authenticated' | 'unauthenticated' | 'error'
  // Resolves { mfaRequired: true } without signing in, for an account
  // with 2FA on — the caller (LoginPage) then collects a code and calls
  // mfaLogin to finish. Otherwise resolves { mfaRequired: false } having
  // already signed in, same as before 2FA existed.
  login: (email: string, password: string, takeOver?: boolean) => Promise<{ mfaRequired: boolean }>
  // The second step of signing in to an account with 2FA on. Pass
  // exactly one of code or recoveryCode.
  mfaLogin: (code?: string, recoveryCode?: string) => Promise<{ recoveryCodeUsed?: boolean; recoveryCodesRemaining?: number }>
  acceptInvite: (token: string, newPassword: string) => Promise<void>
  logout: () => Promise<void>
  retryMe: () => void
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}

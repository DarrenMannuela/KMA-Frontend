import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/contexts/auth'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, retryMe } = useAuth()
  const { t } = useTranslation()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="w-8 h-8 rounded-full border-2 border-navy-200 border-t-navy-900 animate-spin" />
      </div>
    )
  }

  // The session check failed (network/5xx): offer Retry rather than /login.
  if (status === 'error') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 px-4 text-center">
        <p className="text-sm text-slate-600 mb-3">{t('auth.sessionCheckFailed')}</p>
        <button onClick={retryMe} className="btn-secondary btn-sm">{t('common.retry')}</button>
      </div>
    )
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return <>{children}</>
}

import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/contexts/auth'
import { startLiveUpdates } from '@/utils/liveUpdates'

/** Hears other people's changes as they're saved, while someone is signed
 *  in (mounted once; see utils/liveUpdates). */
export function LiveUpdates() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const uid = user?.id
  useEffect(() => (uid ? startLiveUpdates(qc) : undefined), [uid, qc])
  return null
}

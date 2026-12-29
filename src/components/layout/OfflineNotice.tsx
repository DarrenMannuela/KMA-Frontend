import { useSyncExternalStore } from 'react'
import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const listen = (f: () => void) => {
  window.addEventListener('online', f)
  window.addEventListener('offline', f)
  return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f) }
}

/** Said for as long as the phone or computer has no connection, above
 *  everything (a form is where it matters most), so nobody types on for
 *  minutes to find out at Save. Never on paper. */
export function OfflineNotice() {
  const { t } = useTranslation()
  const offline = useSyncExternalStore(listen, () => !navigator.onLine)
  return (
    <div role="status" className="print:hidden">
      {offline && (
        <p className="fixed left-1/2 top-[calc(0.5rem+env(safe-area-inset-top,0px))] z-[80] flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-2xl bg-red-700 px-4 py-2 text-sm font-medium text-white shadow-lg pointer-events-none">
          <WifiOff size={16} className="shrink-0" aria-hidden /> {t('offline.notice')}
        </p>
      )}
    </div>
  )
}

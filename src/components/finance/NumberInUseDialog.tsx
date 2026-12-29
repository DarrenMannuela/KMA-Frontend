import { useTranslation } from 'react-i18next'
import { Modal } from '@/components/ui/Modal'
import { formatDateShort } from '@/utils/MonthUtils'

/** Saving a new Kas Bon or Bukti Kas under a number another one already has:
 *  its lines went into that one, with at most a small hint. Now it's asked. */
export function NumberInUseDialog({ doc, taken, nextId, onUseNext, onAddTo, onClose }: {
  doc: 'Kas Bon' | 'Bukti Kas'
  taken: { id: string; date: string; description: string }
  nextId: string
  onUseNext: () => void
  onAddTo: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  return (
    <Modal title={t('numberInUse.title', { id: taken.id })} onClose={onClose} size="sm" guard={false}>
      <p className="text-sm text-slate-700 dark:text-slate-200">{t('numberInUse.body', { doc, description: taken.description, date: formatDateShort(taken.date) })}</p>
      <div className="mt-4 flex flex-col gap-2">
        <button type="button" className="btn-primary w-full justify-center" onClick={onUseNext}>{t('numberInUse.useNext', { id: nextId })}</button>
        <button type="button" className="btn-secondary w-full justify-center" onClick={onAddTo}>{t('numberInUse.addTo', { id: taken.id })}</button>
      </div>
    </Modal>
  )
}

import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { Camera, Loader2 } from 'lucide-react'
import { deliveryPhotoApi } from '@/api'
import { PhotoViewer } from '@/components/ui/PhotoViewer'
import { deliveryPhotoHooks, useDeliveryPhotos } from '@/hooks'
import { useDateLocale } from '@/i18n/dateLocale'
import { friendlyError } from '@/utils/friendlyError'
import { notePresenceEdit } from '@/utils/presence'
import { shrinkPhoto } from '@/utils/shrinkPhoto'

/** A delivery's proof: photos of the DO or Surat Jalan the client signed (or
 *  the goods as handed over), taken on a phone or picked from its gallery. */
export function DeliveryPhotos({ deliveryId, isDO }: { deliveryId: string; isDO: boolean }) {
  const { t } = useTranslation()
  const locale = useDateLocale()
  const qc = useQueryClient()
  const { isSuccess } = deliveryPhotoHooks.useList()
  const photos = useDeliveryPhotos().get(deliveryId) ?? []
  const del = deliveryPhotoHooks.useDelete()
  const inputRef = useRef<HTMLInputElement>(null)
  const [sending, setSending] = useState<{ n: number; count: number } | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)

  // One at a time: each keeps its place, and one that fails doesn't take the
  // others with it.
  const send = async (files: File[]) => {
    let done = 0
    for (const [i, file] of files.entries()) {
      setSending({ n: i + 1, count: files.length })
      let small: File
      try {
        small = await shrinkPhoto(file)
      } catch {
        toast.error(t('deliveryPhotos.unreadable', { name: file.name }))
        continue
      }
      try {
        await deliveryPhotoApi.upload(deliveryId, small)
        done++
      } catch (e) {
        toast.error(friendlyError(e))
        break
      }
    }
    if (done) {
      notePresenceEdit()
      qc.invalidateQueries({ queryKey: ['history'] })
      await qc.invalidateQueries({ queryKey: ['delivery-photos'] })
      toast.success(t('deliveryPhotos.added', { count: done }))
    }
    setSending(null)
  }

  const when = (at: string) => format(new Date(at), 'd MMM yyyy, HH:mm', { locale })
  const title = t(isDO ? 'deliveryPhotos.titleDO' : 'deliveryPhotos.titleSJ')

  return (
    <section className="card p-4 sm:p-5" aria-labelledby="delivery-photos">
      <input ref={inputRef} type="file" accept="image/jpeg,image/png" multiple className="hidden" data-photo-input
        onChange={e => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) void send(files)
        }} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-48">
          <h3 id="delivery-photos" className="text-sm font-semibold text-navy-900 dark:text-slate-50">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400" role="status">
            {sending ? t('deliveryPhotos.sending', sending)
              : photos.length ? t('deliveryPhotos.count', { count: photos.length })
              : isSuccess ? t('deliveryPhotos.none') : ' '}
          </p>
        </div>
        <button type="button" className="btn-secondary shrink-0" disabled={!!sending} onClick={() => inputRef.current?.click()}>
          {sending ? <Loader2 size={15} aria-hidden className="animate-spin" /> : <Camera size={15} aria-hidden />} {t('deliveryPhotos.add')}
        </button>
      </div>
      {photos.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <li key={p.id}>
              <button type="button" onClick={() => setViewing(i)}
                aria-label={t('deliveryPhotos.open', { n: i + 1, when: when(p.uploaded_at) })} title={when(p.uploaded_at)}
                className="block overflow-hidden rounded-lg border border-slate-200 hover:border-navy-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-500 dark:border-navy-700 dark:hover:border-navy-400 dark:focus-visible:outline-gold-400">
                <img src={p.photo_path} alt="" loading="lazy" className="h-20 w-20 bg-slate-100 object-cover dark:bg-navy-950 sm:h-24 sm:w-24" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {viewing != null && (
        <PhotoViewer start={viewing} onClose={() => setViewing(null)}
          photos={photos.map(p => ({ id: p.id, src: p.photo_path, title: `${title} · ${deliveryId}`, note: [p.uploaded_by, when(p.uploaded_at)].filter(Boolean).join(', ') }))}
          onDelete={p => { setViewing(null); del.mutate(p.id) }} />
      )}
    </section>
  )
}

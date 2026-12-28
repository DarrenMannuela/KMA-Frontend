import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { Camera, Loader2, Plus } from 'lucide-react'
import { deliveryPhotoApi } from '@/api'
import { PhotoViewer } from '@/components/ui/PhotoViewer'
import { PhoneFact } from '@/components/ui/phone'
import { useIsMobile } from '@/hooks/useIsMobile'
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
  const isMobile = useIsMobile()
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

  const input = (
    <input ref={inputRef} type="file" accept="image/jpeg,image/png" multiple className="hidden" data-photo-input
      onChange={e => {
        const files = [...(e.target.files ?? [])]
        e.target.value = ''
        if (files.length) void send(files)
      }} />
  )
  const viewer = viewing != null && (
    <PhotoViewer start={viewing} onClose={() => setViewing(null)}
      photos={photos.map(p => ({ id: p.id, src: p.photo_path, title: `${title} · ${deliveryId}`, note: [p.uploaded_by, when(p.uploaded_at)].filter(Boolean).join(', ') }))}
      onDelete={p => { setViewing(null); del.mutate(p.id) }} />
  )

  // A phone: one of the page's lines, and once there are photos, they're
  // under it with a place to add another.
  if (isMobile) {
    const thumb = 'block h-20 w-20 overflow-hidden rounded-xl bg-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-navy-400 dark:bg-white/10'
    const status = sending ? t('deliveryPhotos.sending', sending) : t('deliveryPhotos.add')
    return (
      <>
        {!photos.length ? <PhoneFact label={title} value={<span role="status">{status}</span>} onClick={() => { if (!sending) inputRef.current?.click() }} /> : (
          <li className="px-4 py-3">
            <h2 className="text-base text-slate-500 dark:text-slate-400">{title}</h2>
            {sending && <p role="status" className="text-sm text-slate-500 dark:text-slate-400">{status}</p>}
            <ul className="mt-2 flex flex-wrap gap-2">
              {photos.map((p, i) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setViewing(i)} className={thumb} aria-label={t('deliveryPhotos.open', { n: i + 1, when: when(p.uploaded_at) })}>
                    <img src={p.photo_path} alt="" loading="lazy" className="h-full w-full object-cover" />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" disabled={!!sending} onClick={() => inputRef.current?.click()} className={`${thumb} !flex items-center justify-center text-slate-600 dark:text-slate-300`} aria-label={t('deliveryPhotos.add')} title={t('deliveryPhotos.add')}>
                  {sending ? <Loader2 size={20} aria-hidden className="animate-spin" /> : <Plus size={22} aria-hidden />}
                </button>
              </li>
            </ul>
          </li>
        )}
        {/* Not a line of the list: the file picker it opens, and the photo shown whole. */}
        <li className="hidden">{input}</li>
        {viewer}
      </>
    )
  }

  return (
    <section className="card p-4 sm:p-5" aria-labelledby="delivery-photos">
      {input}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div className="min-w-0 flex-1 basis-36">
          <h3 id="delivery-photos" className="text-sm font-semibold text-navy-900 dark:text-slate-50">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400" role="status">
            {sending ? t('deliveryPhotos.sending', sending)
              : photos.length ? t('deliveryPhotos.count', { count: photos.length })
              : isSuccess ? t('deliveryPhotos.none') : ' '}
          </p>
        </div>
        <button type="button" className="btn-secondary shrink-0 !px-3 sm:!px-4" disabled={!!sending} onClick={() => inputRef.current?.click()}>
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
      {viewer}
    </section>
  )
}

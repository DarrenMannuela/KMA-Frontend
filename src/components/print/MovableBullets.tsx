import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react'

export interface BulletLine {
  key: string
  /** What it says, for a screen reader's "move … up". */
  name: string
  content: React.ReactNode
  className?: string
}

/** A printed bullet list whose points can be put in another order: dragged by
 *  the handle, or a step at a time with the arrows. The controls stand in the
 *  page's margin and don't print, so the lines wrap on screen as on paper. */
export function MovableBullets({ lines, onMove }: { lines: BulletLine[]; onMove: (key: string, to: number) => void }) {
  const { t } = useTranslation()
  const items = useRef(new Map<string, HTMLLIElement>())
  const [dragging, setDragging] = useState<string | null>(null)
  const [said, setSaid] = useState('')
  // The drag's listeners outlive a render, so they read the latest of these.
  const latest = useRef({ lines, onMove })
  latest.current = { lines, onMove }

  // On the window, not the handle: moving a line in the page lets go of a
  // pointer its handle had captured.
  useEffect(() => {
    if (!dragging) return
    const move = (e: PointerEvent) => {
      const { lines, onMove } = latest.current
      const from = lines.findIndex(l => l.key === dragging)
      const to = lines.filter(l => {
        const r = l.key !== dragging && items.current.get(l.key)?.getBoundingClientRect()
        return r && e.clientY > r.top + r.height / 2
      }).length
      if (from >= 0 && to !== from) onMove(dragging, to)
    }
    const stop = () => setDragging(null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
  }, [dragging])

  // A step with an arrow keeps the focus on that arrow (moving the line drops
  // it), or on the other one once the line is at the end.
  const stepped = useRef<{ key: string; dir: 'up' | 'down' } | null>(null)
  useEffect(() => {
    const s = stepped.current
    if (!s) return
    stepped.current = null
    const li = items.current.get(s.key)
    ;(li?.querySelector<HTMLButtonElement>(`[data-step="${s.dir}"]:enabled`) ?? li?.querySelector<HTMLButtonElement>('[data-step]:enabled'))?.focus()
  }, [lines])
  const step = (line: BulletLine, at: number, dir: 'up' | 'down') => {
    const to = at + (dir === 'up' ? -1 : 1)
    stepped.current = { key: line.key, dir }
    setSaid(t('printSheet.movedTo', { name: line.name, n: to + 1, count: lines.length }))
    onMove(line.key, to)
  }

  const button = 'flex h-5 w-5 items-center justify-center rounded text-slate-500 hover:bg-slate-200 hover:text-navy-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-500 disabled:invisible'
  return (
    <>
      <ul className="list-disc m-0 pl-5 space-y-0.5">
        {lines.map((line, i) => (
          <li key={line.key} ref={el => { if (el) items.current.set(line.key, el); else items.current.delete(line.key) }}
            className={`relative ${line.className ?? ''} ${dragging === line.key ? 'bg-navy-50 print:bg-transparent' : ''}`}>
            {lines.length > 1 && (
              <span className="print:hidden absolute top-0 flex font-normal" style={{ right: 'calc(100% + 40px)' }}>
                <span aria-hidden title={t('printSheet.dragLine')}
                  onPointerDown={e => { if (e.button === 0) { e.preventDefault(); setDragging(line.key) } }}
                  className={`flex h-5 w-5 touch-none select-none items-center justify-center rounded text-slate-500 hover:bg-slate-200 hover:text-navy-900 ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}>
                  <GripVertical size={14} />
                </span>
                <button type="button" data-step="up" disabled={i === 0} className={button} onClick={() => step(line, i, 'up')}
                  title={t('printSheet.moveUp')} aria-label={`${t('printSheet.moveUp')}: ${line.name}`}><ChevronUp size={15} aria-hidden /></button>
                <button type="button" data-step="down" disabled={i === lines.length - 1} className={button} onClick={() => step(line, i, 'down')}
                  title={t('printSheet.moveDown')} aria-label={`${t('printSheet.moveDown')}: ${line.name}`}><ChevronDown size={15} aria-hidden /></button>
              </span>
            )}
            {line.content}
          </li>
        ))}
      </ul>
      <span role="status" className="sr-only print:hidden">{said}</span>
    </>
  )
}

import { useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { useDateLocale } from '@/i18n/dateLocale'

export type Tone = 'good' | 'bad' | 'neutral'
export interface Delta { text: string; tone: Tone; title?: string }

export const TONE_TEXT: Record<Tone, string> = {
  good: 'text-green-700 dark:text-green-400',
  bad: 'text-red-600 dark:text-red-400',
  neutral: 'text-slate-500 dark:text-slate-400',
}

/** The month a pointer is over, from its x across a chart of `n` months. */
export function monthAt(e: React.PointerEvent<Element>, n: number) {
  const r = e.currentTarget.getBoundingClientRect()
  return Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / Math.max(1, r.width)) * n)))
}

/** Its width as it changes (for a chart that fills its card). */
export function useBoxWidth<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    if (!el) return
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [setEl, width] as const
}

/** A picked month's figure, in place of the card's comparison line. */
export function useMonthReadout(months: Date[], values: number[], fmt: (n: number) => string) {
  const { t } = useTranslation()
  const dateLocale = useDateLocale()
  const [active, setActive] = useState<number | null>(null)
  const last = months.length - 1
  const readout = active == null ? null : {
    month: `${format(months[active], 'MMMM yyyy', { locale: dateLocale })}${active === last ? ` (${t('dashboardKpi.soFar')})` : ''}`,
    value: fmt(values[active] ?? 0),
  }
  return { active, setActive, readout }
}

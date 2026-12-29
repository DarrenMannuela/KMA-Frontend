import i18n from '@/i18n/config'

/* What the money charts share: their colours, short Rupiah, axis steps and
 * the shape of a bar. A colour means the same thing in every one of them:
 * navy is what's invoiced (lighter while it's unpaid), gold what's spent on
 * production, sky what's spent on operations, green cash in. */

export const COLORS = {
  invoiced: 'var(--chart-invoiced)', unpaid: 'var(--chart-unpaid)', production: 'var(--chart-production)', operations: 'var(--chart-operations)',
  cashIn: 'var(--chart-in)', cashOut: 'var(--chart-production)', balance: 'var(--chart-balance)', loss: 'var(--chart-loss)',
}

/** Rupiah in a few characters, the way it's said: 450 rb, 12,5 jt, 1,2 M
 *  in Indonesian; 450K, 12.5M, 1.2B in English, where "4,2 M" read as 4.2
 *  million for what was 4.2 billion. */
export function shortRp(v: number): string {
  const a = Math.abs(v)
  const sign = v < 0 ? '−' : ''
  const en = i18n.language?.startsWith('en')
  const fmt = (n: number) => n.toLocaleString(en ? 'en-US' : 'id-ID', { maximumFractionDigits: n < 10 ? 1 : 0 })
  const [t, b, m, k] = en ? ['T', 'B', 'M', 'K'] : [' T', ' M', ' jt', ' rb']
  // Triliun past a thousand miliar: "1.000.000 M" was cut to "0.000 M" at the axis.
  if (a >= 1e12) return `${sign}${fmt(a / 1e12)}${t}`
  if (a >= 1e9) return `${sign}${fmt(a / 1e9)}${b}`
  if (a >= 1e6) return `${sign}${fmt(a / 1e6)}${m}`
  if (a >= 1e3) return `${sign}${fmt(a / 1e3)}${k}`
  return `${sign}${a}`
}

/** Round axis steps: 1, 2 or 5 × a power of ten. The last one always reaches
 *  `max`, so nothing is drawn over the top of the chart. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const raw = (max - min || 1) / count
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, [1, 2, 5, 10].map(m => m * pow).find(s => s >= raw) ?? raw)
  const ticks: number[] = []
  for (let i = Math.floor(min / step); i <= Math.ceil(max / step); i++) ticks.push(Math.round(i * step))
  return ticks
}

/** What the bars' scale has to reach: the highest, or, where a few of them
 *  tower over the rest (three times the next), only the rest. Those are drawn
 *  cut (see cutBar) with their amount on them: at scale they left every other
 *  month a sliver. */
export function barTop(values: number[], columns: number) {
  const v = values.filter(x => x > 0).sort((a, b) => b - a)
  let top = v[0] ?? 0
  for (let k = 1; k <= Math.max(1, Math.round(columns / 4)) && v.length - k >= 3; k++) if (v[k - 1] >= 3 * v[k]) top = v[k]
  return top
}

/** A bar past the end of the scale: from `base` to a slanted break just past
 *  `edge`, and its rounded end beyond that. Up or down, as `edge` is. */
export function cutBar(x: number, w: number, base: number, edge: number): [string, string] {
  const s = edge < base ? -1 : 1
  const slant = Math.min(5, w * 0.35), from = edge + s * 3, end = from + s * (slant + 13), r = Math.min(5, w / 2)
  return [
    `M${x},${base}V${from}L${x + w},${from + s * slant}V${base}Z`,
    `M${x},${from + s * 3.5}L${x + w},${from + s * (slant + 3.5)}V${end - s * r}Q${x + w},${end} ${x + w - r},${end}H${x + r}Q${x},${end} ${x},${end - s * r}Z`,
  ]
}
/** Room past the scale for a cut bar's end and its amount. */
export const CUT_ROOM = 38

/** A bar from the baseline `base` to `end` (up or down), its far end rounded;
 *  one that's there at all is at least 1.5px. */
export function barTo(x: number, w: number, base: number, end: number, rounded: boolean) {
  if (end === base) return ''
  const up = end < base
  const h = Math.max(1.5, Math.abs(end - base))
  const to = up ? base - h : base + h
  const r = rounded ? Math.min(5, w / 2, h) : 0
  const k = up ? r : -r
  return `M${x},${base}V${to + k}Q${x},${to} ${x + r},${to}H${x + w - r}Q${x + w},${to} ${x + w},${to + k}V${base}Z`
}

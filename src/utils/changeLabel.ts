import i18n from 'i18next'

/** A change against an earlier period, as text: "45%" normally, but a jump
 *  to three times or more reads as a multiple ("8×") — "703%" looks like an
 *  alarm, and usually just means the earlier period was nearly empty.
 *  `percent` is the absolute percentage change; `up` its direction. */
export function changeLabel(percent: number, up: boolean): string {
  if (!up || percent < 200) return `${percent}%`
  const times = (percent + 100) / 100
  // Past 100 times the exact multiple says nothing ("▲5551641×" from a
  // near-empty month): it's just very much more.
  if (times > 100) return '>100×'
  // "3,6×" in Indonesian.
  return `${(times >= 10 ? Math.round(times) : Math.round(times * 10) / 10).toLocaleString(i18n.resolvedLanguage?.startsWith('id') ? 'id-ID' : 'en-US')}×`
}

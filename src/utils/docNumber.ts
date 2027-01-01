/** The next document number: one past the highest of its year. `tail` is what
 *  follows the count ("/KMA/", "/KMA/DO/"); every kind starts again from 1
 *  each year. The year is the document's own date's, so an order dated last
 *  December gets last year's number in January, and the other way round. */
export function nextDocNumber(ids: string[], tail: string, date: string, pad = 3): string {
  const year = Number(date.slice(0, 4)) || new Date().getFullYear()
  const end = `${tail}${String(year).slice(-2)}`
  const used = ids.filter(id => id.endsWith(end))
    // A count, or an older invoice's "076.1": anything else isn't one of these.
    .map(id => /^(\d+)(?:\.\d+)?$/.exec(id.slice(0, -end.length)))
    .map(m => (m ? Number(m[1]) : 0))
  return `${String(Math.max(0, ...used) + 1).padStart(pad, '0')}${end}`
}

/** The year a record belongs to: its date's (as the day it is here), or its
 *  number's ("012/KMA/26") when it has no date. */
export function recordYear(date: string | null | undefined, id = ''): number {
  const d = date ? new Date(date) : null
  if (d && !Number.isNaN(d.getTime())) return d.getFullYear()
  const yy = /\/(\d\d)$/.exec(id)
  return yy ? 2000 + Number(yy[1]) : new Date().getFullYear()
}

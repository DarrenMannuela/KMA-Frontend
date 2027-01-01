import { useEffect, useMemo, useState } from 'react'

/** The year a list shows, or everything. */
export type YearPick = number | 'all'

const KEY = 'kma.list-year'
function saved(): YearPick | null {
  try {
    const v = sessionStorage.getItem(KEY)
    return v === 'all' ? v : v && /^\d{4}$/.test(v) ? Number(v) : null
  } catch { return null }
}

/** What a list by year hands to its CrudPage: the switch, the headings, and
 *  what a search has to say about the years that aren't shown. */
export interface ListYears<T> {
  year: YearPick
  thisYear: number
  setYear: (y: YearPick) => void
  /** Those there's something in, newest first, and always this one. */
  options: number[]
  yearOf: (row: T) => number
  /** The heading a row goes under: its year, or the work carried over. */
  headingOf: (row: T) => string
  carried: (row: T) => boolean
  /** The rows of the years that aren't shown. */
  others: T[]
}

/** A list kept apart by year. It opens on the running year, with what's still
 *  open from before it (`open`: an unfinished order, an unpaid invoice) under
 *  a heading of its own: those are this year's work, and out of sight they
 *  would be forgotten. An earlier year shows that year's records and nothing
 *  else. Every list shares the year picked, until the app is closed.
 *  `fresh`: a link asked for something in particular ("late orders"), which
 *  is always about now. */
export function useListYear<T>(all: T[], { yearOf, open, carriedName, fresh = false }: {
  yearOf: (row: T) => number
  open: (row: T) => boolean
  carriedName: (year: number) => string
  fresh?: boolean
}): { rows: T[]; years: ListYears<T> } {
  const thisYear = new Date().getFullYear()
  const [pick, setPick] = useState<YearPick | null>(() => (fresh ? null : saved()))
  // The running year isn't stored, so a page left open over New Year moves on.
  const setYear = (y: YearPick) => {
    const next = y === thisYear ? null : y
    setPick(next)
    try {
      if (next == null) sessionStorage.removeItem(KEY)
      else sessionStorage.setItem(KEY, String(next))
    } catch { /* it just won't be remembered */ }
  }
  useEffect(() => {
    if (fresh) setYear(thisYear)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh])
  const year = pick ?? thisYear
  const carried = (row: T) => year === thisYear && yearOf(row) < thisYear
  const shown = (row: T) => year === 'all' || yearOf(row) === year || (carried(row) && open(row))
  const options = useMemo(() => [...new Set([thisYear, ...(typeof year === 'number' ? [year] : []), ...all.map(yearOf)])].sort((a, b) => b - a),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, thisYear, year])
  return {
    rows: all.filter(shown),
    years: {
      year, thisYear, setYear, options, yearOf, carried,
      headingOf: row => (carried(row) ? carriedName(yearOf(row)) : String(yearOf(row))),
      others: all.filter(r => !shown(r)),
    },
  }
}

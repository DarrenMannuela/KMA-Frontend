/** Names, addresses and items are kept in capitals (they're typed that way,
 *  and printed that way). A phone's screen shows them in ordinary writing,
 *  which is narrower and quicker to read: "HOTEL INDONESIA KEMPINSKI" →
 *  "Hotel Indonesia Kempinski". Only how it looks: what's saved, searched and
 *  printed doesn't change. */

// Short words that aren't initials. Anything else of up to three letters
// keeps its capitals (PT, CV, SMA, BCA, XL, PDH, S).
const SHORT_WORDS = new Set(['THE', 'AND', 'FOR', 'DAN', 'OF', 'DI', 'KE', 'CO', 'BY', 'TO', 'IN', 'ON', 'NO', 'JL', 'GG', 'RAYA', 'ALL', 'NEW', 'OLD', 'BIG', 'RED', 'TOP', 'TAS', 'JAS', 'BAR', 'BAG', 'CAP', 'HAT', 'SET', 'TIE', 'DUS', 'PIN', 'TEH', 'MIE', 'TOKO', 'TOTE', 'INN', 'SPA', 'IBU', 'PAK', 'BU', 'KAB', 'KEC', 'KEL', 'KOP', 'CUP', 'TES', 'TBK', 'CM', 'MM', 'PCS'])
// Longer ones that are initials.
const INITIALS = new Set(['SMAN', 'SMKN', 'SMPN', 'SDIT', 'PAUD', 'BUMN', 'BUMD', 'UMKM', 'RSUD', 'RSUP', 'BPJS', 'APBN', 'KAI', 'UNICEF', 'XXXL'])
// Units stay small beside their number ("7 cm").
const SMALL = new Set(['CM', 'MM', 'PCS'])

const word = (w: string) => {
  if (SMALL.has(w)) return w.toLowerCase()
  if (INITIALS.has(w)) return w
  if (w.length <= 3 && !SHORT_WORDS.has(w)) return w
  // No vowel in it (SMPN, RSPP): initials too.
  if (!/[AEIOUY]/.test(w)) return SHORT_WORDS.has(w) ? w[0] + w.slice(1).toLowerCase() : w
  return w[0] + w.slice(1).toLowerCase()
}

export function niceName(text: string | null | undefined): string {
  if (!text) return ''
  // Already in ordinary writing: left as it was typed.
  if (/\p{Ll}/u.test(text)) return text
  // A word at a time (MEN'S is one); one with a digit in it is a code or a
  // size (30S, 2XL, B2B) and keeps its capitals.
  return text.replace(/[\p{L}\p{N}]+(?:['’]\p{L}+)*/gu, w => (/\p{N}/u.test(w) ? w : word(w)))
}

// What a company's name starts with that isn't its name.
const COMPANY = new Set(['PT', 'CV', 'UD', 'TB', 'PD', 'TOKO'])

/** One or two letters to stand for a name in a small circle: "PT. SUMBER
 *  TEKSTIL JAYA" → "ST". */
export function initialsOf(name: string): string {
  const words = name.toUpperCase().match(/[\p{L}\p{N}]+/gu) ?? []
  const own = words.filter(w => !COMPANY.has(w))
  return (own.length ? own : words).slice(0, 2).map(w => w[0]).join('')
}

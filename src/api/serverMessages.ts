import i18n from '@/i18n/config'
import en from '@/i18n/locales/en/server-errors.json'

/** The servers (KMA, KMA-Auth, nginx) answer errors in English. Each message
 *  they can send is listed in locales/en/server-errors.json exactly as sent,
 *  with {{placeholders}} for the parts that vary ("Kas Bon {{id}} doesn't
 *  exist"); the same key in locales/id is its Indonesian. A message is
 *  matched against those templates and shown in the app's language. English
 *  is returned untouched, and a message not in the list passes through as is.
 *  A new server message only needs a line in both files. */
interface Rule { key: string; re: RegExp; names: string[] }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const RULES: Rule[] = Object.entries(en.serverErrors as Record<string, string>).map(([key, template]) => {
  const names: string[] = []
  const source = template.split(/(\{\{\w+\}\})/).map(part => {
    const m = part.match(/^\{\{(\w+)\}\}$/)
    if (!m) return escape(part)
    names.push(m[1])
    return '(.+?)'
  }).join('')
  return { key, re: new RegExp(`^${source}$`), names }
})

function translate(message: string, depth: number): string {
  const text = message.trim()
  for (const { key, re, names } of RULES) {
    const m = text.match(re)
    if (!m) continue
    // A varying part can be a message of its own ("in about 5 minutes").
    const params = Object.fromEntries(names.map((n, i) => [n, depth < 1 ? translate(m[i + 1], depth + 1) : m[i + 1]]))
    return i18n.t(`serverErrors.${key}`, params)
  }
  return message
}

export function localizeServerMessage(message: string): string {
  if (!message || !i18n.resolvedLanguage?.startsWith('id')) return message
  return translate(message, 0)
}

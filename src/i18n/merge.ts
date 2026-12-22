export type Tree = { [key: string]: string | Tree }

const merge = (into: Tree, from: Tree): Tree => {
  for (const [k, v] of Object.entries(from)) {
    const cur = into[k]
    into[k] = typeof v === 'object' && typeof cur === 'object' ? merge({ ...cur }, v) : v
  }
  return into
}

/** One language's strings: translation.json plus each screen area's own
 *  file next to it (e.g. locales/en/ledger.json), merged into the one
 *  "translation" namespace, so t('ledger.…') works without a namespace
 *  prefix. */
export const mergeLocale = (base: Tree, files: Record<string, { default: Tree }>): Tree =>
  Object.entries(files)
    .filter(([path]) => !path.endsWith('/translation.json'))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, mod]) => mod.default)
    .reduce(merge, merge({}, base))

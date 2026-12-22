import base from '../locales/en/translation.json'
import { mergeLocale, type Tree } from '../merge'

// English strings, in a file of their own (see ../config.ts).
export default mergeLocale(base as Tree, import.meta.glob('../locales/en/*.json', { eager: true }))

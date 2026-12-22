import base from '../locales/id/translation.json'
import { mergeLocale, type Tree } from '../merge'

// Indonesian strings, in a file of their own (see ../config.ts).
export default mergeLocale(base as Tree, import.meta.glob('../locales/id/*.json', { eager: true }))

import i18n, { type BackendModule } from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import idStrings from './bundles/id'

// Staff work in Indonesian, so its strings come with the app itself and
// the first screen needs nothing more. English (about a quarter of what the
// app used to download before its first screen) is a file of its own,
// fetched only for someone using English: on start, or on switching to it.
// The page waits for it before it draws (i18nReady, main.tsx), so no screen
// shows a raw key.
const localeBackend: BackendModule = {
  type: 'backend',
  init() {},
  read(_language, _namespace, callback) {
    import('./bundles/en')
      .then(mod => callback(null, mod.default), err => callback(err as Error, false))
  },
}

// English and Bahasa Indonesia only, for now — print documents (invoices,
// kwitansi, surat jalan, price lists) are deliberately NOT wired to this:
// they're formal Indonesian business documents that stay in Indonesian
// regardless of what the staff UI is set to.
export const i18nReady = i18n
  .use(localeBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // English stands in for a language the app doesn't have. Indonesian has
    // every string English has (checked when strings are added), so it
    // needs no fallback, and the English file isn't fetched with it.
    resources: { id: { translation: idStrings } },
    partialBundledLanguages: true,
    fallbackLng: { id: [], default: ['en'] },
    load: 'languageOnly',
    supportedLngs: ['en', 'id'],
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'kma-language',
    },
  })

// The page says which language it's in (index.html starts as "en"), so a
// screen reader reads Indonesian with an Indonesian voice instead of
// spelling it out in English, and the browser hyphenates and translates
// correctly.
const setDocumentLang = (lng: string | undefined) => {
  if (lng) document.documentElement.lang = lng.startsWith('id') ? 'id' : 'en'
}
setDocumentLang(i18n.resolvedLanguage)
i18n.on('languageChanged', () => setDocumentLang(i18n.resolvedLanguage))

export default i18n

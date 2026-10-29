import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import ro from '../locales/ro.json'
import en from '../locales/en.json'
import { initialLanguage, LANGUAGE_STORAGE_KEY } from './language'

export const i18nReady = i18n.use(initReactI18next).init({
  resources: { ro: { translation: ro }, en: { translation: en } },
  lng: initialLanguage(), fallbackLng: 'ro', supportedLngs: ['ro', 'en'],
  interpolation: { escapeValue: false },
})

export function updateDocumentLanguage() {
  document.documentElement.lang = i18n.resolvedLanguage || 'ro'
  document.title = i18n.t('common.pageTitle')
  document.querySelector('meta[name="description"]')?.setAttribute('content', i18n.t('common.metaDescription'))
}

i18n.on('languageChanged', language => {
  updateDocumentLanguage()
  try { window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language) } catch { /* The selector shows persistence errors. */ }
})

export default i18n

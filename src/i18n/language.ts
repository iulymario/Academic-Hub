export type Language = 'ro' | 'en'
export const LANGUAGE_STORAGE_KEY = 'academic-hub-language'
export const localeFor = (language: string) => language.startsWith('en') ? 'en-GB' : 'ro-RO'

export function resolveLanguage(saved: string | null, browserLanguage?: string): Language {
  if (saved === 'ro' || saved === 'en') return saved
  return browserLanguage?.toLowerCase().split('-')[0] === 'en' ? 'en' : 'ro'
}

export function initialLanguage(): Language {
  let saved: string | null = null
  try { saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY) } catch { /* Use the language fallback. */ }
  return resolveLanguage(saved, typeof navigator === 'undefined' ? undefined : navigator.language)
}

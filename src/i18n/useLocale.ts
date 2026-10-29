import { useTranslation } from 'react-i18next'
import { localeFor } from './language'

export function useLocale() {
  const { i18n } = useTranslation()
  const locale = localeFor(i18n.resolvedLanguage || 'ro')
  const number = (value: number, options?: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, options).format(value)
  const date = (value: Date | string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
    new Intl.DateTimeFormat(locale, { timeZone: 'Europe/Bucharest', ...options }).format(typeof value === 'string' ? new Date(value.length === 10 ? `${value}T12:00:00Z` : value) : value)
  return { locale, number, date }
}

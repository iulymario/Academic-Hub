import Select from './Select'
import { useId, useState } from 'react'
import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LANGUAGE_STORAGE_KEY } from '../../i18n/language'

export default function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [failed, setFailed] = useState(false)
  return <div className={`language-control ${compact ? 'compact' : ''}`}>
    <label htmlFor={id} className={compact ? 'sr-only' : ''}>{t('common.language')}</label>
    <div className="language-select"><Languages size={16} aria-hidden="true" /><Select id={id} value={i18n.resolvedLanguage || 'ro'} onValueChange={language => {
      void i18n.changeLanguage(language)
      try { window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language); setFailed(false) } catch { setFailed(true) }
    }} aria-describedby={failed ? `${id}-error` : undefined}>
      <option value="ro" lang="ro">{compact ? 'RO' : 'Română'}</option>
      <option value="en" lang="en">{compact ? 'EN' : 'English'}</option>
    </Select></div>
    {failed && <span role="status" id={`${id}-error`} className="language-error">{t('language.storageError')}</span>}
  </div>
}

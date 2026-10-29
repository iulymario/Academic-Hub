import { useTranslation } from 'react-i18next'
import { useDocuments } from '../../hooks/useDocuments'
import { useLocale } from '../../i18n/useLocale'

export default function DocumentFeedback() {
  const { t } = useTranslation()
  const { number } = useLocale()
  const { loading, busy, progress, message, error } = useDocuments()
  return <div className="document-feedback">
    {loading && <p role="status" className="muted tiny">{t('documents.loading')}</p>}
    {busy && <div role="status"><p>{t(progress === null ? 'documents.working' : 'documents.creatingZip', { progress: number((progress || 0) / 100, { style: 'percent', maximumFractionDigits: 0 }) })}</p>{progress !== null && <progress value={progress} max={100} aria-label={t('documents.zipProgress')} />}</div>}
    {message && <p role="status" className="connection-feedback">{t(message.key, message.values)}</p>}
    {error && <p role="alert" className="storage-warning">{t(error)}</p>}
  </div>
}

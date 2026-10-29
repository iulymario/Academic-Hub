import { useState } from 'react'
import { Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Course } from '../../types'
import { useDocuments } from '../../hooks/useDocuments'
import ZipSelection from './ZipSelection'
import DocumentFeedback from './DocumentFeedback'

export default function CatalogDownloads({ courses }: { courses: Course[] }) {
  const { t } = useTranslation()
  const { loading, busy, downloadZip } = useDocuments()
  const [selecting, setSelecting] = useState(false)
  return <section className="catalog-downloads" aria-label={t('documents.downloads')}>
    <div className="document-buttons"><button className="button secondary" disabled={loading || busy} onClick={() => void downloadZip(courses)}><Download size={16} />{t('documents.allZip')}</button><button className="button secondary" disabled={loading || busy} onClick={() => setSelecting(true)}>{t('documents.selectDownload')}</button></div>
    <p className="muted tiny mt-3">{t('documents.allNote')}</p>
    <DocumentFeedback />
    {selecting && <ZipSelection courses={courses} onClose={() => setSelecting(false)} />}
  </section>
}

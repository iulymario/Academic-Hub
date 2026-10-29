import Select from '../ui/Select'
import { previewFormat } from '../../documents/preview'
import { useId, useRef, useState } from 'react'
import { Download, Eye, FileText, Trash2, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Course } from '../../types'
import type { CourseDocument, DocumentSection } from '../../types/documents'
import { documentSections } from '../../types/documents'
import { courseKey } from '../../data/catalogPreferences'
import { acceptedFiles, extensionOf } from '../../documents/files'
import { useDocuments } from '../../hooks/useDocuments'
import { useLocale } from '../../i18n/useLocale'
import { Card } from '../ui'
import Modal from '../ui/Modal'
import DocumentFeedback from './DocumentFeedback'
import DocumentPreview from './DocumentPreview'
import ZipSelection from './ZipSelection'

export default function CourseDocuments({ course }: { course: Course }) {
  const { t } = useTranslation()
  const { number } = useLocale()
  const { documents, cachedIds, loading, busy, upload, remove, download, downloadZip, addDemo } = useDocuments()
  const [section, setSection] = useState<DocumentSection>('general')
  const [preview, setPreview] = useState<CourseDocument | null>(null)
  const [deleting, setDeleting] = useState<CourseDocument | null>(null)
  const [selecting, setSelecting] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const files = documents.filter(doc => doc.courseKey === courseKey(course))
  return <Card className="course-documents">
    <div className="section-heading"><div><h2>{t('documents.title')}</h2><p>{t('documents.localNote')}</p></div><FileText className="text-emerald-400" size={22} /></div>
    <div className="document-toolbar">
      <label>{t('documents.uploadSection')}<Select aria-label={t('documents.uploadSection')} value={section} disabled={busy} onValueChange={value => setSection(value as DocumentSection)}>{documentSections.map(value => <option value={value} key={value}>{t(`documents.sections.${value}`)}</option>)}</Select></label>
      <div className="document-buttons"><button className="button primary" disabled={busy || loading} onClick={() => fileInput.current?.click()}><Upload size={16} />{t('documents.upload')}</button>
        <button className="button secondary" disabled={busy || loading || files.some(doc => doc.origin === 'demo')} onClick={() => void addDemo(course)}>{t('documents.addDemo')}</button></div>
      <input id={inputId} ref={fileInput} className="sr-only" type="file" multiple accept={acceptedFiles} aria-label={t('documents.upload')} disabled={busy || loading} onChange={event => { const chosen = Array.from(event.target.files || []); event.target.value = ''; void upload(course, section, chosen) }} />
    </div>
    <p className="muted tiny mt-3">{t('documents.allowed')}</p>
    <div className="document-buttons mt-5"><button className="button secondary" disabled={busy || loading} onClick={() => void downloadZip([course])}><Download size={16} />{t('documents.courseZip')}</button><button className="button secondary" disabled={busy || loading} onClick={() => setSelecting(true)}>{t('documents.selectDownload')}</button></div>
    <DocumentFeedback />
    {!loading && files.length === 0 ? <div className="document-empty"><FileText size={28} /><p>{t('documents.empty')}</p></div> :
      <div className="document-sections">{documentSections.map(value => {
        const rows = files.filter(doc => doc.section === value)
        return <section key={value}><h3>{t(`documents.sections.${value}`)} <span className="count-badge">{number(rows.length)}</span></h3>
          {!rows.length ? <p className="muted tiny mt-3">{t('documents.sectionEmpty')}</p> : <ul className="document-list">{rows.map(doc => <li key={doc.id}>
            <div className="document-info"><strong>{doc.name}</strong><span>{extensionOf(doc.name).toUpperCase()} · {number(doc.size / 1024, { maximumFractionDigits: 1 })} {t('documents.kb')} · {doc.sourceSectionTitle || t(`documents.sections.${doc.section}`)}{doc.origin === 'unitbv' && <> · {t('unitbvDownload.source')}</>}{doc.origin === 'provider' && <> · {t('documents.providerResource')}</>}{(doc.origin === 'demo' || doc.providerMode === 'demo') && <> · {t('common.demo')}</>}</span></div>
            <div className="document-row-actions">{cachedIds.includes(doc.id) && previewFormat(doc.name, doc.mime).kind !== 'none' && <button className="icon-button" disabled={busy} onClick={() => setPreview(doc)} aria-label={t('documents.previewFile', { name: doc.name })}><Eye size={17} /></button>}<button className="icon-button" disabled={busy} onClick={() => void download(doc)} aria-label={t('documents.downloadFile', { name: doc.name })}><Download size={17} /></button>{doc.origin === 'upload' && <button className="icon-button delete-button" disabled={busy} onClick={() => setDeleting(doc)} aria-label={t('documents.deleteFile', { name: doc.name })}><Trash2 size={17} /></button>}</div>
          </li>)}</ul>}
        </section>
      })}</div>}
    {preview && <DocumentPreview document={preview} onClose={() => setPreview(null)} />}
    {selecting && <ZipSelection courses={[course]} onClose={() => setSelecting(false)} />}
    {deleting && <Modal title={t('documents.confirmTitle')} onClose={() => { if (!busy) setDeleting(null) }}><p>{t('documents.confirmDelete', { name: deleting.name })}</p><DocumentFeedback /><div className="document-modal-actions"><button className="button secondary" disabled={busy} onClick={() => setDeleting(null)}>{t('documents.cancel')}</button><button className="button danger" disabled={busy} onClick={async () => { if (await remove(deleting)) setDeleting(null) }}>{t('documents.delete')}</button></div></Modal>}
  </Card>
}

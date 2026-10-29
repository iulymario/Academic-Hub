import { useWorkspaceLifetime } from '../../hooks/useWorkspaceLifetime'
import { getWorkspace } from '../../data/workspace'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, ExternalLink } from 'lucide-react'
import type { CourseDocument } from '../../types/documents'
import { blobBytes } from '../../documents/files'
import { previewFormat, validatePreviewBytes, decodePreviewText, TEXT_PREVIEW_LIMIT } from '../../documents/preview'
import { getDocumentBlob } from '../../data/documentStorage'
import { useDocuments } from '../../hooks/useDocuments'
import { originalActivityLink } from '../ui/activityPresentation'
import Modal from '../ui/Modal'
import PreviewBoundary from './PreviewBoundary'
import './DocumentViewer.css'

const PdfPreview = lazy(() => import('./PdfPreview'))

/** Cache-only viewer. Rendering never resolves a remote provider or fetches a university URL. */
export default function DocumentPreview({ document: doc, onClose, externalUrl }: { document: CourseDocument; onClose: () => void; externalUrl?: string }) {
  const [owner] = useState(getWorkspace)
  const capture = useWorkspaceLifetime()
  const { t } = useTranslation()
  const { download, busy } = useDocuments()
  const [url, setUrl] = useState(''), [text, setText] = useState(''), [pdfBlob, setPdfBlob] = useState<Blob | null>(null)
  const [error, setError] = useState(''), [actionError, setActionError] = useState(''), [loading, setLoading] = useState(true)
  const [available, setAvailable] = useState(false), [imagePending, setImagePending] = useState(false), [reload, setReload] = useState(0)
  const running = useRef(false)
  const format = previewFormat(doc.name, doc.mime), kind = format.kind
  const external = originalActivityLink(externalUrl || (doc.origin === 'unitbv' ? doc.resourceId : undefined))
  useEffect(() => {
    let active = true, objectUrl = ''
    const lifetime = capture()
    setLoading(true); setAvailable(false); setError(''); setActionError(''); setUrl(''); setText(''); setPdfBlob(null); setImagePending(false)
    void (async () => {
      const blob = await getDocumentBlob(doc.id, owner).catch(() => { throw new Error('documents.storageError') })
      if (!active || !lifetime?.active()) return
      if (!blob || blob.size !== doc.size) throw new Error('viewer.missing')
      setAvailable(true)
      await validatePreviewBytes(blob, doc)
      if (!active || !lifetime?.active()) return
      if (kind === 'text') {
        const content = decodePreviewText(await blobBytes(blob.slice(0, TEXT_PREVIEW_LIMIT)))
        if (active && lifetime?.active()) setText(content)
      } else if (kind === 'pdf') setPdfBlob(blob)
      else if (kind === 'image') {
        objectUrl = URL.createObjectURL(new Blob([blob], { type: format.mime }))
        setUrl(objectUrl); setImagePending(true)
      }
    })().catch(failure => { if (active && lifetime?.active()) setError(failure instanceof Error && /^(?:documents\.|viewer\.)/.test(failure.message) ? failure.message : 'documents.previewError') })
      .finally(() => { if (active && lifetime?.active()) setLoading(false) })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [doc.id, doc.mime, doc.name, doc.size, doc.resourceUpdatedAt, doc.sha256, doc.downloadedAt, kind, format.mime, reload])
  async function saveLocal(downloadFirst = false) {
    const lifetime = capture()
    if (running.current || !lifetime?.active()) return
    running.current = true; setActionError('')
    try {
      const succeeded = await download(doc)
      if (!lifetime.active()) return
      if (!succeeded) setActionError('viewer.downloadFailed')
      else if (downloadFirst) setReload(value => value + 1)
    } finally { running.current = false }
  }
  return <Modal title={doc.name} onClose={onClose} className="document-viewer" expandable>
    <p className="viewer-privacy">{t('viewer.localOnly')}</p>
    <div className="viewer-content">
    {loading ? <p role="status">{t('documents.loading')}</p> : error ? <p role="alert">{t(error)}</p> :
      kind === 'image' ? <>{imagePending && <p role="status">{t('documents.loading')}</p>}<img className="document-image" src={url} alt={doc.name} onLoad={() => setImagePending(false)} onError={() => { setImagePending(false); setError('documents.previewError') }} /></> :
      kind === 'pdf' && pdfBlob ? <PreviewBoundary key={`${doc.id}:${doc.sha256 || doc.downloadedAt || ''}`} message={t('documents.previewError')}><Suspense fallback={<p role="status">{t('documents.loading')}</p>}><PdfPreview blob={pdfBlob} name={doc.name} /></Suspense></PreviewBoundary> :
      kind === 'text' ? <><pre className="document-text" tabIndex={0} aria-label={t('viewer.textLabel', { name: doc.name })}>{text}</pre>{doc.size > TEXT_PREVIEW_LIMIT && <p className="viewer-muted">{t('documents.textTruncated')}</p>}</> :
      <div className="viewer-unsupported"><h3>{t('viewer.unsupportedTitle')}</h3><p>{t('viewer.unsupported')}</p></div>}
    </div>
    {!loading && !available && doc.origin === 'unitbv' && <p className="viewer-muted">{t('unitbvDownload.help')}</p>}
    {actionError && <p role="alert">{t(actionError)}</p>}
    <div className="document-modal-actions">
      {!loading && !available && doc.origin === 'provider' && <button type="button" className="button secondary" disabled={busy} onClick={() => void saveLocal(true)}>{t('viewer.downloadToPreview')}</button>}
      <button type="button" className="button secondary" disabled={busy || loading || !available} onClick={() => void saveLocal()}><Download size={15} />{t('documents.download')}</button>
      {external && <a className="button secondary" href={external} target="_blank" rel="noopener noreferrer">{t('courseSync.openActivity')}<ExternalLink size={14} /><span className="sr-only">{t('elearning.newTab')}</span></a>}
    </div>
  </Modal>
}

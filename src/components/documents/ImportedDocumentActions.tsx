import { useWorkspaceLifetime } from '../../hooks/useWorkspaceLifetime'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, ExternalLink, Eye } from 'lucide-react'
import { useDocuments } from '../../hooks/useDocuments'
import { storedResource } from '../../documents/storedResource'
import { useNavigate } from 'react-router-dom'
import { previewFormat } from '../../documents/preview'
import { fileResource } from '../../../extension/document-contract.js'
import { courseIdentity } from '../../../extension/validation.js'
import { originalActivityLink } from '../ui/activityPresentation'
import type { ActivityItem } from '../ui/activityPresentation'
import DocumentPreview from './DocumentPreview'
import Modal from '../ui/Modal'

export default function ImportedDocumentActions({ courseKey, activity, courseUrl }: { courseKey: string; activity: ActivityItem; courseUrl?: string }) {
  const navigate = useNavigate()
  const capture = useWorkspaceLifetime()
  const { t } = useTranslation(), { documents, availableIds, busy, download } = useDocuments()
  const document = storedResource(documents, availableIds, courseKey, activity.url)
  const external = originalActivityLink(activity.url)
  const [preview, setPreview] = useState(false), [help, setHelp] = useState(false), [error, setError] = useState('')
  let canDownload = false, originalCourse = ''
  try {
    fileResource(activity)
    const identity = courseIdentity(courseUrl)
    if (courseKey === `unitbv-browser:unitbv-visible-${identity.id}`) { originalCourse = identity.url; canDownload = true }
  } catch { /* No guessed resource/course link or unsupported download action. */ }
  return <div className="activity-document-actions">
    {document ? <>
      {previewFormat(document.name, document.mime).kind !== 'none' && <button type="button" className="activity-open-link" aria-label={t('documents.previewFile', { name: activity.title })} onClick={() => setPreview(true)}><Eye size={14} aria-hidden="true" />{t('viewer.preview')}</button>}
      <button type="button" className="activity-open-link" disabled={busy} aria-label={t('documents.downloadFile', { name: activity.title })} onClick={async () => { const lifetime = capture(); if (!lifetime?.active()) return; setError(''); const succeeded = await download(document); if (lifetime.active() && !succeeded) setError('viewer.downloadFailed') }}><Download size={14} aria-hidden="true" />{t('viewer.download')}</button>
    </> : canDownload && <button type="button" className="activity-open-link" onClick={() => navigate(`/extension-import#${new URLSearchParams({ batchCourse: new URL(originalCourse).searchParams.get('id')!, resource: activity.url! })}`)} aria-label={t('documents.downloadFile', { name: activity.title })}><Download size={14} aria-hidden="true" />{t('viewer.download')}</button>}
    {!document && !canDownload && <button type="button" className="activity-open-link" onClick={() => setHelp(true)}>{t('refinement.downloadUnavailable')}</button>}
    {document && previewFormat(document.name, document.mime).kind === 'none' && <span className="activity-no-link">{t('viewer.unsupportedTitle')}</span>}
    {external ? <a className="activity-open-link" href={external} target="_blank" rel="noopener noreferrer" aria-label={`${t('activityView.openNamed', { title: activity.title })} ${t('elearning.newTab')}`}><span>{t('courseSync.openActivity')}</span><ExternalLink size={14} aria-hidden="true" /></a> : <span className="activity-no-link">{t('activityView.noLink')}</span>}
    {error && <p className="activity-action-error" role="alert">{t(error)}</p>}
    {preview && document && <DocumentPreview document={document} externalUrl={external || undefined} onClose={() => setPreview(false)} />}
    {help && <Modal title={t('viewer.downloadToPreview')} className="document-viewer" onClose={() => setHelp(false)}><p>{t(activity.parentFolderUrl ? 'folderView.downloadHelp' : 'unitbvDownload.help')}</p><p className="viewer-muted mt-3">{t('viewer.downloadHelp')}</p>{originalCourse && <a className="button secondary mt-3" href={originalCourse} target="_blank" rel="noopener noreferrer">{t('viewer.openCourse')}<ExternalLink size={14} /><span className="sr-only">{t('elearning.newTab')}</span></a>}</Modal>}
  </div>
}

import './ImportedFolderActions.css'
import { useNavigate } from 'react-router-dom'
import { courseIdentity } from '../../../extension/validation.js'
import { useDocuments } from '../../hooks/useDocuments'
import { storedResource } from '../../documents/storedResource'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, FolderOpen } from 'lucide-react'
import type { ActivityItem } from '../ui/activityPresentation'
import { originalActivityLink } from '../ui/activityPresentation'
import { browserActivityLink } from '../../data/browserSections'
import Modal from '../ui/Modal'
import ImportedDocumentActions from './ImportedDocumentActions'

export default function ImportedFolderActions({ activity, children, courseKey, courseUrl }: { activity: ActivityItem; children: ActivityItem[]; courseKey?: string; courseUrl?: string }) {
  const { t } = useTranslation(), [open, setOpen] = useState(false)
  let courseId = ''
  try { const identity = courseIdentity(courseUrl); if (courseKey === `unitbv-browser:unitbv-visible-${identity.id}`) courseId = identity.id } catch { /* No guessed course identity. */ }
  let url = originalActivityLink(activity.url)
  try { if (!url || browserActivityLink(url).module !== 'folder') url = null } catch { url = null }
  return <div className="activity-document-actions">
    <button type="button" className="activity-open-link" onClick={() => setOpen(true)} aria-label={t('folderView.viewNamed', { title: activity.title })}><FolderOpen size={14} aria-hidden="true" />{t('folderView.view')}</button>
    {url && <a className="activity-open-link" href={url} target="_blank" rel="noopener noreferrer">{t('courseSync.openActivity')}<ExternalLink size={14} aria-hidden="true" /></a>}
    {open && <Modal className="folder-details-modal" title={activity.title} onClose={() => setOpen(false)}>
      <p>{t('folderView.help')}</p>
      <p className="folder-download-feedback" role="status">{t('folderView.progressHelp')}</p>
      <p className="viewer-muted mt-3">{t('folderView.limits')}</p>
      {url ? <a className="button secondary mt-3" href={url} target="_blank" rel="noopener noreferrer">{t('courseSync.openActivity')}<ExternalLink size={14} aria-hidden="true" /><span className="sr-only">{t('elearning.newTab')}</span></a> : <p role="alert">{t('folderView.invalid')}</p>}
      {url && courseId && <FolderBatchButton courseId={courseId} folderUrl={url} disabled={!children.length} onNavigate={() => setOpen(false)} />}
      {!children.length && <p className="activity-empty" role="status">{t('folderView.empty')}</p>}
      {children.length > 0 && <><p className="mt-3">{t('folderView.count', { count: children.length })}</p><ul className="folder-file-list">{children.map(file => <li className="folder-file-row" key={file.url}><div className="folder-file-info"><strong className="folder-file-name" title={file.title}>{file.title}</strong>{courseKey ? <FolderFileStatus courseKey={courseKey} url={file.url} /> : <small>{t('unitbvDownload.notDownloaded')}</small>}</div>{courseKey && <ImportedDocumentActions courseKey={courseKey} courseUrl={courseUrl} activity={file} />}</li>)}</ul></>}
    </Modal>}
  </div>
}

function FolderFileStatus({ courseKey, url }: { courseKey: string; url?: string }) {
  const { t } = useTranslation(), { documents, availableIds } = useDocuments()
  return <small>{t(storedResource(documents, availableIds, courseKey, url) ? 'unitbvDownload.downloaded' : 'unitbvDownload.notDownloaded')}</small>
}
function FolderBatchButton({ courseId, folderUrl, disabled, onNavigate }: { courseId: string; folderUrl: string; disabled: boolean; onNavigate: () => void }) {
  const { t } = useTranslation(), navigate = useNavigate()
  return <button type="button" className="button primary mt-3" disabled={disabled} onClick={() => { onNavigate(); navigate(`/extension-import#${new URLSearchParams({ batchCourse: courseId, folder: folderUrl })}`) }}>{t('folderView.zip')}</button>
}

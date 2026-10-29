import { useWorkspaceLifetime } from '../../hooks/useWorkspaceLifetime'
import type { WorkspaceLifetime } from '../../data/workspaceLifetime'
import { getWorkspace, workspaceStorage } from '../../data/workspace'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Download, ExternalLink } from 'lucide-react'
import { Card, PageTitle } from '../ui'
import { readBrowserCourses, browserCatalog } from '../../data/browserCourseImport'
import { batchPlan, folderBatchCourse } from '../../../extension/batch-contract.js'
import { pairedExtension } from '../../providers/extensionBridge'
import { batchFailure, runCourseBatch } from '../../documents/courseBatch'
import type { BatchProgress, BatchReport } from '../../documents/courseBatch'
import { listDocuments, getDocumentBlob } from '../../data/documentStorage'
import { createCourseZip } from '../../documents/createZip'
import { downloadBlob, safeFilename } from '../../documents/files'
import { useLocale } from '../../i18n/useLocale'

export default function CourseBatchDownload({ courseId, folderUrl, resourceUrl }: { courseId: string; folderUrl?: string; resourceUrl?: string }) {
  const { t } = useTranslation(), { number, date } = useLocale()
  const [owner] = useState(getWorkspace)
  const capture = useWorkspaceLifetime()
  const archiveLifetime = useRef<WorkspaceLifetime | null>(null)
  const [snapshot] = useState(() => readBrowserCourses(workspaceStorage(owner)).snapshot)
  const course = browserCatalog(snapshot).find(value => value.moodleId === Number(courseId))
  const record = snapshot.records.find(value => new URL(value.url).searchParams.get('id') === courseId)
  const folder = folderUrl ? record?.sections?.flatMap(section => section.activities).find(activity => activity.type === 'folder' && activity.url === folderUrl) : undefined
  const [planning] = useState(() => {
    try {
      let selected = record ? folderUrl ? folderBatchCourse(record, folderUrl) : { ...record, sections: record.sections || [] } : null
      if (selected && resourceUrl) {
        const file = selected.sections?.flatMap(section => section.activities).find(activity => activity.type === 'file' && activity.url === resourceUrl)
        if (!file) throw new Error('batchInvalid')
        selected = { ...selected, sections: selected.sections!.map(section => ({ ...section, activities: section.activities.filter(activity => activity.url === file.url || activity.url === file.parentFolderUrl) })) }
      }
      return { plan: selected ? batchPlan(selected) : null, error: '' }
    }
    catch (error) { return { plan: null, error: error instanceof Error && error.message === 'batchLimit' ? 'batchDownload.errors.batchLimit' : 'batchDownload.unknownCourse' } }
  })
  const [accepted, setAccepted] = useState(false), [refresh, setRefresh] = useState(false), [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<BatchProgress | null>(null), [report, setReport] = useState<BatchReport | null>(null)
  const [zipProgress, setZipProgress] = useState<number | null>(null), [missing, setMissing] = useState<string[]>([])
  const [error, setError] = useState(''), [zipStarted, setZipStarted] = useState(false), [included, setIncluded] = useState(0)
  const controller = useRef<AbortController | null>(null), running = useRef(false), mounted = useRef(true), zip = useRef<ArrayBuffer | null>(null)
  useEffect(() => {
    mounted.current = true
    const stop = () => controller.current?.abort()
    window.addEventListener('pagehide', stop)
    return () => { mounted.current = false; stop(); window.removeEventListener('pagehide', stop) }
  }, [])
  const issueZip = () => {
    if (!zip.current || !course || !archiveLifetime.current?.active()) return
    try { downloadBlob(new Blob([zip.current], { type: 'application/zip' }), safeFilename(`${folder?.title || course.title} ZIP.zip`)); setZipStarted(true); setError('') }
    catch { setError('documents.downloadError') }
  }
  async function start() {
    const lifetime = capture()
    if (!accepted || !course || !planning.plan || running.current || !lifetime?.active()) return
    running.current = true; setBusy(true); setError(''); setReport(null); setMissing([]); setIncluded(0); setZipStarted(false); zip.current = null
    const active = new AbortController(); controller.current = active
    const stop = () => active.abort()
    lifetime.signal.addEventListener('abort', stop, { once: true })
    archiveLifetime.current = lifetime
    try {
      const result = await runCourseBatch(planning.plan, { owner, includeLocalUploads: !folderUrl && !resourceUrl, extension: pairedExtension(), refresh, signal: active.signal,
        progress: value => { if (mounted.current && lifetime.active()) setProgress(value) } })
      if (!mounted.current || !lifetime.active()) return
      setReport(result); if (resourceUrl) {
        const local = (await listDocuments(owner)).filter(document => result.documentIds.includes(document.id) && document.courseKey === `unitbv-browser:unitbv-visible-${courseId}` && document.resourceId === resourceUrl)
        const cached = await Promise.all(local.map(async document => { const blob = await getDocumentBlob(document.id, owner); return Boolean(blob && blob.size === document.size) }))
        if (!mounted.current || !lifetime.active()) return
        const count = cached.filter(Boolean).length
        setIncluded(count)
        if (!count && !result.failed.length && !result.cancelled) setError('documents.noAvailable')
        return
      }
      setZipProgress(0)
      const documents = (await listDocuments(owner)).filter(document => result.documentIds.includes(document.id))
      const unavailable = result.documentIds.filter(id => !documents.some(document => document.id === id)).map(() => t('batchDownload.localMissing'))
      lifetime.check()
      const archive = await createCourseZip([course], documents, id => { lifetime.check(); return getDocumentBlob(id, owner) }, value => { if (mounted.current && lifetime.active()) setZipProgress(value) }, lifetime.check)
      if (!mounted.current || !lifetime.active()) return
      const omitted = [...unavailable, ...archive.missing]
      setMissing(omitted); setIncluded(archive.included); zip.current = archive.bytes
      if (!archive.bytes) setError('documents.noAvailable')
      // A partial/cancelled result is never downloaded without a fresh explicit choice after the report.
      else if (!result.failed.length && !result.cancelled && !active.signal.aborted && !omitted.length) issueZip()
      else if (active.signal.aborted && !result.cancelled) setReport({ ...result, cancelled: true })
    } catch (failure) {
      if (mounted.current && lifetime.active()) setError(failure instanceof Error && failure.message.startsWith('documents.') ? failure.message : batchFailure(failure))
    } finally {
      lifetime.signal.removeEventListener('abort', stop)
      running.current = false
      if (mounted.current && lifetime.active()) { setBusy(false); setZipProgress(null) }
    }
  }
  const partial = Boolean(report?.failed.length || report?.cancelled || missing.length)
  return <><PageTitle eyebrow="UNITBV" title={t(resourceUrl ? 'refinement.documentDownload' : folderUrl ? 'folderView.zip' : 'batchDownload.title')} description={(folder ? `${course?.title} · ${folder.title}` : course?.title) || t('batchDownload.unknownCourse')} />
    <Card className="extension-import batch-download">
      <p>{t(resourceUrl ? 'refinement.sessionNote' : folderUrl ? 'folderView.batchScope' : 'batchDownload.scope')}</p><p className="muted mt-3">{t('batchDownload.resync')}</p>
      {record?.lastSyncedAt && <p className="muted tiny mt-3">{t('courseSync.lastSync', { time: date(record.lastSyncedAt, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>}
      <p className="mt-3">{t('batchDownload.knownFiles', { count: planning.plan ? planning.plan.items.length + planning.plan.rejected.length : 0 })}</p>
      {course?.originalCourseUrl && <a className="text-link" href={course.originalCourseUrl.url} target="_blank" rel="noopener noreferrer">{t('courseSync.openActivity')}<ExternalLink size={14} /><span className="sr-only">{t('elearning.newTab')}</span></a>}
      {!pairedExtension() && <p className="storage-warning mt-3">{t('batchDownload.pairing')}</p>}
      <p className="muted tiny mt-3">{t(resourceUrl ? 'refinement.singleCache' : 'batchDownload.cacheNote')}</p>
      <label className="browser-confirm"><input type="checkbox" checked={refresh} disabled={busy} onChange={event => setRefresh(event.target.checked)} />{t('batchDownload.refresh')}</label>
      <label className="browser-confirm"><input type="checkbox" checked={accepted} disabled={busy} onChange={event => setAccepted(event.target.checked)} />{t(resourceUrl ? 'refinement.singleConsent' : 'batchDownload.consent')}</label>
      <button type="button" className="button primary course-card-zip mt-5" disabled={busy || !accepted || !planning.plan || !course || Boolean((folderUrl || resourceUrl) && !planning.plan.items.length)} onClick={() => void start()}><Download size={18} />{t(resourceUrl ? (error || report?.failed.length ? 'refinement.retryDownload' : 'viewer.download') : 'documents.cardZip')}</button>
      {folderUrl && planning.plan && !planning.plan.items.length && <p role="status" className="storage-warning mt-3">{t('folderView.empty')}</p>}
      {planning.error && <p role="alert" className="storage-warning">{t(planning.error)}</p>}
      {busy && <button type="button" className="button secondary mt-3" onClick={() => controller.current?.abort()}>{t('batchDownload.cancel')}</button>}
      {progress && <div className="mt-5" role="status" aria-live="polite"><strong>{t(`batchDownload.stages.${progress.stage}`)}</strong><p>{t('batchDownload.progress', { completed: number(progress.completed), total: number(progress.total), bytes: number(progress.bytes / 1024, { maximumFractionDigits: 1 }), failures: number(progress.failures) })}</p><p className="muted tiny">{progress.title}</p>
        <progress max={Math.max(progress.total, 1)} value={progress.completed} aria-label={t('batchDownload.title')} /></div>}
      {busy && progress?.stage === 'approval' && <p className="storage-warning mt-3">{t('batchDownload.approval')}</p>}
      {zipProgress !== null && <p role="status">{t('batchDownload.zipProgress', { percent: number(zipProgress / 100, { style: 'percent', maximumFractionDigits: 0 }) })}</p>}
      {(error || report?.failed.length) && <p role="status">{t('refinement.sessionRequired')}</p>}
      {report && <div className="mt-5"><p>{t('batchDownload.summary', { downloaded: number(report.downloaded), reused: number(report.reused), included: number(included) })}</p>
        {report.cancelled && <p className="storage-warning">{t('batchDownload.cancelled')}</p>}
        {(report.failed.length > 0 || missing.length > 0) && <><h2>{t('batchDownload.failures')}</h2><ul className="batch-failure-list">{report.failed.map((failure, index) => <li key={`${failure.resourceUrl}-${index}`}><strong>{failure.title}</strong><span>{t(failure.error)}</span></li>)}{missing.map((name, index) => <li key={`missing-${index}`}><strong>{name}</strong><span>{t('batchDownload.localMissing')}</span></li>)}</ul></>}
        {!busy && zip.current && !zipStarted && <><p className="mt-3">{t(partial ? 'batchDownload.partialQuestion' : 'batchDownload.ready')}</p><button type="button" className="button primary mt-3" onClick={issueZip}>{t(partial ? 'batchDownload.partialZip' : 'documents.cardZip')}</button></>}
      </div>}
      {error && <p role="alert" className="storage-warning mt-3">{t(error)}</p>}
      {zipStarted && <p role="status" className="connection-feedback mt-3">{t(partial ? 'batchDownload.partialStarted' : 'batchDownload.zipStarted')}</p>}
      {resourceUrl && report && included > 0 && <p role="status" className="connection-feedback mt-3">{t('unitbvDownload.saved')}</p>}
      {resourceUrl && course && <Link className="button secondary mt-5" to={`/courses/${course.id}`}>{t('refinement.backToCourse')}</Link>}
      <Link className="text-link mt-5" to="/courses">{t('common.courses')}</Link>
    </Card></>
}

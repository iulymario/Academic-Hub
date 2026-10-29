import { useWorkspaceLifetime } from '../hooks/useWorkspaceLifetime'
import { useLocale } from '../i18n/useLocale'
import type { SyncAllSummary } from '../../extension/sync-all-contract.js'
import BrowserSectionsView from '../components/ui/BrowserSectionsView'
import { lazy, Suspense, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { Download, ShieldCheck } from 'lucide-react'
import { Card, PageTitle } from '../components/ui'
import { BrowserImportError } from '../data/browserCourseImport'
import type { BrowserCourseRecord } from '../data/browserCourseImport'
import { readExtensionTransfer, reportExtensionImport, requestExtensionCourseReview, rememberExtension } from '../providers/extensionBridge'
import type { useBrowserCourses } from '../hooks/useBrowserCourses'
import ExtensionDocumentImport from '../components/documents/ExtensionDocumentImport'

const CourseBatchDownload = lazy(() => import('../components/documents/CourseBatchDownload'))

export default function ExtensionImport({ browserCourses }: { browserCourses: ReturnType<typeof useBrowserCourses> }) {
  const { t } = useTranslation()
  const { number } = useLocale()
  const routerLocation = useLocation()
  const [transfer] = useState(() => readExtensionTransfer(window.location.hash))
  const [syncAll, setSyncAll] = useState<SyncAllSummary | null>(null)
  const [records, setRecords] = useState<BrowserCourseRecord[]>([])
  const [busy, setBusy] = useState(false), [accepted, setAccepted] = useState(false), [done, setDone] = useState(false)
  const [error, setError] = useState(''), [result, setResult] = useState<{ added: number; updated: number; unchanged: number } | null>(null)
  const [validationDetail, setValidationDetail] = useState('')
  const running = useRef(false)
  const capture = useWorkspaceLifetime()
  async function receive(confirm: boolean) {
    const lifetime = capture()
    if (!transfer || running.current || (confirm && !accepted) || !lifetime?.active()) return
    running.current = true; setBusy(true); setError(''); setValidationDetail('')
    try {
      const review = await requestExtensionCourseReview(transfer, confirm ? 'confirm' : 'review')
      lifetime.check()
      const incoming = review.courses
      if (confirm) {
        // Import exactly what the student reviewed, even if an extension is unexpectedly changed.
        if (JSON.stringify(incoming) !== JSON.stringify(records) || JSON.stringify(review.syncAll) !== JSON.stringify(syncAll)) throw new BrowserImportError('extensionImport.changed')
        const saved = browserCourses.importCourses(incoming, { allowNewSynchronized: Boolean(syncAll) })
        setResult(saved); setDone(true); rememberExtension(transfer.extension)
        // Reporting is best effort; the local save result remains the source of truth.
        await reportExtensionImport(transfer, 'success').catch(() => {})
        lifetime.check()
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
      } else { setRecords(incoming); setSyncAll(review.syncAll); setAccepted(false) }
    } catch (failure) {
      if (!lifetime.active()) return
      setError(failure instanceof BrowserImportError ? failure.key : 'extensionImport.failed')
      if (failure instanceof BrowserImportError && failure.reason) setValidationDetail(`${failure.reason}${failure.field ? ` · ${failure.field}` : ''}`)
      if (confirm) await reportExtensionImport(transfer, 'failed').catch(() => {})
    }
    finally { running.current = false; if (lifetime.active()) setBusy(false) }
  }
  const folderUrl = new URLSearchParams(routerLocation.hash.slice(1)).get('folder') || undefined
  const resourceUrl = new URLSearchParams(routerLocation.hash.slice(1)).get('resource') || undefined
  const batchCourse = new URLSearchParams(routerLocation.hash.slice(1)).get('batchCourse')
  if (batchCourse && /^[1-9]\d{0,11}$/.test(batchCourse)) return <Suspense fallback={<p role="status">{t('documents.loading')}</p>}><CourseBatchDownload key={`${batchCourse}:${folderUrl || ''}:${resourceUrl || ''}`} courseId={batchCourse} folderUrl={folderUrl} resourceUrl={resourceUrl} /></Suspense>
  if (transfer?.kind === 'document') return <ExtensionDocumentImport transfer={transfer} />
  return <>
    <PageTitle eyebrow="UNITBV" title={t('extensionImport.title')} description={t('extensionImport.description')} />
    <Card className="extension-import" >
      <p className="course-source-badge"><ShieldCheck size={16} /> {t('extensionImport.experimental')}</p>
      <p className="muted mt-3">{t('extensionImport.privacy')}</p>
      {browserCourses.warning && <p role="alert" className="storage-warning">{t('extensionImport.recovery')}</p>}
      {!transfer && <p role="status" className="mt-5">{t('extensionImport.instructions')}</p>}
      {transfer && !done && <button className="button secondary mt-5" disabled={busy} onClick={() => void receive(false)}>{t(busy ? 'extensionImport.busy' : 'extensionImport.review')}</button>}
      {syncAll && <section className="storage-warning mt-5" aria-label={t('syncAll.title')}><h2>{t('syncAll.title')}</h2><p>{t(`syncAll.states.${syncAll.state}`)}</p><p>{t('syncAll.summary', Object.fromEntries((['discovered', 'processed', 'successful', 'failed', 'skippedCards', 'skippedActivities'] as const).map(key => [key, number(syncAll[key])])))}</p><p>{t('syncAll.notProcessed', { count: number(syncAll.discovered - syncAll.processed) })}</p><p>{t('syncAll.scope')}</p>{syncAll.folders && <div className="mt-3"><p>{t('syncAll.folderSummary', Object.fromEntries(Object.entries(syncAll.folders).filter(([key]) => key !== 'failures').map(([key, value]) => [key, number(value as number)])))}</p>{(syncAll.folders.failed > 0 || syncAll.folders.processed < syncAll.folders.discovered) && <p>{t('syncAll.folderFallback')}</p>}<ul>{syncAll.folders.failures.map(folder => <li key={`${folder.courseUrl}:${folder.folderUrl}`}><a className="text-link" href={folder.folderUrl} target="_blank" rel="noopener noreferrer">{folder.title}</a>: {t(`syncAll.errors.${folder.error}`)}</li>)}</ul></div>}<ul>{syncAll.failures.map(failure => <li key={failure.url}>{failure.title}: {t(`syncAll.errors.${failure.error}`)}</li>)}</ul></section>}
      {records.length > 0 && <ul className="browser-course-list">{records.map(course => <li key={course.url}><h3>{course.title}</h3><p>{course.professor || t('extensionImport.unknownProfessor')}</p><a href={course.url} target="_blank" rel="noopener noreferrer">{course.url}</a><p className="muted tiny">{t('extensionImport.source')}</p></li>)}</ul>}
      {records.filter(course => course.sections !== undefined).map(course => <BrowserSectionsView key={course.url} sections={course.sections || []} />)}
      {records.some(course => course.sections !== undefined) && <p className="muted tiny mt-3">{t('courseSync.partial')}</p>}
      {records.length > 0 && !done && <><label className="browser-confirm"><input type="checkbox" checked={accepted} disabled={busy} onChange={event => setAccepted(event.target.checked)} />{t('extensionImport.consent')}</label><button className="button primary mt-5" disabled={busy || !accepted} onClick={() => void receive(true)}><Download size={16} />{t(busy ? 'extensionImport.busy' : 'extensionImport.confirm')}</button></>}
      {error && <p className="storage-warning mt-5" role="alert">{t(error)}</p>}
      {validationDetail && <p className="muted tiny mt-3">{t('extensionImport.validationDetail', { value: validationDetail })}</p>}
      {result && <p className="connection-feedback mt-5" role="status">{t('extensionImport.success', result)}</p>}
      <Link className="text-link mt-5" to="/courses">{t('common.courses')}</Link>
    </Card>
  </>
}

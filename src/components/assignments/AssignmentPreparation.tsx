import { getWorkspace } from '../../data/workspace'
import AssignmentSubmissionPanel from './AssignmentSubmissionPanel'
import { localSubmissionState } from '../../assignments/submissionPolicy'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDays, Download, ExternalLink, FileText, Save, Upload } from 'lucide-react'
import Modal from '../ui/Modal'
import type { ActivityItem } from '../ui/activityPresentation'
import { originalActivityLink } from '../ui/activityPresentation'
import type { AssignmentDraftFile } from '../../types/assignmentDrafts'
import { assignmentIdentity, DraftError, draftAccept, DRAFT_EXTENSIONS, MAX_DRAFT_FILES, MAX_DRAFT_BYTES, MAX_DRAFT_FILE_BYTES, stageAssignmentFiles } from '../../assignments/drafts'
import { assignmentDeadline } from '../../assignments/deadline'
import { loadAssignmentDraft, saveAssignmentDraft } from '../../data/assignmentDraftStorage'
import { downloadBlob } from '../../documents/files'
import { useLocale } from '../../i18n/useLocale'
import './AssignmentPreparation.css'

export default function AssignmentPreparation({ courseTitle, courseUrl, activity, onClose }: {
  courseTitle: string; courseUrl?: string; activity: ActivityItem; onClose: () => void
}) {
  const { t } = useTranslation(), { date, number } = useLocale(), inputId = useId()
  const owner = useRef(getWorkspace()).current
  const target = useMemo(() => {
    try { return { identity: assignmentIdentity(courseUrl, activity), error: '' } }
    catch (error) { return { identity: null, error: error instanceof DraftError ? error.key : 'assignments.invalidLink' } }
  }, [courseUrl, activity.type, activity.url])
  const verifiedLink = activity.type === 'assignment' && originalActivityLink(activity.url)
  const officialUrl = verifiedLink && new URL(verifiedLink).pathname === '/mod/assign/view.php' ? verifiedLink : null
  const [files, setFiles] = useState<AssignmentDraftFile[]>([]), [revision, setRevision] = useState(0)
  const [savedAt, setSavedAt] = useState(''), [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(''), [errorFile, setErrorFile] = useState(''), [retry, setRetry] = useState(0)
  const running = useRef(false), active = useRef(true), replaceInput = useRef<HTMLInputElement>(null), addInput = useRef<HTMLInputElement>(null), replacement = useRef<string | undefined>(undefined)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  useEffect(() => {
    let live = true
    setLoading(true); setLoaded(false); setFiles([]); setRevision(0); setSavedAt(''); setDirty(false); setError('')
    if (!target.identity) { setLoading(false); return }
    void loadAssignmentDraft(target.identity, owner).then(draft => {
      if (!live) return
      setFiles(draft?.files || []); setRevision(draft?.revision || 0); setSavedAt(draft?.savedAt || ''); setLoaded(true)
    }).catch(failure => { if (live) setError(failure instanceof DraftError ? failure.key : 'assignments.storageError') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [target, retry])
  const deadline = assignmentDeadline(activity.deadlineText)
  const validationError = ['invalidFile', 'emptyFile', 'tooLarge', 'tooMany', 'totalTooLarge'].some(key => error === `assignments.${key}`)
  const status = error ? validationError ? 'validationState' : 'errorState' : !files.length ? 'emptyState' : dirty ? 'readyState' : 'savedState'
  function report(failure: unknown) {
    setError(failure instanceof DraftError ? failure.key : 'assignments.storageError')
    setErrorFile(failure instanceof DraftError ? failure.filename : '')
  }
  async function select(incoming: File[], replaceId?: string) {
    if (!incoming.length || running.current || !loaded) return
    running.current = true; setBusy(true); setError('')
    try {
      const staged = await stageAssignmentFiles(files, incoming, replaceId)
      if (active.current) { setFiles(staged); setDirty(true) }
    } catch (failure) { if (active.current) report(failure) }
    finally { running.current = false; if (active.current) setBusy(false) }
  }
  async function save() {
    if (!target.identity || !loaded || running.current) return
    running.current = true; setBusy(true); setError('')
    try {
      const saved = await saveAssignmentDraft(target.identity, files, revision, owner)
      if (active.current) { setRevision(saved.revision); setSavedAt(saved.savedAt); setDirty(false) }
    } catch (failure) { if (active.current) report(failure) }
    finally { running.current = false; if (active.current) setBusy(false) }
  }
  function close() {
    if (running.current) return
    if (!dirty || window.confirm(t('assignments.discard'))) onClose()
  }
  return <Modal title={t('assignments.prepare')} className="assignment-preparation" onClose={close}>
    <p className="assignment-local-note">{t('assignments.localOnly')}</p>
    <AssignmentSubmissionPanel localState={localSubmissionState(files.length, loaded, Boolean(error || target.error))}>
    <dl className="assignment-details">
      <div><dt>{t('assignments.course')}</dt><dd>{courseTitle}</dd></div>
      <div><dt>{t('assignments.assignment')}</dt><dd>{activity.title}</dd></div>
      <div><dt><CalendarDays size={15} aria-hidden="true" />{t('assignments.deadline')}</dt><dd>{deadline.value ? date(deadline.value, deadline.dateOnly ? { dateStyle: 'long' } : { dateStyle: 'medium', timeStyle: 'short' }) : activity.deadlineText || t('assignments.noDeadline')}</dd></div>
      <div><dt>{t('assignments.officialLink')}</dt><dd>{officialUrl ? <a href={officialUrl} target="_blank" rel="noopener noreferrer">{officialUrl}<span className="sr-only">{t('elearning.newTab')}</span></a> : t('assignments.invalidLink')}</dd></div>
    </dl>
    {activity.deadlineText && !deadline.value && <p className="assignment-muted">{t('assignments.deadlineTextNote')}</p>}
    {deadline.past && <p className="assignment-warning" role="note">{t('assignments.pastDeadline')}</p>}
    <p className="assignment-warning">{t('assignments.unverifiedLimits')}</p>
    <p className="assignment-muted">{t('assignments.appLimits', { size: number(MAX_DRAFT_FILE_BYTES / 1024 / 1024), total: number(MAX_DRAFT_BYTES / 1024 / 1024), count: number(MAX_DRAFT_FILES) })}</p>
    <details className="assignment-formats"><summary>{t('assignments.allowedFormats')}</summary><p>{DRAFT_EXTENSIONS.map(value => value.toUpperCase()).join(', ')}</p></details>
    {target.error && <p role="alert" className="assignment-error">{t(target.error)}</p>}
    {loading ? <p role="status">{t('assignments.loading')}</p> : <p role="status" className="assignment-status">{t(`assignments.${status}`)}</p>}
    {savedAt && <p className="assignment-muted">{t('assignments.lastSaved', { time: date(savedAt, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>}
    {dirty && <p className="assignment-muted">{t('assignments.unsaved')}</p>}
    <button type="button" className="button secondary assignment-file-picker" disabled={loading || busy || !loaded} onClick={() => addInput.current?.click()}><Upload size={17} aria-hidden="true" />{t('assignments.selectFiles')}</button>
    <input className="sr-only" ref={addInput} id={inputId} type="file" multiple accept={draftAccept} disabled={loading || busy || !loaded} aria-label={t('assignments.selectFiles')} onChange={event => { const selected = Array.from(event.target.files || []); event.target.value = ''; void select(selected) }} />
    <input className="sr-only" ref={replaceInput} type="file" accept={draftAccept} disabled={loading || busy || !loaded} aria-label={t('assignments.replaceSelection')} onChange={event => { const selected = Array.from(event.target.files || []); event.target.value = ''; void select(selected, replacement.current) }} />
    <ul className="assignment-file-list" aria-label={t('assignments.files')}>
      {files.map(file => <li key={file.id}><FileText size={18} aria-hidden="true" /><div><strong>{file.name}</strong><span>{number(file.size / 1024, { maximumFractionDigits: 1 })} {t('documents.kb')}</span></div>
        <div className="assignment-file-actions"><button type="button" className="button secondary" disabled={busy} aria-label={t('assignments.downloadNamed', { name: file.name })} onClick={() => { try { downloadBlob(file.blob, file.name) } catch { setError('assignments.downloadError') } }}><Download size={14} aria-hidden="true" />{t('assignments.downloadCopy')}</button><button type="button" className="button secondary" disabled={busy} aria-label={t('assignments.replaceNamed', { name: file.name })} onClick={() => { replacement.current = file.id; replaceInput.current?.click() }}>{t('assignments.replace')}</button>
          <button type="button" className="button secondary" disabled={busy} aria-label={t('assignments.removeNamed', { name: file.name })} onClick={() => { setFiles(current => current.filter(item => item.id !== file.id)); setDirty(true); setError('') }}>{t('assignments.remove')}</button></div></li>)}
    </ul>
    {error && <p role="alert" className="assignment-error">{t(error, { name: errorFile })}</p>}
    {!loading && !loaded && target.identity && <button type="button" className="button secondary" onClick={() => setRetry(value => value + 1)}>{t('assignments.retry')}</button>}
    {busy && <p role="status">{t('assignments.working')}</p>}
    {!loading && !error && files.length > 0 && !dirty && officialUrl && <p className="assignment-ready">{t('assignments.readyState')}</p>}
    </AssignmentSubmissionPanel>
    <div className="document-modal-actions">
      <button type="button" className="button primary" disabled={loading || busy || !loaded || !dirty} onClick={() => void save()}><Save size={16} aria-hidden="true" />{t('assignments.save')}</button>
      {officialUrl ? <a className="button secondary" href={officialUrl} target="_blank" rel="noopener noreferrer">{t('assignments.open')}<ExternalLink size={15} aria-hidden="true" /><span className="sr-only">{t('elearning.newTab')}</span></a> : <button type="button" className="button secondary" disabled>{t('assignments.open')}</button>}
    </div>
    <p className="assignment-local-note">{t('assignments.manualHandoff')}</p>
  </Modal>
}

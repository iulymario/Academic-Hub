import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../auth/AuthContext'
import { Card } from '../ui'
import { courseKey } from '../../data/catalogPreferences'
import { courseSource } from '../../data/provenance'
import { IMPORT_JOURNAL, previewGuestImport, importGuestData } from '../../data/guestImport'
import type { GuestPreview, ImportProgress } from '../../data/guestImport'
import { workspaceStorage } from '../../data/workspace'

export default function GuestImport() {
  const { session } = useAuth(), { t } = useTranslation()
  const [owner] = useState(() => session?.user.id || ''), [preview, setPreview] = useState<GuestPreview>()
  const [selected, setSelected] = useState<string[]>([]), [personal, setPersonal] = useState(false), [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [progress, setProgress] = useState<ImportProgress>()
  const [unfinished] = useState(() => { try { const raw = workspaceStorage(owner).getItem(IMPORT_JOURNAL); return Boolean(raw && !JSON.parse(raw).committed) } catch { return true } })
  const cancelled = useRef(false), lock = useRef(false)
  useEffect(() => () => { cancelled.current = true }, [])
  return <Card className="guest-import-panel"><h2>{t('workspace.importTitle')}</h2><p className="muted">{t('workspace.importExplanation')}</p>
    {unfinished && <p role="status">{t('workspace.resume')}</p>}
    {!preview && <button className="button primary" disabled={busy} onClick={async () => {
      if (lock.current) return; lock.current = true; setBusy(true); setError('')
      try { const next = await previewGuestImport(); setPreview(next); setSelected(next.courses.filter(c => courseSource(c) === 'unitbv').map(courseKey)); setConfirm(false) }
      catch { setError('workspace.previewFailed') } finally { lock.current = false; setBusy(false) }
    }}>{t(busy ? 'account.working' : 'workspace.preview')}</button>}
    {preview && <><p>{t('workspace.previewCounts', { courses: preview.courses.length, files: preview.documents.length, drafts: preview.drafts.length })}</p>{preview.warning && <p role="alert">{t('workspace.recovered')}</p>}
      <fieldset disabled={busy}><legend>{t('workspace.chooseCourses')}</legend><div className="guest-import-list">{preview.courses.map(course => <label key={courseKey(course)}><input type="checkbox" checked={selected.includes(courseKey(course))} onChange={e => { setSelected(ids => e.target.checked ? [...ids, courseKey(course)] : ids.filter(id => id !== courseKey(course))); setConfirm(false) }} /><span>{course.title} <small>{t(`workspace.${courseSource(course)}`)}</small></span></label>)}</div>
      <details><summary>{t('workspace.linkedPreview')}</summary><ul>{preview.documents.filter(doc => selected.includes(doc.courseKey)).map(doc => <li key={doc.id}>{doc.name} ({doc.section})</li>)}{preview.drafts.filter(draft => preview.courses.some(course => selected.includes(courseKey(course)) && courseSource(course) === 'unitbv' && String(course.moodleId) === draft.courseId)).map(draft => <li key={draft.id}>{t('workspace.draftPreview', { id: draft.assignmentId })}: {draft.files.map(file => file.name).join(', ')}</li>)}</ul></details>
      <label className="guest-import-check"><input type="checkbox" checked={personal} onChange={e => { setPersonal(e.target.checked); setConfirm(false) }} />{t('workspace.personalChoice')}</label>
      <label className="guest-import-check"><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} />{t('workspace.confirmCopy')}</label></fieldset>
      <div className="account-actions"><button className="button secondary" disabled={busy} onClick={() => { setPreview(undefined); setProgress(undefined); setConfirm(false) }}>{t('workspace.reviewAgain')}</button><button className="button primary" disabled={busy || !confirm || !selected.length && !personal} onClick={async () => {
        if (lock.current) return; lock.current = true; cancelled.current = false; setBusy(true); setError('')
        try { const result = await importGuestData(owner, preview, selected, personal, setProgress, () => cancelled.current); if (!result.committed) setError('workspace.partial') }
        catch { setError('workspace.saveError') } finally { lock.current = false; setBusy(false); setConfirm(false) }
      }}>{t(busy ? 'account.working' : 'workspace.startImport')}</button>{busy && <button className="button secondary" onClick={() => { cancelled.current = true }}>{t('common.cancel')}</button>}</div>
    </>}
    {progress && <div aria-live="polite" role="status"><progress aria-label={t('workspace.importTitle')} max={progress.total} value={progress.completed} /><p>{t('workspace.progress', { done: progress.completed, total: progress.total, copied: progress.copied, reused: progress.reused })}</p>{progress.committed && <p>{t('workspace.importDone')}</p>}{progress.failed.length > 0 && <ul>{progress.failed.map((name, index) => <li key={index}>{name.startsWith('workspace.') ? t(name) : name}</li>)}</ul>}</div>}
    {error && <p role="alert" className="auth-error-summary">{t(error)}</p>}
  </Card>
}

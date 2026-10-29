import { workspaceStorage } from '../data/workspace'
import { useEffect, useRef, useState } from 'react'
import { emptySnapshot, isCourse, mergeCourses, readELearningStorage, saveELearningStorage } from '../data/elearningStorage'
import { demoELearningProvider } from '../providers/MockELearningProvider'
import { synchronizeProvider } from '../providers/synchronize'
import type { ELearningProvider, ELearningSnapshot, Faculty, SyncStatus } from '../types'

function load(storage: ReturnType<typeof workspaceStorage>) {
  try { return readELearningStorage(storage) }
  catch { return { snapshot: emptySnapshot(), warning: 'storage.unavailable' } }
}

export function useELearning(provider: ELearningProvider = demoELearningProvider) {
  // Startup restores local metadata only. Provider methods are called exclusively by the actions below.
  const [storage] = useState(workspaceStorage)
  const [initial] = useState(() => load(storage))
  const [snapshot, setSnapshot] = useState(initial.snapshot)
  const current = useRef(initial.snapshot)
  const [warning, setWarning] = useState(initial.warning)
  const [status, setStatus] = useState<SyncStatus>('idle')
  const [importingDemo, setImportingDemo] = useState(false)
  const [operationError, setOperationError] = useState(false)
  const [lastAction, setLastAction] = useState<'import' | 'sync' | 'preference' | null>(null)
  const [message, setMessage] = useState<{ key: string; values?: Record<string, number> } | null>(null)
  const running = useRef(false)
  useEffect(() => { const reload = () => { const next = load(storage); current.current = next.snapshot; setSnapshot(next.snapshot); setWarning(next.warning) }; window.addEventListener('academic-hub-workspace-updated', reload); return () => window.removeEventListener('academic-hub-workspace-updated', reload) }, [storage])

  const persist = (next: ELearningSnapshot) => {
    try { saveELearningStorage(storage, next) }
    catch { throw new Error('storage.saveError') }
    current.current = next
    setSnapshot(next); setWarning('')
  }
  const selectFaculty = (faculty: Faculty) => {
    if (running.current) return
    setLastAction('preference'); setOperationError(false)
    try {
      persist({ ...current.current, preferences: { faculty } })
      setMessage({ key: 'elearning.facultyChanged' })
    } catch { setOperationError(true); setMessage({ key: 'storage.saveError' }) }
  }
  const importDemo = async () => {
    if (running.current) return
    running.current = true; setImportingDemo(true); setLastAction('import'); setOperationError(false)
    setMessage({ key: 'elearning.loading' })
    try {
      const before = current.current
      const imported = await demoELearningProvider.listCourses(before.preferences)
      if (!Array.isArray(imported) || !imported.length || !imported.every(isCourse)) throw new Error('elearning.invalidData')
      const uniqueImported = mergeCourses([], imported)
      const courses = mergeCourses(before.courses, uniqueImported)
      const added = courses.length - before.courses.length
      persist({ ...before, courses, lastImportAt: new Date().toISOString() })
      setMessage({ key: 'elearning.success', values: { added, updated: uniqueImported.length - added } })
    } catch (error) {
      setOperationError(true)
      setMessage({ key: error instanceof Error && error.message === 'storage.saveError' ? 'elearning.saveError' :
        error instanceof Error && error.message === 'elearning.invalidData' ? 'elearning.invalidData' : 'elearning.error' })
    }
    finally { running.current = false; setImportingDemo(false) }
  }
  const syncNow = async () => {
    if (running.current) return
    running.current = true; setStatus('syncing'); setLastAction('sync'); setOperationError(false); setMessage({ key: 'sync.loading' })
    try {
      const before = current.current
      const result = await synchronizeProvider(provider, before.preferences, before.resources)
      const now = new Date().toISOString()
      const next: ELearningSnapshot = { ...before, courses: mergeCourses(before.courses, result.courses),
        resources: result.resources, lastImportAt: before.lastImportAt || now,
        lastSuccessfulSyncAt: now, lastSyncSummary: result.summary }
      // Commit metadata before publishing success; failed saves preserve the previous successful timestamp.
      persist(next); setStatus('success')
      setMessage({ key: 'sync.success', values: result.summary })
    } catch (error) {
      setStatus('error')
      setOperationError(true)
      setMessage({ key: error instanceof Error && error.message === 'storage.saveError' ? 'sync.saveError' : 'sync.error' })
    } finally { running.current = false }
  }
  return { snapshot, warning, status, importingDemo, message, operationError, lastAction, selectFaculty, importDemo, syncNow }
}

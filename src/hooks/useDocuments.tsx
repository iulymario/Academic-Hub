import { useWorkspaceLifetime } from './useWorkspaceLifetime'
import type { WorkspaceLifetime } from '../data/workspaceLifetime'
import { getWorkspace } from '../data/workspace'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Course, ELearningProvider, ELearningResource } from '../types'
import type { CourseDocument, DocumentSection } from '../types/documents'
import { courseKey } from '../data/catalogPreferences'
import { deleteDocument, getDocumentBlob, listDocuments, storeDocuments } from '../data/documentStorage'
import { allowedTypes, extensionOf, MAX_UPLOAD_BYTES, downloadBlob } from '../documents/files'
import { createCourseZip } from '../documents/createZip'
import { resourceDocument, resolveProviderDocument } from '../documents/providerResources'
import { demoELearningProvider } from '../providers/MockELearningProvider'

const noResources: ELearningResource[] = []
async function readInventory(resources: ELearningResource[], provider: ELearningProvider, owner: string) {
  const local = (await listDocuments(owner)).filter(doc => doc.origin !== 'provider')
  const documents = [...local, ...resources.map(resource => resourceDocument(resource, provider.mode))]
  const cached = await Promise.all(documents.map(async doc => {
    const blob = await getDocumentBlob(doc.id, owner)
    return blob && blob.size === doc.size ? doc.id : null
  }))
  const cachedSet = new Set(cached)
  const available = documents.map(doc => doc.origin === 'provider'
    ? resources.some(resource => resource.id === doc.resourceId && resource.courseKey === doc.courseKey && resource.providerId === provider.id && resource.downloadable) ? doc.id : null
    : cachedSet.has(doc.id) ? doc.id : null)

  return { documents, availableIds: available.filter((id): id is string => id !== null), cachedIds: cached.filter((id): id is string => id !== null) }
}

function useDocumentState(resources: ELearningResource[], provider: ELearningProvider) {
  const [owner] = useState(getWorkspace)
  const capture = useWorkspaceLifetime()
  const [documents, setDocuments] = useState<CourseDocument[]>([])
  const [availableIds, setAvailableIds] = useState<string[]>([])
  const [cachedIds, setCachedIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [message, setMessage] = useState<{ key: string; values?: Record<string, string | number> } | null>(null)
  const [error, setError] = useState('')
  const running = useRef(false)
  const refresh = async (lifetime: WorkspaceLifetime) => {
    lifetime.check()
    const inventory = await readInventory(resources, provider, owner)
    lifetime.check()
    setDocuments(inventory.documents)
    setAvailableIds(inventory.availableIds); setCachedIds(inventory.cachedIds)
    return inventory.documents
  }
  useEffect(() => {
    let active = true
    const lifetime = capture()
    setLoading(true)
    readInventory(resources, provider, owner).then(inventory => {
      if (active && lifetime?.active()) { setDocuments(inventory.documents); setAvailableIds(inventory.availableIds); setCachedIds(inventory.cachedIds) }
    })
      .catch(() => { if (active && lifetime?.active()) setError('documents.storageError') })
      .finally(() => { if (active && lifetime?.active()) setLoading(false) })
    return () => { active = false }
  }, [resources, provider])
  useEffect(() => {
    let active = true
    const lifetime = capture()
    const reload = () => { readInventory(resources, provider, owner).then(inventory => {
      if (active && lifetime?.active()) { setDocuments(inventory.documents); setAvailableIds(inventory.availableIds); setCachedIds(inventory.cachedIds) }
    }).catch(() => { if (active && lifetime?.active()) setError('documents.storageError') }) }
    let channel: BroadcastChannel | null = null
    try { if (typeof BroadcastChannel !== 'undefined') channel = new BroadcastChannel('academic-hub-documents') } catch { /* Same-tab refresh remains available. */ }
    if (channel) channel.onmessage = reload
    window.addEventListener('academic-hub-documents-updated', reload)
    return () => { active = false; channel?.close(); window.removeEventListener('academic-hub-documents-updated', reload) }
  }, [resources, provider])

  const resolveBlob = useCallback(async (doc: CourseDocument) => {
    const lifetime = capture()
    if (!lifetime) throw new DOMException('Workspace closed', 'AbortError')
    lifetime.check()
    // Non-abortable providers may finish caching in the captured owner; their bytes must not escape a closed UI.
    const blob = await resolveProviderDocument(doc, resources, provider, owner)
    lifetime.check()
    return blob
  }, [resources, provider, owner, capture])

  const run = async (action: (lifetime: WorkspaceLifetime) => Promise<void>) => {
    const lifetime = capture()
    if (running.current || !lifetime?.active()) return
    running.current = true; setBusy(true); setError(''); setMessage(null)
    try { await action(lifetime); lifetime.check(); return true }
    catch (failure) {
      if (!lifetime.active()) return
      const key = failure instanceof Error && failure.message.startsWith('documents.') ? failure.message : 'documents.storageError'
      setError(key)
      return false
    } finally { running.current = false; if (lifetime.active()) { setBusy(false); setProgress(null) } }
  }
  const upload = (course: Course, section: DocumentSection, files: File[]) => run(async lifetime => {
    if (!files.length) return
    for (const file of files) {
      if (!allowedTypes[extensionOf(file.name)]) throw new Error('documents.invalidType')
      if (file.size > MAX_UPLOAD_BYTES) throw new Error('documents.tooLarge')
    }
    await storeDocuments(files.map(file => ({ metadata: {
      id: crypto.randomUUID(), courseKey: courseKey(course), section, name: file.name,
      size: file.size, mime: allowedTypes[extensionOf(file.name)], origin: 'upload', createdAt: new Date().toISOString(),
    }, blob: file })), owner)
    await refresh(lifetime)
    setMessage({ key: 'documents.uploaded', values: { count: files.length } })
  })
  const remove = (doc: CourseDocument) => run(async lifetime => {
    if (doc.origin !== 'upload') return
    await deleteDocument(doc.id, owner); await refresh(lifetime); setMessage({ key: 'documents.deleted', values: { name: doc.name } })
  })
  const addDemo = (course: Course) => run(async lifetime => {
    const id = `demo:${courseKey(course)}:guide-v1`
    if (documents.some(doc => doc.id === id)) return
    const blob = new Blob([`Academic Hub — DOCUMENT DEMONSTRATIV / DEMO DOCUMENT\n\n${course.title}\n\nAcest fișier este un exemplu local, nu material oficial UNITBV.\nThis file is a local example, not official UNITBV material.\n`], { type: 'text/plain' })
    await storeDocuments([{ metadata: { id, courseKey: courseKey(course), section: 'general', name: 'Ghid demonstrativ.txt', mime: 'text/plain', size: blob.size, origin: 'demo', createdAt: new Date().toISOString() }, blob }], owner)
    await refresh(lifetime); setMessage({ key: 'documents.demoAdded' })
  })
  const download = (doc: CourseDocument) => run(async lifetime => {
    const blob = await resolveBlob(doc)
    lifetime.check()
    if (!blob || blob.size !== doc.size) throw new Error('documents.unavailable')
    try { downloadBlob(new Blob([blob], { type: doc.mime }), doc.name) } catch { throw new Error('documents.downloadError') }
    await refresh(lifetime)
    setMessage({ key: 'documents.downloadStarted' })
  })
  const downloadZip = (courses: Course[], selected?: string[]) => run(async lifetime => {
    setProgress(0)
    // Re-read metadata to include committed files and respect deletions in another tab.
    const fresh = await refresh(lifetime)
    const files = selected ? fresh.filter(doc => selected.includes(doc.id)) : fresh
    let result: Awaited<ReturnType<typeof createCourseZip>>
    const failures: string[] = []
    const resolveZipBlob = async (id: string) => {
      const doc = files.find(item => item.id === id)
      if (!doc) return undefined
      try { lifetime.check(); const blob = await resolveBlob(doc); lifetime.check(); return blob }
      catch (error) {
        // Missing/denied downloads can be omitted, but storage and size errors must remain visible.
        if (error instanceof Error && ['documents.resourceDenied', 'documents.resourceFailed'].includes(error.message)) {
          failures.push(doc.name); return undefined
        }
        throw error
      }
    }
    try { result = await createCourseZip(courses, files, resolveZipBlob, value => { if (lifetime.active()) setProgress(value) }, lifetime.check) }
    catch (failure) { throw new Error(failure instanceof Error && failure.message.startsWith('documents.') ? failure.message : 'documents.zipError') }
    lifetime.check()
    const notFound = selected ? selected.filter(id => !fresh.some(doc => doc.id === id)).length : 0
    if (!result.bytes) { setMessage({ key: failures.length ? 'documents.resourceNone' : result.missing.length || notFound ? 'documents.noAvailable' : 'documents.noFiles' }); return }
    try { downloadBlob(new Blob([result.bytes], { type: 'application/zip' }), `${courses.length === 1 ? courses[0].title : 'Academic Hub'} ZIP.zip`) }
    catch { throw new Error('documents.downloadError') }
    setMessage({ key: failures.length ? 'documents.resourcePartial' : result.missing.length || notFound ? 'documents.zipPartial' : 'documents.zipStarted', values: { count: result.included, skipped: result.missing.length + notFound } })
  })
  return { documents, availableIds, cachedIds, loading, busy, progress, message, error, upload, remove, addDemo, download, downloadZip, resolveBlob }
}

const DocumentContext = createContext<ReturnType<typeof useDocumentState> | null>(null)
export function DocumentProvider({ children, resources = noResources, provider = demoELearningProvider }: { children: ReactNode; resources?: ELearningResource[]; provider?: ELearningProvider }) {
  const value = useDocumentState(resources, provider)
  return <DocumentContext.Provider value={value}>{children}</DocumentContext.Provider>
}
export function useDocuments() {
  const value = useContext(DocumentContext)
  if (!value) throw new Error('DocumentProvider is required')
  return value
}

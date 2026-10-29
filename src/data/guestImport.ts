import { blobBytes } from '../documents/files'
import { sha256 } from '../documents/unitbvDocuments'
import { GUEST, workspaceStorage, writeWorkspaceBatch } from './workspace'
import { mergeBrowserSections } from './browserSections'
import { BROWSER_COURSES_KEY, browserCatalog, readBrowserCourses } from './browserCourseImport'
import { ELEARNING_STORAGE_KEY, readELearningStorage, mergeCourses } from './elearningStorage'
import { CATALOG_STORAGE_KEY, courseKey, readCatalogPreferences } from './catalogPreferences'
import { courses as fixtures } from './mock'
import { courseSource } from './provenance'
import { courseDeadlines, PLANNER_KEY, readPlanner } from './plannerStorage'
import { getDocumentBlob, listDocuments, storeDocuments } from './documentStorage'
import { copyDraftIfAbsent, listAssignmentDrafts } from './assignmentDraftStorage'

export const IMPORT_JOURNAL = 'academic-hub-guest-import-v1'
export async function previewGuestImport() {
  const storage = workspaceStorage(GUEST), browser = readBrowserCourses(storage), learning = readELearningStorage(storage), catalog = readCatalogPreferences(storage)
  const courses = mergeCourses(mergeCourses(fixtures, learning.snapshot.courses), browserCatalog(browser.snapshot))
  const documents = await listDocuments(GUEST), drafts = await listAssignmentDrafts(GUEST), planner = readPlanner(GUEST)
  return { courses, documents, drafts, planner, browser: browser.snapshot, learning: learning.snapshot,
    catalog: catalog.preferences, warning: Boolean(browser.warning || learning.warning || catalog.warning) }
}
export type GuestPreview = Awaited<ReturnType<typeof previewGuestImport>>
export interface ImportProgress { completed: number; total: number; copied: number; reused: number; failed: string[]; committed: boolean }
const mergeById = <T extends { id: string }>(incoming: T[], existing: T[]) => [...new Map([...incoming, ...existing].map(v => [v.id, v])).values()]
/** Assets commit idempotently first; one atomic localStorage envelope publishes all linked metadata last.
 * Failed/interrupted runs may leave isolated account assets, never change Guest or replace account drafts.
 */
async function copyGuestData(owner: string, preview: GuestPreview, selected: string[], personal: boolean,
  onProgress: (progress: ImportProgress) => void, cancelled: () => boolean = () => false): Promise<ImportProgress> {
  if (!owner || owner === GUEST) throw new Error('workspace.accountRequired')
  const keys = new Set(selected), courses = preview.courses.filter(c => keys.has(courseKey(c)))
  const ids = new Set(courses.filter(c => courseSource(c) === 'unitbv').map(c => String(c.moodleId)))
  const documents = preview.documents.filter(v => keys.has(v.courseKey)), drafts = preview.drafts.filter(v => ids.has(v.courseId))
  const result: ImportProgress = { completed: 0, total: documents.length + drafts.length + 1, copied: 0, reused: 0, failed: [], committed: false }
  const storage = workspaceStorage(owner)
  const emit = () => onProgress({ ...result, failed: [...result.failed] })
  const journal = () => storage.setItem(IMPORT_JOURNAL, JSON.stringify({ version: 1, selected, personal, ...result, updatedAt: new Date().toISOString() }))
  journal(); emit()
  const existing = await listDocuments(owner)
  for (const doc of documents) {
    if (cancelled()) { result.failed.push('workspace.cancelled'); break }
    try {
      const prior = existing.find(v => v.id === doc.id), cached = prior && await getDocumentBlob(doc.id, owner)
      const cacheValid = prior && cached?.size === prior.size && (!prior.sha256 || await sha256(await blobBytes(cached)) === prior.sha256)
      if (prior && cacheValid) {
        if (prior.size !== doc.size || prior.name !== doc.name || prior.sha256 && doc.sha256 && prior.sha256 !== doc.sha256) throw new Error('workspace.conflict')
        result.reused++
      }
      else {
        const blob = await getDocumentBlob(doc.id, GUEST)
        if (!blob || blob.size !== doc.size) throw new Error('workspace.missingFile')
        if (doc.sha256 && await sha256(await blobBytes(blob)) !== doc.sha256) throw new Error('workspace.changedFile')
        // A conflicting account record is never overwritten by a guest copy.
        if (prior && JSON.stringify(prior) !== JSON.stringify(doc)) throw new Error('workspace.conflict')
        await storeDocuments([{ metadata: doc, blob }], owner); result.copied++
      }
    } catch (error) { result.failed.push(doc.name); if (error instanceof Error && error.message.startsWith('workspace.')) result.failed.push(error.message) }
    result.completed++; emit()
  }
  for (const draft of drafts) {
    if (cancelled()) { if (!result.failed.includes('workspace.cancelled')) result.failed.push('workspace.cancelled'); break }
    try { if (await copyDraftIfAbsent(draft, owner)) result.copied++; else result.reused++ }
    catch { result.failed.push(`assignment:${draft.assignmentId}`) }
    result.completed++; emit()
  }
  if (cancelled() && !result.failed.includes('workspace.cancelled')) result.failed.push('workspace.cancelled')
  if (!result.failed.length && !cancelled()) {
    try {
      const browser = readBrowserCourses(storage), learning = readELearningStorage(storage), catalog = readCatalogPreferences(storage), planner = readPlanner(owner)
      if (browser.warning || learning.warning || catalog.warning) throw new Error('workspace.corrupt')
      const selectedBrowser = preview.browser.records.filter(record => courses.some(c => c.originalCourseUrl?.url === record.url))
      // Existing account metadata wins; guest import is a copy, not synchronization/overwrite.
      const records = [...new Map([...selectedBrowser, ...browser.snapshot.records.map(record => {
        const guest = selectedBrowser.find(v => v.url === record.url)
        return guest ? { ...guest, ...record, sections: mergeBrowserSections(guest.sections || [], record.sections || []) } : record
      })].map(v => [v.url, v])).values()]
      const nonBrowser = courses.filter(c => c.sourcePlatform.id !== 'unitbv-browser')
      const resources = [...new Map([...preview.learning.resources.filter(r => keys.has(r.courseKey)), ...learning.snapshot.resources].map(v => [`${v.providerId}:${v.id}`, v])).values()]
      const tasks = preview.planner.tasks.filter(v => v.courseKey && keys.has(v.courseKey) || personal && ['personal', 'unknown'].includes(v.source || 'unknown'))
      const deadlines = courseDeadlines(courses)
      writeWorkspaceBatch(owner, {
        [BROWSER_COURSES_KEY]: JSON.stringify({ ...browser.snapshot, records, importedAt: browser.snapshot.importedAt || preview.browser.importedAt }),
        [ELEARNING_STORAGE_KEY]: JSON.stringify({ ...learning.snapshot, courses: mergeCourses(nonBrowser, learning.snapshot.courses), resources }),
        [CATALOG_STORAGE_KEY]: JSON.stringify({ ...catalog.preferences, sort: storage.getItem(CATALOG_STORAGE_KEY) === null ? preview.catalog.sort : catalog.preferences.sort, favorites: [...new Set([...catalog.preferences.favorites, ...preview.catalog.favorites.filter(k => keys.has(k))])] }),
        [PLANNER_KEY]: JSON.stringify({ version: 1, tasks: mergeById(tasks, planner.tasks), deadlines: mergeById([...preview.planner.deadlines.filter(v => keys.has(v.courseKey)), ...deadlines], planner.deadlines) }),
        [IMPORT_JOURNAL]: JSON.stringify({ version: 1, selected, personal, ...result, completed: result.total, committed: true, updatedAt: new Date().toISOString() }),
      })
      result.committed = true; result.completed = result.total
      try { window.dispatchEvent(new Event('academic-hub-workspace-updated')); window.dispatchEvent(new Event('academic-hub-documents-updated')) } catch { /* Durable metadata commit remains successful; reopening rereads it. */ }
    } catch { result.failed.push('workspace.publishFailed') }
  }
  if (!result.committed) { try { journal() } catch { result.failed.push('workspace.journalFailed') } }
  emit(); return result
}

const queues = new Map<string, Promise<unknown>>()
export async function importGuestData(...args: Parameters<typeof copyGuestData>): Promise<ImportProgress> {
  const [owner] = args
  const run = () => copyGuestData(...args)
  if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request(`academic-hub-import:${owner}`, run)
  const previous = queues.get(owner) || Promise.resolve()
  const current = previous.catch(() => {}).then(run); queues.set(owner, current)
  try { return await current } finally { if (queues.get(owner) === current) queues.delete(owner) }
}

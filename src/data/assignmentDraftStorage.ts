import { getWorkspace, workspaceDatabase } from './workspace'
import type { AssignmentDraft, AssignmentDraftFile, AssignmentIdentity } from '../types/assignmentDrafts'
import { assignmentIdentity, DraftError, draftFileId, filenameKey, hashDraftBytes, validateDraftFile, validateDraftList } from '../assignments/drafts'

// Separate database by design: course document/ZIP queries can never return draft files.
export const ASSIGNMENT_DB_NAME = 'academic-hub-assignment-drafts'
async function database(owner: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let blocked = false
    const request = indexedDB.open(workspaceDatabase(ASSIGNMENT_DB_NAME, owner), 1)
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'id' })
    request.onerror = () => reject(new DraftError('assignments.storageError'))
    request.onblocked = () => { blocked = true; reject(new DraftError('assignments.storageError')) }
    request.onsuccess = () => {
      if (blocked) { request.result.close(); return }
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
  })
}
function validateIdentity(identity: AssignmentIdentity) {
  const actual = assignmentIdentity(`https://elearning.unitbv.ro/course/view.php?id=${identity.courseId}`, { type: 'assignment', url: identity.assignmentUrl })
  if (actual.id !== identity.id || actual.courseId !== identity.courseId || actual.assignmentId !== identity.assignmentId || actual.assignmentUrl !== identity.assignmentUrl) throw new DraftError('assignments.invalidLink')
}
function validateFiles(files: AssignmentDraftFile[]) {
  if (!Array.isArray(files)) throw new DraftError('assignments.corrupt')
  const ids = new Set(), names = new Set()
  for (const file of files) {
    if (!file || typeof file.name !== 'string' || typeof file.mime !== 'string' || typeof file.sha256 !== 'string' || typeof file.id !== 'string') throw new DraftError('assignments.corrupt')
    validateDraftFile({ ...file, type: file.mime })
    if (!(file.blob instanceof Blob) || file.blob.size !== file.size || !/^[a-f0-9]{64}$/.test(file.sha256) || file.id !== draftFileId(file.name, file.sha256) || ids.has(file.id) || names.has(filenameKey(file.name))) throw new DraftError('assignments.corrupt')
    ids.add(file.id); names.add(filenameKey(file.name))
  }
  validateDraftList(files)
}
function validateStored(value: unknown, identity: AssignmentIdentity): AssignmentDraft {
  try {
    const draft = value as AssignmentDraft
    if (!draft || draft.version !== 1 || !Number.isSafeInteger(draft.revision) || draft.revision < 1 || typeof draft.savedAt !== 'string' || !Number.isFinite(Date.parse(draft.savedAt))) throw new Error('Schema')
    validateIdentity(draft)
    if (draft.id !== identity.id || draft.courseId !== identity.courseId || draft.assignmentId !== identity.assignmentId || draft.assignmentUrl !== identity.assignmentUrl) throw new Error('Identity')
    validateFiles(draft.files)
    return draft
  } catch { throw new DraftError('assignments.corrupt') }
}
export async function loadAssignmentDraft(identity: AssignmentIdentity, owner = getWorkspace()): Promise<AssignmentDraft | undefined> {
  validateIdentity(identity)
  const db = await database(owner)
  try {
    return await new Promise<AssignmentDraft | undefined>((resolve, reject) => {
      const tx = db.transaction('drafts', 'readonly'), request = tx.objectStore('drafts').get(identity.id)
      tx.oncomplete = () => { try { resolve(request.result === undefined ? undefined : validateStored(request.result, identity)) } catch (error) { reject(error) } }
      tx.onabort = tx.onerror = () => reject(new DraftError('assignments.storageError'))
    })
  } finally { db.close() }
}
/** One atomic record contains metadata + bytes. Revision checks prevent silently overwriting another tab. */
export async function saveAssignmentDraft(identity: AssignmentIdentity, files: AssignmentDraftFile[], revision: number, owner = getWorkspace()): Promise<AssignmentDraft> {
  if (!Number.isSafeInteger(revision) || revision < 0) throw new DraftError('assignments.conflict')
  validateIdentity(identity); validateFiles(files)
  for (const file of files) if (await hashDraftBytes(file.blob) !== file.sha256) throw new DraftError('assignments.corrupt')
  const db = await database(owner)
  try {
    return await new Promise<AssignmentDraft>((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite'), store = tx.objectStore('drafts'), request = store.get(identity.id)
      let result: AssignmentDraft, failure: unknown
      request.onsuccess = () => {
        try {
          const previous = request.result === undefined ? undefined : validateStored(request.result, identity)
          if ((previous?.revision || 0) !== revision) throw new DraftError('assignments.conflict')
          result = { ...identity, version: 1, revision: revision + 1, savedAt: new Date().toISOString(), files }
          store.put(result)
        } catch (error) { failure = error; tx.abort() }
      }
      tx.oncomplete = () => resolve(result)
      tx.onabort = tx.onerror = () => reject(failure || new DraftError('assignments.storageError'))
    })
  } finally { db.close() }
}

export async function listAssignmentDrafts(owner = getWorkspace()): Promise<AssignmentDraft[]> {
  const db = await database(owner)
  try { return await new Promise((resolve, reject) => {
    const tx = db.transaction('drafts', 'readonly'), request = tx.objectStore('drafts').getAll()
    tx.oncomplete = () => { try { resolve(request.result.map(value => validateStored(value, value))) } catch (e) { reject(e) } }
    tx.onerror = tx.onabort = () => reject(new DraftError('assignments.storageError'))
  }) } finally { db.close() }
}
export async function copyDraftIfAbsent(draft: AssignmentDraft, owner: string): Promise<boolean> {
  validateStored(draft, draft)
  const db = await database(owner)
  try { return await new Promise((resolve, reject) => {
    const tx = db.transaction('drafts', 'readwrite'), store = tx.objectStore('drafts'), request = store.get(draft.id)
    let copied = false
    request.onsuccess = () => { try { if (request.result === undefined) { store.put(draft); copied = true } else validateStored(request.result, draft) } catch { tx.abort() } }
    tx.oncomplete = () => resolve(copied)
    tx.onerror = tx.onabort = () => reject(new DraftError('assignments.storageError'))
  }) } finally { db.close() }
}

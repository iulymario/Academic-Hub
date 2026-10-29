import { courseIdentity } from '../../extension/validation.js'
import { browserActivityLink } from '../data/browserSections'
import { blobBytes, extensionOf, safeFilename, MAX_UPLOAD_BYTES } from '../documents/files'
import type { AssignmentIdentity, AssignmentDraftFile } from '../types/assignmentDrafts'

// Application safeguards only; never represented as Moodle's official constraints.
export const MAX_DRAFT_FILE_BYTES = MAX_UPLOAD_BYTES
export const MAX_DRAFT_BYTES = 100 * 1024 * 1024
export const MAX_DRAFT_FILES = 20
export const DRAFT_EXTENSIONS = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'odt', 'ods', 'odp', 'txt', 'csv', 'md', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'zip', '7z', 'rar', 'gz', 'tar', 'tgz', 'c', 'cpp', 'h', 'java', 'py', 'r', 'sql', 'ipynb']
export const draftAccept = DRAFT_EXTENSIONS.map(extension => `.${extension}`).join(',')
export const filenameKey = (name: string) => name.normalize('NFKC').toLowerCase()
export class DraftError extends Error {
  constructor(public key: string, public filename = '') { super(key) }
}
export function assignmentIdentity(courseUrl: string | undefined, activity: { type: string; url?: string }): AssignmentIdentity {
  if (activity.type !== 'assignment') throw new DraftError('assignments.invalidLink')
  let link
  try { link = browserActivityLink(activity.url || '') } catch { throw new DraftError('assignments.invalidLink') }
  if (link.module !== 'assign') throw new DraftError('assignments.invalidLink')
  let course
  try { course = courseIdentity(courseUrl) } catch { throw new DraftError('assignments.invalidCourse') }
  const assignmentId = new URL(link.url).searchParams.get('id')!
  return { id: `unitbv:${course.id}:assign:${assignmentId}`, courseId: course.id, assignmentId, assignmentUrl: link.url }
}
export function validateDraftFile(file: { name: string; size: number; type?: string }) {
  if (!file.name || file.name !== safeFilename(file.name) || file.name.includes('..') || !DRAFT_EXTENSIONS.includes(extensionOf(file.name))) throw new DraftError('assignments.invalidFile', file.name)
  if (!Number.isSafeInteger(file.size) || file.size <= 0) throw new DraftError('assignments.emptyFile', file.name)
  if (file.size > MAX_DRAFT_FILE_BYTES) throw new DraftError('assignments.tooLarge', file.name)
  // Files are opaque data, never previewed/executed. Reject explicitly active/executable MIME types too.
  if (/^(?:text\/(?:html|javascript)|application\/(?:xhtml\+xml|javascript|x-msdownload|x-dosexec)|image\/svg\+xml)(?:;|$)/i.test(file.type || '')) throw new DraftError('assignments.invalidFile', file.name)
}
export async function hashDraftBytes(blob: Blob): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blobBytes(blob)))].map(value => value.toString(16).padStart(2, '0')).join('')
}
export function draftFileId(name: string, hash: string) { return `${hash}:${encodeURIComponent(filenameKey(name))}` }
export function validateDraftList(files: AssignmentDraftFile[]) {
  if (files.length > MAX_DRAFT_FILES) throw new DraftError('assignments.tooMany')
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_DRAFT_BYTES) throw new DraftError('assignments.totalTooLarge')
}
/** Entire selection succeeds or fails. Same-name reselection replaces rather than accumulating duplicates. */
export async function stageAssignmentFiles(existing: AssignmentDraftFile[], incoming: File[], replaceId?: string) {
  if (!incoming.length) return existing
  const staged = new Map(existing.filter(file => file.id !== replaceId).map(file => [filenameKey(file.name), file]))
  for (const file of incoming) validateDraftFile(file)
  // Bound work before reading any large file bytes.
  const projected = new Map([...staged].map(([name, file]) => [name, file.size]))
  for (const file of incoming) projected.set(filenameKey(file.name), file.size)
  if (projected.size > MAX_DRAFT_FILES) throw new DraftError('assignments.tooMany')
  if ([...projected.values()].reduce((sum, size) => sum + size, 0) > MAX_DRAFT_BYTES) throw new DraftError('assignments.totalTooLarge')
  for (const file of incoming) {
    const hash = await hashDraftBytes(file)
    staged.set(filenameKey(file.name), { id: draftFileId(file.name, hash), name: file.name, mime: file.type || 'application/octet-stream', size: file.size, sha256: hash, blob: file.slice() })
  }
  return [...staged.values()]
}

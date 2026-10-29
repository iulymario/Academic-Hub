import { getWorkspace, workspaceStorage } from '../data/workspace'
import { documentManifest, MAX_DOCUMENT_BYTES } from '../../extension/document-contract.js'
import type { DownloadManifest } from '../../extension/document-contract.js'
import { readBrowserCourses } from '../data/browserCourseImport'
import { getDocumentBlob, listDocuments, storeDocuments } from '../data/documentStorage'
import { blobBytes } from './files'
import type { CourseDocument } from '../types/documents'

export { documentManifest }
export type { DownloadManifest }
export async function sha256(bytes: ArrayBuffer) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('')
}
export function assertKnownResource(manifest: DownloadManifest, owner = getWorkspace()) {
  const course = readBrowserCourses(workspaceStorage(owner)).snapshot.records.find(value => value.url === manifest.courseUrl)
  const section = course?.sections?.find(value => value.id === manifest.sectionId)
  if (!section?.activities.some(activity => activity.type === 'file' && activity.url === manifest.resourceUrl && activity.parentFolderUrl === manifest.parentFolderUrl)) throw new Error('unitbvDownload.unknownResource')
}
/** Atomic replacement under a stable course/resource ID. No upload or demo document is overwritten. */
export async function saveUNITBVDocument(input: unknown, blob: Blob, owner = getWorkspace()) {
  let manifest: DownloadManifest
  try { manifest = documentManifest(input) } catch { throw new Error('unitbvDownload.invalid') }
  assertKnownResource(manifest, owner)
  if (!(blob instanceof Blob) || blob.size !== manifest.size || blob.size > MAX_DOCUMENT_BYTES) throw new Error('unitbvDownload.invalid')
  const bytes = await blobBytes(blob)
  if (await sha256(bytes) !== manifest.sha256) throw new Error('unitbvDownload.invalid')
  const resourceHash = await sha256(new TextEncoder().encode(manifest.resourceUrl).buffer)
  const id = `unitbv-file:${manifest.courseId}:${resourceHash}`, key = `unitbv-browser:unitbv-visible-${manifest.courseId}`
  try {
    const existing = (await listDocuments(owner)).find(document => document.id === id)
    if (existing && (existing.origin !== 'unitbv' || existing.courseKey !== key)) throw new Error('unitbvDownload.invalid')
    if (existing?.sha256 === manifest.sha256 && existing.name === manifest.name && existing.mime === manifest.mime &&
        existing.sourceSectionId === manifest.sectionId && existing.sourceSectionTitle === manifest.sectionTitle) {
      const previous = await getDocumentBlob(id, owner)
      if (previous?.size === manifest.size && await sha256(await blobBytes(previous)) === manifest.sha256) return { document: existing, unchanged: true }
    }
    const document: CourseDocument = { id, courseKey: key, section: 'general', name: manifest.name, mime: manifest.mime, size: manifest.size,
      origin: 'unitbv', createdAt: existing?.createdAt || new Date().toISOString(), resourceId: manifest.resourceUrl,
      sourceSectionId: manifest.sectionId, sourceSectionTitle: manifest.sectionTitle, sha256: manifest.sha256, downloadedAt: new Date().toISOString() }
    await storeDocuments([{ metadata: document, blob }], owner)
    // UI notification failure cannot undo a committed IndexedDB transaction.
    try { window.dispatchEvent(new Event('academic-hub-documents-updated')) } catch { /* Reopen the course to reread storage. */ }
    try {
      const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('academic-hub-documents') : null
      try { channel?.postMessage('refresh') } finally { channel?.close() }
    } catch { /* Cross-tab refresh is optional; persisted bytes remain available. */ }
    return { document, unchanged: false }
  } catch (error) { if (error instanceof Error && error.message.startsWith('unitbvDownload.')) throw error; throw new Error('unitbvDownload.storage') }
}

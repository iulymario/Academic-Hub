import { getWorkspace } from '../data/workspace'
import type { ELearningProvider, ELearningResource } from '../types'
import type { CourseDocument } from '../types/documents'
import { getDocumentBlob, listDocuments, storeDocuments } from '../data/documentStorage'
import { ResourceDownloadError, resourceDocumentId } from '../providers/resources'
import { MAX_ZIP_BYTES } from './files'

export function resourceDocument(resource: ELearningResource, mode: ELearningProvider['mode']): CourseDocument {
  return { id: resourceDocumentId(resource), courseKey: resource.courseKey, section: resource.section,
    name: resource.name, mime: resource.mime || 'application/octet-stream', size: resource.size, origin: 'provider',
    createdAt: resource.updatedAt, resourceId: resource.id, providerId: resource.providerId,
    resourceUpdatedAt: resource.updatedAt, providerMode: mode }
}

/** Called only by an explicit file/ZIP/preview action, never during metadata sync or startup. */
export async function resolveProviderDocument(doc: CourseDocument, resources: ELearningResource[], provider: ELearningProvider, owner = getWorkspace()): Promise<Blob | undefined> {
  if (doc.origin !== 'provider') return getDocumentBlob(doc.id, owner)
  const resource = resources.find(item => resourceDocumentId(item) === doc.id)
  if (!resource || !resource.downloadable || resource.providerId !== provider.id) throw new Error('documents.resourceDenied')
  if (resource.size > MAX_ZIP_BYTES) throw new Error('documents.zipTooLarge')
  const cached = (await listDocuments(owner)).find(item => item.id === doc.id)
  if (cached?.resourceUpdatedAt && Date.parse(cached.resourceUpdatedAt) === Date.parse(resource.updatedAt) && cached.size === resource.size) {
    const blob = await getDocumentBlob(doc.id, owner)
    if (blob && blob.size === resource.size) return blob
  }
  let blob: Blob
  try { blob = await provider.downloadResource(resource.id) }
  catch (error) { throw new Error(error instanceof ResourceDownloadError && error.code === 'inaccessible' ? 'documents.resourceDenied' : 'documents.resourceFailed') }
  if (!(blob instanceof Blob) || blob.size !== resource.size) throw new Error('documents.resourceFailed')
  // Cache provider bytes separately from localStorage metadata, without touching student uploads.
  await storeDocuments([{ metadata: doc, blob }], owner)
  return blob
}

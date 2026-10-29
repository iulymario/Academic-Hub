import type { ELearningResource } from '../types/index.ts'
import { documentSections } from '../types/documents.ts'

export const resourceKey = (resource: ELearningResource) => JSON.stringify([resource.providerId, resource.courseId, resource.id])
export const resourceDocumentId = (resource: ELearningResource) => `provider:${resourceKey(resource)}`

/** Persist only metadata fields: never opaque provider payloads or binary/credential fields. */
export function normalizeResource(resource: ELearningResource): ELearningResource {
  return { id: resource.id, providerId: resource.providerId, courseId: resource.courseId, courseKey: resource.courseKey,
    name: resource.name, section: resource.section, mime: resource.mime, size: resource.size,
    updatedAt: new Date(resource.updatedAt).toISOString(), downloadable: resource.downloadable }
}

export function isResource(value: unknown): value is ELearningResource {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return ['id', 'providerId', 'courseId', 'courseKey', 'name', 'mime', 'updatedAt'].every(key => typeof item[key] === 'string' && item[key] !== '') &&
    typeof item.size === 'number' && Number.isSafeInteger(item.size) && item.size >= 0 &&
    Number.isFinite(Date.parse(String(item.updatedAt))) && typeof item.downloadable === 'boolean' &&
    documentSections.some(section => section === item.section)
}

export class ResourceDownloadError extends Error {
  readonly code: 'inaccessible' | 'failed'
  constructor(code: 'inaccessible' | 'failed') { super(code); this.code = code }
}

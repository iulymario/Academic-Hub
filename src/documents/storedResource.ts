import type { CourseDocument } from '../types/documents'

/** Exact association, never a title/filename match or a synthesized resource URL. */
export function storedResource(documents: CourseDocument[], availableIds: string[], courseKey: string, resourceUrl?: string) {
  if (!resourceUrl) return undefined
  return documents.find(document => document.origin === 'unitbv' && document.courseKey === courseKey &&
    document.resourceId === resourceUrl && availableIds.includes(document.id))
}

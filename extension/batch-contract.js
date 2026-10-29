import { normalizeCourses } from './protocol.js'
import { courseIdentity } from './validation.js'
import { fileResource } from './document-contract.js'
export const BATCH_TTL = 60 * 60 * 1000
export const MAX_BATCH_FILES = 100
export const BATCH_ERRORS = ['batchBusy', 'batchExpired', 'batchInvalid', 'batchNoTab', 'batchLimit', 'batchCancelled']
/** Same shared metadata schema; types, not filename suffixes, determine eligibility. */
export function batchPlan(input) {
  const course = normalizeCourses([input])[0], identity = courseIdentity(course.url)
  if (!Array.isArray(course.sections)) throw new Error('batchInvalid')
  const items = [], rejected = []
  for (const section of course.sections) for (const activity of section.activities) {
    if (activity.type !== 'file') continue
    try { items.push({ resourceUrl: fileResource(activity), sectionId: section.id, sectionTitle: section.title, title: activity.title }) }
    catch { rejected.push({ title: activity.title, resourceUrl: activity.url, error: 'documentUnsupported' }) }
  }
  if (items.length + rejected.length > MAX_BATCH_FILES) throw new Error('batchLimit')
  return { course, courseId: identity.id, courseUrl: identity.url, items, rejected }
}

export function folderBatchCourse(input, folderUrl) {
  const course = normalizeCourses([input])[0]
  const folder = course.sections?.flatMap(section => section.activities).find(activity => activity.type === 'folder' && activity.url === folderUrl)
  if (!folder) throw new Error('batchInvalid')
  return { ...course, sections: course.sections.map(section => ({ ...section,
    activities: section.activities.filter(activity => activity.url === folder.url || (activity.type === 'file' && activity.parentFolderUrl === folder.url)) })) }
}

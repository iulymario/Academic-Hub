import type { ELearningPreferences, ELearningProvider, ELearningResource } from '../types/index.ts'
import { courseKey } from '../data/catalogPreferences.ts'
import { isResource, normalizeResource, resourceKey } from './resources.ts'

/** Explicit operation only. No timers, effects, startup calls or resource-byte downloads. */
export async function synchronizeProvider(provider: ELearningProvider, preferences: ELearningPreferences, previous: ELearningResource[]) {
  const courses = await provider.listCourses(preferences)
  const batches = await Promise.all(courses.map(async course => {
    const resources = await provider.listCourseResources(course.id)
    if (!resources.every(resource => isResource(resource) && resource.providerId === provider.id &&
      resource.courseId === course.id && resource.courseKey === courseKey(course))) throw new Error('sync.invalidResources')
    return resources
  }))
  const incoming = new Map<string, ELearningResource>()
  const handles = new Map<string, string>()
  for (const resource of batches.flat()) {
    const course = handles.get(resource.id)
    if (course && course !== resource.courseId) throw new Error('sync.invalidResources')
    handles.set(resource.id, resource.courseId)
    const key = resourceKey(resource), known = incoming.get(key)
    if (!known || Date.parse(resource.updatedAt) >= Date.parse(known.updatedAt)) incoming.set(key, normalizeResource(resource))
  }
  const old = new Map(previous.map(resource => [resourceKey(resource), resource]))
  let newFiles = 0, updatedFiles = 0
  incoming.forEach((resource, key) => {
    const prior = old.get(key)
    if (!prior) newFiles++
    else if (Date.parse(prior.updatedAt) > Date.parse(resource.updatedAt)) incoming.set(key, prior)
    else if (Date.parse(prior.updatedAt) !== Date.parse(resource.updatedAt) ||
      ['name', 'section', 'mime', 'size', 'downloadable'].some(field => prior[field as keyof ELearningResource] !== resource[field as keyof ELearningResource])) updatedFiles++
  })
  // Preserve other providers. Missing resources from this complete listing become inaccessible.
  old.forEach((resource, key) => {
    if (resource.providerId !== provider.id) incoming.set(key, resource)
    else if (!incoming.has(key)) incoming.set(key, { ...resource, downloadable: false })
  })
  return { courses, resources: [...incoming.values()], summary: { newFiles, updatedFiles } }
}

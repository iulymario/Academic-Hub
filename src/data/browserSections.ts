import type { BrowserSection } from '../types/browserCourses'
export { activityLink as browserActivityLink, normalizeSections as validateBrowserSections } from '../../extension/resource-schema.js'

/** A visible-page sync is partial: never infer deletions from collapsed/multipage content. */
export function mergeBrowserSections(previous: BrowserSection[], incoming: BrowserSection[]): BrowserSection[] {
  const moved = new Set(incoming.flatMap(section => section.activities.map(activity => activity.url)))
  const oldActivities = new Map(previous.flatMap(section => section.activities.map(activity => [activity.url, activity] as const)))
  const sections = new Map(previous.map(section => [section.id, { ...section, activities: section.activities.filter(activity => !moved.has(activity.url)) }]))
  for (const section of incoming) {
    const legacy = section.id.startsWith('name:') && !sections.has(section.id) ? previous.find(old =>
      old.id.startsWith('name:') && old.title !== section.title &&
      /^(?:Collapse all|Expand all|Restrânge tot|Extinde tot|Restrânge toate|Extinde toate)$/i.test(old.title.slice(section.title.length).trim()) &&
      old.title.startsWith(section.title + ' ') && old.activities.some(activity => section.activities.some(item => item.url === activity.url))) : undefined
    // Keep the old identity for cached sourceSectionId references; only the display name changes.
    const id = legacy?.id || section.id
    const existing = sections.get(id)
    sections.set(id, { ...section, id, activities: [...(existing?.activities || []),
      ...section.activities.map(activity => ({ ...oldActivities.get(activity.url), ...activity }))] })
  }
  return [...sections.values()].sort((a, b) => a.position - b.position)
}

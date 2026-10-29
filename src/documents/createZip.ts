import type { Course } from '../types'
import { sectionFolder } from '../types/documents'
import type { CourseDocument } from '../types/documents'
import { courseKey } from '../data/catalogPreferences'
import { blobBytes, MAX_ZIP_BYTES, safeFilename, uniqueFilename } from './files'

/** UI callers supply their captured lifetime check, including during compression progress. */
export async function createCourseZip(courses: Course[], documents: CourseDocument[],
  getBlob: (id: string) => Promise<Blob | undefined>, onProgress: (value: number) => void, check: () => void = () => {}) {
  check()
  const { default: JSZip } = await import('jszip')
  check()
  const zip = new JSZip()
  const roots = new Map<string, string>(), rootNames = new Set<string>()
  courses.forEach(course => roots.set(courseKey(course), uniqueFilename(safeFilename(course.title, 'course'), rootNames)))
  // Preserve genuine imported section structure while keeping existing local section buckets.
  const sourceFolders = new Map<string, string>(), sourceNames = new Map<string, Set<string>>()
  for (const course of courses) {
    const used = new Set<string>(); sourceNames.set(courseKey(course), used)
    for (const section of course.sections) sourceFolders.set(courseKey(course) + ':' + section.id, uniqueFilename(safeFilename(section.title, 'section'), used))
  }
  const selected = [...new Map(documents.filter(doc => roots.has(doc.courseKey)).map(doc => [doc.id, doc])).values()]
  const missing: string[] = [], names = new Map<string, Set<string>>()
  let included = 0, totalBytes = 0
  onProgress(0)
  for (const [index, doc] of selected.entries()) {
    check()
    const blob = await getBlob(doc.id)
    check()
    if (!blob || blob.size !== doc.size) { missing.push(doc.name); continue }
    totalBytes += blob.size
    if (totalBytes > MAX_ZIP_BYTES) throw new Error('documents.zipTooLarge')
    let bytes: ArrayBuffer
    try { bytes = await blobBytes(blob) } catch { missing.push(doc.name); continue }
    check()
    let sectionName = sectionFolder[doc.section] || 'General'
    if (doc.origin === 'unitbv' && doc.sourceSectionId && doc.sourceSectionTitle) {
      const key = doc.courseKey + ':' + doc.sourceSectionId
      sectionName = sourceFolders.get(key) || ''
      if (!sectionName) {
        const used = sourceNames.get(doc.courseKey) || new Set<string>()
        sectionName = uniqueFilename(safeFilename(doc.sourceSectionTitle, 'section'), used)
        sourceNames.set(doc.courseKey, used); sourceFolders.set(key, sectionName)
      }
    }
    const folder = `${roots.get(doc.courseKey)}/${sectionName}`
    const used = names.get(folder) || new Set<string>()
    names.set(folder, used)
    zip.file(`${folder}/${uniqueFilename(safeFilename(doc.name), used)}`, bytes, { createFolders: true })
    included++
    onProgress((index + 1) / Math.max(selected.length, 1) * 40)
  }
  if (!included) return { bytes: null, included, missing }
  const bytes = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', compressionOptions: { level: 3 } },
    metadata => { check(); onProgress(40 + metadata.percent * 0.6) })
  check()
  return { bytes, included, missing }
}

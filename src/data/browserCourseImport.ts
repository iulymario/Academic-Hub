import type { BrowserCourseRecord } from '../types/browserCourses'
export type { BrowserCourseRecord } from '../types/browserCourses'
import { normalizeCourses } from '../../extension/protocol.js'
import { courseIdentity, safeReason, safeField } from '../../extension/validation.js'
import { mergeBrowserSections } from './browserSections'
import type { Course } from '../types'

export const BROWSER_COURSES_KEY = 'academic-hub-browser-courses-v1'
export interface BrowserCourseSnapshot { version: 1; records: BrowserCourseRecord[]; importedAt: string | null }
export class BrowserImportError extends Error {
  constructor(public readonly key: string, public readonly reason = '', public readonly field = '') { super(key) }
}
/** Consolidate validated canonical URLs without rewriting course/file/draft identities. */
export function consolidateBrowserRecords(records: BrowserCourseRecord[]): BrowserCourseRecord[] {
  const merged = new Map<string, BrowserCourseRecord>()
  for (const record of records) {
    const previous = merged.get(record.url)
    const timestamps = [previous?.lastSyncedAt, record.lastSyncedAt].filter((v): v is string => Boolean(v)).sort((a, b) => Date.parse(a) - Date.parse(b))
    merged.set(record.url, { ...previous, ...record, professor: record.professor || previous?.professor,
      ...((previous?.sections || record.sections) ? { sections: mergeBrowserSections(previous?.sections || [], record.sections || []) } : {}),
      ...(timestamps.length ? { lastSyncedAt: timestamps.at(-1) } : {}) })
  }
  return [...merged.values()]
}
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
/** The extension and website now execute the same allowlisted runtime schema. */
export function validateBrowserCourses(input: unknown): BrowserCourseRecord[] {
  try {
    const records = normalizeCourses(consolidateBrowserRecords(Array.isArray(input) && input.length > 0 && input.length <= 200
      ? input.flatMap(value => normalizeCourses([value])) : normalizeCourses(input)))
    // A locally persisted capture timestamp is not part of the extension payload.
    if (Array.isArray(input)) for (const record of records) {
      const raw = input.filter(value => object(value) && typeof value.url === 'string' && courseIdentity(value.url).url === record.url).filter(value => object(value) && typeof value.lastSyncedAt === 'string' && Number.isFinite(Date.parse(value.lastSyncedAt))).sort((a, b) => Date.parse(String((a as Record<string, unknown>).lastSyncedAt)) - Date.parse(String((b as Record<string, unknown>).lastSyncedAt))).at(-1)
      if (raw && typeof raw.lastSyncedAt === 'string' && Number.isFinite(Date.parse(raw.lastSyncedAt))) record.lastSyncedAt = raw.lastSyncedAt
    }
    return records
  } catch (error) {
    throw new BrowserImportError('extensionImport.invalid', safeReason((error as { reason?: unknown })?.reason), safeField((error as { field?: unknown })?.field))
  }
}
function decode(raw: string | null): { snapshot: BrowserCourseSnapshot; warning: boolean } {
  const empty: BrowserCourseSnapshot = { version: 1, records: [], importedAt: null }
  if (!raw) return { snapshot: empty, warning: false }
  try {
    const value: unknown = JSON.parse(raw)
    if (!object(value) || !Array.isArray(value.records)) return { snapshot: empty, warning: true }
    const records: BrowserCourseRecord[] = []
    let warning = value.version !== 1
    for (const record of value.records) {
      try { records.push(...validateBrowserCourses([record])) } catch {
        warning = true
        if (object(record)) {
          try { records.push(...validateBrowserCourses([{ ...record, sections: undefined, lastSyncedAt: undefined }])) } catch { /* Keep other recoverable records. */ }
        }
      }
    }
    const validTime = typeof value.importedAt === 'string' && Number.isFinite(Date.parse(value.importedAt))
    if (!validTime && value.importedAt !== null) warning = true
    return { snapshot: { version: 1, records: consolidateBrowserRecords(records),
      importedAt: validTime ? value.importedAt as string : null }, warning }
  } catch { return { snapshot: empty, warning: true } }
}
export function readBrowserCourses(storage: Pick<Storage, 'getItem'>) {
  try { return decode(storage.getItem(BROWSER_COURSES_KEY)) }
  catch { return { snapshot: { version: 1, records: [], importedAt: null } as BrowserCourseSnapshot, warning: true } }
}
export function importBrowserCourses(input: unknown, storage: Pick<Storage, 'getItem' | 'setItem'>, options: { allowNewSynchronized?: boolean } = {}) {
  const incoming = validateBrowserCourses(input)
  try {
    const raw = storage.getItem(BROWSER_COURSES_KEY)
    const { snapshot: existing, warning } = decode(raw)
    const records = new Map(existing.records.map(record => [record.url, record]))
    let added = 0, updated = 0
    for (const record of incoming) {
      const previous = records.get(record.url)
      if (record.sections !== undefined && !previous && !options.allowNewSynchronized) throw new BrowserImportError('courseSync.importFirst')
      const merged = { ...previous, ...record, ...(previous?.professor && !record.professor ? { professor: previous.professor } : {}),
        ...(record.sections !== undefined ? { sections: mergeBrowserSections(previous?.sections || [], record.sections) } : {}) }
      if (!previous) added++
      else if (JSON.stringify({ ...previous, lastSyncedAt: undefined }) !== JSON.stringify({ ...merged, lastSyncedAt: undefined })) updated++
      if (record.sections !== undefined) merged.lastSyncedAt = new Date().toISOString()
      records.set(record.url, merged)
    }
    const snapshot: BrowserCourseSnapshot = { version: 1, records: [...records.values()], importedAt: new Date().toISOString() }
    if (warning && raw) {
      let backup = `${BROWSER_COURSES_KEY}-recovery`, suffix = 1
      while (storage.getItem(backup) !== null) backup = `${BROWSER_COURSES_KEY}-recovery-${suffix++}`
      storage.setItem(backup, raw)
    }
    storage.setItem(BROWSER_COURSES_KEY, JSON.stringify(snapshot))
    console.info('[Academic Hub course merge]', { courseIds: incoming.map(record => courseIdentity(record.url).id), added, updated, unchanged: incoming.length - added - updated })
    return { snapshot, added, updated, unchanged: incoming.length - added - updated }
  } catch (error) {
    console.info('[Academic Hub course merge failure]', { stage: 'website-merge', key: error instanceof BrowserImportError ? error.key : 'extensionImport.storageError', reason: error instanceof BrowserImportError ? error.reason : '', field: error instanceof BrowserImportError ? error.field : '' })
    if (error instanceof BrowserImportError) throw error
    throw new BrowserImportError('extensionImport.storageError')
  }
}
export function browserCatalog(snapshot: BrowserCourseSnapshot): Course[] {
  return snapshot.records.map(record => {
    const id = new URL(record.url).searchParams.get('id')!
    return { id: `unitbv-visible-${id}`, moodleId: Number(id), title: record.title, professor: record.professor || '',
      code: `UNITBV ${id}`, category: 'UNITBV', progress: 0, color: 'emerald', icon: 'database', description: '',
      modules: [], sections: (record.sections || []).map(section => ({ ...section, activities: section.activities.map(activity => ({ ...activity, id: activity.url,
        type: activity.type === 'file' ? 'resource' : activity.type, modname: ({ file: 'resource', folder: 'folder', announcement: 'forum', forum: 'forum', assignment: 'assign', link: 'url', quiz: 'quiz', page: 'page' } as const)[activity.type], description: '', metadataOnly: true })) })),
      ...(record.lastSyncedAt ? { lastMetadataSyncAt: record.lastSyncedAt } : {}), university: 'Universitatea Transilvania din Brașov',
      sourcePlatform: { id: 'unitbv-browser', name: 'UNITBV e-Learning', mode: 'browser', baseUrl: 'https://elearning.unitbv.ro/' },
      ...(snapshot.importedAt ? { originalCourseUrl: { url: record.url, verifiedAt: snapshot.importedAt } } : {}) }
  })
}

import type { Course, ELearningSnapshot } from '../types/index.ts'
import { isResource, normalizeResource, resourceKey } from '../providers/resources.ts'

export const ELEARNING_STORAGE_KEY = 'academic-hub-elearning-v1'
export const ELEARNING_RECOVERY_KEY = 'academic-hub-elearning-recovery-v1'
export const emptySnapshot = (): ELearningSnapshot => ({ version: 1, preferences: { faculty: 'FSEAA' }, courses: [], lastImportAt: null,
  resources: [], lastSuccessfulSyncAt: null, lastSyncSummary: null })

/** Platform + stable local ID make repeated demo imports idempotent. */
export function mergeCourses(existing: Course[], incoming: Course[]): Course[] {
  const records = new Map(existing.map(course => [`${course.sourcePlatform.id}:${course.id}`, course]))
  incoming.forEach(course => records.set(`${course.sourcePlatform.id}:${course.id}`, course))
  return [...records.values()]
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string')
const validDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value))

export function isCourse(value: unknown): value is Course {
  if (!isObject(value) || !isObject(value.sourcePlatform)) return false
  return typeof value.id === 'string' && value.id.length > 0 &&
    ['title', 'code', 'category', 'professor', 'description', 'university'].every(key => typeof value[key] === 'string') &&
    (value.faculty === undefined || typeof value.faculty === 'string') &&
    typeof value.progress === 'number' && value.progress >= 0 && value.progress <= 100 &&
    ['code', 'math', 'brain', 'database'].includes(String(value.icon)) &&
    ['emerald', 'blue', 'purple', 'amber'].includes(String(value.color)) && strings(value.modules) &&
    typeof value.sourcePlatform.id === 'string' && value.sourcePlatform.id.length > 0 && ['demo', 'authorized'].includes(String(value.sourcePlatform.mode)) &&
    typeof value.sourcePlatform.name === 'string' && value.originalCourseUrl === undefined &&
    Array.isArray(value.sections) && value.sections.every(section => isObject(section) &&
      typeof section.id === 'string' && typeof section.title === 'string' && typeof section.position === 'number' &&
      Array.isArray(section.activities) && section.activities.every(activity => isObject(activity) &&
        ['id', 'title', 'description'].every(key => typeof activity[key] === 'string') &&
        ['announcement', 'assignment', 'resource', 'quiz'].includes(String(activity.type)) &&
        ['forum', 'assign', 'resource', 'quiz'].includes(String(activity.modname))))
}

export function parseSnapshot(raw: string | null): ELearningSnapshot {
  if (raw === null) return emptySnapshot()
  const value: unknown = JSON.parse(raw)
  if (!isObject(value) || value.version !== 1 || !isObject(value.preferences) ||
    !['FSEAA', 'IESC', 'MATINFO', 'OTHER'].includes(String(value.preferences.faculty)) ||
    !Array.isArray(value.courses) || !value.courses.every(isCourse) ||
    !(value.lastImportAt === null || validDate(value.lastImportAt)) ||
    (value.resources !== undefined && (!Array.isArray(value.resources) || !value.resources.every(isResource))) ||
    (value.lastSuccessfulSyncAt !== undefined && value.lastSuccessfulSyncAt !== null && !validDate(value.lastSuccessfulSyncAt)) ||
    (value.lastSyncSummary !== undefined && value.lastSyncSummary !== null && (!isObject(value.lastSyncSummary) ||
      !['newFiles', 'updatedFiles'].every(key => Number.isSafeInteger(value.lastSyncSummary && (value.lastSyncSummary as Record<string, unknown>)[key]) && Number((value.lastSyncSummary as Record<string, unknown>)[key]) >= 0)))) {
    throw new Error('Date demonstrative salvate nevalide.')
  }
  return { version: 1, preferences: { faculty: value.preferences.faculty as ELearningSnapshot['preferences']['faculty'] },
    courses: mergeCourses([], value.courses), lastImportAt: value.lastImportAt,
    resources: [...new Map(((value.resources || []) as ELearningSnapshot['resources']).map(resource => [resourceKey(resource), normalizeResource(resource)])).values()],
    lastSuccessfulSyncAt: (value.lastSuccessfulSyncAt || null) as string | null,
    lastSyncSummary: (value.lastSyncSummary || null) as ELearningSnapshot['lastSyncSummary'] }
}

/** Recover independent valid records instead of dropping courses because one sync field is invalid. */
function recoverSnapshot(value: unknown): ELearningSnapshot {
  const snapshot = emptySnapshot()
  if (!isObject(value)) return snapshot
  if (isObject(value.preferences) && ['FSEAA', 'IESC', 'MATINFO', 'OTHER'].includes(String(value.preferences.faculty))) {
    snapshot.preferences.faculty = value.preferences.faculty as ELearningSnapshot['preferences']['faculty']
  }
  if (Array.isArray(value.courses)) snapshot.courses = mergeCourses([], value.courses.filter(isCourse))
  if (Array.isArray(value.resources)) {
    const resources = new Map<string, ELearningSnapshot['resources'][number]>()
    for (const resource of value.resources.filter(isResource)) {
      const key = resourceKey(resource), old = resources.get(key)
      if (!old || Date.parse(resource.updatedAt) >= Date.parse(old.updatedAt)) resources.set(key, normalizeResource(resource))
    }
    snapshot.resources = [...resources.values()]
  }
  if (validDate(value.lastImportAt)) snapshot.lastImportAt = value.lastImportAt
  if (validDate(value.lastSuccessfulSyncAt)) snapshot.lastSuccessfulSyncAt = value.lastSuccessfulSyncAt
  if (isObject(value.lastSyncSummary) && ['newFiles', 'updatedFiles'].every(key =>
    Number.isSafeInteger((value.lastSyncSummary as Record<string, unknown>)[key]) && Number((value.lastSyncSummary as Record<string, unknown>)[key]) >= 0)) {
    snapshot.lastSyncSummary = value.lastSyncSummary as unknown as ELearningSnapshot['lastSyncSummary']
  }
  return snapshot
}

export function readELearningStorage(storage: Pick<Storage, 'getItem'>): { snapshot: ELearningSnapshot; warning: string } {
  let raw: string | null
  try { raw = storage.getItem(ELEARNING_STORAGE_KEY) }
  catch { return { snapshot: emptySnapshot(), warning: 'storage.unavailable' } }
  try { return { snapshot: parseSnapshot(raw), warning: '' } }
  catch {
    let snapshot = emptySnapshot()
    try { snapshot = recoverSnapshot(JSON.parse(raw || 'null')) } catch { /* Invalid JSON remains untouched until an explicit write. */ }
    const recovered = snapshot.courses.length > 0 || snapshot.resources.length > 0
    return { snapshot, warning: recovered ? 'storage.recovered' : 'storage.readError' }
  }
}

/** Back up incompatible raw data before replacing it; failure aborts the write rather than losing it. */
export function saveELearningStorage(storage: Pick<Storage, 'setItem'> & Partial<Pick<Storage, 'getItem'>>, snapshot: ELearningSnapshot): void {
  parseSnapshot(JSON.stringify(snapshot))
  const raw = storage.getItem?.(ELEARNING_STORAGE_KEY)
  if (raw != null) {
    let incompatible = false
    try { parseSnapshot(raw) } catch { incompatible = true }
    if (incompatible) {
      let key = ELEARNING_RECOVERY_KEY, suffix = 1
      while (storage.getItem?.(key) != null && storage.getItem?.(key) !== raw) key = `${ELEARNING_RECOVERY_KEY}:${suffix++}`
      if (storage.getItem?.(key) !== raw) storage.setItem(key, raw)
    }
  }
  storage.setItem(ELEARNING_STORAGE_KEY, JSON.stringify(snapshot))
}

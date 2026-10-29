import { courseIdentity, fail, safeReason, safeField } from './validation.js'
import { normalizeSections } from './resource-schema.js'
export const HUB_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173']
export const TRANSFER_TTL = 10 * 60 * 1000
export const MAX_COURSES = 200
export const UNITBV_COURSES_URL = 'https://elearning.unitbv.ro/my/courses.php'
export const UNITBV_COURSE_PATHS = ['/', '/my', '/my/', '/my/index.php', '/my/courses.php']

/** Diagnostics contain only bounded counts and fixed selector labels, never page text or HTML. */
export function safeDiagnostics(value) {
  if (!value || typeof value !== 'object') return undefined
  const counts = ['attempts', 'candidates', 'visibleCandidates', 'cards', 'validCourseLinks', 'missingLinks', 'unsupportedCards', 'sectionCount', 'activityCount']
  const result = Object.fromEntries(counts.map(key => [key, Number.isSafeInteger(value[key]) && value[key] >= 0 ? Math.min(value[key], 100000) : 0]))
  result.layouts = Array.isArray(value.layouts) ? [...new Set(value.layouts.filter(layout =>
    ['coursebox', 'courseIdCard', 'dashboardCard', 'courseContent', 'courseInfo', 'courseName'].includes(layout)))] : []
  if ('pathname' in value) result.pathname = ['/course/view.php', '/my/', '/my/courses.php', '/unavailable'].includes(value.pathname) ? value.pathname : '/unsupported'
  if ('courseId' in value) result.courseId = typeof value.courseId === 'string' && /^[1-9]\d{0,11}$/.test(value.courseId) ? value.courseId : null
  if ('headingExists' in value) result.headingExists = typeof value.headingExists === 'boolean' ? value.headingExists : null
  if ('reason' in value) result.reason = safeReason(value.reason)
  if ('field' in value) result.field = safeField(value.field)
  return result
}

export function hubSender(sender, transfer, now = Date.now(), ttl = TRANSFER_TTL) {
  try {
    const url = new URL(sender.url)
    return HUB_ORIGINS.includes(url.origin) && url.origin === transfer.origin &&
      (sender.origin === undefined || sender.origin === url.origin) && (sender.frameId === undefined || sender.frameId === 0) &&
      url.pathname === '/extension-import' && sender.tab?.id === transfer.tabId &&
      Number.isFinite(transfer.createdAt) && now - transfer.createdAt >= 0 && now - transfer.createdAt < ttl
  } catch { return false }
}

/** Strip every unneeded field and URL parameter. Never retain session-bearing URLs. */
export function normalizeCourses(input) {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_COURSES) fail('course_list', 'courses')
  const records = new Map()
  for (const [index, value] of input.entries()) {
    const field = `courses[${index}]`
    if (!value || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 500) fail('course_title', `${field}.title`)
    if (value.source !== 'unitbv-visible-dom') fail('course_source', `${field}.source`)
    if (value.professor !== undefined && (typeof value.professor !== 'string' || value.professor.length > 300)) fail('course_professor', `${field}.professor`)
    let identity
    try { identity = courseIdentity(value.url) } catch (error) { error.field = `${field}.url`; throw error }
    records.set(identity.id, { title: value.title.trim(), ...(value.professor?.trim() ? { professor: value.professor.trim() } : {}),
      url: identity.url, source: 'unitbv-visible-dom', ...(value.sections !== undefined ? { sections: normalizeSections(value.sections) } : {}) })
  }
  return [...records.values()]
}

/** Shared by single-course and sequential metadata sync. No alternate course schema. */
export function validateCourseCapture(result, expectedUrl) {
  const courses = normalizeCourses(result?.courses)
  if (courses.length !== 1) fail('response_course_count', 'courses')
  if (courses[0].url !== courseIdentity(expectedUrl).url) fail('response_course_mismatch', 'courses[0].url')
  if (!Array.isArray(courses[0].sections)) fail('response_sections', 'courses[0].sections')
  return courses[0]
}

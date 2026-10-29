export const REASONS = ['course_list', 'course_title', 'course_url', 'course_origin', 'course_path', 'course_id', 'course_source', 'course_professor',
  'section_list', 'section_id', 'section_title', 'section_order', 'activity_list', 'activity_title', 'activity_url', 'activity_type',
  'activity_extension', 'activity_deadline', 'duplicate_section', 'activity_limit', 'response_schema', 'response_course_count',
  'response_course_mismatch', 'response_sections', 'extraction_exception', 'unsupported_page', 'missing_course_id', 'missing_course_title', 'page_url_unavailable', 'page_changed']
export class ValidationError extends Error {
  constructor(reason, field = '') { super('invalidData'); this.reason = reason; this.field = field }
}
export function fail(reason, field = '') { throw new ValidationError(reason, field) }
/** Exact HTTPS origin includes the default port; inspect only the Moodle ID query field. */
export function courseIdentity(value) {
  if (typeof value !== 'string' || value.length > 2048) fail('course_url', 'url')
  let url
  try { url = new URL(value) } catch { fail('course_url', 'url') }
  if (url.hostname !== 'elearning.unitbv.ro' || url.origin !== 'https://elearning.unitbv.ro' || url.username || url.password) fail('course_origin', 'url')
  if (url.pathname !== '/course/view.php') fail('course_path', 'url')
  const ids = url.searchParams.getAll('id')
  if (ids.length !== 1 || !/^[1-9]\d{0,11}$/.test(ids[0])) fail('course_id', 'url')
  return { id: ids[0], url: `https://elearning.unitbv.ro/course/view.php?id=${ids[0]}` }
}
export function safeReason(value) { return REASONS.includes(value) ? value : 'response_schema' }
export function safeField(value) {
  return typeof value === 'string' && /^(?:url|courses(?:\[\d{1,3}\])?(?:\.sections(?:\[\d{1,3}\])?)?(?:\.activities(?:\[\d{1,4}\])?)?(?:\.(?:title|url|source|professor|id|position|type|extension|deadlineText))?)$/.test(value) ? value : ''
}

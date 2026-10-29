import { courseIdentity } from '../../extension/validation.js'
import { courseKey } from './catalogPreferences'
import type { StudyTask, Course } from '../types'
export type DataSource = 'unitbv' | 'demo' | 'unknown'
/** Never infer official status from a subject/professor name. */
export function courseSource(course: Course): DataSource {
  if (!course?.sourcePlatform) return 'unknown'
  if (course.sourcePlatform.mode === 'demo' && ['local', 'unitbv-demo'].includes(course.sourcePlatform.id)) return 'demo'
  try {
    const identity = courseIdentity(course.originalCourseUrl?.url)
    const id = Number(identity.id)
    if (course.sourcePlatform.id === 'unitbv-browser' && course.sourcePlatform.mode === 'browser' && Number.isSafeInteger(id) && id > 0 && course.id === `unitbv-visible-${id}` && course.moodleId === id) return 'unitbv'
  } catch { /* Unknown/legacy evidence stays unknown. */ }
  return 'unknown'
}

export function plannerTaskSource(task: StudyTask, courses: Course[]): DataSource | 'personal' {
  if (task.source === 'demo' || task.source === 'personal') return task.source
  if (task.source === 'unitbv' && task.courseKey && task.activityId) {
    const course = courses.find(c => courseKey(c) === task.courseKey && courseSource(c) === 'unitbv')
    if (course?.sections.some(s => s.activities.some(a => a.type === 'assignment' && a.id === task.activityId && a.deadlineText === task.deadlineText && Boolean(a.deadlineText)))) return 'unitbv'
  }
  return 'unknown'
}

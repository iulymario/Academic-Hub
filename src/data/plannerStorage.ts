import type { Course, StudyTask } from '../types'
import { initialTasks } from './mock'
import { courseSource } from './provenance'
import { courseKey } from './catalogPreferences'
import { GUEST, getWorkspace, workspaceStorage } from './workspace'

export const PLANNER_KEY = 'academic-hub-planner-v1'
export interface PreservedDeadline { moodleCourseId?: number; moodleActivityId?: number; id: string; courseKey: string; activityUrl?: string; activityId: string; title: string; deadlineText: string; source: 'unitbv' | 'demo' | 'unknown' }
export interface PlannerState { version: 1; tasks: StudyTask[]; deadlines: PreservedDeadline[] }
export function readPlanner(owner = getWorkspace()): PlannerState {
  const raw = workspaceStorage(owner).getItem(PLANNER_KEY)
  if (!raw) return { version: 1, tasks: owner === GUEST ? initialTasks : [], deadlines: [] }
  const value = JSON.parse(raw)
  if (value?.version !== 1 || !Array.isArray(value.tasks) || !Array.isArray(value.deadlines) || !value.tasks.every((v: StudyTask) => v && ['id', 'title', 'course', 'date', 'time'].every(k => typeof (v as unknown as Record<string, unknown>)[k] === 'string') && typeof v.done === 'boolean')) throw new Error('workspace.corrupt')
  if (!value.deadlines.every((v: PreservedDeadline) => v && ['id', 'courseKey', 'activityId', 'title', 'deadlineText'].every(k => typeof (v as unknown as Record<string, unknown>)[k] === 'string') && ['unitbv', 'demo', 'unknown'].includes(v.source))) throw new Error('workspace.corrupt')
  return { ...value, tasks: value.tasks.map((task: StudyTask) => ({ ...task, source: ['demo', 'personal', 'unitbv'].includes(task.source || '') ? task.source : 'unknown' })) }
}
/** Preserve exact observed deadline strings; do not derive group milestones or guessed dates. Phase 11 consumes this separately. */
export function courseDeadlines(courses: Course[]): PreservedDeadline[] {
  return courses.flatMap(course => course.sections.flatMap(section => section.activities.filter(activity => activity.type === 'assignment' && activity.deadlineText).map(activity => ({ moodleCourseId: course.moodleId, moodleActivityId: activity.moodleId, id: `${courseKey(course)}:${activity.id}`, courseKey: courseKey(course), activityId: activity.id, activityUrl: activity.url, title: activity.title, deadlineText: activity.deadlineText!, source: courseSource(course) }))))
}

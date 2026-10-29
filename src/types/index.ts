/** Normalized local representation of Moodle courses; demo IDs are not Moodle IDs. */
/** verifiedAt records local origin/path validation, not a live server availability check. */
export interface VerifiedPlatformUrl { url: string; verifiedAt: string }
export interface SourcePlatform {
  id: string
  name: string
  mode: 'demo' | 'authorized' | 'browser'
  baseUrl?: string
}
export interface CourseActivity {
  id: string
  moodleId?: number
  title: string
  type: 'announcement' | 'assignment' | 'resource' | 'quiz' | 'folder' | 'link' | 'forum' | 'page'
  modname: 'forum' | 'assign' | 'resource' | 'quiz' | 'folder' | 'url' | 'page'
  description: string
  url?: string
  extension?: string
  parentFolderUrl?: string
  deadlineText?: string
  metadataOnly?: boolean
}
export interface CourseSection {
  id: string
  moodleId?: number
  title: string
  position: number
  activities: CourseActivity[]
}
export interface Course {
  id: string
  moodleId?: number
  title: string
  code: string
  category: string
  professor: string
  progress: number
  color: string
  icon: 'code' | 'math' | 'brain' | 'database'
  description: string
  modules: string[]
  university: string
  faculty?: string
  sections: CourseSection[]
  sourcePlatform: SourcePlatform
  lastMetadataSyncAt?: string
  originalCourseUrl?: VerifiedPlatformUrl
}
/** DTO shapes for a future authorized Moodle Web Services adapter. Not demo payloads. */
export interface MoodleCourseDTO { id: number; fullname: string; shortname: string; summary: string; categoryid?: number }
export interface MoodleSectionDTO {
  id: number
  name: string
  section: number
  modules: { id: number; name: string; modname: string; instance?: number; url?: string }[]
}
export type Faculty = 'FSEAA' | 'IESC' | 'MATINFO' | 'OTHER'
export interface ELearningPreferences { faculty: Faculty }
export interface ELearningSnapshot {
  version: 1
  preferences: ELearningPreferences
  courses: Course[]
  lastImportAt: string | null
  resources: ELearningResource[]
  lastSuccessfulSyncAt: string | null
  lastSyncSummary: { newFiles: number; updatedFiles: number } | null
}
export interface ELearningResource {
  /** Opaque, stable resource handle unique within the provider. Not an authenticated URL. */
  id: string
  providerId: string
  courseId: string
  courseKey: string
  name: string
  section: DocumentSection
  mime: string
  size: number
  updatedAt: string
  downloadable: boolean
}
export type SyncStatus = 'idle' | 'syncing' | 'success' | 'error'
export interface ELearningProvider {
  readonly id: string
  readonly mode: 'demo' | 'authorized'
  listCourses(preferences?: ELearningPreferences): Promise<Course[]>
  listCourseResources(courseId: string): Promise<ELearningResource[]>
  downloadResource(resourceId: string): Promise<Blob>
}
export interface StudyTask { source?: 'unitbv' | 'demo' | 'personal' | 'unknown'; courseKey?: string; activityId?: string; deadlineText?: string; id: string; title: string; course: string; date: string; time: string; done: boolean }
export interface Profile { name: string; email: string; university: string; notifications: boolean }
import type { DocumentSection } from './documents'


import type { BrowserCourseRecord } from '../src/types/browserCourses'
export const BATCH_TTL: number
export const MAX_BATCH_FILES: number
export const BATCH_ERRORS: string[]
export interface BatchItem { resourceUrl: string; sectionId: string; sectionTitle: string; title: string }
export interface BatchFailure { title: string; resourceUrl: string; error: string }
export interface BatchPlan { course: BrowserCourseRecord; courseId: string; courseUrl: string; items: BatchItem[]; rejected: BatchFailure[] }
export function batchPlan(input: unknown): BatchPlan

export function folderBatchCourse(input: unknown, folderUrl: string): BrowserCourseRecord

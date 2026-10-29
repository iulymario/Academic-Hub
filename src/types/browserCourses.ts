export type BrowserActivityType = 'file' | 'folder' | 'announcement' | 'forum' | 'assignment' | 'link' | 'quiz' | 'page'
/** Observed metadata only; deliberately no downloadable flag or file-byte handle. */
export interface BrowserActivity { moodleId?: number; title: string; type: BrowserActivityType; url: string; extension?: string; parentFolderUrl?: string; deadlineText?: string }
export interface BrowserSection { id: string; title: string; position: number; activities: BrowserActivity[] }
export interface BrowserCourseRecord {
  title: string; professor?: string; url: string; source: 'unitbv-visible-dom'
  sections?: BrowserSection[]; lastSyncedAt?: string
}

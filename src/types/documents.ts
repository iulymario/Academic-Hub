export const documentSections = ['general', 'courses', 'seminars', 'labs', 'assignments'] as const
export type DocumentSection = typeof documentSections[number]
export const sectionFolder: Record<DocumentSection, string> = {
  general: 'General', courses: 'Cursuri', seminars: 'Seminare', labs: 'Laboratoare', assignments: 'Teme',
}
export interface CourseDocument {
  id: string
  courseKey: string
  section: DocumentSection
  name: string
  mime: string
  size: number
  origin: 'upload' | 'demo' | 'provider' | 'unitbv'
  createdAt: string
  resourceId?: string
  providerId?: string
  resourceUpdatedAt?: string
  providerMode?: 'demo' | 'authorized'
  sourceSectionId?: string
  sourceSectionTitle?: string
  sha256?: string
  downloadedAt?: string
}
export interface DocumentUpload { metadata: CourseDocument; blob: Blob }

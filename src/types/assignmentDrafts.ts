/** Local preparation only. No submission, grade or university acceptance status. */
export interface AssignmentIdentity {
  id: string
  courseId: string
  assignmentId: string
  assignmentUrl: string
}
export interface AssignmentDraftFile {
  id: string
  name: string
  mime: string
  size: number
  sha256: string
  blob: Blob
}
export interface AssignmentDraft extends AssignmentIdentity {
  version: 1
  revision: number
  savedAt: string
  files: AssignmentDraftFile[]
}

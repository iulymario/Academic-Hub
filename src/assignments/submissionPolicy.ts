import type { AssignmentIdentity } from '../types/assignmentDrafts'
export { SUBMISSION_CAPABILITIES } from '../../extension/submission-capabilities.js'

export type SubmissionState = 'draft' | 'ready' | 'submitting' | 'submitted' | 'failed' | 'unknown'
export type LocalPreparationState = 'draft' | 'ready' | 'failed' | 'unknown'
export interface SubmissionAuthority {
  /** Must come from a future institution-approved connector, never user input or browser-session presence. */
  institutionApproved: boolean
  currentStudentVerified: boolean
  statusApiAvailable: boolean
  /** mod/assign/view.php?id=… is the course-module ID, NOT this assignment-instance ID. */
  assignmentInstanceId: string | null
}
export interface SubmissionObservation {
  state: 'unknown' | 'draft' | 'submitted'
  verified: boolean
  exists: boolean | null
  confirmationId?: string
  checkedAt?: number
  targetId?: string
  assignmentInstanceId?: string
}
const numericId = (value: unknown): value is string => typeof value === 'string' && /^[1-9]\d{0,11}$/.test(value)
const unknown = (): SubmissionObservation => ({ state: 'unknown', verified: false, exists: null })
export const NO_SUBMISSION_AUTHORITY: Readonly<SubmissionAuthority> = Object.freeze({ institutionApproved: false, currentStudentVerified: false, statusApiAvailable: false, assignmentInstanceId: null })
const authorized = (authority: SubmissionAuthority) => authority.institutionApproved === true && authority.currentStudentVerified === true && authority.statusApiAvailable === true && numericId(authority.assignmentInstanceId)

/** Pure future-adapter policy, NOT an API implementation or proof of authorization.
 * Only an approved transport may supply authority and a normalized current-student observation.
 * No current application or extension path calls this with an authorized authority.
 */
export function verifySubmissionObservation(payload: unknown, identity: AssignmentIdentity, authority: SubmissionAuthority = NO_SUBMISSION_AUTHORITY, now = Date.now()): SubmissionObservation {
  if (!authorized(authority) || !payload || typeof payload !== 'object' || Array.isArray(payload)) return unknown()
  const value = payload as Record<string, unknown>
  if (value.origin !== 'https://elearning.unitbv.ro' || value.scope !== 'current-student' || value.courseId !== identity.courseId || value.courseModuleId !== identity.assignmentId || value.assignmentInstanceId !== authority.assignmentInstanceId) return unknown()
  if (typeof value.checkedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value.checkedAt)) return unknown()
  const checkedAt = Date.parse(value.checkedAt)
  // Never use an old result as permission to overwrite or repeat a submission.
  if (!Number.isFinite(checkedAt) || now - checkedAt < 0 || now - checkedAt > 60_000) return unknown()
  const verified = { verified: true, checkedAt, targetId: identity.id, assignmentInstanceId: authority.assignmentInstanceId! }
  if (value.status === 'none' && value.submissionId == null) return { ...verified, state: 'draft', exists: false }
  if (!numericId(value.submissionId)) return unknown()
  if (value.status === 'draft') return { ...verified, state: 'draft', exists: true }
  if (value.status === 'submitted') return { ...verified, state: 'submitted', exists: true, confirmationId: value.submissionId }
  return unknown()
}
export function localSubmissionState(files: number, loaded: boolean, hasError: boolean): LocalPreparationState {
  return !loaded ? 'unknown' : hasError ? 'failed' : files > 0 ? 'ready' : 'draft'
}
export type SubmissionBlocker = 'authorization' | 'busy' | 'unknown' | 'duplicate' | 'overwrite' | 'confirmation' | 'finalConfirmation' | null
/** No requests or writes. The current unavailable authority always blocks direct submission. */
export function submissionBlocker(input: {
  authority: SubmissionAuthority; identity: AssignmentIdentity; observation: SubmissionObservation; now?: number; inFlight: boolean;
  confirmed: boolean; finalConfirmationRequired: boolean | null; finalConfirmationAccepted: boolean
}): SubmissionBlocker {
  if (!authorized(input.authority)) return 'authorization'
  if (input.inFlight) return 'busy'
  const now = input.now ?? Date.now(), checkedAt = input.observation.checkedAt
  if (typeof checkedAt !== 'number' || !Number.isFinite(checkedAt) || now - checkedAt < 0 || now - checkedAt > 60_000 || input.observation.targetId !== input.identity.id || input.observation.assignmentInstanceId !== input.authority.assignmentInstanceId) return 'unknown'
  if (!input.observation.verified || input.observation.state === 'unknown' || input.observation.exists === null) return 'unknown'
  if (input.observation.state === 'submitted') return 'duplicate'
  // An edit/overwrite needs a separately reviewed future workflow. Never infer consent from Save draft.
  if (input.observation.exists) return 'overwrite'
  if (!input.confirmed) return 'confirmation'
  if (input.finalConfirmationRequired === null) return 'unknown'
  if (input.finalConfirmationRequired && !input.finalConfirmationAccepted) return 'finalConfirmation'
  return null
}
/** A timeout after a write may mean Moodle accepted it. Preserve files; never automatically retry. */
export function submissionFailure(phase: 'before-send' | 'after-send' | 'verification'): { state: SubmissionState; automaticRetry: false } {
  return { state: phase === 'before-send' ? 'failed' : 'unknown', automaticRetry: false }
}

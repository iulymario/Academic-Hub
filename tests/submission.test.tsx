import './documentSetup'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { webcrypto } from 'node:crypto'
import AssignmentPreparation from '../src/components/assignments/AssignmentPreparation'
import { assignmentIdentity, stageAssignmentFiles } from '../src/assignments/drafts'
import { loadAssignmentDraft, saveAssignmentDraft } from '../src/data/assignmentDraftStorage'
import { SUBMISSION_CAPABILITIES, NO_SUBMISSION_AUTHORITY, localSubmissionState, verifySubmissionObservation, submissionBlocker, submissionFailure } from '../src/assignments/submissionPolicy'
import type { SubmissionAuthority } from '../src/assignments/submissionPolicy'
import i18n, { i18nReady } from '../src/i18n'

const courseUrl = 'https://elearning.unitbv.ro/course/view.php?id=239'
const activity = { type: 'assignment', title: 'Proiect final', url: 'https://elearning.unitbv.ro/mod/assign/view.php?id=82' }
const identity = assignmentIdentity(courseUrl, activity), now = Date.parse('2026-10-20T10:00:00Z')
// Synthetic future-adapter fixtures ONLY. No production authority/transport is registered.
const authority: SubmissionAuthority = { institutionApproved: true, currentStudentVerified: true, statusApiAvailable: true, assignmentInstanceId: '35' }
const evidence = { origin: 'https://elearning.unitbv.ro', scope: 'current-student', courseId: '239', courseModuleId: '82', assignmentInstanceId: '35', status: 'submitted', submissionId: '1001', checkedAt: new Date(now).toISOString() }
const verify = (input: unknown = evidence, auth = authority) => verifySubmissionObservation(input, identity, auth, now)
const show = () => render(<AssignmentPreparation courseTitle="Etica în afaceri" courseUrl={courseUrl} activity={activity} onClose={vi.fn()} />)
const gate = (observation = verify({ ...evidence, status: 'none', submissionId: null }), extra = {}) => submissionBlocker({ authority, identity, observation, now, inFlight: false, confirmed: true, finalConfirmationRequired: false, finalConfirmationAccepted: false, ...extra })
beforeEach(async () => {
  await i18nReady; await i18n.changeLanguage('en')
  vi.stubGlobal('crypto', webcrypto); vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('ships immutable unavailable submission/status capabilities, with no authority derived from the installed extension', () => {
  expect(SUBMISSION_CAPABILITIES).toMatchObject({ directSubmission: false, statusVerification: false, mode: 'official-page', reason: 'authorization-not-configured' })
  expect(Object.isFrozen(SUBMISSION_CAPABILITIES)).toBe(true)
  expect(verifySubmissionObservation(evidence, identity, NO_SUBMISSION_AUTHORITY, now)).toEqual({ state: 'unknown', verified: false, exists: null })
  expect(verifySubmissionObservation(evidence, identity)).toHaveProperty('state', 'unknown')
  expect(gate(undefined, { authority: NO_SUBMISSION_AUTHORITY })).toBe('authorization')
  expect(fetch).not.toHaveBeenCalled()
})

it('recognizes a matching authoritative success fixture and retains only its real submission identifier', () => {
  expect(verify()).toMatchObject({ state: 'submitted', verified: true, exists: true, confirmationId: '1001', targetId: identity.id })
  expect(verify({ ...evidence, submissionId: undefined }).state).toBe('unknown')
  expect(verify({ ...evidence, status: 'success' }).state).toBe('unknown')
  expect(verify({ ok: true }).state).toBe('unknown')
})

it('distinguishes remote uploaded drafts and no-attempt evidence from a verified final submission', () => {
  expect(verify({ ...evidence, status: 'draft' })).toMatchObject({ state: 'draft', verified: true, exists: true })
  expect(verify({ ...evidence, status: 'draft' }).confirmationId).toBeUndefined()
  expect(verify({ ...evidence, status: 'none', submissionId: null })).toMatchObject({ state: 'draft', verified: true, exists: false })
  expect(verify({ ...evidence, status: 'none' }).state).toBe('unknown')
})

it.each([
  { origin: 'https://evil.example' }, { courseId: '240' }, { courseModuleId: '35' }, { assignmentInstanceId: '82' },
  { scope: 'other-student' }, { checkedAt: '2026-10-20T10:00:00' }, { checkedAt: new Date(now - 60_001).toISOString() },
  { checkedAt: new Date(now + 1000).toISOString() }, { submissionId: 'fake-receipt' }, { status: 'unknown' },
])('keeps mismatched/stale/unverifiable evidence Unknown: %j', fields => {
  expect(verify({ ...evidence, ...fields })).toMatchObject({ state: 'unknown', verified: false })
})

it.each([
  { institutionApproved: false }, { currentStudentVerified: false }, { statusApiAvailable: false }, { assignmentInstanceId: null },
])('rejects missing authorization or genuine instance mapping: %j', fields => {
  const auth = { ...authority, ...fields }
  expect(verify(evidence, auth)).toHaveProperty('state', 'unknown')
  expect(gate(undefined, { authority: auth })).toBe('authorization')
})

it('blocks duplicate and concurrent submissions and accidental edits of an existing remote draft', () => {
  expect(gate(verify())).toBe('duplicate')
  expect(gate(undefined, { inFlight: true })).toBe('busy')
  expect(gate(verify({ ...evidence, status: 'draft' }))).toBe('overwrite')
  expect(gate(verify({ ...evidence, status: 'unknown' }))).toBe('unknown')
})

it('requires explicit initial/final confirmation and known settings in future write planning', () => {
  expect(gate(undefined, { confirmed: false })).toBe('confirmation')
  expect(gate(undefined, { finalConfirmationRequired: null })).toBe('unknown')
  expect(gate(undefined, { finalConfirmationRequired: true })).toBe('finalConfirmation')
  expect(gate(undefined, { finalConfirmationRequired: true, finalConfirmationAccepted: true })).toBeNull()
})

it('rechecks observation freshness and identity after a confirmation delay', () => {
  expect(gate(undefined, { now: now + 60_001 })).toBe('unknown')
  expect(gate({ ...verify({ ...evidence, status: 'none', submissionId: null }), checkedAt: Number.NaN })).toBe('unknown')
  expect(gate(undefined, { identity: { ...identity, id: 'unitbv:240:assign:82', courseId: '240' } })).toBe('unknown')
})

it('treats post-send or verification failures as Unknown and never permits automatic retries', () => {
  expect(submissionFailure('before-send')).toEqual({ state: 'failed', automaticRetry: false })
  expect(submissionFailure('after-send')).toEqual({ state: 'unknown', automaticRetry: false })
  expect(submissionFailure('verification')).toEqual({ state: 'unknown', automaticRetry: false })
})

it('keeps local preparation statuses separate from university submission statuses', () => {
  expect(localSubmissionState(0, true, false)).toBe('draft')
  expect(localSubmissionState(2, true, false)).toBe('ready')
  expect(localSubmissionState(2, true, true)).toBe('failed')
  expect(localSubmissionState(2, false, true)).toBe('unknown')
})

it.each(['ro', 'en'])('shows the manual hand-in panel and unknown university status in %s, with no Submit action', async language => {
  await i18n.changeLanguage(language); show()
  const panel = screen.getByRole('region', { name: i18n.t('submissionPanel.title') })
  await waitFor(() => expect(within(panel).getByText(i18n.t('submissionPanel.states.draft'))).toBeTruthy())
  expect(within(panel).getByText('Etica în afaceri')).toBeTruthy()
  expect(within(panel).getByText('Proiect final')).toBeTruthy()
  expect(within(panel).getByText(i18n.t('submissionPanel.states.unknown'))).toBeTruthy()
  expect(within(panel).getByText(i18n.t('submissionPanel.noAuthorization'))).toBeTruthy()
  expect(within(panel).getByText(i18n.t('submissionPanel.stepConfirm'))).toBeTruthy()
  expect(within(panel).getAllByText(i18n.t('submissionPanel.unverified'))).toHaveLength(3)
  expect(screen.queryByRole('button', { name: /Submit to UNITBV|Predă pe UNITBV/ })).toBeNull()
  expect(screen.getByRole('link', { name: new RegExp(i18n.t('assignments.open')) }).getAttribute('href')).toBe(activity.url)
  expect(fetch).not.toHaveBeenCalled()
})

it('preserves an already saved draft byte-for-byte and never upgrades Unknown after opening the official link', async () => {
  const staged = await stageAssignmentFiles([], [new File(['local private work'], 'Work.txt', { type: 'text/plain' })])
  const saved = await saveAssignmentDraft(identity, staged, 0)
  const view = show(); await screen.findByText('Draft saved locally')
  expect(screen.getByText('Work.txt')).toBeTruthy()
  expect(screen.getByText('Ready (local files only)')).toBeTruthy()
  const link = screen.getByRole('link', { name: /Open submission in UNITBV/ })
  link.addEventListener('click', event => event.preventDefault())
  await userEvent.setup().click(link)
  expect(screen.getByText('Unknown')).toBeTruthy()
  expect(screen.queryByText('Submitted (verified)')).toBeNull()
  view.unmount()
  const after = await loadAssignmentDraft(identity)
  expect(after?.revision).toBe(saved.revision); expect(after?.savedAt).toBe(saved.savedAt)
  expect(after?.files[0].sha256).toBe(saved.files[0].sha256)
  expect(await after!.files[0].blob.text()).toBe('local private work')
  expect(fetch).not.toHaveBeenCalled()
})

it('shows selection failures as local only and leaves UNITBV status unknown', async () => {
  show(); const input = screen.getByLabelText('Select local files') as HTMLInputElement
  await waitFor(() => expect(input.disabled).toBe(false))
  fireEvent.change(input, { target: { files: [new File(['bad'], 'bad.exe')] } })
  await screen.findByText('File validation error')
  expect(screen.getByText('Failed')).toBeTruthy()
  expect(screen.getByText('Unknown')).toBeTruthy()
  expect(screen.queryByText('Submitted (verified)')).toBeNull()
  expect(await loadAssignmentDraft(identity)).toBeUndefined()
})

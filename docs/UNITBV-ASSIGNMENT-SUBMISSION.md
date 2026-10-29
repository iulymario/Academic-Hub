# Phase 6.9B — assignment submission investigation and supported hand-in workflow

## Decision

**Direct submission is not enabled.** The existing project has a demo provider, explicit visible-page metadata import, authorized document downloads and local draft storage. It has no configured institution-approved submission/status API transport or verified Moodle student binding. An editable demo student profile is not such a binding. No university-issued service configuration or approval was supplied in this task.

This is a finding about the current Academic Hub integration, **not a claim that UNITBV disables Moodle submission APIs**. The deployed Moodle version, enabled external services, accepted authentication and third-party permissions were not established. No authenticated page, API endpoint, hidden form field, password, cookie or token was inspected to investigate those settings. The extension's narrowly scoped host access and normal browser login do not establish permission for a separate submission API client. Official mobile-app access does not establish that permission either.

The supported workflow is local preparation followed by opening the exact verified assignment link. The student completes any actual hand-in and verifies its status on the official UNITBV page. No real test submission was performed.

## Official Moodle findings

Moodle external-service access requires administrator configuration of protocols/services/functions and appropriate user capabilities/authorization. Site-specific API documentation is needed to establish the deployed contract. Academic Hub has no such approved configuration or credential-handling design. [Moodle administrator web-service setup](https://docs.moodle.org/503/en/Using_web_services), [external-service documentation](https://moodledev.io/docs/5.0/apis/subsystems/external).

For a future approved connector, Moodle defines the following stages. These functions are not called by this phase:

| Stage | Documented function / endpoint | Meaning |
| --- | --- | --- |
| Assignment lookup | `mod_assign_get_assignments` | Discover assignment configuration and map course-module ID to assignment-instance ID. |
| Save assignment content | `mod_assign_save_submission` | Save the current student's submission/plugin data; inspect the actual status afterward. |
| Finalize where required | `mod_assign_submit_for_grading` | Final-submit operation, including the submission-statement acceptance parameter. |
| Verify | `mod_assign_get_submission_status` | Read the current student's authoritative submission status, using the instance ID. |

The source returns `id` and `cmid` separately. The imported `/mod/assign/view.php?id=…` value is the **course-module ID**, not a verified assignment-instance ID. The existing draft field named `assignmentId` retains its original meaning (module ID) for compatibility. This phase does not rename it, migrate keys or guess an API ID. The future policy requires a separately verified instance mapping. [Official Moodle assignment API source, 5.0 branch](https://raw.githubusercontent.com/moodle/moodle/MOODLE_500_STABLE/mod/assign/externallib.php).

File bytes can first be uploaded to Moodle's own user draft area using its documented external-service upload mechanism and authorized authentication. A successful file-area upload alone is not a completed assignment hand-in. Nothing is uploaded here. [Moodle file handling](https://moodledev.io/docs/5.0/apis/subsystems/external/files).

Moodle's student workflow can leave files saved as a draft or finalize them immediately, depending on settings. Some assignments require a separate final Submit action after saving changes. Students must check the official status and complete any required confirmation on UNITBV. The current metadata does not establish those settings. [Official assignment workflow](https://docs.moodle.org/503/en/Using_Assignment).

The 5.0 API source is an official reference, not a version claim about UNITBV. Historical mobile-app planning documents marked obsolete were not used as a live deployment contract.

## Implemented

- A reusable submission panel surrounds the existing assignment preparation context: actual course/assignment titles, imported deadline, verified link, selected files and preparation actions remain available.
- Local preparation and university status are separate. Local Draft/Ready/Failed/Unknown describe only preparation. The UNITBV status is always **Unknown**, and the confirmation identifier is explicitly unavailable because there is no authorized verifier.
- Official formats, count/size limits and final-confirmation requirements stay labeled unknown. Existing application-only staging limits remain unchanged. No university constraints are invented.
- The panel explains review of existing submissions, manual file selection/save on UNITBV, possible additional final confirmation, and official status verification before retrying. Opening the official page, saving locally or downloading a local copy never produces a Submitted state.
- No direct Submit button, status-check button, credential form, upload endpoint, submission transport or background form automation was added. There is no user preference that enables direct submission.
- The website and extension share immutable product capability declarations: direct submission and status verification are unavailable, with reason `authorization-not-configured`. These declarations describe the current product, not the remote server's feature settings or an authorization grant.
- The extension popup explains the official-page workflow in RO/EN. Extension version is **0.4.1**, with the same permissions, host allowlist, messaging restrictions and CSP as before. Existing handlers continue to reject unsupported submission/status messages. No new write-message route was added.

### Future-adapter policy tests, not a connected API

The typed state vocabulary includes Draft, Ready, Submitting, Submitted (verified), Failed and Unknown. Runtime submission/verified-success states are not reachable through the current UI because no university write/status transport exists.

`src/assignments/submissionPolicy.ts` contains pure decision/validation helpers for a future connector. It has **no fetch, upload, storage or extension-messaging operation**. Synthetic tests exercise matching submitted evidence, remote draft versus no-attempt evidence, missing authorization, current-student scope, course/module/instance mismatches, confirmation requirements, duplicate/overwrite blocks, in-flight work, stale observations and ambiguous failures. Evidence is checked for freshness again at write planning; an existing remote draft needs a separate future edit workflow and cannot be silently overwritten.

These helpers cannot authenticate a server reply or grant permission on their own. Authority must be established by a future approved transport; setting booleans is not authorization. No current production code supplies an approved authority to them. The synthetic success fixture is not a real UNITBV confirmation, and no policy test uploads a document. The possible confirmation identifier is the real submission ID supplied in a future authoritative response; no receipt number is generated locally.

A failure known to occur before sending can be Failed. A network failure after sending, or failure to verify, is Unknown: it must never trigger an automatic retry because Moodle might have accepted the operation. Local files are not removed or changed by these policy helpers.

## What remains blocked

Direct file upload, saving/finalizing a Moodle submission, reading live status and retrieving a live submission identifier require all of the following before implementation/testing:

1. UNITBV administrator approval for Academic Hub's third-party submission use, with the site's actual supported API functions and version-specific contract.
2. An institution-approved, student-scoped authentication design and secure credential handling. Browser cookies, hidden form/session fields, mobile-app tokens and an editable local profile are not substitutes. This phase neither requests nor collects credentials.
3. Verified current-student identity and a genuine course-module-to-assignment-instance mapping from the authorized service.
4. Actual assignment/plugin settings: file or online-text support, formats/count/size limits, attempt/lock/overwrite rules, submission statements, final-submit and any group requirements.
5. A reviewed transport with explicit user review and final confirmation, conservative duplicate handling, verification of the real resulting attempt/status, and preservation of drafts on every failure.
6. An approved sandbox/test assignment and **explicit user confirmation before any real test submission**. General permission to implement the feature does not authorize a test hand-in to a real academic assignment.

No draft files may be uploaded to a third-party preview/storage service. No university-side connector, backend or authentication protocol is assumed to exist.

## Safe manual test — no real academic submission

1. Run `npm.cmd run dev` on the same local origin/profile as your saved drafts. Open `chrome://extensions`, press Reload for Academic Hub, confirm **0.4.1**, and reopen its popup. No new permission grant is needed.
2. Open a previously synchronized assignment in Academic Hub and click Prepare submission. Verify the new panel shows the existing course/title/deadline/file list. An existing saved draft must load unchanged; you do not need to save it again.
3. Check that local Ready is explicitly local-only, UNITBV status remains Unknown, no confirmation identifier is fabricated, and official constraints/final-confirmation requirements are unknown. There must be no Submit to UNITBV button.
4. Read the manual workflow. Click only Open submission in UNITBV, confirm the exact imported assignment URL opens, and review the official page. **Do not upload, save changes or press Submit on a real assignment as part of this test.** Return to Academic Hub: its remote status must remain Unknown.
5. Close and reopen the preparation modal and refresh the website. Confirm the saved draft still has the same files and last-save timestamp. Test local-copy download if desired; it must not change the remote status or transmit bytes.
6. Switch RO/EN on the website and in the extension popup. The popup should explain that submission/status verification stays on the official platform. Existing detection, metadata import and explicit authorized resource downloads should continue to work.
7. Test Tab/Enter/Escape, focus restoration, mobile widths and the existing local file actions. Check favorites, planner, settings, PDF preview and course ZIP functionality. Drafts must remain outside course ZIPs.
8. In DevTools Network, selecting/viewing/saving a local draft must issue no submission/status requests to UNITBV. Explicitly opening the official link is the only navigation in this workflow. There are no automatic requests on startup or refresh.

Missing authorization, failure/unknown outcomes and duplicate protection are tested offline with fixtures, not through a real hand-in. No authenticated UNITBV submission/status read was verified during this phase.

## Validation

- `npm.cmd run test:submission`: **49 tests passed** across submission policy/UI and extension popup/worker suites.
- Complete regression suite: **306 Vitest tests across 20 suites plus 4 Node tests passed**.
- `npm.cmd run typecheck` and `npm.cmd run build`: passed.
- `node --check` for every `extension/*.js` file: passed.
- Existing 33 assignment draft tests passed, including persistence, byte storage, file validation, replacement and isolation from ZIP archives. The new UI test verifies that the saved revision, timestamp, file hash and bytes are unchanged after opening the panel and official link.

## Files

Created:

- `extension/submission-capabilities.js`
- `extension/submission-capabilities.d.ts`
- `src/assignments/submissionPolicy.ts`
- `src/components/assignments/AssignmentSubmissionPanel.tsx`
- `tests/submission.test.tsx`
- `docs/UNITBV-ASSIGNMENT-SUBMISSION.md`

Modified:

- `src/components/assignments/AssignmentPreparation.tsx`
- `src/components/assignments/AssignmentPreparation.css`
- `src/locales/ro.json`
- `src/locales/en.json`
- `extension/popup.js`
- `extension/popup.html`
- `extension/manifest.json` (version only)
- `tests/extensionPopup.test.ts`
- `tests/extensionWorker.test.ts`
- `package.json` (test command only)
- `README.md`

No dependency, existing draft schema/storage implementation, saved draft, extension worker/transfer protocol, document download service, course metadata, ZIP service or PDF viewer was changed.

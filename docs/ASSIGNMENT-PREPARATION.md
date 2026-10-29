# Phase 6.9A — local assignment preparation

Academic Hub now offers **Pregătește predarea / Prepare submission** on synchronized UNITBV assignment rows. File/resource, folder, forum and quiz rows keep their existing actions. Preparation uses the actual imported course/assignment titles, verified assignment link, and visible deadline metadata. It is loaded on demand and reuses the existing accessible native modal.

## What works

- Select multiple local files, review sizes, replace individual files, remove files, and explicitly save the draft.
- Reopen the draft after a page refresh on the same browser profile and website origin. Selecting the same normalized filename replaces that entry rather than accumulating duplicate copies. Stable file IDs include SHA-256 content identity and the normalized filename; a content update changes the file ID within the same draft record.
- Download an explicit local copy of a staged file using the existing local Blob download helper. This is useful when the original source file is no longer on the computer. No preview or execution of assignment files is added.
- Open the original verified `https://elearning.unitbv.ro/mod/assign/view.php?id=…` URL in a separate tab with `noopener noreferrer`. The application never invents an edit-submission URL, scrapes the assignment page, or uploads the draft to it.
- Clear local states: No files selected, Draft saved locally, File validation error, Ready to open the UNITBV submission page, plus explicit loading/storage errors. The last local save and unsaved edits are shown. Closing with unsaved edits asks before discarding them; persisted bytes remain unchanged until Save draft commits successfully.
- ISO deadlines with explicit offsets and date-only values use the existing RO/EN locale formatter and Bucharest timezone conventions. Other imported deadline text stays verbatim with an explanation that its exact timestamp/timezone cannot be reliably normalized. An expired explicit date/timestamp triggers an advisory. Recognizable RO/EN named calendar dates well in the past also trigger the conservative “appears to have passed” advisory, without guessing their exact timezone. This never claims that submissions are closed.

## Limits and separation

Official allowed formats, maximum sizes and file counts are **unverified**, because the current synchronized model does not provide reliable constraints. The interface says so and directs students to the original instructions.

Application safeguards are separately labeled: **50 MiB per file, 100 MiB per draft, up to 20 files**. The format list is displayed in the modal and defined in `src/assignments/drafts.ts`: PDF, common Office/OpenDocument files, plain text/CSV/Markdown, selected raster images, archives and common source-code/notebook files. These are local staging rules, not university requirements. Empty files, unsafe/path-like filenames, unsupported extensions and explicitly active/executable MIME types are rejected. Files are opaque bytes and are never executed, unpacked, inserted as HTML or sent to a preview service. These checks are not a malware scanner or a guarantee that a filename matches its contents.

Drafts use the separate IndexedDB database `academic-hub-assignment-drafts`, version 1, with a `drafts` object store. Each record atomically includes its file metadata and Blobs, version/revision and local save timestamp. The stable key is `unitbv:<genuine course ID>:assign:<genuine assignment ID>`. Both IDs are validated against the existing same-origin Moodle URL validators. No file bytes or new draft metadata go into localStorage. There is no migration or modification of the existing course document database.

The document catalog, individual/bulk downloads, PDF viewer and ZIP builder cannot enumerate this separate draft database. Drafts are excluded from course archives. Revision checks reject stale saves from another tab; storage/quota errors leave the last saved version intact and keep the current selection while the dialog remains open. Incompatible stored records are reported and not automatically deleted or overwritten. Browser storage is local to an origin/profile and can be removed by clearing site data or browser eviction; keep your original files or explicit local copies.

## What is not implemented

Opening UNITBV **does not transfer or attach files**. Students must select files and complete the official platform's submission steps manually. There is no real university submission, university status/grade lookup, hand-in verification, automatic synchronization, automatic download, credential/cookie/token handling, or remote upload. A locally saved or ready draft is never marked Submitted. The official platform alone decides whether a file or submission is accepted.

## Exact manual test

1. Run `npm.cmd run dev` on the same local origin/profile you already use, then refresh Academic Hub. No extension reload is needed. Use a previously synchronized real course with an assignment activity; if it is absent, use the existing explicit course metadata synchronization first.
2. Open its course details, select the Assignments filter, and click Prepare submission on the actual assignment row. Check original course/assignment titles, deadline information, verified Moodle assignment link, the local-only notice and unverified-university-limits notice.
3. Select two or more allowed local files, such as PDF, DOCX and CSV. Check filenames and localized sizes. Save draft and wait for Draft saved locally. Close, refresh, and reopen the same assignment: the same file list and save timestamp must return.
4. Reselect the same filename and save: there should be one entry for that name. Replace one file using its Replace action, remove another, save and refresh again. Removing all files and saving should persist an empty draft.
5. Use Local copy to save a staged file back to disk and compare it with the original. Existing course ZIPs must continue to include their normal resources and uploads, with no draft files added.
6. Click Open submission in UNITBV. Confirm the tab opens the exact imported assignment ID. Academic Hub must not populate the form or claim a hand-in. If authentication is required, log in normally on the official site. Any actual hand-in is a separate manual action outside this phase.
7. Test RO and EN, desktop/tablet/mobile widths, Tab/Enter and Escape. Escape closes the modal and restores focus to Prepare submission; unsaved changes first ask whether to discard them. Check an old imported deadline: the warning must not claim that the assignment is closed.
8. For a rejected local format or empty file, select it via the native picker's All files override where available; expect an explicit validation error and retention of earlier valid selections. Size/count limits are covered by automated tests without requiring large private files.
9. Missing/invalid assignment URLs, corrupt records, storage/quota failures and stale saves are covered by synthetic tests. Do not corrupt your real site data to test them; use a disposable profile/test fixture if manually exploring those failures.
10. In DevTools Network, filter `elearning.unitbv.ro`. Selecting, replacing, saving or reopening a draft must not issue university requests. Only explicitly opening the official link navigates there. DevTools Application should show draft bytes in their own IndexedDB database, with the existing document database unchanged.

## Validation

`npm.cmd run test:assignments`: **33 tests passed**. Coverage includes multiple-file staging, real byte persistence and reopen, same-name deduplication, replacement/removal, empty saves, unsafe names/types, file/count/aggregate limits, missing/invalid URLs, genuine identity separation, ZIP exclusion with an actual archive fixture, stale revisions, atomic failed writes, visible storage errors, incompatible data preservation, hash mismatches, localized deadlines, raw deadline handling, assignment-only actions, Escape/focus restoration, explicit local copy, unsaved-discard handling, late read cleanup and repeated-click guards.

The complete regression suite passed: **278 Vitest tests across 19 suites plus 4 Node tests**. `npm.cmd run typecheck` and `npm.cmd run build` passed. Tests use fake IndexedDB/jsdom and synthetic local files; actual Chrome layout, native file picker and authenticated official-page navigation remain manual checks. No live submission or authenticated UNITBV workflow was claimed or performed.

## Files

Created:

- `src/types/assignmentDrafts.ts`
- `src/assignments/drafts.ts`
- `src/assignments/deadline.ts`
- `src/data/assignmentDraftStorage.ts`
- `src/components/assignments/AssignmentPreparation.tsx`
- `src/components/assignments/AssignmentPreparation.css`
- `tests/assignments.test.tsx`
- `docs/ASSIGNMENT-PREPARATION.md`

Modified:

- `src/components/ui/BrowserSectionsView.tsx`
- `src/components/ui/BrowserSectionsView.css`
- `src/components/ui/BrowserCourseDetails.tsx`
- `src/locales/ro.json`
- `src/locales/en.json`
- `package.json` (assignment test command only)
- `README.md`

No dependencies, extension files, existing IndexedDB document code, PDF viewer, ZIP/download services, synchronization protocol or course metadata models were changed.

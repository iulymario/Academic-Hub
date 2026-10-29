# Phase 8.4A — AH-001 private async output lifetime

Implemented on 2026-10-19. Scope: AH-001 only. The original audit remains a historical record; this report describes its targeted remediation.

## Confirmed root cause

`useDocuments` captured the correct storage owner, but its action continuations did not capture an output lifetime. After awaiting a provider or ZIP, they could call `downloadBlob`, publish progress/errors/success, or complete UI callbacks after the initiating workspace unmounted. The extension document and metadata import pages similarly lacked a fence before delayed browser-history changes. Batch downloads had a mounted flag and an abort controller, but did not bind completed archives to an owner generation.

Storage ownership and output authorization are separate concerns. Correctly caching bytes in A's IndexedDB does not authorize a browser save while B is using the application.

## Mechanism

- `setWorkspace` increments an in-memory generation only when the owner changes and invalidates registered lifetimes. Repeated renders of the same owner do not cancel work.
- A lifetime captures owner, generation and a fresh mount-scoped `AbortController`. It is permanently invalid after disposal or an owner change, including A → B → A.
- `useWorkspaceLifetime` creates/disposes the scope in a layout effect. StrictMode effect replays create a fresh scope; previously captured operations never revive.
- Each action captures its scope before starting. Checks after awaited work and immediately before browser output prevent stale downloads, archive offers, navigation/history replacement, and UI completions. Late errors and finally/progress callbacks are suppressed for closed scopes; rejected operations remain handled.
- Individual/provider downloads, all/selected/course local ZIPs, real course/folder batches, receiver review/save, metadata review/confirmation, preview completion, and related caller completion state use the guard.
- The shared ZIP builder checks the supplied lifetime between asynchronous stages and during compression callbacks. Every production UI caller supplies a guard; its optional argument preserves non-UI/test compatibility.
- Batch controllers abort when their captured lifetime expires. Document receiver cleanup requests existing protocol cancellation when an uncommitted transfer is pending. Authorize/chunk replies are checked again after receipt before progress or commit.
- Provider interfaces and Chrome message APIs do not expose a general abort signal. Such requests may finish, but invalidated UI cannot use their result. A transaction already in progress may commit only to its captured original owner; its acknowledgement can finish without touching another workspace's history/UI. No rollback, reassignment or deletion is performed.

No storage schema/namespace, consent, origin/capability verification, digest verification, file size limit, extension permission, Supabase flow or extension version changed. No user data was reset, migrated or uploaded. There are no new user-visible strings requiring translation.

## Exact changed files

| File | Change |
|---|---|
| `src/data/workspace.ts` | In-memory owner generation and invalidation subscriptions; existing scoped storage behavior retained. |
| `src/data/workspaceLifetime.ts` (new) | Captured owner/generation/mount capability, abort, check and disposal. |
| `src/hooks/useWorkspaceLifetime.ts` (new) | React lifecycle binding and stable capture function. |
| `src/hooks/useDocuments.tsx` | Guard resolver, inventory completion, actions, ZIP progress and browser saves. |
| `src/documents/createZip.ts` | Optional cancellation/lifetime checkpoints around reads and compression. |
| `src/documents/extensionDocumentTransfer.ts` | Recheck cancellation after authorization and chunk replies, before consuming late results. |
| `src/components/documents/ExtensionDocumentImport.tsx` | Teardown cancellation, guarded review/save results and history. |
| `src/components/documents/CourseBatchDownload.tsx` | Bind batch controller/results/ZIP offer/save to captured lifetime. |
| `src/pages/ExtensionImport.tsx` | Guard delayed metadata confirmation before persistence and history after acknowledgement. |
| `src/components/documents/CourseCardZip.tsx` | Guard late local button completion. |
| `src/components/documents/ImportedDocumentActions.tsx` | Guard late download error feedback. |
| `src/components/documents/ZipSelection.tsx` | Guard post-download modal close callback. |
| `src/components/documents/DocumentPreview.tsx` | Guard deferred cache reads and download/reload feedback. |
| `tests/workspaceLifetime.test.tsx` (new) | 19 synthetic lifecycle regression cases. |
| `docs/ACADEMIC-HUB-AUDIT.md` | Link the historical AH-001 finding to this remediation report. |
| `docs/PHASE-8.4A.md` (new) | Implementation, checks, limits and browser checklist. |

The production build also regenerates ignored `dist/` outputs and TypeScript build metadata; these are generated artifacts, not source changes.

## Regression coverage

The 19 new cases exercise:

- Permanent generation invalidation, same-owner renders, unmount and StrictMode.
- Deferred A provider downloads followed by B, Guest, or A → B → A: no browser save, B/Guest stay empty, A bytes remain recoverable.
- Active A/B/Guest downloads still save normally; late provider rejection is handled.
- Course/all/selected ZIP completion after logout, late progress, and cancellation checkpoints after a pending blob read.
- Receiver unmount before a late chunk: no partial bytes, completion acknowledgement or history mutation.
- Receiver unmount after commit but before acknowledgement: A's committed bytes remain recoverable, B stays empty, no late history mutation.
- Metadata confirmation deferred before save versus acknowledgement deferred after save: no late merge/history effect; already committed A metadata remains A's.
- Batch abort on teardown with late progress/results and course/folder ZIP completion after A → B → A even without relying on unmount.

Existing suites additionally cover explicit transfer cancellation with a late chunk, normal receiver acknowledgement and local ZIP output, account isolation, auth/logout/login, draft preservation, partial batch confirmation, previews, extension protocol checks and Guest actions. All test records/bytes are synthetic. No live Moodle requests or real credentials were used.

## Validation

Run from the project root in PowerShell:

```powershell
npm.cmd run typecheck
npm.cmd exec vitest run -- --exclude tests/elearning.test.mjs --environment jsdom --maxWorkers 2
npm.cmd test
$files = @(rg --files extension -g '*.js')
foreach ($file in $files) {
  node --check $file
  if ($LASTEXITCODE -ne 0) { throw "Syntax check failed: $file" }
}
npm.cmd run build
```

Results: TypeScript passed; **500 Vitest tests / 28 files passed** (including 19 new cases); **4 Node tests passed**; **22 extension JavaScript files passed syntax checks**; production build passed. The existing approximately 810 kB main-chunk warning remains; bundle splitting is outside AH-001.

An initial focused run had one test-fixture failure: it attempted to synchronize sections for a course without first importing its overview identity (`courseSync.importFirst`). The fixture was corrected to use an ordinary overview metadata import for the acknowledgement test. Subsequent runs passed. This did not require changing the import pipeline or replacing an actual error with success.

## Remaining async limits

- A browser download already dispatched while the original scope was active cannot be recalled by a later logout.
- In-flight non-abortable provider/Chrome replies and atomic IndexedDB transactions may finish in the original owner namespace. The output guard suppresses late private UI/browser output; it does not erase completed data or guarantee immediate CPU/network termination. ZIP cancellation is cooperative between reads/compression callbacks.
- Generations are per application instance, not a cross-tab revision/serialization protocol. This fix does not address AH-002 metadata write races.
- AH-003 capability consumption before durable metadata save and AH-004 chunk retry semantics remain as audited. No protocol repair was attempted here.
- New private async UI actions must capture the lifetime and recheck before output. This is a targeted repair of the audited document/ZIP/import paths, not a claim that all future side effects are automatically safe.
- Browser-native Save dialogs, live Supabase logout timing and authenticated Chrome-extension transfer timing still need manual verification. Automated tests use jsdom, fake IndexedDB and mocked extension/provider responses.

## Short browser checklist

1. Run `npm.cmd run dev`; reload the website. No extension reload/version change is required for these website-only changes.
2. In a disposable test account A, download one existing local document and create a local course ZIP while staying signed in. Both should work; Guest should also retain ordinary download/ZIP behavior.
3. Start a sufficiently slow document/batch/ZIP operation, then log out or switch to B before completion. No later save, completed archive offer, stale success/error or history redirect should appear in B. Use synthetic test files; DevTools network throttling can help with network transfers, but not local compression.
4. Return to A. Files committed before teardown should still preview/download. B must not contain A's records or drafts. Do not clear storage between these checks.
5. Test course and folder batches, selected files, and all-course ZIPs. Cancel mid-transfer: no automatic ZIP should follow; existing explicit partial-report/confirmation behavior should remain.
6. With a test extension handoff pending, leave its receiver page before chunks/acknowledgement complete. The new page's address/history must remain unchanged; returning to A should retain an already committed file. Repeat for metadata confirmation.
7. Repeat a switch A → B → A before an old request resolves: the old operation must remain invalid. Only a new explicit action may save.

## Next phase estimate

Phase 8.4B, if authorized for AH-002, remains approximately **8–12 engineering hours**, including serialization/revisions across metadata writers, owner-filtered cross-tab updates, and real two-tab interleaving tests. This estimate excludes other audit findings and Smart Sync. Neither has been started.

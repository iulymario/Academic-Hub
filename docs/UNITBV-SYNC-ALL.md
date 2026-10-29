# Phase 6.10A — sequential UNITBV metadata synchronization

Extension version: **0.5.0**. The website and extension were extended in place. No dependencies, host permissions or browser permissions were added, and no IndexedDB schema/data was reset.

## Implemented processing

The popup's **Sincronizează toate materiile / Synchronize all courses** action discovers courses on the current authenticated overview using the existing `content-script.js` parser. A membership filter restricts those already-validated records to visible links inside recognized enrolled-course overview containers. Recent-course blocks outside that overview and arbitrary links supplied in messages are excluded.

The student reviews the discovered list on a dedicated extension progress page and explicitly presses Start synchronization. That page then requests one course step at a time. The extension opens one temporary, inactive UNITBV tab, navigates it sequentially to the verified discovered course URLs, waits for ordinary page loading, and injects the **existing `course-page.js` parser**. It does not use a Moodle API, cross-origin fetch, hidden form endpoint or credential extraction. The normal browser session handles access just as it would for a manually opened course page. Moodle may load its normal page assets; Academic Hub does not initiate file-resource downloads or cache new document bytes.

Each capture uses the same URL, course and section/activity validators as individual synchronization. The individual worker now calls the shared capture validator too. Titles and visible professor names are kept; when a course header has no professor, a reliably captured professor from that course's overview card is retained. No missing teacher, date, activity, submission state or file is invented.

Chrome permits tab creation/navigation without the broad `tabs` permission, while the existing host permission permits access to matching tab URL metadata and script injection. The manifest still requests only `scripting`, `storage` and `https://elearning.unitbv.ro/*`. [Chrome tabs API permissions](https://developer.chrome.com/docs/extensions/reference/api/tabs).

Moodle's official overview template uses the `data-region="myoverview"` container supported by the membership filter. This is a source/template check, **not a live UNITBV DOM capture or a claim about its deployed version/theme**. [Official Moodle overview template](https://raw.githubusercontent.com/moodle/moodle/MOODLE_500_STABLE/blocks/myoverview/templates/main.mustache).

## Scope and honest limits

- **Only currently visible enrolled overview cards are discovered.** The primary recommended URL is `https://elearning.unitbv.ro/my/courses.php`; a recognized enrolled overview on `/my/` is also supported. This is not a server-wide enrollment query.
- Select the intended overview filter and load the relevant overview page before discovery. Hidden courses, other pagination pages and absent cards are not guessed or automatically enumerated. The progress title and scope note say “all visible enrolled courses.”
- Course synchronization captures visible sections/activities that the existing parser supports. Collapsed, paginated or unsupported course content can remain absent; the existing partial-merge behavior preserves previously imported metadata instead of treating unseen content as deleted.
- No file/module activity page is crawled. Only course overview and verified `/course/view.php?id=…` pages are read. Assignments remain metadata, not submitted work or downloaded files.
- The existing 200-course, 100-section and 1000-activity validation limits still apply. Discovery has a 10-second limit; each course step has a 25-second limit; a job has a 30-minute age limit. There is a conservative 600ms pause between course steps, plus normal load/parser time.
- The extension caps retained metadata to leave room for review/transfer copies: at most 2 MiB and at most one-quarter of the browser's reported session-storage quota (with a conservative fallback for older Chrome). An oversized course result is reported as failed with a limit message, never silently truncated. Use a smaller visible overview batch or individual synchronization.
- Access failures, login/SSO redirects, mismatched course URLs, unsupported layouts, parser failures, timeouts and storage failures are reported with bounded error codes. No login is bypassed and no cookie/token/password is inspected. Existing site access must still be granted in Chrome.

## Progress, cancellation and lifecycle

The progress page shows discovered, processed, successful, failed and unprocessed course counts; skipped cards/activities; current course; failed-course names/reasons; and cancellation. “Successful” means a validated metadata capture, **not yet a successful website import**. Import confirmation is a separate step.

Cancellation interrupts the in-flight operation, stops subsequent navigation and closes only the university tab created by this job. Previous captures can still be reviewed. A failed course closes/releases its temporary tab before the next course begins, without cancelling the remaining job. Closing the progress tab cancels the job and releases the owned course tab.

Use **Vezi sincronizarea și rezultatele / View synchronization and results** in the popup to reopen the last job's progress/results, including cancelled partial results. Reopening does not visit another university course automatically. A refresh reads progress only; it may observe the completion of an already-authorized in-flight step, but another step requires explicit Start. A lost in-flight service-worker operation is marked Interrupted rather than replayed. Progress versions prevent a late status reply from rolling back displayed counts.

The dedicated extension page drives bounded steps rather than keeping one long background request alive. Chrome service workers can be terminated, so progress is committed after each course to `chrome.storage.session`, and no course processing starts from worker startup, a general timer or website refresh. [Chrome service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle).

Results remain session-local until imported, a new job replaces them, or Chrome/extension restart clears the session. Import results you want to retain. An abrupt browser/extension reload can lose session ownership; if an ordinary temporary UNITBV tab remains after that interruption, close it manually. Cached website documents/drafts are unaffected. New extension downloads are blocked while the metadata job owns its temporary tab, preventing a document download from depending on a tab about to navigate away. Existing local cached downloads/ZIPs still work.

## Website merge and secure review

Review results in Academic Hub reuses the existing native Chrome extension-to-website bridge, allowlisted localhost origin, exact review route, tab binding, random expiring transfer code and one-time confirmation. There is no `postMessage`, wildcard origin or HTTP write endpoint.

The bridge adds an optional validated bulk summary, with successful-record count checks and nonoverlapping failed/successful course identities. The review page displays completed/cancelled/interrupted state, counts, unprocessed/skipped items and failure reasons. It imports only successful validated captures after the student's existing review/consent confirmation; a title-only overview is never reported as full course synchronization.

Previously, the importer rejected course sections until an overview-only course record had already been imported. Confirmed bulk transfers now opt into allowing new synchronized records **inside the existing merger**, avoiding a separate importer or a partially persisted seed/import sequence. Individual synchronization keeps its existing import-first rule. Shared URL/source validation and stable identities remain unchanged.

Real browser-imported records remain separate from demo records. Repeated merges deduplicate by canonical course/resource URLs, preserve section/activity structure and retain unseen earlier metadata. Failed and unprocessed courses are not removed or overwritten. The existing hook persists first and immediately updates application state, so confirmed results appear in the catalog/dashboard without a reload and survive later browser refresh.

No course document bytes, assignment drafts, favorites, profile, planner, settings or language preferences are changed by a metadata merge. Drafts remain in their separate IndexedDB database and stay outside ZIP archives. Direct assignment submission remains unavailable.

## Guided fallback

If the overview membership layout cannot be recognized, Chrome denies site access, or a course cannot be loaded/parsed, the extension does not claim bulk success. It reports the limitation and retains available results.

Use the existing **Open UNITBV courses**, **Detect courses**, review/import flow to establish missing overview records. Then open a failed course normally and use **Sync current course**, followed by its existing confirmed import. Expand the relevant content manually if necessary. If Chrome withheld the already-declared UNITBV host access, review Academic Hub's Site access in Chrome before retrying. No broader permission is silently requested.

## Exact manual test on authenticated UNITBV

1. Run `npm.cmd run dev -- --port 5173 --strictPort` on the same origin/profile as your saved documents and drafts. Open `chrome://extensions`, Reload Academic Hub and verify **0.5.0**. Close stale popups. No new permission grant is requested.
2. Log into UNITBV normally and activate `https://elearning.unitbv.ro/my/courses.php`. Set the intended enrollment filter and show the cards you want synchronized. Do not use an administrator catalog or an unrelated/recent-only block.
3. Open the extension and press Synchronize all courses. Verify the discovered list and scope note on the new progress tab. No course should have been visited yet; the original overview stays open.
4. Press Start synchronization. Observe one temporary inactive UNITBV tab, sequential course progress and current course name. Check that no resource file downloads, assignment actions or new document bytes are initiated.
5. At completion, review failures, skipped activities and unprocessed counts. Press Review results in Academic Hub, choose the matching local origin, use the existing review button/checkbox, and confirm the import. Verify new and updated courses, sections and activities in My Courses and Dashboard, then refresh the website.
6. Repeat the same operation. Course IDs and activity URLs must not duplicate. Existing downloaded PDFs must still preview locally; local uploads and ZIP downloads, favorites, settings and saved assignment drafts must remain intact.
7. Start another job and Cancel during processing. Verify the owned tab closes, subsequent courses stop and partial counts are honest. Review/import available captures if desired. Also close the progress tab mid-job and use View synchronization and results to reopen the cancelled results without automatic navigation.
8. Refresh the progress page while a step is running: it may observe that step finishing, but must not automatically request another course. If a worker is interrupted, expect Interrupted and available prior results, not an invented complete result.
9. Test RO/EN in the popup, progress tab and website review page; keyboard navigation, progress labels and mobile widths. An unsupported overview or expired login must produce a clear error and the guided individual fallback.
10. Do not alter real course permissions or corrupt private storage to force failures. Timeout, restricted redirects, capacity/storage errors, cancellation and malformed packets are covered with synthetic tests. Use a disposable test profile/course if exploring them manually.

**Live verification limitation:** authenticated UNITBV bulk traversal was not run in this development session. Automated tests use mocked Chrome tab/session APIs and representative visible DOM fixtures; the official-template selector check does not verify a particular live UNITBV theme. The implementation performs actual ordinary tab navigation/DOM extraction when used in Chrome, but live success must be confirmed through the steps above.

## Automated checks

- `npm.cmd run test:sync-all`: 58 tests across the bulk, popup and worker suites passed.
- Coverage includes overview membership/discovery, sequential multi-course parsing, deduplication, new-course merge, partial failures, restricted redirects, missing layouts, cancellation and late tab creation, timeout/timer cleanup, cold-worker interruption, controller closure/reopen, forged senders, existing confirmed transfer, byte/draft/favorite preservation, failed-course preservation, summary validation, RO/EN progress-page behavior, refresh without auto-resume, quota/storage errors and download exclusion while the owned tab navigates.
- TypeScript validation, production build, Node tests and syntax checks for every extension JavaScript file passed. See the final regression totals below.

## Files

Created:

- `extension/sync-all-contract.js` and `extension/sync-all-contract.d.ts`
- `extension/sync-all-jobs.js`
- `extension/sync-all-strings.js`
- `extension/sync-all.html`, `extension/sync-all.css`, `extension/sync-all.js`
- `tests/syncAll.test.tsx`
- `docs/UNITBV-SYNC-ALL.md`

Modified:

- `extension/background.js`, `extension/protocol.js`
- `extension/popup.html`, `extension/popup.js`, `extension/manifest.json`
- `src/data/browserCourseImport.ts`, `src/hooks/useBrowserCourses.ts`
- `src/providers/extensionBridge.ts`, `src/pages/ExtensionImport.tsx`
- `src/locales/ro.json`, `src/locales/en.json`
- `tests/extensionPopup.test.ts`
- `package.json`, `README.md`

No existing IndexedDB storage/schema, file bytes, assignment draft schema/storage, PDF viewer, ZIP builder, downloaded-resource schema, individual DOM parsers or submission integration was modified. The manifest's only change is its version number.

Final regression validation: **341 Vitest tests across 21 suites plus 4 Node tests passed**. `npm.cmd run typecheck`, `npm.cmd run build` and JavaScript syntax checks for all extension files passed. No authenticated UNITBV bulk traversal was performed or claimed.

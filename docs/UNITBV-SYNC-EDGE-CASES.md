# Phase 6.10B — bulk diagnostics, folder files and section titles

Extension version: **0.5.1**. Existing permissions remain `scripting`, `storage` and `https://elearning.unitbv.ro/*`. No database reset, new dependencies or authentication APIs.

## What was reproduced and fixed

- The previous overview detector required a recognized card/name wrapper. A synthetic enrolled overview containing visible, named course links without those wrappers reproduced a missed ASD entry. A conservative fallback now reads these links **only inside recognized enrolled overview containers**. Hidden, image-only and foreign links remain excluded. This demonstrates a supported layout fix, not proof that the student's ASD uses that markup.
- A reused Chrome tab can briefly report its previous completed course following navigation. Bulk processing now waits, within the existing 25-second bound, when that URL is precisely the preceding known course. Unexpected destinations are still rejected; no content is parsed there.
- A legacy visible header using a page-header H2 and a section DIV with an observed section ID is supported. No title or section identity is inferred from the browser title or hidden state.
- The section text collector previously included anchor-based UI controls. Section-only extraction now excludes recognized action containers and collapse/expand-all control nodes. Legitimate section names, section navigation links and activity titles are retained. Stable section IDs update in place. A conservative correction for old name-based IDs requires a matching observed title prefix/control suffix **and shared activity URL**, and retains the old ID so cached file associations remain valid.
- A folder was correctly classified as a folder but there was no child-file inspection flow. Folders are still **not files**. Explicit current-folder inspection now reads visible `mod_folder/content` anchors in recognized Moodle folder trees, with a verified known parent folder/course relationship.

The exact cause of the student's ASD failure is **not established**: no live ASD discovery/failure diagnostic or authenticated DOM was supplied during this change. Do not treat the synthetic ASD fixtures or navigation regression test as verification of the real ASD course. The user has confirmed that other courses synchronize; this update still needs live ASD and Finance-folder testing.

## Bulk diagnosis and manual test

1. Start the website using `npm.cmd run dev` at the existing supported local origin.
2. In `chrome://extensions`, reload Academic Hub and confirm **0.5.1**. Refresh the UNITBV overview/course tabs. Existing local files and drafts are retained.
3. Open `https://elearning.unitbv.ro/my/courses.php`, log in normally and make ASD visible by choosing the correct filter/page. Open the popup, click **Synchronize all courses**, review the discovered list and explicitly start.
4. Expand **Safe diagnostics: discovery and failures** on the progress page. Its JSON contains only course titles/canonical IDs/URLs, bounded counts and allowlisted diagnostic codes, never raw HTML, credentials or document contents.
   - ASD absent from discovered list: compare its genuine ID with `unparsedIds` (visible enrolled link lacked supported title extraction) or `excludedIds` (detector found it outside the recognized enrolled block). An ID absent from both lists may be hidden, paginated or absent from recognized overview content; no enrollment is inferred.
   - ASD listed but failed: `stage` identifies `navigation`, `extraction`, `validation` or extension `storage`; the visible message gives a next step. Validation includes a safe reason and field. Open ASD manually and run individual sync to compare.
   - ASD listed with no activities: the capture note explicitly reports identity-only data. Expand visible Moodle sections and re-sync; no content is fabricated.
   - Captured but missing from the website: review the successful list, confirm its import in the bound Academic Hub tab and inspect the website's visible storage/merge error. Browser console messages `[Academic Hub course merge]` contain IDs and actual added/updated/unchanged counts; `[Academic Hub course merge failure]` identifies website-merge errors. Capturing is separate from saving.
5. Repeat sync/import, refresh Academic Hub and verify one course per Moodle ID, preserved favorites/files/drafts, and current section/activity counts.

Logs `[Academic Hub bulk discovery]` and `[Academic Hub bulk failure]` in the extension worker provide the same safe discovery/stage fields. No raw navigation/SSO destination is logged.

## Folder contents and individual downloads

1. Open Finance's actual course page. In the extension click **Sync current course** and import/confirm it using the existing flow. Keep this recently inspected course context; it expires after 10 minutes.
2. Open **Materiale Seminar Finante - IE** using its real imported **Open in UNITBV** link or the popup's **View folder contents** button. The destination comes from the captured folder activity; no example folder ID or URL is synthesized.
3. Expand any subfolders you want to inspect on the official page. With that folder tab active, reopen the extension and click **Read current folder / Citește folderul deschis**. This is a bounded 3.2-second DOM scan, not a fetch/crawl. No document bytes are downloaded.
4. Review the file metadata, click **Import to Academic Hub**, then review/confirm it again in the website. Repeating inspection/import deduplicates by canonical file URL; unseen existing children remain preserved.
5. In the popup, select an individual child's **Download document** action. Keep either the known parent folder or matching course tab active. The existing downloader verifies the actual response, rejects login/error HTML, redirects, failed access and incompatible file signatures, enforces **20 MiB per file**, and stages bytes for the existing tab-bound, expiring, consent-based local transfer.
6. Click **Save to Academic Hub**, review and confirm local saving in the application. The file is stored under the genuine course ID and stable resource URL in the existing IndexedDB resource store. Hash-based unchanged/update handling is reused. Assignment drafts and uploaded files stay isolated.
7. On Finance details click **View folder contents / Vezi conținutul folderului**. It shows the imported child list, metadata-only explanation, existing Preview/local Download actions for cached files, and download guidance for uncached files. Verify PDF preview, refresh persistence and course ZIP inclusion. ZIP files remain organized by course/section using the existing JSZip path.
8. Switch RO/EN and repeat opening/closing the folder modal by keyboard. Native dialog focus management and Escape handling are reused.

Unsupported layouts, expired/unknown course context, hidden/collapsed children, empty visible trees and restricted links produce explicit messages and the official-page fallback. Only visible links from the recognized file tree are inspected, not forms, participants, grades, cookies or tokens. Third-party redirects, signed/query-token resources and nonstandard handlers are unsupported. No attempt is made to retrieve their hidden credentials.

There is **no separate remote whole-folder ZIP button**. The existing course ZIP batch includes explicitly inspected, validated folder children and retains its progress/cancellation/backoff/partial-failure consent. Already cached children also work with existing local ZIP selection. Moodle's native folder archive endpoint is not called or treated as a file. The specific Finance folder URL/tree and successful authenticated child transfer remain unverified here.

The supported tree/file area was checked against the [official Moodle folder renderer](https://github.com/moodle/moodle/blob/main/public/mod/folder/renderer.php). Its `folder_tree*` IDs and explicit `mod_folder/content` links inform synthetic fixtures; this is not a live UNITBV DOM capture.

## Verification performed

- **361 Vitest tests across 22 suites passed**, including newly added synthetic ASD list/header, discovery membership, navigation race, parser/validator stage, folder tree, parent validation, duplicate, safe response, persistence, ZIP bytes, failed storage, cancellation, title cleanup and bilingual modal/popup tests.
- **4 Node demo-provider tests passed** (`npm.cmd test`).
- After the final bulk capture-note change, the affected bulk/popup suites were rerun: **48 passed**.
- `npm.cmd run typecheck`, `npm.cmd run build`, and `node --check` on every extension JavaScript file passed.
- No authenticated UNITBV access, download or assignment submission was performed by the developer agent. Existing broader tests cover document preview, ZIP partial failures, favorites, draft preservation, extension authorization and UI translations.

Run focused checks:

```powershell
npm.cmd exec vitest run tests/folderSync.test.tsx tests/courseSync.test.tsx tests/courseDetection.test.ts tests/syncAll.test.tsx tests/extensionPopup.test.ts -- --environment jsdom --maxWorkers 2
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
Get-ChildItem -LiteralPath extension -Filter *.js | ForEach-Object { node --check $_.FullName; if ($LASTEXITCODE -ne 0) { throw $_.Name } }
```

## Files changed

- Extension detection and diagnostics: `extension/content-script.js`, `course-page.js`, `sync-all-jobs.js`, `sync-all.js`, `sync-all.html`, `sync-all-strings.js`.
- New explicit folder inspection: `extension/folder-page.js`, `folder-jobs.js`; wiring in `background.js`, `popup.js`, `popup.html`; version in `manifest.json`.
- Shared schema and existing download path: `extension/resource-schema.js`, `resource-schema.d.ts`, `document-contract.js`, `document-contract.d.ts`, `document-jobs.js`, `download-in-page.js`.
- Website: `src/data/browserSections.ts`, `browserCourseImport.ts`; `src/types/browserCourses.ts`, `index.ts`; `src/documents/unitbvDocuments.ts`, `courseBatch.ts`; `src/components/documents/ImportedDocumentActions.tsx`, new `ImportedFolderActions.tsx`; `src/components/ui/BrowserSectionsView.tsx`, `activityPresentation.ts`; `src/locales/ro.json`, `en.json`.
- Tests: `tests/courseDetection.test.ts`, `courseSync.test.tsx`, `syncAll.test.tsx`, `extensionPopup.test.ts`, new `folderSync.test.tsx`.
- Documentation: `README.md` and this guide.

IndexedDB implementations, draft storage, PDF viewer, authentication, ZIP archive builder and host permissions were not replaced or reset.

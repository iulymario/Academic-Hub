# Phase 6.10C — unified metadata sync and folder layout

Extension **0.6.0**. Existing website, stored courses, IndexedDB documents, assignment drafts, favorites and permissions are preserved. No new dependencies or authenticated API endpoints.

## Student workflow

The popup has two permanent primary actions: **Sincronizează tot / Synchronize all** and **Deschide Academic Hub / Open Academic Hub**. It clearly says that UNITBV authentication is not verified until normal page access succeeds; it never displays a fabricated Connected badge. The local Hub address can still be chosen in Advanced options and remains restricted to the two existing port-5173 origins.

With the authenticated enrolled overview active, Synchronize all discovers the currently displayed courses using the existing parser and enrolled-overview membership filter. The primary click grants a one-use, tab-bound run instruction to the extension progress page; no second Start click is needed. The progress controller sequentially visits known course pages, then supported folder activity pages observed in each course. It reuses the existing course parser, folder reader, shared runtime validators and confirmed import bridge. Only ordinary UNITBV page navigation and visible DOM metadata are used.

Each course or folder step has its own **25-second bound**. There is a conservative **600ms pause** between steps, plus normal navigation and parser time. No files are fetched by the document downloader during synchronization, no Page body or project milestones are interpreted as personal assignments, and no assignment is submitted.

When processing finishes with available course results, the existing Academic Hub import review opens automatically. The student still reviews the exact courses/sections/files and explicitly checks consent and confirms before local course data changes. Captured metadata is not a successful local save, and neither implies downloaded bytes. Partial/cancelled results can also be opened explicitly using Progress and results.

Advanced options is a native collapsed `<details>` section containing Detect courses, Sync current course, Read current folder, View results, diagnostics and the existing individual metadata import controls. Individual document transfers and pending batch approval retain their visible progress/consent panels. Open Academic Hub only opens the selected allowlisted local website; it performs no writes.

## Lifecycle, security and honest partial results

- No discovery or traversal on extension/browser startup, refresh, polling or a timer. A fresh primary click is required. A progress-page refresh only observes an in-flight authorized step and never launches the next step automatically.
- The primary-click run instruction is atomically consumed once by the bound controller and expires after 60 seconds. Reopening progress through View results clears any unused instruction; it cannot unexpectedly resume old traversal. A stopped/interrupted job can be explicitly resumed using the progress page's Start control when appropriate, or restarted from the overview.
- Closing the controller or cancelling from the progress page/popup aborts the current bounded step, closes owned temporary tabs and preserves already captured results. Late parser results cannot be merged after cancellation. No unrelated student tabs are closed.
- Popup status polling only reads progress and supports cancelling an active job. It does not navigate, synchronize or download. A worker restart without an in-flight step marks the job interrupted rather than replaying requests.
- Course counts and folder counts are separate. A valid course capture with a failed folder is shown as a course success **and** an explicit folder failure, never complete folder success. Folder failures and pending folders are included in final review counts; failed folder URLs are validated and linked for the manual fallback.
- If a folder exposes some files but contains collapsed/hidden child lists or recognized collapsed-tree controls, visible files can be retained while that folder is flagged partial. The extension never clicks those controls, scrapes hidden child contents or claims completeness. At the end, one folder fallback explains: open the real folder, expand it, then use Advanced options → Read current folder.
- Login/SSO redirects, unexpected destinations, unsupported folder layouts, empty visible file lists, timeouts and storage limits are reported; no credentials or raw redirect URLs are retained in diagnostics. Other courses continue safely.
- Discovery covers only currently visible enrolled overview courses. It does not change overview filters, page through hidden enrollment or claim all server-side enrollments. Existing 200-course/100-section/1000-activity and metadata quota limits remain in force. The whole job retains its 30-minute age limit.
- Exact same-origin course/folder/file identities, origin-restricted Chrome external messaging, random expiring transfer codes, bound website tabs, one-time handoff and final user confirmation remain intact. No passwords, cookies, tokens, hidden credentials or private form fields are extracted.
- Existing explicit individual/batch downloads retain response validation, 20 MiB/file, cancellation and partial ZIP consent. Synchronization can load Moodle's normal page assets as ordinary browsing does; it never calls the file downloader or caches new document bytes.

The existing folder reader is based on Moodle's [official folder template](https://github.com/moodle/moodle/blob/MOODLE_405_STABLE/mod/folder/templates/folder.mustache) and [tree template](https://github.com/moodle/moodle/blob/MOODLE_405_STABLE/mod/folder/templates/tree.mustache). These establish representative upstream structures, not UNITBV's deployed theme/version or live authenticated access.

## Finance filename layout fix

The folder modal previously reused `.activity-row`, whose first column is a fixed-width icon column. A folder child row has no icon, so its filename landed in that narrow first column. The fix uses dedicated folder classes and a dedicated stylesheet:

- Desktop: `minmax(0, 1fr)` filename column and a bounded, wrapping actions column.
- Below 720px: one column, with file information above the action buttons.
- Normal word breaking and wrapping at spaces, full readable filename, full-text `title` tooltip, no character-by-character `break-all` rule.
- Readable local availability, preserved Preview/local Download, Download to preview, original UNITBV links and folder ZIP.
- Download progress/errors remain in the existing extension transfer and confirmation page. The modal explains this explicitly. **Downloaded** still comes only from a matching available IndexedDB blob, never the metadata capture or extension ready/staged state.

The folder UI is loaded lazily through the existing section view so its UI/CSS does not enlarge initial page loading. Component/static CSS regression checks cover the long Finance filename at configured 390px and 1024px widths; jsdom does not perform real browser layout. Actual visual sizing still needs the manual check below.

## Real-browser test

1. Run `npm.cmd run dev`. Reload Academic Hub in `chrome://extensions` and verify **0.6.0**. Refresh Academic Hub and UNITBV tabs. Do not clear storage.
2. Open `https://elearning.unitbv.ro/my/courses.php`, sign in normally, select the intended course filter/page and make Finance/ASD visible.
3. Open the popup. Verify only Synchronize all/Open Academic Hub are permanent primary actions and Advanced options is collapsed. Press Synchronize all **once**.
4. Observe the opened progress page: course processing and known folder metadata visits should start without another Start click. Check separate course/folder counts and names. Expand Advanced options in a reopened popup to verify individual troubleshooting controls are retained.
5. Wait for the final Academic Hub review to open. Inspect the summary, including partial/inaccessible folders, check consent and confirm import. Without that confirmation, no website course metadata should change.
6. Confirm ASD still contains Anunțuri and Teme proiect as Page. In Finance, open Materiale Seminar Finante - IE (verified parent `https://elearning.unitbv.ro/mod/folder/view.php?id=28031`). When the folder supports ordinary visible DOM extraction, its PDF metadata should now arrive in the unified job. If reported partial/unsupported, follow the single final manual fallback; no successful folder read is assumed.
7. In the Finance folder modal check the full filename **Seminar 1. Mecanismul Finantelor Publice. Evolutia cheltuielilor publice.pdf**. On desktop it must have a broad text column; at 390px/mobile width actions must stack below. Check focus, Escape and focus restoration. Switch RO/EN and check labels/status.
8. Metadata-only files must remain Not downloaded. To test the PDF download, open the genuine folder tab and use Advanced options → Read current folder if the recent extension context needs renewal. Select its actual Download document action; observe extension progress/errors, then Save to Academic Hub and explicitly confirm the local save. Reactivate the folder/course tab as required by the existing authorized downloader.
9. After successful verified IndexedDB saving, check Downloaded, Preview and local Download. Refresh Academic Hub and preview offline/local bytes again. Exercise folder ZIP and existing per-course ZIP, including explicit batch approval and partial failure consent.
10. Run unified sync again and verify no duplicates or lost documents/drafts/favorites. Test Cancel during a folder step: the current owned tab should close, saved results remain reviewable, and no late folder metadata should be imported. Refresh the progress page during a run: it must not silently start another step; explicitly resume if needed.

Authenticated Finance document downloading and live unified folder traversal were **not verified by the developer agent**. The user has previously confirmed enrolled-course bulk synchronization and identified the folder/PDF. Session expiry, download restrictions, hidden/paginated content, nonstandard trees and server timeouts can still require the explicit fallback. No success is fabricated.

## Automated validation

- Full Vitest regression: **387 tests across 22 suites passed**. A later regression run exposed a hidden-link completeness edge case; it was corrected and the affected folder/bulk suites rerun with **69 passing tests**. Final parser/controller, folder UI and extension syntax checks passed.
- New coverage: one-use unified click, automatic progress controller/import preparation, no refresh replay, sequential folder capture, partial/empty/unsupported folders, auth redirects, independent timeout, popup cancellation, final transfer consent, repeated merge preservation of cached files/drafts/favorites, validated summaries, two primary popup actions, collapsed advanced controls and long filename component/CSS regressions.
- Existing tests retain document download/storage/preview, ZIP, Page import, assignment staging, RO/EN and authorization coverage.
- **4 Node tests passed**. TypeScript, every extension JavaScript syntax check and production build passed. The lazy folder UI keeps the initial bundle below the previous 500 kB warning threshold.

```powershell
npm.cmd exec vitest run tests/syncAll.test.tsx tests/extensionPopup.test.ts tests/folderSync.test.tsx tests/i18n.test.tsx -- --environment jsdom --maxWorkers 2
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
Get-ChildItem -LiteralPath extension -Filter *.js | ForEach-Object { node --check $_.FullName; if ($LASTEXITCODE -ne 0) { throw $_.Name } }
```

## Files changed

- Extension orchestration/bridge: `extension/sync-all-jobs.js`, `sync-all.js`, `sync-all.html`, `sync-all-strings.js`, `sync-all-contract.js`, `sync-all-contract.d.ts`, `folder-jobs.js`, `folder-page.js`, `background.js`.
- Popup/version: `extension/popup.html`, `popup.js`, `popup.css`, `manifest.json`.
- Website: `src/providers/extensionBridge.ts`, `src/pages/ExtensionImport.tsx`, `src/components/ui/BrowserSectionsView.tsx`, `src/components/documents/ImportedFolderActions.tsx`, new `ImportedFolderActions.css`, `src/locales/ro.json`, `src/locales/en.json`.
- Tests: `tests/syncAll.test.tsx`, `extensionPopup.test.ts`, `folderSync.test.tsx`.
- Documentation: `README.md`, new `docs/UNITBV-ONE-CLICK-SYNC.md`.

No IndexedDB store, assignment draft, document download service, ZIP builder, PDF viewer or stored preference was reset or replaced.

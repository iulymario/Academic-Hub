# Phase 6.10B.2 — ASD Moodle Page and Finance folder files

Extension version: **0.5.2**. Reload both the extension and Academic Hub so both sides execute the updated shared validator. No new permissions, dependencies, data resets or IndexedDB schema changes.

## Root causes and implemented changes

**ASD is a confirmed type allowlist gap.** The course parser and shared URL validator accepted `resource`, `folder`, `forum`, `assign`, `url` and `quiz`, but excluded `page`. Therefore the verified `https://elearning.unitbv.ro/mod/page/view.php?id=28673` was skipped at extraction. Merely adding it to the DOM parser would still fail the website/extension shared activity-type validator. Both now support `page`, mapped to an explicit Page/Pagină type with genuine Moodle ID 28673 derived from the validated URL. It has a book icon, an external Open in UNITBV action, and belongs to **Links and pages / Linkuri și pagini**. It is neither an assignment nor a file, is excluded from all download/ZIP plans, and has no inferred deadline. The extension does not visit the Page or interpret group milestone tables.

The regression fixture uses General with Anunțuri and Teme proiect. Repeated capture/import retains exactly two distinct activities by their canonical module URLs. Single and bulk sync use the same parser, shared validator and merge path. Real missing metadata becomes visible only after the student re-synchronizes and confirms the import; no activity is injected into stored courses just because its title/URL was supplied in this request.

**Finance:** The existing folder reader was restricted to tree wrappers within certain `main`/`#region-main` combinations, required nonempty anchor text and lacked a dedicated folder-only ZIP action. It now recognizes Moodle folder tree IDs/classes on the already-validated current folder page regardless of the outer theme wrapper; handles expanded nested trees; deduplicates nested wrapper scans; prefers visible filename elements; and can use the filename in an actually observed link when its anchor is image-only. Both observed slash-argument and `pluginfile.php?file=…` links are supported without inventing alternate URLs. Arbitrary origins, assignments, folder archive endpoints, malformed paths and traversal attempts remain excluded.

The specific Finance tree and actual PDF child URL were not provided/captured here. These are reproduced and tested supported variations, **not a claim that a particular variation caused the live Finance failure**. The user confirmed the real folder URL/title and PDF filename, but no live authenticated download was performed by this agent.

Child files retain the known parent folder URL, existing course identity, section identity and canonical observed resource URL. The downloader verifies the actual response, uses the existing browser session without reading cookies/tokens/passwords, enforces the existing 20 MiB per-file limit and saves verified bytes through the existing reviewed transfer and stable IndexedDB resource identity. Local Preview/Download and cached file status are reused.

**Folder ZIP** now opens the existing course batch confirmation with a validated folder subset. It excludes unrelated course files, other folders, local uploads and demo files. Cached matching files are reused unless refresh is explicitly selected. Sequential downloads, extension approval, progress, cancellation, backoff, errors, partial-ZIP confirmation, safe filenames and JSZip generation all come from the existing implementation. A folder-only batch can use either the matching already-open course tab or its exact already-open folder tab; no tab is crawled or opened automatically for downloads. ZIP entries retain the existing course/section layout and the archive uses the folder title.

## Official Moodle folder archive

The [official Moodle folder template](https://github.com/moodle/moodle/blob/MOODLE_405_STABLE/mod/folder/templates/folder.mustache) renders its archive action using `core/single_button`, separately from its tree. Its [renderer](https://github.com/moodle/moodle/blob/main/public/mod/folder/renderer.php) decides whether the archive button is available. These sources informed the representative fixtures; they do not establish UNITBV's deployed Moodle version/theme.

Academic Hub keeps the exact verified **Open in UNITBV** folder link. The student can use the visible official Download folder action there. The extension does not read hidden form fields, synthesize an archive action URL, replay the form or invoke a private Moodle API. The supported local folder ZIP uses discovered child files and the existing downloader, so the official archive endpoint is not necessary.

## Exact real-browser test

1. Run `npm.cmd run dev` in this project. Keep Academic Hub at `http://localhost:5173` or `http://127.0.0.1:5173`.
2. Open `chrome://extensions`, reload Academic Hub and confirm **0.5.2**. Refresh Academic Hub and UNITBV tabs. Do not clear browser storage or reinstall/reset the project.
3. Open ASD's genuine course page through the enrolled overview. Expand General. In the extension click **Sync current course / Sincronizează materia deschisă**.
4. The popup preview should show **Anunțuri** and **Teme proiect**, with the latter labelled **Page/Pagină**. Review the metadata, click Import to Academic Hub, then review and confirm in the bound website tab.
5. On ASD details, verify General contains those two activities; switch to Links and pages to isolate Teme proiect; open it and verify the exact destination `https://elearning.unitbv.ro/mod/page/view.php?id=28673`. It must have no download or Prepare submission action and no group-derived deadline. Re-sync twice and verify no duplicate announcement/Page.
6. Open Finance's genuine course page, sync it in the extension, and confirm its metadata import. This establishes the known parent/course context (10-minute lifetime). Keep the course tab open.
7. Open the actual folder `https://elearning.unitbv.ro/mod/folder/view.php?id=28031`. Expand nested folders on UNITBV if needed. Reopen the popup with the folder tab active and click **Read current folder / Citește folderul deschis**.
8. Verify the preview includes **Seminar 1. Mecanismul Finantelor Publice. Evolutia cheltuielilor publice.pdf** using its actual observed child URL. Import and confirm that metadata in Academic Hub. No file bytes should have been fetched by the inspection/import actions.
9. Reactivate the folder tab, reopen the popup and click that file's **Download document** button. Review progress, then click Save to Academic Hub and explicitly confirm the local save in the website. A response/access/network/size failure must be shown; never interpret a ready extension staging state as a completed website save.
10. On Finance details, open View folder contents. Verify the PDF is **Downloaded**, then Preview it and use local Download. Refresh Academic Hub and repeat Preview to confirm IndexedDB persistence without any new UNITBV file request.
11. In the folder modal choose **Download folder (.ZIP)**. Review its course/folder/count, explicitly consent and start. If uncached files exist, approve the finite batch in the extension popup. Leave the matching course or parent folder tab open. Verify progress, cancellation and any failed-file report. A partial ZIP needs a separate confirmation. Verify the archive contains only this folder's identified child files under course/section directories, with original safe attachment filenames.
12. Run Synchronize all courses again from the enrolled overview and confirm its results. ASD's Page should be included; prior Finance children and cached bytes should remain available even when the course-page metadata does not repeat the folder contents. Check an existing assignment draft, favorite, planner, settings, individual download, PDF reader and regular course ZIP.
13. Switch RO/EN: Page labels, Links and pages, folder status, ZIP scope, consent, progress and errors must update correctly. Keyboard-test the folder dialog, close/Escape and focus restoration.

If the folder context expires, sync Finance again before reading the folder. Unsupported/empty visible trees, invalid links, access restrictions, expired transfer, missing local bytes and file/ZIP limits remain explicit errors. Only visible expanded contents can be discovered; no claim of complete hidden/paginated folder contents is made.

## Validation

- Full Vitest run: **370 tests passed in 22 suites**. Subsequently added one Page URL/ID/deadline rejection regression and reran its affected parser/batch UI suites: **30 passed**. In total, **371 distinct Vitest tests passed** across the full run and affected-suite rerun.
- The new coverage includes the confirmed ASD Page ID, correct classification/icon/filter, no inferred deadlines, single/bulk import deduplication, Finance filename/tree variants, query-file URLs, parent binding, individual bytes, cached-file preservation, multi-file folder batch/chunk/storage/ZIP primitives and folder-only confirmation.
- Existing tests also cover storage errors, cancellation, HTTP/content/access failures, partial ZIP consent, unrelated-file exclusion, assignment draft isolation and local viewer cleanup.
- **4 Node tests passed**. TypeScript validation, every extension JS syntax check, and production build passed. Main output remains below Vite's default 500 kB chunk warning threshold; PDF.js and JSZip remain separate lazy chunks.
- No authenticated UNITBV course/resource was accessed by the agent. Actual child-link compatibility and successful real PDF/ZIP transfers require the browser test above.

Focused checks:

```powershell
npm.cmd exec vitest run tests/courseSync.test.tsx tests/courseActivities.test.tsx tests/folderSync.test.tsx tests/courseBatch.test.tsx tests/courseBatchUI.test.tsx tests/syncAll.test.tsx tests/i18n.test.tsx -- --environment jsdom --maxWorkers 2
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
Get-ChildItem -LiteralPath extension -Filter *.js | ForEach-Object { node --check $_.FullName; if ($LASTEXITCODE -ne 0) { throw $_.Name } }
```

## Modified files

- Extension: `extension/course-page.js`, `resource-schema.js`, `folder-page.js`, `document-contract.js`, `download-in-page.js`, `batch-contract.js`, `batch-contract.d.ts`, `batch-jobs.js`, `popup.js`, `manifest.json`.
- Website model/display: `src/types/browserCourses.ts`, `src/types/index.ts`, `src/data/browserCourseImport.ts`, `src/components/ui/activityPresentation.ts`, `src/locales/ro.json`, `src/locales/en.json`.
- Existing batch/folder UI: `src/documents/courseBatch.ts`, `src/components/documents/CourseBatchDownload.tsx`, `src/components/documents/ImportedFolderActions.tsx`, `src/pages/ExtensionImport.tsx`.
- Tests: `tests/courseSync.test.tsx`, `courseActivities.test.tsx`, `folderSync.test.tsx`, `courseBatch.test.tsx`, `courseBatchUI.test.tsx`, `syncAll.test.tsx`.
- Documentation: `README.md`, new `docs/UNITBV-PAGE-AND-FOLDER-FIX.md`.

The IndexedDB stores, assignment drafts, favorites, viewer and ZIP archive builder were preserved. Earlier phase notes describe their historical limitations; this guide supersedes the previous lack of a folder-scoped ZIP action.

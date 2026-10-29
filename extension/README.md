# Academic Hub Chrome extension — experimental v0.4.0

**Phase 6.7:** Course-card/details ZIP actions now support an explicitly confirmed, sequential batch using the existing authorized individual downloader, IndexedDB and JSZip. See the [batch setup, exact manual test, security, limits and changed files](../docs/UNITBV-BATCH-ZIP.md). Live authenticated UNITBV bulk downloading has not been verified here. Earlier phase notes below describe their original versions.

**Phase 6.6:** Explicit authorized document download support is implemented with synthetic automated tests; live UNITBV delivery still needs authenticated testing. See the [download mechanism, restrictions, reload steps and changed files](../docs/UNITBV-DOWNLOADS.md). Earlier metadata-only phase notes below describe their original versions; the Phase 6.6 guide supersedes their no-download limitation. No automatic file downloads were added.

This is an unpacked Manifest V3 extension, separate from the Vite application. It needs no bundling or extra npm packages. Romanian is the popup default; the RO/EN selector persists only the popup language. The website keeps its own existing language preference.

## Start and load

1. In PowerShell, from the existing `academic_hub` folder, run `npm.cmd run dev -- --port 5173 --strictPort`. If the port is busy, stop the process using it or use the already-running Academic Hub instance. The bridge deliberately accepts only port 5173.
2. Open `http://localhost:5173` in Chrome. Use the same Chrome profile for the extension, university page and website.
3. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select this project's **extension** folder (the folder containing `manifest.json`). Pin Academic Hub if desired. After changing extension files, press **Reload** on its extension card.
4. If Academic Hub was already open when the extension was installed/reloaded, refresh the website before testing external messaging.

## Test the complete import

1. Use **Deschide cursurile UNITBV / Open UNITBV courses** in the popup to open the recommended listing `https://elearning.unitbv.ro/my/courses.php`, then sign in normally on the university website. The dashboard at `https://elearning.unitbv.ro/my/` is also supported. Opening the listing requires a click and does not start detection. Academic Hub never asks for your university credentials.
2. Keep the course listing or dashboard tab active. Open the popup and press **Detectează cursurile / Detect courses**. Detection runs only for this click, in the main frame of the active UNITBV tab. Wait about four seconds: it performs nine scans at 400 ms intervals (3.2 seconds of waiting plus DOM processing) and then stops, using the final visible list. If Moodle loads more slowly, wait for the cards and click Detect again.
3. Review the list. It contains only rendered, supported course cards: title, first visible professor name if present, canonical course URL and source. Missing professor names are explicitly marked unavailable. Hidden cards, incomplete records and external links are skipped. Use the Moodle dashboard filters/pagination yourself to display other cards, then detect/import those separately.
4. Check the review checkbox. Select the website origin you actually use (`http://localhost:5173` or `http://127.0.0.1:5173`) and press **Importă în Academic Hub / Import to Academic Hub**.
5. The extension opens **a new Academic Hub review tab**. Press **Verifică lista din extensie / Review extension list**, inspect the list again, check the confirmation checkbox, and press **Confirmă importul / Confirm import**.
6. The website reports actual new, changed and unchanged course counts after a successful localStorage write. Open Dashboard or My Courses: the imported metadata appears immediately. Other already-open tabs on the **same origin** receive a storage update. Refresh to verify persistence.
7. Repeat detection/import: identical Moodle course IDs must not produce duplicate browser-imported courses. Demo data stays separate, even if a demo title resembles a real title. Search, source filters, favorites and sorting work on the imported entries.
8. Open an imported course. It shows the observed title, professor if available, source and original URL, with a metadata-only notice. Listing import captures no sections or activities. Use the explicit current-course sync below to add visible section/activity metadata; no course progress or file bytes are inferred. Upload a local document if desired; existing per-course/global/selected ZIP tools continue to work with those local bytes. An imported course without local files has a disabled ZIP button.
9. Switch popup RO/EN and website RO/EN to test labels independently. Course and professor names remain unchanged.

## Negative checks

- Detect on another website: **Not on UNITBV** feedback; no script injection there.
- Detect courses on a course details page: course-list/dashboard-only feedback. The separate Sync current course action accepts a valid course page only; it does not traverse links or download resources.
- Empty recognized overview: **no visible cards after retries**, with a suggestion to check filters or open `/my/courses.php`; this does not assert that the student has no enrollments. Visible course elements without validated links: **missing links**. Valid links without usable titles or unrecognized structures: **unsupported layout**. Injection failures or missing script responses: **detection script failure**. Popup/runtime failures/timeouts: **communication failure**. No fabricated records are used as fallback. The diagnostic line includes bounded counts only, with no page HTML or unrelated student information.
- Stop Vite, then import: the review tab cannot load. Reopen the popup and use **Check transfer**: it explains that Academic Hub is unavailable or the review has not been completed. Chrome cannot determine which of these occurred through external messaging alone. Restart the app on the selected origin and re-import. Opening a tab is never reported as a successful import.
- Copy the review URL to another tab, use another origin/port, or wait more than ten minutes: the bridge rejects the transfer. Re-import from the popup. Successful confirmation consumes the transfer once.
- Disable the extension: the website shows an unavailable-extension message when you request review. A failed localStorage write shows an error and does not report success; restart the transfer after resolving storage availability.

## Communication and data boundaries

- `scripting` is used only to inject `content-script.js` after Detect; `storage` holds popup language and temporary course/transfer metadata. University host access is only `https://elearning.unitbv.ro/*`. There is no `cookies`, `tabs`, `history`, `webRequest`, credential or download permission. `tabs.query/create` do not require a blanket `tabs` permission for these implemented operations; the UNITBV host permission exposes the target university tab URL.
- No manifest-declared automatic content scripts, continuous timers, background fetching, automatic page navigation, file fetching, forms/password inspection, cookie access or authentication inspection. The only detection timers are bounded retries following Detect; the popup also bounds message waiting to 12 seconds. The listing button opens only the fixed official course-list URL after a user click. The content script reads supported visible course-card elements and returns a small allowlisted metadata structure. URL parameters other than the numeric Moodle course ID are discarded.
- Native `chrome.runtime.sendMessage(extensionId, ...)` / `onMessageExternal` provides the website bridge. No `postMessage`, HTTP write endpoint, wildcard host or public server is used. Manifest external matches name only the two loopback hosts and review path; the worker additionally enforces **exact origin including port 5173**, path, main frame, the newly opened tab ID, an unpredictable one-time transfer code, and a ten-minute lifetime. It accepts no university credentials. The random code authorizes only this metadata handoff; it is unrelated to university authentication.
- Popup action messages are accepted only from the extension's own popup URL/ID. Detection and handoff mutations are serialized. The website must review before confirming; confirmation consumes the transfer atomically. The website reports the actual persistence result back to the popup. A handoff acknowledgement alone is not a save-success acknowledgement.
- Rendered page text is assigned using `textContent` in the popup and ordinary escaped React text on the website. No HTML injection or document rendering is used.
- The website independently validates title/professor lengths, source marker, exact HTTPS UNITBV origin, course path and positive numeric ID. It canonicalizes URLs and discards additional properties. Browser-imported metadata uses `academic-hub-browser-courses-v1`, independent of demo catalog/preferences and IndexedDB documents. Recoverable records in a damaged snapshot are retained; original damaged data is backed up before replacement. Stable course keys keep favorites and uploaded documents attached across re-imports.
- Localhost and 127.0.0.1 are different browser storage origins. Always select the address containing your existing Academic Hub data. This development bridge is intentionally unavailable for other ports, Vite preview's default port 4173, and deployed origins.

Official API references: [script injection](https://developer.chrome.com/docs/extensions/reference/api/scripting), [external messaging](https://developer.chrome.com/docs/extensions/develop/concepts/messaging), [externally_connectable](https://developer.chrome.com/docs/extensions/reference/manifest/externally-connectable).

## Experimental limitations and validation

Detection supports `.coursebox`, `.card[data-course-id]`, `.dashboard-card`, `[data-region="course-content"]`, `.course-info-container` and `.coursename`, validated against single-course link structure. Nested cards deduplicate by validated course URL; broad containers cannot mix course names/teachers from separate cards. Displayed title spans with `aria-hidden="true"` remain readable, while CSS-hidden content and `.sr-only`/`.visually-hidden` labels are excluded. The actual logged-in UNITBV layout has **not** been inspected or tested in this development environment. Changes in Moodle themes/selectors can yield an explicit unsupported-layout message; only the visible cards currently rendered are considered. Professor metadata is often absent on dashboard cards. There is no automatic live synchronization, traversal or university file download. Version 0.2.0 adds explicit current-page section/activity metadata capture as described below.

Automated validation uses representative DOM fixtures, mocked Chrome APIs and jsdom, including safe text rendering, both popup languages, URL/source validation, tab/origin/expiry restrictions, one-time concurrent consumption, actual storage failure handling, deduplication, refresh and cross-tab behavior. Run `npm.cmd run test:extension`. Real unpacked-extension and authenticated-page testing must be done manually using the steps above. The production website remains built by `npm.cmd run build`; the extension is loaded directly from its own folder, not from `dist`.

## Files

Created here: `manifest.json`, `background.js`, `content-script.js`, `protocol.js`, `popup.html`, `popup.css`, `popup.js`, `README.md`.

Created in the app: `src/data/browserCourseImport.ts`, `src/hooks/useBrowserCourses.ts`, `src/providers/extensionBridge.ts`, `src/pages/ExtensionImport.tsx`, `src/components/ui/BrowserCourseDetails.tsx`.

Updated app files: `src/App.tsx`, `src/types/index.ts`, `src/pages/Courses.tsx`, `src/pages/CourseDetails.tsx`, `src/pages/ELearningConnection.tsx`, `src/components/ui/index.tsx`, `src/components/layout/Header.tsx`, `src/i18n/content.ts`, `src/locales/ro.json`, `src/locales/en.json`, `src/index.css`, `package.json`, root `README.md`.

Created tests: `tests/extension.test.tsx`, `tests/extensionWorker.test.ts`, `tests/extensionPopup.test.ts`.


## Detection correction: diagnosis and verification

The original detector had three separate gaps: it rejected `/my/courses.php` in both the worker and content script; it selected mainly `.dashboard-card` descendants and `.coursebox`; and it treated `aria-hidden="true"` as visually hidden. The old parser was reproduced failing three supported Moodle layouts before it was changed. Moodle's upstream 4.5 coursecard template uses `.card.course-card[data-course-id][data-region="course-content"]`, and its overview view-cards template puts displayed title text in an `aria-hidden="true"` span beside an `sr-only` accessibility title. These are demonstrated structural failures, not evidence of UNITBV's installed version. A single immediate scan also missed asynchronously rendered cards.

Primary markup references: [Moodle coursecard](https://github.com/moodle/moodle/blob/MOODLE_405_STABLE/course/templates/coursecard.mustache), [Moodle overview view-cards](https://github.com/moodle/moodle/blob/MOODLE_405_STABLE/blocks/myoverview/templates/view-cards.mustache). Tests use synthetic records/IDs in representative markup, including these upstream structures; no university course URLs are invented in production code. Teachers are extracted only from explicit teacher elements and remain unavailable otherwise. No hidden accessibility text, summaries, unrelated account/student data, form fields, university files or authentication data are read.

After updating, open `chrome://extensions`, find Academic Hub, press **Reload**, and verify version **0.1.1**. Refresh the UNITBV tab, open the popup and use **Open UNITBV courses**. Once the four cards are rendered on `/my/courses.php`, reopen the popup and click **Detect courses**. Verify the names and actual URLs against those cards before importing; absent teacher metadata must not be invented. Repeat on `/my/` if its overview contains cards. Try a course details page to verify it is rejected. If detection still fails, the safe diagnostic counts distinguish selector/visibility, link and title failures; a sanitized single-card HTML sample can then establish the exact theme structure. Actual authenticated UNITBV detection has not been verified from this environment.

Files updated for this correction: `extension/content-script.js`, `extension/background.js`, `extension/protocol.js`, `extension/popup.html`, `extension/popup.js`, `extension/manifest.json` (version only; permissions unchanged), `extension/README.md`, root `README.md`, `package.json`, and the existing three extension test files. Added `tests/courseDetection.test.ts` for layout, dynamic rendering and grouping regressions. Website source code and the confirmed import protocol were not changed in this correction.


## v0.2.0: explicit current-course metadata synchronization

### Test one real course (for example, Etica în afaceri)

1. Start Academic Hub with `npm.cmd run dev -- --port 5173 --strictPort`. Keep the same localhost/127.0.0.1 origin as your existing data.
2. Open `chrome://extensions`, press **Reload** on Academic Hub and verify version **0.2.0**. Refresh the UNITBV page and the local website after updating.
3. If needed, import the course title from `/my/courses.php` using the existing detect → popup review → local website review/confirmation flow. Course-page synchronization deliberately requires an already imported browser course with the same validated course URL/genuine Moodle ID. Demo course names do not count as an identity match.
4. Manually open the real course's own link (`/course/view.php?id=…`). Expand **General**, **Informații generale**, or other sections you want to inspect. Do not use a participant, grade, assignment-submission or resource view page for this action.
5. Open the popup and press **Sincronizează materia deschisă / Sync current course**. The active main-frame course DOM is scanned nine times over about four seconds, then scanning stops. No other course/page is visited. If the page loads slowly, wait and click again.
6. Review section names/order, activity names/types, actual UNITBV links, observed file extensions and explicitly displayed deadline text. Unknown professors or extensions stay absent. The popup states that this is metadata only. Select the confirmation checkbox and press **Import to Academic Hub**.
7. In the new local tab, use **Review extension list**, inspect the full section/activity preview, check the confirmation checkbox, then **Confirm import**. Only a successful localStorage write produces save-success feedback.
8. Open the imported course details. Visible metadata appears under **UNITBV sections and activities**, separate from the existing local document panel. A PDF title or resource link is labelled **Metadata only · file not stored locally**. It cannot be previewed/downloaded/added to a ZIP by Academic Hub. Its link is opened only if you explicitly click it in the university platform.
9. Refresh the website and repeat the same sync. Stable course keys and canonical activity URLs prevent duplicates; an activity observed in a new section moves without retaining a second copy. Listing re-imports do not erase sections, previous teacher metadata or sync timestamps. Favorites and IndexedDB uploads retain their original keys. A ZIP still contains only existing available local/demo/provider bytes, never these new metadata entries.
10. Check both RO/EN interfaces. University titles, section/activity names, professor names and original deadline strings remain untranslated. Last capture time is formatted for the website locale.

### Schema and boundaries

`BrowserCourseRecord` optionally contains typed `BrowserSection[]`, with observed section keys, titles, positions and `BrowserActivity[]`. Activity types include file, folder, announcement, forum, assignment, link and quiz. The extension and website independently validate bounded records (100 sections / 1,000 activities per course), same HTTPS UNITBV origin, supported Moodle module paths and genuine positive IDs. Only `/mod/{resource,folder,forum,assign,url,quiz}/view.php?id=…` or directly observed `/pluginfile.php/<numeric context>/{mod_resource,mod_folder}/…` links are allowed. Extra URL query parameters and payload properties are discarded. External destination links are not imported; Moodle's same-origin `/mod/url/view.php` wrapper can be retained. These links are not fetched or tested for file availability.

The existing one-time, ten-minute, exact-loopback-origin, main-frame/tab-bound external messaging protocol is unchanged. Only its allowlisted metadata payload is extended. Sync responses must match the active course ID captured by the worker. The reader rejects a changed course ID mid-capture. The manifest permissions/host restrictions are unchanged; course-page scripts are injected only on the new button action.

No passwords, cookies, university authentication tokens, form values, grades, completion statuses, participant lists, assignment submissions or unrelated student data are extracted. Names come from explicit teacher elements/teacher-labelled card fields, not guesses based on capitalization or category text. Titles and date labels are read only in their appropriate Moodle regions; resource extensions require a visible filename suffix or explicit file-type badge. No file bytes, download handles or invented filenames are placed in document storage. Respect the university's material access and redistribution rules; the extension does not grant access beyond the page you are permitted to view.

### Partial-page limitations

- UNITBV's actual authenticated theme has not been inspected or exercised here. Tests use representative Moodle structures based on [Moodle section markup](https://github.com/moodle/moodle/blob/MOODLE_405_STABLE/course/format/templates/local/content/section.mustache) and [activity markup](https://github.com/moodle/moodle/blob/MOODLE_405_STABLE/course/format/templates/local/content/cm/activity.mustache). If the university theme differs, the reader reports missing sections/unsupported layout or skips incomplete activities; it never substitutes demo resources.
- Only currently rendered visible sections/activities are observed. Collapsed, hidden, restricted or other-page content requires the student to open it manually and run a new capture. Folder contents and external destinations are not followed. Unsupported module types are skipped and included in the popup's omitted-entry count.
- Incoming visible items update/add to existing metadata. Missing items are retained because absence from a partial view is not proof of deletion. Retained metadata may therefore be stale. Name-based section identity is a fallback only when genuine DOM IDs/numbers are unavailable; a renamed section without a stable DOM identifier can remain as an older entry.
- Generic forums are labelled Forum; the visible names Anunțuri/Announcements/News forum identify an announcement forum. No forum posts are read. Professor names, dates and file extensions often are not present on the course overview; they remain unavailable. A previously observed professor is retained if a later course page lacks one.
- Deadline text is captured only from explicit activity-date/due-date regions with a due/closing label. Its original text is shown as reported by Moodle, without guessing missing dates/time zones. Capture time means local metadata capture, not a server-side change timestamp or successful file download.
- Metadata-only resources are excluded from all ZIP options. Original filenames, file sizes, MIME types and contents cannot be guaranteed from a module label; those values are not fabricated. No real university file downloads are implemented in this phase.

### Files and tests for v0.2.0

Created: `extension/course-page.js`, `extension/resource-schema.js`, `src/types/browserCourses.ts`, `src/data/browserSections.ts`, `src/components/ui/BrowserSectionsView.tsx`, `tests/courseSync.test.tsx`.

Updated: `extension/background.js`, `extension/content-script.js`, `extension/protocol.js`, `extension/popup.html`, `extension/popup.js`, `extension/popup.css`, `extension/manifest.json` (version only), `src/data/browserCourseImport.ts`, `src/types/index.ts`, `src/components/ui/BrowserCourseDetails.tsx`, `src/pages/ExtensionImport.tsx`, both `src/locales/*.json`, `src/index.css`, `package.json`, `tests/courseDetection.test.ts`, `tests/extensionWorker.test.ts`, `tests/extensionPopup.test.ts`, this README and root README.

Run `npm.cmd run test:extension`, `npm.cmd run typecheck`, and `npm.cmd run build`. The regression tests include DOM fixtures, schema parity/rejection, secure confirmation, idempotent updates/moves, missing-course rejection, corrupted-storage recovery, write failures, bilingual preview/details and a real JSZip archive asserting that only a student-owned IndexedDB file is included. Actual authenticated UNITBV verification remains a manual step.


## v0.2.1: validation tracing and id=239 regression

### Confirmed live finding

The student's safe popup trace was:

```json
{"pathname":"/my/courses.php","courseId":null,"headingExists":null,"sectionCount":0,"activityCount":0,"reason":"course_path","field":""}
```

This proves that the active tab for the reported live attempt was the **course listing**, not `/course/view.php?id=239`. The failing identity condition was `url.pathname !== '/course/view.php'`. No heading or course sections were read on that attempt. The numeric ID `239` is valid; baseline tests passed it through extraction and both original runtime validators before changes. The original generic `invalidData` message by itself did not identify a schema condition, so no claim is made that ID 239 or an invented missing field caused it. The student confirmed version 0.2.0 had already been reloaded, so a stale version was not established as the cause.

The popup now explains the listing/course distinction in both languages: **Detect courses** on `/my/courses.php`; **Sync current course** only after the student manually opens a real `/course/view.php?id=…` course link. This is a UX clarification, not permission broadening or automatic navigation. Unsupported origins/protocols/paths, missing or duplicate/non-numeric IDs, missing headings, extraction exceptions, response schema failures and transfer failures are kept distinct.

### Additional reproduced defect and schema changes

A valid course heading with no visible sections was previously rejected as `noSections`; it now returns a valid `{ courses: [{ title, url, source, sections: [] }], skipped, warning: 'emptyCourse', diagnostics }` response. Sections containing zero activities are also valid. The popup and website preview warn about empty/partial content, while retaining explicit consent and previously observed metadata. Titles come from visible page headings, never `document.title`.

The website and extension now use the same runtime `normalizeCourses`, `normalizeSections` and identity validation code, with TypeScript declaration files and the normalized browser-course record type. Website wrappers preserve local timestamps/recovery and translate failures. This removes duplicated validator implementations without replacing the secure transfer protocol. Structural, identity and field constraints remain enforced; there is no coercion of malformed section order/type fields into a fake success.

Every validation rejection has a bounded reason code and safe field path. Examples: `section_order` at `courses.sections[0].position`, `activity_type` at `courses.sections[0].activities[0].type`, or `response_sections` at `courses[0].sections` if a Sync response omits the sections array. The one-course Sync identity must still equal the currently queried tab's canonical course URL. An empty array is valid; a missing/malformed array is a schema failure.

### Safe development diagnostics

The content script and service worker log only a fixed prefix plus sanitized pathname, numeric course ID, visible-heading status, section/activity counts, reason enum and field path. Heading status is `null` when extraction did not run/could not report it. No course/section/document titles, HTML, cookies, passwords, tokens, exception text, grades, participant lists, document contents or complete query strings are logged. Non-course paths are restricted to known safe listing paths or `/unsupported`/`/unavailable`.

The same trace is visible in the popup. **Copiază diagnosticul / Copy diagnostics** copies only these safe fields after a click. It requests no new permissions and never reads the clipboard. If browser clipboard writing is unavailable, a read-only text box is selected for manual Ctrl+C. This follows the user-activated extension-page clipboard model described in [MDN's extension clipboard documentation](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Interact_with_the_clipboard).

A readable active-tab URL that fails identity checks is an unsupported page/missing-ID result. If Chrome does not supply the active-tab URL (for example, the current tab is unavailable to the existing host permission), the popup explicitly reports `page_url_unavailable` and asks the student to activate the university tab/check extension site access only for elearning.unitbv.ro. It does not ask for broad permissions or university credentials.

### Reload and retest

1. Open `chrome://extensions`, press **Reload** on Academic Hub, and verify **0.2.1**. Close any old popup.
2. Refresh the UNITBV tab. On `/my/courses.php`, use **Detect courses** for listing import. Do not use course synchronization while still on that listing.
3. Click the actual course title to open its university course page. Confirm the address is `https://elearning.unitbv.ro/course/view.php?id=239` (or the actual course's genuine ID).
4. With that course tab active, open the popup and press **Sync current course**. Inspect the diagnostics: `/course/view.php`, the observed numeric ID, heading status and content counts. Zero activities must produce a preview/warning, not an invalid identity.
5. Review the metadata, check consent, then use the existing import button. In the local website tab, request review and confirm again. Start the website with `npm.cmd run dev -- --port 5173 --strictPort` when testing transfer. Existing same-origin/tab/expiry/one-time restrictions still apply.
6. For any remaining failure, use **Copy diagnostics** and share only its safe output. No authenticated page HTML or credentials are needed. The captured live trace above confirms the listing-page failure; an authenticated course-page success has not been independently verified from this environment.

### Files in this correction

Created: `extension/validation.js`, `extension/validation.d.ts`, `extension/protocol.d.ts`, `extension/resource-schema.d.ts`.

Modified: `extension/course-page.js`, `extension/background.js`, `extension/protocol.js`, `extension/resource-schema.js`, `extension/popup.js`, `extension/popup.html`, `extension/popup.css`, `extension/manifest.json` (version only), `src/types/browserCourses.ts`, `src/data/browserSections.ts`, `src/data/browserCourseImport.ts`, `src/providers/extensionBridge.ts`, `src/pages/ExtensionImport.tsx`, `src/components/ui/BrowserSectionsView.tsx`, both `src/locales/*.json`, `tests/courseSync.test.tsx`, `tests/extensionWorker.test.ts`, `tests/extensionPopup.test.ts`, this guide and root README. No document/ZIP storage, catalog keys, favorites, settings or permissions were reset or expanded.

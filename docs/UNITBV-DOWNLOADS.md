# Phase 6.6 — explicit UNITBV document downloads (extension 0.3.0)

**Updated by Phase 6.7:** See [course batch ZIP downloads](UNITBV-BATCH-ZIP.md) for extension 0.4.0, shared individual/batch transfer and actual source-section ZIP folders. The earlier General-only ZIP grouping below describes Phase 6.6. Individual downloads remain supported.

Implemented and tested with synthetic responses and local browser-storage fixtures. **A real authenticated UNITBV download has not been verified in this environment.** No authenticated university tab is available here. The existing metadata-only import and synchronization workflow remains operational; no download happens during synchronization, startup, refresh or a timer.

## Load and test in Chrome

1. From the existing project folder in PowerShell, run `npm.cmd run dev -- --port 5173 --strictPort`. Use the same Chrome profile for UNITBV, the extension and Academic Hub. Keep the same local origin throughout testing; `localhost` and `127.0.0.1` have separate IndexedDB databases.
2. Open `chrome://extensions`, press **Reload** for Academic Hub, verify version **0.3.0**, and close an old popup. If first installing, enable Developer mode, choose Load unpacked, and select this project's `extension` folder. Refresh Academic Hub and the university tab after reloading.
3. Sign into UNITBV normally. On `/my/courses.php`, detect and import your actual course through the existing review/confirmation flow. Open that course manually at `/course/view.php?id=…`. With its tab active, use **Sincronizează materia deschisă / Sync current course**, review and import its sections into Academic Hub first. No files are fetched by that step.
4. Return to the **UNITBV course tab** and open the popup. Only supported file resources have **Descarcă documentul / Download document** actions. Assignments, folders, forums, announcements, quizzes and links do not. Choose one file you are permitted to download. The resource page, if needed, and the selected file are requested only for this click.
5. Watch Downloading/progress, or cancel. A verified response shows **Fișier verificat / Verified file**, not Downloaded. Choose the matching local website origin, then **Salvează în Academic Hub / Save to Academic Hub**. If the local website is unavailable, start it and retry this handoff before its 10-minute expiry.
6. In the newly opened local tab, press **Verifică documentul / Review document**. Check the original filename, MIME, actual byte count and source section. Confirm that you have permission to store/use the material and press **Confirmă și salvează local / Confirm and save locally**. Bytes are transferred only after this confirmation. The website validates the complete SHA-256 digest and commits metadata and bytes atomically in its existing IndexedDB.
7. Open the course details. The resource now shows **Descărcat / Downloaded** and appears in the existing local document manager, including its actual source section label and local UNITBV badge. Refresh to verify persistence. Supported previews use the existing PDF/image/text preview; other formats remain downloadable without unsafe inline rendering.
8. Verify the existing individual-course ZIP, all-course ZIP and selected-file ZIP controls. They use locally available bytes with their existing behavior; no network request is made to fill missing files. Phase 6.6 retains the existing ZIP section buckets: imported files use **General**, while the genuine Moodle section ID/title is retained separately and shown in the document list. No ZIP service was replaced or changed.
9. Repeat downloading the same resource: identical bytes/name/type/source section produce no new entry. Changed bytes or filename/section metadata update the same stable file ID atomically; a failed update retains previous bytes. Local uploads, demo records and favorites are not overwritten. Check both interface languages and cancel an in-progress download/transfer.

## Actual download and transfer mechanism

- A popup-only action validates a recently observed file resource and the active tab's genuine course ID. `chrome.scripting.executeScript` runs an async reader in the **isolated world of that same UNITBV course tab**. It uses same-origin `fetch` with the existing browser session; there is no credential entry or cookie/token extraction API.
- Direct files are limited to actual same-origin `/pluginfile.php/<context>/mod_resource/content/<revision>/…` links. For `/mod/resource/view.php?id=…`, the reader requests Moodle's documented `forceview=1&redirect=0` resource view and accepts **one actual explicit file anchor** returned there. A resource handler that serves attachment bytes directly is also supported, but must supply an actual filename in Content-Disposition. It does not construct a pluginfile path from an ID, traverse viewers, execute returned HTML, follow folder contents, or visit other course pages. Unnecessary query strings are discarded, never used as authentication data.
- `forceview` is a Moodle display option, not an access-control workaround: Moodle still runs its course-login and view-capability checks. See [Moodle resource view source](https://github.com/moodle/moodle/blob/MOODLE_405_STABLE/mod/resource/view.php) and [resource rendering source](https://github.com/moodle/moodle/blob/MOODLE_405_STABLE/mod/resource/locallib.php). UNITBV may use a different version/theme or enforce additional restrictions; unsupported responses remain failures.
- Every redirect is rejected, including redirects to login, other university paths or external/CDN hosts. Requests check status/final URL/content type/size, reject HTML and recognizable error envelopes, and apply basic PDF, Office-container and image signature checks. They do not run document macros/scripts. The format check is not a complete document parser or malware scanner.
- File names come from the actual `Content-Disposition` or file-link basename. Names are normalized, path/control/bidirectional characters removed, and Windows reserved names handled; missing or excessively long names fail instead of generating fake ones. Original extensions are retained. Arbitrary binary formats are accepted without an extension allowlist; common formats receive additional signature/MIME consistency checks. Conservatively rejected HTML, mismatched formats and unsupported legacy variants are not saved.
- The extension stages verified bytes in **its own temporary IndexedDB**, with only a small job/manifest/capability record in `chrome.storage.session`. They expire logically after 10 minutes and are deleted after confirmed completion or explicit cancellation; expired temporary entries are cleaned on the next download attempt. Browser/extension interruption can leave expired temporary bytes until that cleanup. Neither storage mechanism forwards authentication data.
- The existing native Chrome external-message bridge is extended, not replaced. Transfers require a random expiring capability, exact loopback origin/port/path, the newly opened bound main-frame tab and explicit authorization. Metadata review contains no bytes. Sequential **192 KiB** chunks follow consent; offset, total length, schema, known imported course/resource and SHA-256 are verified. Completion consumes the capability. No wildcard postMessage, public write endpoint or remote upload exists. University requests also suppress the Referer header.
- The site stores bytes using its existing atomic IndexedDB transaction. IDs combine genuine Moodle course ID and a hash of the canonical resource identity. Local course metadata stays in its existing localStorage catalog. Cross-tab notifications refresh document availability without university access. The extension shows Downloaded only after the website acknowledges its successful commit; a missing acknowledgement leaves an explicit website warning, with the committed local file still intact.

## Restrictions and live verification remaining

- No new permissions: only `scripting` and `storage`, with host access restricted to `https://elearning.unitbv.ro/*`. No `cookies`, `webRequest`, `downloads`, broad hosts, automatic content scripts or remote-server integration. Extension pages retain `connect-src 'none'`; the same-origin fetch runs only inside the explicitly selected university tab. Chrome's [network-request model](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests) and [service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) inform this bounded, staged design.
- No passwords, cookie values, session tokens, grades, participant lists or private document contents are logged/extracted as metadata. The response reader uses only status, headers, resource-file anchors and the selected file bytes. It does not execute returned markup, read login form values or automatically discover other documents.
- **20 MiB per file**, **25-second university request budget**, one pending file at a time. An unknown total displays received bytes with indeterminate progress. Cancellation aborts the active request and deletes staged bytes. Failure/navigation/timeout cannot produce a local success; retry is explicit, with no automatic resume or restart. Progress polling runs only for a pending explicit job and reads its own numeric state, not course DOM.
- Access restrictions, authentication redirects, embedded-only viewers, ambiguous/missing anchors, nonstandard pluginfile paths, token-bearing file delivery, external/CDN storage, folders and unavailable files are deliberately unsupported. There is no bypass of download prohibitions. Respect course-material usage and redistribution rules. Nothing is published or sent to a remote service.
- Test with one resource you may download on the actual authenticated UNITBV site. Confirm the resource page returns its genuine file anchor and the file headers/signature are accepted. Test a permitted PDF and Office file, a denied/expired-session case, interruption/cancellation, reload persistence and ZIP output. Check Chrome worker lifetime/CSP and the actual university theme manually. A blocked redirect cannot always be distinguished from a network failure by Fetch; the popup explains both possibilities without guessing that authentication succeeded.

## Automated validation

`npm.cmd run test:downloads` runs the new network/contract/storage/secure-transfer/UI regression suites. They cover valid direct/resource-page files, arbitrary extensions, PDF/Office/text/image/archive signatures, unsupported activity types, redirects/login HTML, HTTP errors, content/MIME mismatches, oversized/truncated/interrupted responses, cancellation/timeout, schema/digest validation, duplicate/rename/update behavior, IndexedDB storage failures, confirmed chunk transfer/offsets/tab-origin-expiry binding, local status persistence, bilingual controls and real JSZip output using stored test bytes. Fixtures are synthetic, not captures of authenticated university content.

Final local validation passed: **181 Vitest tests across 15 suites plus 4 Node tests**, including **56 download-specific checks**. All extension JavaScript passed Node syntax checks. TypeScript validation and the production Vite build passed.

Also run `npm.cmd run typecheck`, `npm.cmd run build`, `npm.cmd test`, and the existing UI/extension/import/catalog/document/i18n regression suites. Passing automated tests validates the implemented logic; it does not establish that live UNITBV file delivery works.

## Files in this phase

Created:

- `extension/document-contract.js`, `extension/document-contract.d.ts`: shared runtime contract, limits, safe file identity/names and chunk decoding.
- `extension/download-in-page.js`: explicit same-origin resource resolution, bounded fetching, response validation, hashing and cancellation.
- `extension/document-store.js`, `extension/document-jobs.js`: temporary bytes, lifecycle/progress and confirmed secure transfer.
- `extension/document-strings.js`: RO/EN download feedback.
- `src/documents/unitbvDocuments.ts`: known-resource validation, integrity checks and stable atomic local storage.
- `src/components/documents/ExtensionDocumentImport.tsx`: local document review, consent, progress and save result.
- `tests/unitbvDownloads.test.tsx`, `tests/unitbvTransfer.test.ts`, `tests/unitbvDownloadUI.test.tsx`: automated tests.
- `docs/UNITBV-DOWNLOADS.md`: this guide.

Modified:

- `extension/background.js`, `extension/popup.js`, `extension/popup.html`, `extension/popup.css`, `extension/manifest.json`.
- `src/providers/extensionBridge.ts`, `src/pages/ExtensionImport.tsx`, `src/hooks/useDocuments.tsx`, `src/types/documents.ts`.
- `src/components/ui/BrowserSectionsView.tsx`, `src/components/ui/BrowserCourseDetails.tsx`, `src/components/documents/CourseDocuments.tsx`.
- `src/locales/ro.json`, `src/locales/en.json`, `package.json`, root `README.md`, `extension/README.md`.

The metadata extraction/schema, mock provider, ZIP builder, authentication model and existing local database schema were not replaced. No new dependency was needed.

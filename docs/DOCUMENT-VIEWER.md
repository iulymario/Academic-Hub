# Phase 6.8 — local in-app document viewer

The existing viewer is extended and reused by both the course document manager and downloaded UNITBV activity rows. No application reset, IndexedDB migration, extension change, download-protocol change or new dependency was needed. The extension remains version 0.4.0. Cached viewing does not require a university session or an open UNITBV tab.

## Supported formats

| Format | Local preview |
| --- | --- |
| PDF | Existing PDF.js renderer, continuous scrolling, page navigation/jump, 50–300% normalized zoom, Fit width/Fit page, virtualized scroll region, loading/error states. Canvas pixels only; no interactive PDF scripts, forms, links or attachments. |
| PNG, JPEG, WEBP, GIF | Native image rendering from typed local Blob URLs, with filename/MIME and basic signature checks. Existing BMP/AVIF support is retained where the browser decodes the format. |
| TXT, CSV | Escaped plain text, including literal HTML/formulas. UTF-8 by default and UTF-16 when a BOM identifies it. The first 1 MiB is displayed with an explicit truncation notice; original bytes are unchanged. |
| DOCX, PPTX, XLSX, legacy Office, archives, HTML, SVG and other formats | Explicit unsupported-preview message, local download, and a separate validated original UNITBV link when available. No converter or third-party viewer is used; accurate Office rendering is not claimed. |

The PDF canvas has a roughly six-million-pixel rendering budget to bound memory use. High zoom can therefore scale capped-resolution pixels. PDF text selection, search, annotations, forms, embedded attachments, tagged text reconstruction and password entry are not implemented. A filename/page-labelled canvas and keyboard-operable controls are provided; the local download lets students use a compatible accessible desktop reader. Malformed, encrypted or unusually complex PDFs, unsupported image codecs or missing fonts may fail or render differently; use the local original rather than assuming fidelity.

## How activity actions work

- **Vizualizează / Preview** and **Descarcă / Download** appear only for associated locally available UNITBV files. Association uses the exact stored course key and canonical resource URL, then the existing stable file ID. Similar titles/filenames and files from other courses cannot substitute for that association.
- Preview reads `getDocumentBlob(id)` directly from the existing IndexedDB bytes store and verifies its stored size. It does not call the provider resolver, extension downloader or a university URL. If bytes have disappeared since the row's availability check, the viewer reports the missing local copy rather than fetching replacements or claiming a successful preview.
- Download reuses the existing individual file-download action. For stored UNITBV documents it reads local bytes; it does not issue a university request.
- **Deschide în UNITBV / Open in UNITBV** remains an independent, explicit external action. Original links are allowlisted by the existing same-origin Moodle activity validator, use a new tab with `noopener noreferrer`, and are never used as the viewer's source URL.
- For an undownloaded file, **Descarcă pentru vizualizare / Download to preview** is offered when the website knows a paired Chrome extension and native messaging is available on the supported local origin. This opens **guidance for the existing authorized extension workflow**, not an automatic or background download. The guidance can open the verified original course page. Complete the existing explicit download/storage confirmation, then return to Preview. Without a known workflow, the separate original UNITBV link remains available.
- Generic provider/demo entries in the local document manager also do not silently fetch while opening the viewer. If their bytes are missing, a separate explicit Download to preview action can use the existing provider download before reopening the local preview. UNITBV restoration still uses the authorized extension workflow.
- Assignments, forums, quizzes, folders and submission forms keep their activity presentation and external actions; they do not receive document preview/download controls simply because their title ends in `.pdf`.

## Privacy, security and cleanup

- Private document bytes stay in IndexedDB, browser memory and the existing local PDF worker. No third-party preview service or remote upload is added. PDF.js and viewer code may load application assets from the local Vite website; this is distinct from downloading the private document again.
- No file content is inserted with `innerHTML`, iframe, object or embed. TXT/CSV use React text nodes in a `<pre>`; formulas are never evaluated. HTML/SVG/Office are not rendered. Raster images and PDFs undergo basic signature/MIME checks before their renderer is used; these checks are not a complete format validator or malware scanner.
- Image preview Blob URLs are revoked on viewer close/unmount. A pending IndexedDB read cannot create a late URL after unmount. The existing standalone file-download helper retains its own timed URL cleanup so closing a viewer does not break an initiated browser download.
- PDF rendering tasks are cancelled on page/zoom changes and close; loading tasks/workers are destroyed on unmount. An error boundary keeps Download/Close available if a renderer or application chunk fails to load. No server URL is passed to PDF.js.
- The native modal supplies focus containment and Escape handling; cleanup explicitly restores the previous focus target when it still exists. Buttons and the scrollable text/PDF regions support keyboard focus. Controls are translated RO/EN; original course/resource/document titles are preserved.

## Theme preparation

Cyber-Teal Emerald remains the default. New viewer/action CSS uses semantic override points with current-color fallbacks: `--ah-surface-elevated`, `--ah-surface`, `--ah-surface-hover`, `--ah-text-primary`, `--ah-text-muted`, `--ah-border`, `--ah-accent`, `--ah-accent-text`, `--ah-success-text`, and `--ah-error-text`. Future definitions for the four planned themes can supply these tokens without changing preview/storage/rendering logic. This phase does not invent or implement those four themes.

## Exact manual test

1. Run `npm.cmd run dev -- --port 5173 --strictPort` in the current project and refresh Academic Hub. No extension reload is required for this website-only phase. Use the same local origin where your documents were saved.
2. Open a real imported course that already has a downloaded PDF. Find its activity row: Downloaded, Preview, local Download and Open in UNITBV should be distinct. Close the university tab if desired; viewing its cached copy must still work.
3. Click Preview. Verify the modal title is the stored original filename. Use Previous/Next, Zoom in/out and Fit width. Check loading/errors, horizontal scrolling at high zoom, the Close button and Escape. Focus should return to the triggering Preview button.
4. In Chrome DevTools Network, clear requests and filter `elearning.unitbv.ro`. Preview, page navigation, zoom and local Download must not request university documents. The PDF worker/viewer application chunks may load from localhost. No third-party private-document requests should appear.
5. Preview a cached PNG/JPEG/WEBP/GIF and a TXT/CSV (or upload these through the existing local document manager, which now also accepts CSV). Text containing `<script>`/HTML/formulas must remain literal text. Close/reopen image previews and check that stale Blob URLs are not retained. Large text displays its truncation notice.
6. Preview a stored DOCX/PPTX/XLSX or archive: expect the unsupported message, a working local download, and the original link for an imported UNITBV resource. No online Office viewer or claimed conversion should appear.
7. Test a missing local copy in a disposable demo/browser profile, without deleting your real documents. It must show a restore/storage error, disable the unavailable local download, and never retrieve UNITBV content automatically. A missing imported file can be restored only by the existing explicit authorized download flow.
8. For an undownloaded file with a paired extension, use Download to preview: confirm it shows instructions and does not silently download. Complete the established extension download manually, confirm local storage, then return to Preview. Without a paired/available Chrome workflow, verify the external action remains. Assignments/forums/quizzes/folders must not get preview buttons.
9. Switch RO/EN and test desktop, tablet and mobile widths, Tab/Enter/Space/Escape, zoom limits and focus visibility. Verify existing individual/bulk ZIP downloads, local uploads, favorites, settings, planner and synchronization still work.

Native Chrome layout, actual PDF/image decoding and visual fidelity still require these manual checks. Automated PDF tests mock PDF.js rendering tasks; they verify the local-byte path, controls, options and cleanup, not the visual accuracy of a real university PDF. Existing authenticated download/batch verification is outside this website-only phase.

## Automated checks and changed files

Final local validation passed: **228 Vitest tests across 18 suites plus 4 Node tests**, including **26 viewer/PDF checks**. TypeScript validation and the production build passed without build errors. Browser visual/native document-decoding checks remain manual.

Use `npm.cmd run test:viewer`, `npm.cmd run test:documents`, `npm.cmd run typecheck`, `npm.cmd test` and `npm.cmd run build`, plus the existing extension/import/catalog/i18n/batch regression suites. New tests cover local CSV uploads, resource identity, local PDF-byte transfer, image formats and URL cleanup, unsupported/unsafe formats, escaped CSV, text truncation/encoding, missing bytes/storage errors, workflow guidance, focus/RO-EN controls and PDF navigation/zoom/error/task teardown. One existing image fixture was updated to a proper eight-byte PNG signature.

Created:

- `src/documents/preview.ts`, `src/documents/storedResource.ts`.
- `src/components/documents/ImportedDocumentActions.tsx`, `src/components/documents/DocumentViewer.css`, `src/components/documents/PreviewBoundary.tsx`.
- `tests/documentViewer.test.tsx`, `docs/DOCUMENT-VIEWER.md`.

Modified:

- `src/components/documents/DocumentPreview.tsx`, `src/components/documents/PdfPreview.tsx`.
- `src/components/ui/BrowserSectionsView.tsx`, `src/components/ui/BrowserCourseDetails.tsx`, `src/components/ui/Modal.tsx`.
- `src/documents/files.ts`, `src/locales/ro.json`, `src/locales/en.json`.
- `tests/documents.test.tsx`, `tests/pdfPreview.test.tsx`, `package.json`, root `README.md`.

No files in `extension/`, ZIP builder, batch/download protocol, course catalog schema or IndexedDB schema were changed in this phase. No AI, paid features or assignment submissions were added.


## Phase 6.8.1 — continuous reader

The document modal is now 95vw × 95dvh on desktop and the full available viewport on mobile. The header, PDF controls and local/external actions stay outside the document scroll area. The Fullscreen button toggles a 100vw × 100dvh reader inside the browser window; it does not hide Chrome's browser chrome or request browser/device fullscreen. Escape closes either size and restores focus to the Preview button through the existing native dialog.

PDF pages scroll vertically by default. Previous/Next and the numeric Page/Go form scroll to a page rather than replacing it. The visible-page indicator tracks the page occupying the largest part of the viewport. Fit width and Fit page use the page selected when the fit action is pressed; scrolling does not continually change the scale. Zoom and resize retain the top visible page and its fractional offset, including horizontal position on zoom. Fit modes recompute on resize. Page aspect ratios are measured lazily, so jumps to unvisited mixed-size pages initially use an estimate and settle when their real dimensions are known.

Only viewport pages plus one neighbour on each side have canvases and page DOM nodes. Spacers preserve the remaining scroll height. Binary search locates visible pages; canvas pixel allocations are capped at roughly six million per page, using up to 2× device pixel ratio within that cap. Leaving the virtual window cancels rendering, clears canvas pixels and cleans page resources. Zoom waits for cancelled work before reusing a canvas; closing destroys the document task/worker and disconnects size observers. Rendering failures are reported per page and do not disable navigation or local downloads.

This remains canvas-only PDF rendering. Text selection, PDF text search, embedded links, forms and annotations are not added. High zoom on very large pages can reach the pixel cap. Office/archive fallback, safe image and escaped TXT/CSV previews remain as described above. No storage, ZIP, extension or synchronization code was changed.

### Manual verification

1. Run `npm.cmd run dev` on the same origin as your existing IndexedDB documents. Refresh the website; no extension reload is needed.
2. Preview a locally downloaded multi-page PDF. Verify the large reader, pages in order, natural wheel/trackpad scrolling and a page indicator that changes while scrolling. Scroll to the end and back; nearby pages should load without every page retaining a canvas.
3. Use Previous/Next, Page/Go, Fit width, Fit page and zoom. Check that zoom keeps your reading position and preserves aspect ratio. Try a long PDF and one with mixed portrait/landscape pages. Use horizontal scrolling at high zoom.
4. Toggle Fullscreen and exit it. Resize to tablet/mobile dimensions. Verify the toolbar and Download/Open in UNITBV actions remain accessible. Tab to the PDF region and use arrows, Page Up/Down and Space for native scrolling.
5. Close with both Close and Escape, including while expanded; focus must return to Preview. Reopen and verify a clean initial reading state.
6. Preview images, TXT/CSV and an unsupported Office file, and check the existing fallbacks. Local Download and the separate external UNITBV link should still work.
7. In DevTools Network, filter `elearning.unitbv.ro`: cached preview, scrolling and zoom must make no university requests. Local application chunks/PDF worker may load from localhost.

### Validation and modified files

Phase 6.8.1 automated tests cover ordered continuous pages, scroll-driven indicators, previous/next, validated jump controls, fit modes, zoom anchoring and pixel bounds, mixed page dimensions, long-document virtualization, canvas cancellation/resource cleanup, observer teardown, resize anchoring, per-page failures, full-viewport toggle, RO/EN controls and Escape/focus restoration. PDF.js and layout metrics are mocked in jsdom; real browser layout, trackpad behaviour and PDF visual fidelity require the manual checks above.

Modified: `src/components/documents/PdfPreview.tsx`, `src/components/documents/DocumentPreview.tsx`, `src/components/documents/DocumentViewer.css`, `src/components/ui/Modal.tsx`, `src/locales/ro.json`, `src/locales/en.json`, `tests/pdfPreview.test.tsx`, `tests/documentViewer.test.tsx`, `README.md`, and this guide. No dependencies were added.

Final Phase 6.8.1 validation: **238 Vitest tests across 18 suites plus 4 Node tests passed**, including **36 viewer/PDF checks**. `npm.cmd run typecheck` and `npm.cmd run build` passed. Automated PDF rendering and viewport measurements are mocked; authenticated UNITBV access was not used or needed.


## Phase 6.8.2 — normalized PDF zoom

The manual zoom baseline is now `0.5 × available width / first-page width`. The default mode is manual 100%, which is visually the previous width-relative 50%. Zoom buttons use 25-point steps (50%, 75%, 100%, 125%, 150%, 175%, 200%, up to 300%). Each newly opened PDF resets to this default.

Fit Width and Fit Page still calculate their actual viewport-fitting scales without the 0.5 reduction. Their displayed percentages are calculated against the same normalized manual baseline. Consequently, Fit Width on the first page displays 200%; Fit Page displays the percentage required by the available width/height. When zooming from a fit mode, the controls move to the next standard 25-point level. Mixed-size pages keep their original aspect ratios and the baseline remains based on the first page even when fitting another page.

The high-DPI rendering/pixel budget, anchored zoom and resize, continuous scroll, lazy rendering, large/full-viewport modal, bilingual controls and other preview formats remain unchanged. No IndexedDB, extension, synchronization, ZIP or course-data code was modified.

### Manual verification

1. Run `npm.cmd run dev` and refresh the website on the same origin as your stored documents. Open a cached PDF: it must start at 100%, at half the old default width. A normal portrait PDF should fit comfortably across common desktop viewports without horizontal scrolling.
2. Use Zoom Out twice: expect 75%, then 50%. Zoom In through 75%, 100%, 125%, 150%, 175% and 200%; the page dimensions should scale proportionally.
3. Use Fit Width: the selected page should fill the available width (200% for the first page). Use Fit Page: the selected page should fit both width and height, with its calculated normalized percentage. Zoom from a fit mode and check that the next step is a standard 25-point level.
4. Scroll into a long PDF, zoom in/out and resize: verify continuous scrolling, the visible-page indicator and reading-position retention. Check a mixed portrait/landscape PDF and the fullscreen toggle.
5. Close and reopen the PDF: expect the smaller 100% default again. Check RO/EN labels, local Download and other preview formats. No extension reload is required.

Modified files: `src/components/documents/PdfPreview.tsx`, `tests/pdfPreview.test.tsx`, and this guide. Automated PDF.js/layout tests cover normalization at 1024/1440/1920px, the default/reset, 25-point steps, accurate fit percentages, high-DPI quality, and existing scroll/cleanup behaviour. Actual visual fidelity and horizontal-scroll behaviour remain manual browser checks.

Validation: TypeScript checks and production build passed; **245 Vitest tests across 18 suites plus 4 Node tests passed**, including 43 viewer/PDF checks. One catalog search test timed out in the initial parallel build/test run; the complete suite then passed with `--maxWorkers 2`. No application changes were made to suppress that failure.

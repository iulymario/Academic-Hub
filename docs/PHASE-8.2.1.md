# Phase 8.2.1 — Post-import fixes

## Findings and changes

1. **Apparent duplicates:** Demo subjects and real imported subjects are different records, with different provider/course keys. The grid defaulted to All, so similarly named fixtures looked like duplicate university imports. My Courses now defaults to UNITBV when confirmed real records exist; otherwise Unknown/Legacy. Demo records require an explicit Demo or All selection. Dashboard omits Demo cards and links to the explicit All catalog. No name-based merge, deletion, ID rewriting or automatic Guest migration occurs. The legacy real-record decoder previously kept only the last record for a canonical URL; it now unions sections/activities using the established partial-sync merge, preserves an observed professor and the newest capture time. Repeated real imports keep stable course, favorite, file, draft and deadline associations.
2. **Source choices:** Seven overlapping choices mixed provenance with internal provider IDs. The UI now has exactly UNITBV – Real courses, Demo – Fictional courses, Unknown / Legacy, All courses, with counts. Legacy provider filter URLs map to canonical categories. Raw provider metadata stays intact. Explicit All survives URL updates instead of being removed and accidentally returning to the default.
3. **Dropdowns:** All five website components containing native selects now share Radix Select: course filters/sort/category, header/settings/auth language, faculty, upload section, and planner course selection. The component provides managed focus, typeahead and keyboard controls. Popups portal outside clipping cards; inside a native dialog their portal stays in that dialog's top layer. CSS uses semantic `--ah-*` tokens with Cyber-Teal fallbacks; future palettes can override these tokens. Theme switching itself is outside this task. The extension popup and its protocol/permissions are unchanged.
4. **Files:** The website's imported-resource action was gated on pairing/runtime availability and only opened guidance, while Preview was shown for every cached format. Supported file identities now always offer an explicit Download route; unavailable pairing is explained on that page rather than hiding the action. A single-resource plan reuses `runCourseBatch`, its extension approval, individual fetch/transfer/hash validation, account-scoped IndexedDB save and cancellation. It does not generate a ZIP and never includes other resources or local uploads. A real saved-byte check precedes the success notice. Failures remain visible and a fresh click retries. Folder child links use the same validator and flow. Preview is shown only for supported, cached blobs; Office/archives remain locally downloadable with an unsupported-preview notice. Provider eligibility and cached bytes are separate inventories, so provider metadata cannot masquerade as previewable bytes. Storage failures are visible on the course details page.
5. **Time picker:** A tiny native time input is replaced with large hour/minute selects sharing the proven dropdown component. Every minute is selectable; keyboard typeahead is available. Both languages explicitly label 24-hour HH:mm. Values remain plain strings, including 00:00/23:59, without timezone conversion. A new session's date starts at the current local date rather than a hardcoded historical date; saved dates are untouched.
6. **Schedule:** Small date/time text and closely adjacent delete controls were replaced with a readable bordered date/time block, mint time text, semantic local `<time datetime="YYYY-MM-DDTHH:mm">`, translated accessible labels, wrapping event titles and a separate 44px delete target. Mobile grid placement keeps date/time and deletion apart. The personal-source separator is corrected. Existing event filters, sorting, completion, deletion and persistence are retained.

## Storage and security

No databases/keys are cleared. Duplicate recovery is read-only until a normal explicit metadata write; original Guest records are not changed by account copying. Existing account isolation, copy journals, quota recovery, favorites, downloaded resources and separate assignment drafts remain in place. Supabase still stores authentication only; no documents/drafts/course data are uploaded.

Downloads require Chrome, the previously confirmed extension pairing, Academic Hub at `http://localhost:5173` or `http://127.0.0.1:5173`, an authorized UNITBV session and approval in the extension popup. The page cannot inspect or guarantee a live Moodle session before an explicit request. Available means that the metadata contains a supported verified file link, not a fresh permission check. Login redirects/restrictions, unsupported resource URLs and 20 MiB limits remain enforced by the existing downloader. No automatic downloads, cookie/token/password collection, Moodle APIs or new host permissions were introduced. Moodle Page, assignment, forum, quiz and folder activities are not treated as file bytes. Folder children must first be discovered through the existing explicit authorized synchronization.

## Files changed

- `package.json`, `package-lock.json`: Radix Select dependency.
- `src/components/ui/Select.tsx`, `Select.css`: reusable combobox and tokenized popup styles.
- `src/components/ui/TimePicker.tsx`, `TimePicker.css`: hour/minute picker and responsive readable schedule styling.
- `src/pages/Courses.tsx`, `Dashboard.tsx`: canonical source choices/defaults and explicit Demo visibility.
- `src/pages/StudyPlanner.tsx`: time control, local-date default, semantic schedule presentation.
- `src/pages/ELearningConnection.tsx`, `src/components/ui/LanguageSelector.tsx`: shared select; explicit demo catalog link.
- `src/data/catalogPreferences.ts`, `browserCourseImport.ts`, `provenance.ts`: canonical filtering and non-destructive duplicate metadata recovery.
- `src/hooks/useDocuments.tsx`: actual cached-byte inventory distinct from downloadable provider metadata.
- `src/documents/resourceAvailability.ts`: file/folder-child eligibility versus actual cached resources.
- `src/components/documents/ImportedDocumentActions.tsx`, `CourseDocuments.tsx`: reliable Download and supported cached Preview actions.
- `src/components/documents/CourseBatchDownload.tsx`, `src/pages/ExtensionImport.tsx`: single-resource mode of the existing confirmed download pipeline; no individual ZIP.
- `src/components/ui/BrowserSectionsView.tsx`: explicit availability/storage feedback.
- `src/locales/ro.json`, `en.json`: complete new translations.
- `tests/selectHelper.ts`, `tests/refinements.test.tsx`: browser API shims for jsdom, keyboard helpers and focused regressions.
- Updated tests: `auth.test.tsx`, `authNavigation.test.tsx`, `catalog.test.tsx`, `documents.test.tsx`, `i18n.test.tsx`, `workspace.test.tsx`, `assignments.test.tsx`, `documentViewer.test.tsx`, `importRegression.test.tsx`, `sync.test.tsx`. Native-select assumptions were replaced with actual combobox interactions; demo tests explicitly choose Demo/All; the document test now covers the confirmed download route rather than the old guidance-only action.
- `docs/PHASE-8.2.1.md`, `docs/WORKSPACE-IMPORT.md`: behavior, verification and limitations.

## Browser checklist (manual, not claimed verified)

1. Start `npm.cmd run dev`; use Chrome at localhost:5173. Sign into the same account with copied Guest courses. Verify real UNITBV courses appear by default. Choose Demo, Unknown and All; verify counts, similar names remain separate, search/favorites/sort still compose, and All remains selected when searching.
2. Sign out to Guest, then into another account. Verify isolation. Explicitly repeat a selected Guest copy: no new course/activity/file/draft duplicates, Guest still intact. Open cached resources and assignment drafts; check original contents and deadlines.
3. Use Tab, Enter/Space, arrow keys, typeahead and Escape on every website dropdown, including language in header/settings/auth, faculty, upload section and planner course. Check a narrow viewport and scrolling. Check a dropdown inside a native dialog when used there: Escape closes the dropdown first and focus returns to its trigger. Future themes should override semantic tokens; verify palette contrast when those themes exist.
4. On an uncached actual UNITBV file, press Download. Verify only that resource is listed, no network download starts before confirmation, and the page explains pairing/session requirements. Check consent, press Download, then approve in the extension popup with the correct UNITBV course open and normally logged in. Confirm progress and local save, return to the course, Preview PDF/text/image and save locally. Check that no ZIP was automatically issued. Office/archives offer local Download, no unsupported Preview.
5. Test a synchronized Finance folder child in the same way. Test a signed-out/restricted resource: errors must remain visible, no false saved status or cached HTML. Sign into Moodle normally and explicitly retry. Test cancellation and a missing blob; Preview must be absent until valid bytes are saved. Course/folder/all ZIP flows should remain unchanged.
6. Add a personal schedule entry with a long title and 23:59, then another at 00:07. Change RO/EN, refresh, and inspect date/time, course/source labels and order. Complete/reopen/delete through existing controls. Test keyboard input and small-screen layout; saved dates/times must not shift.

## Follow-up candidates for a separately approved Phase 8.3

No audit or Smart Sync was started. Remaining verification candidates: authenticated Moodle session expiry and layout variations; real mobile/touch and assistive-technology behavior; dialog popup positioning/contrast across future palettes; the existing large main-bundle build warning. Cached metadata does not prove current Moodle permission or a new server version. The application still uses browser-local account data rather than cloud document synchronization.

## Validation results

- `npm.cmd exec vitest run -- --exclude tests/elearning.test.mjs --environment jsdom --maxWorkers 2`: **481 passed, 27 suites** (including 17 focused Phase 8.2.1 regressions).
- `npm.cmd test`: **4 Node tests passed**.
- `npm.cmd run typecheck`: passed.
- `npm.cmd run build`: passed; nonfatal main-bundle warning (approximately 809 kB minified).
- `node --check` for every `extension/*.js`: **22 files passed**. No extension runtime file or manifest permission was changed; version remains 0.6.0.
- No connected browser surface was available. No authenticated Moodle download, visual/mobile layout, live Supabase login or manual keyboard test is claimed. Fixtures/fake IndexedDB/mocked extension responses verify the automatic checks; use the browser checklist above for live verification.

Radix Select was selected for its documented listbox keyboard/focus behavior and configurable portal container: https://www.radix-ui.com/primitives/docs/components/select .

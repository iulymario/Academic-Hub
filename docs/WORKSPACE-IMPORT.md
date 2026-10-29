> Phase 8.2.1 changes the catalog default and consolidates source choices. See [post-import fixes](PHASE-8.2.1.md) for current behavior and testing.

# Phase 8.2 — Local account workspaces and optional Guest import

## Findings

The account was empty because Phase 8/8.1 deliberately routed signed-in users to an account-only view that never mounted the Guest course/document providers. Existing imported UNITBV courses lived under the unscoped `academic-hub-browser-courses-v1` key. Demo metadata used `academic-hub-elearning-v1`, favorites/sort used `academic-hub-catalog-v1`, cached file metadata/bytes used the `academic-hub-documents` IndexedDB database, and submission drafts used the separate `academic-hub-assignment-drafts` database. These features existed and were retained.

Study Planner was different: its list started with four fictional fixtures and changes were held only in React memory. There was no old persisted planner table to migrate. This phase adds persistence for new/saved planner state. It cannot recover unsaved edits from an already closed/reloaded legacy page. No existing persisted user data was reset.

The Remember Me checkbox was disabled. The Supabase client used `persistSession: true`, automatic token refresh and PKCE callback handling regardless of the checkbox. It did not offer a real persistence choice.

## Implemented account isolation

Guest keeps all its existing keys and IndexedDB database names. An authenticated user now uses the same working dashboard/catalog/course details, downloads/viewer, ZIP, assignment preparation, planner and extension import components against a separate browser-local namespace:

- Account metadata is stored in `academic-hub-account:<encoded Supabase user ID>:state-v1`, a versioned envelope of the existing logical storage keys.
- Account documents use `academic-hub-documents:account:<encoded user ID>` with the same stable metadata IDs and bytes store.
- Account assignment drafts use `academic-hub-assignment-drafts:account:<encoded user ID>`, still separate from downloadable documents/ZIP queries.
- Catalog favorites, sort, demo provider preferences and planner state use the captured workspace storage adapter.
- The component tree remounts when the authenticated user changes. Storage adapters and asynchronous document/draft operations capture the initiating owner; pending writes cannot follow another account's login.
- The extension protocol, permissions and Moodle resource identities are unchanged. Explicit synchronization/downloads now save to the active workspace. Nothing synchronizes or downloads automatically on startup.

An empty account stays empty until the student explicitly copies selected Guest data or performs an existing manual import/synchronization in that account. Signing out does not delete that account's local workspace. Signing back into the same account on the same browser origin restores it; a different account opens a different namespace.

This is local UI/data isolation, not encrypted storage or cloud authorization. Someone with access to the OS/browser profile and developer tools can inspect local browser stores. Use separate browser/OS profiles on shared devices. This phase does not add a cloud database or claim server-side protection for browser-local bytes.

## Exactly how Guest-to-account copying works

1. Sign in and open **Settings → Import local guest data** / **Setări → Importă datele locale pentru oaspeți**.
2. Click **Review guest data**. Only this explicit action reads the Guest inventory for copying. It shows recoverable courses, source labels, linked file-record/draft counts and selected filenames. It never displays private file contents.
3. Verified-origin UNITBV browser imports are selected by default. Built-in and mock-provider Demo courses are unchecked. Unknown/legacy courses are separately labelled and unchecked. Choose individual courses; optional demo copies are a deliberate separate selection.
4. Linked planner entries follow the selected stable course keys. Optionally include unlinked personal and unclassified legacy entries; their existing labels are retained. No unclassified entry is promoted to UNITBV.
5. Check the explicit copy confirmation and press **Copy selected data**. No Guest record is moved or removed. Review/confirmation alone does not publish account courses.
6. Files copy sequentially into the selected account's document database under their original IDs, course keys, names and section associations. Available stored hashes are verified. Missing, changed or conflicting files are reported. Metadata-only resources remain metadata-only; no university download is triggered by copying.
7. Assignment drafts copy into that account's separate draft database, preserving identity, revision, saved time, file names, hashes and blobs. Existing valid account drafts are kept rather than overwritten. Corrupt account drafts cause an honest failure.
8. After all required assets succeed, **one localStorage envelope write** publishes the merged course metadata, sections/activities, provider resource metadata, favorites/sort, planner entries, preserved deadlines and completed import journal. The mounted pages update immediately through workspace/document refresh events.

Existing account course fields take priority, while missing Guest sections/activities merge by the existing stable URL/section identities. Favorites are unioned. Existing account sort is retained; the Guest sort is adopted only for a previously unset account preference. Account planner entries/deadlines with the same ID take priority. Repeated copies reuse stored files/drafts and deduplicate courses, activities and events. Real and Demo courses with the same title remain separate because their source identities differ.

### Failure, cancellation and recovery

Each document write and draft write is an IndexedDB transaction. The complete catalog/planner/favorite publication is a separate atomic envelope write. There is no false claim of a single transaction spanning multiple databases and localStorage.

A failed/cancelled/interrupted run can leave already committed assets in the isolated account databases. Course metadata is not published for that failed copy. The account journal records the selection and progress when storage permits; on return, Settings indicates an unfinished copy. Review and explicitly retry the selection: already copied assets are reused. **Review again** refreshes a stale preview without deleting copied data. There is no automatic restart or background migration.

Quota failures, unavailable storage, incompatible envelopes, absent file bytes, digest mismatches and conflicts stay visible. If the journal itself cannot be saved, the error says so; a fresh explicit review/retry still uses stable asset IDs. Existing Guest data is never reset to make an import pass. Conflicting account files/drafts are kept; exclude that course or resolve it through its normal account editing/download flow rather than expecting a retry to overwrite private work.

Concurrent copy requests for the same account are serialized with Web Locks where available, with an in-tab queue fallback. Ordinary metadata edits remain browser-local last-writer storage; avoid editing the same account simultaneously in multiple tabs during a copy. No cleanup deletes retained partial assets or resets either database.

## Real, Demo and unknown data

Course provenance is computed from source metadata and stable identities, not names:

- **UNITBV:** the validated browser-import provider/mode, the exact `https://elearning.unitbv.ro/course/view.php` origin/path, a positive genuine Moodle ID, and matching normalized course ID/Moodle ID.
- **Demo:** the explicitly marked, recognized built-in `local` fixtures or `unitbv-demo` provider fixtures.
- **Unknown / legacy:** missing, mismatched or unsupported evidence. A university-looking name or an `authorized` label alone is insufficient.

This means confirmed imported metadata, not a new live enrollment/permission check. The existing extension remains the user-authorized source of observed course records.

My Courses has **All / UNITBV / Demo / Unknown** canonical source choices (raw provider filters have been removed from the UI) alongside, search, favorites and sorting. Course cards label their source; generated fixture progress percentages are no longer shown as academic progress.

Dashboard totals and deadline lists use confirmed UNITBV imports only. The fictional weekly-hour chart, seven-day streak, invented trends and fixture completion percentages are not rendered as student statistics. Demo course cards remain labelled and available. Actual local lesson-completion controls remain separate, session-based interactions.

Study Planner marks built-in fixtures Demo and hides them by default behind **Show demo planner entries**. Personal entries are saved with `source: personal` and a stable course key when selected. Legacy entries without evidence remain Unknown. A planner entry is labelled UNITBV only when its source, course key, assignment activity identity and observed deadline agree with a confirmed imported course.

## Deadline foundation for Phase 11

`PlannerState` now has separate `tasks` and `deadlines` collections. Preserved deadline records carry stable ID, course key, Moodle course/activity IDs where actually known, activity URL/identity, original assignment title, exact observed deadline text and provenance.

Guest-to-account import copies real assignment deadline metadata and its associations. Dashboard can display those observed deadlines using the existing conservative date parser; unparseable text remains verbatim. Moodle Page/project milestone tables are not converted into personalized deadlines. Full automatic planner scheduling, completion/submission status, group-specific dates, reminders and Smart Sync are **not implemented**. Existing drafts are not marked Submitted.

## Remember Me decision

The misleading checkbox has been **removed**, using the fallback allowed for this phase. The client remains a single SDK-managed, persisted session with token refresh, callback handling and local-browser logout unchanged. The UI clearly says the session is kept in browser storage; server expiry/revocation can still end it.

Supabase supports custom storage; this is not a claim that session-only authentication is impossible. A reliable switch in this architecture would require deliberate client/storage lifecycle handling across existing sessions, refreshes, PKCE/recovery verifiers and cross-tab broadcasts. No partial toggle or manual token copying was introduced. Closing a tab is not represented as logout. Use the existing Logout action on shared devices; it clears the SDK's local auth session while preserving account/Guest course stores.

References: [Supabase Auth persistence](https://supabase.com/docs/reference/javascript/auth), [client options](https://supabase.com/docs/reference/javascript/initializing), [SDK lifecycle/cross-tab behavior](https://supabase.com/docs/reference/javascript/auth-dispose).

## What is local versus Supabase

| Data | Location |
| --- | --- |
| Auth identity, email confirmation, password verification and refresh-session validity | Existing Supabase Auth project |
| SDK Academic Hub session/access-refresh tokens and PKCE verifier | Existing SDK-managed browser storage; not copied by Guest import |
| Courses, activities, source metadata, preferences, favorites, planner state and copy journal | Browser-local workspace metadata; no Supabase table write |
| Downloaded/uploaded document bytes | Separate Guest/account IndexedDB document databases |
| Assignment draft files | Separate Guest/account IndexedDB draft databases; excluded from course ZIPs |
| Language preference and paired extension ID | Shared device preferences; no course/document contents |

No university password, cookie or token is collected. No private files, drafts, notes or course metadata are uploaded to Supabase or another remote service by the copy flow. No schema/RLS/Storage bucket migration, deployment or sensitive Supabase setting change was made. `.env.local` was not edited. Data is origin-specific: `localhost:5173` and `127.0.0.1:5173` have separate browser stores, as do different ports/profiles/devices.

## Changed files

Created:

- `src/data/workspace.ts` — owner-bound storage adapters, account envelope and database naming.
- `src/data/guestImport.ts` — explicit preview/copy, idempotency, journal, transaction boundaries and recovery.
- `src/data/provenance.ts` — course/planner evidence-based classification.
- `src/data/plannerStorage.ts` — typed local planner and preserved-deadline foundation.
- `src/components/auth/GuestImport.tsx` — preview, selections, confirmation, progress, cancel/review/results/errors.
- `tests/workspace.test.tsx` — workspace/copy/data-preservation regressions.
- `docs/WORKSPACE-IMPORT.md` — this guide.

Updated:

- `src/App.tsx`, `src/auth/AuthRoutes.tsx` — shared application features backed by the active scoped workspace, preserved account navigation and persisted planner changes.
- `src/data/documentStorage.ts`, `assignmentDraftStorage.ts` — scoped IndexedDB operations and safe draft copy.
- `src/data/catalogPreferences.ts`, `mock.ts`, `src/types/index.ts` — provenance filtering, explicitly labelled fixtures and planner identity fields.
- `src/hooks/useBrowserCourses.ts`, `useELearning.ts`, `useCatalog.tsx`, `useDocuments.tsx` — captured workspace storage and immediate refresh after import.
- `src/documents/unitbvDocuments.ts`, `providerResources.ts`, `extensionDocumentTransfer.ts`, `courseBatch.ts` — initiating-owner capture through existing download/cache/batch operations.
- `src/components/documents/CourseBatchDownload.tsx`, `DocumentPreview.tsx`, `ExtensionDocumentImport.tsx`, `src/components/assignments/AssignmentPreparation.tsx` — scoped ZIP, local viewer, transfer and draft associations.
- `src/components/ui/index.tsx`, `src/pages/Courses.tsx`, `Dashboard.tsx`, `StudyPlanner.tsx`, `Settings.tsx` — source labels/filters, truthful metrics/deadlines, local planner persistence and visible save errors.
- `src/components/auth/AuthForm.tsx`, `auth.css`, `src/locales/ro.json`, `en.json` — removed checkbox, honest persistence copy, accessible import layout and translations.
- `tests/documentSetup.ts`, `auth.test.tsx`, `supabaseAuth.test.tsx`, `authNavigation.test.tsx`, `i18n.test.tsx` — isolated test workspaces and updated intentional behavior expectations.
- `package.json`, `README.md`, earlier auth guides — focused test command and current behavior references.

No Chrome extension files or permissions changed; extension version remains 0.6.0. No dependency or technology-stack replacement occurred.

## Concise real-browser checklist

Use the same exact origin/profile as your existing Guest data (normally `http://localhost:5173`), started with `npm.cmd run dev`.

1. In Guest, verify existing UNITBV courses, cached documents, ZIP and assignment drafts. Confirm Demo labels and the UNITBV/Demo/Unknown filters. Demo planner fixtures should be hidden until enabled.
2. Sign into account A. It must initially show only A's stored/imported courses, not automatically inherit Guest. Open Settings → Review guest data.
3. Confirm real UNITBV courses are preselected, Demo/Unknown are unchecked, linked filenames are previewable and Copy remains disabled until confirmation. Optionally choose Demo or unlinked personal/legacy entries deliberately.
4. Confirm/copy. Check progress and result; navigate immediately to Dashboard/My Courses. Open a copied document locally, make a course ZIP and reopen a copied assignment draft. Verify observed assignment deadline text/associations.
5. Repeat the same copy: no duplicate courses, activities, file records, drafts or planner entries. Existing account drafts/files must not be overwritten. Guest originals must still be present after explicit Guest entry.
6. Log out/reload/log into A: A's local data must remain. Log into a different account B: A's records must not appear. Close/reopen the browser to verify documented SDK persistence; Logout remains the supported end-session action.
7. Add a personal planner entry, refresh and verify it survives with Personal provenance. Confirm Demo entries are excluded from official dashboard counts/deadlines.
8. Cancel a larger test copy, leave/reopen Settings and explicitly retry. Verify retained assets are reused and no success is claimed before metadata publication. Use disposable test data or a controlled browser profile for actual quota/corrupt-store testing; do not clear your real databases.
9. Switch RO/EN and test keyboard labels/focus, selection fieldsets, progress, errors, mobile width and the existing extension's explicit sync/download into the signed-in account.

Real authenticated Supabase login/callback refresh and live UNITBV extension activity after this scope change still need your controlled browser check. No browser surface was connected to the automation tools for this phase, so no fresh visual/live-account verification is claimed.

## Automated validation

`npm.cmd run typecheck`, the full Vitest command, `npm.cmd test`, extension JavaScript syntax checks and `npm.cmd run build` were run. **464 Vitest tests across 26 suites passed**, including 19 focused workspace tests. **4 Node tests**, TypeScript, the production build and **22 extension syntax checks** passed. `npm.cmd run test:workspace` runs the focused workspace suite.

Tests cover exact Guest preservation, Guest/A/B isolation, real/demo/unknown classification, optional Demo copying, file/draft/favorite/deadline associations, duplicate and concurrent copy requests, account-record precedence, quota failures before/after asset commits, missing/changed bytes, corrupt envelopes/drafts, cancellation, an account switch during asynchronous work, immediate page refresh, actual logout/re-login events, personal planner persistence, filters, copied-file ZIP generation and draft ZIP exclusion. Existing authentication, callback, extension, document/PDF viewer, ZIP, synchronization and assignment suites remain part of the regression run.

Vite may retain its non-fatal main bundle size advisory. No audit, Smart Sync, Moodle API, cloud upload or direct assignment submission phase was started.

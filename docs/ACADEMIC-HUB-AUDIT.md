# Academic Hub — Phase 8.3 audit

**Date:** 19 October 2026, Europe/Bucharest.  
**Scope:** Existing application and Chrome MV3 extension 0.6.0 after Phases 8.2/8.2.1.  
**Assessment:** **Conditional Go** for bounded, explicitly initiated metadata Smart Sync after the Phase 8.4 gates below. Not ready for release before those repairs. **No-Go** for authoritative deletion detection, guaranteed remote file freshness, always-on access, cloud document synchronization or direct assignment submission under the current integration.

## A. Executive summary and audit scope

This is an audit, not an implementation. The only permitted file change is this report. No real browser storage, private student records, Supabase records/settings, university session or authenticated Moodle page was accessed or changed. No dependencies, configuration, source, schemas, extension permissions or existing build artifacts were modified.

The application already implements real Supabase authentication, persistent SDK sessions, separate local Guest/account workspaces, explicit recoverable Guest copying, canonical provenance, IndexedDB documents and separate assignment drafts, manual/bulk Moodle DOM capture, authorized individual/batch downloads, local previews, ZIP export, RO/EN and personal planner persistence. These were inspected rather than assumed missing.

**21 findings: 0 Critical, 1 High, 12 Medium, 8 Low.** Findings distinguish confirmed defects, potential risks and improvements. No credential exposure or remote authentication bypass was demonstrated.

The high-severity issue is a private output lifetime gap: a pending download can initiate a browser save after its account workspace unmounts and another account becomes active. The cache remains correctly scoped; the late browser output is the defect. An in-memory React probe reproduced this. Three additional in-memory probes confirmed an over-broad planner-copy predicate, unchecked draft byte hashes during copying and invalid saved dates accepted before formatting fails.

Validation:

- TypeScript passed with incremental output disabled.
- **481 existing Vitest tests passed across 27 files**, using memory workers, disabled caches and a filesystem write guard.
- **4 Node tests passed**.
- **1 additional audit-only React probe passed**, asserting the late-output defect; 19 unrelated tests were intentionally skipped for that probe run.
- **3 synthetic data probes reproduced defects**, using only a Map/fake-indexeddb.
- **22 extension JavaScript syntax checks passed**.
- Production compilation passed **in memory**: 2,158 modules transformed, 19 generated outputs, zero attempted filesystem writes.

A SHA-256 inventory of 225 existing non-dependency project files was unchanged after audit commands, including source, configuration, lockfile, extension and existing dist. Dependency/cache directories were excluded from that inventory; runner writes were separately denied. No browser/production-runtime attestation or penetration-test certification is claimed.

## B. Codebase architecture and component inventory

| Boundary | Main inspected files | Responsibility |
|---|---|---|
| Entry/routes | `src/main.tsx`, `src/App.tsx`, `src/auth/AuthRoutes.tsx` | Router, restoration gate, keyed workspace mounting, application/auth routes |
| Authentication | `src/auth/{client,config,service,AuthContext,callback,ConfirmationCallback}.ts*` | Public Supabase configuration, PKCE, login/register/logout/recovery and callback verification |
| Local ownership | `src/data/workspace.ts` | Guest original keys, per-user envelopes/database names, captured owner adapters |
| Catalog | `useBrowserCourses`, `useELearning`, `useCatalog`, `browserCourseImport`, `browserSections`, `catalogPreferences`, `provenance` | Separate browser/mock metadata, validation, partial merges, sources, favorites/sort |
| Guest copy | `data/guestImport.ts`, `components/auth/GuestImport.tsx` | Explicit preview/selection/confirmation, asset copying, metadata publication and recovery journal |
| Files | `documentStorage`, `unitbvDocuments`, `providerResources`, `extensionDocumentTransfer`, `courseBatch`, `useDocuments` | Byte/metadata transactions, stable associations, intake hashes, confirmed transfer and local actions |
| Viewer/ZIP | `DocumentPreview`, `PdfPreview`, `preview`, `files`, `createZip` | Cache-only text/raster/PDF display, lazy canvas pages, sanitized archives/downloads |
| Assignment preparation | `assignments/*`, `assignmentDraftStorage`, `AssignmentPreparation`, `AssignmentSubmissionPanel` | Local staging, normal-save hash/revision checks, separate draft database, external hand-in only |
| Planner | `plannerStorage`, `StudyPlanner`, `assignmentDeadline`, `useLocale` | Personal/demo events, observed deadlines, conservative dates and HH:mm |
| UI/i18n | `Select`, `TimePicker`, `Modal`, layout, `i18n/*`, `locales/{ro,en}.json` | Radix controls, native dialogs, shared language and formatting |
| Extension | `background.js`, parsers, `sync-all-jobs`, `folder-jobs`, `document-jobs`, `batch-jobs` | Explicit browser traversal/capture, temporary staging and bound handoffs |
| Shared contracts | `extension/{validation,protocol,resource-schema,document-contract,batch-contract,sync-all-contract}.js` and declarations | Exact origin/ID/type/count validation, reused by website |

Inspected installed/locked versions: React/ReactDOM 19.3.0; Router DOM 7.18.4; Vite 8.3.4; Vitest 5.0.4; Supabase JS 2.117.3; Radix Select 2.4.1; PDF.js 6.4.299; JSZip 3.10.2. This is not a current vulnerability-advisory attestation.

Public auth routes include `/login`, `/register`, `/forgot-password`, `/auth/callback`, `/update-password`, `/demo`. Scoped routes include `/`, `/dashboard`, `/courses`, `/courses/:courseId`, `/study-planner`, `/elearning`, `/extension-import`, `/settings`; `/account` redirects appropriately. An unauthenticated local Guest dashboard is intentional, not an exposed authenticated backend.

### Actual flows

1. Supabase authenticates Academic Hub. Its user ID selects a **local browser namespace**, not a university identity.
2. The student signs into Moodle normally. An explicit extension action reads visible overview/course/folder DOM. Bulk traversal uses an owned tab and discovered overview links.
3. The extension validates captures and opens local `/extension-import` for review. A temporary capability is bound to exact origin, path, tab and expiry. Confirmation precedes local metadata publication.
4. Explicit approved downloads execute isolated same-origin university requests, validate responses, stage bytes, transfer chunks and verify SHA-256 before scoped IndexedDB commit.
5. Preview reads local bytes. ZIP selects course/section associations. Assignment drafts are in another database and outside ZIP queries.
6. Guest copying commits assets first and publishes merged account metadata last. It never deletes Guest originals or silently uploads them.

| Storage | Scope/content | Relevant limits |
|---|---|---|
| Supabase SDK storage | Persistent Auth session | SDK access/refresh tokens; not documents |
| Original Guest localStorage keys | Browser courses, demo resources, profile, catalog preferences, planner | Origin/browser-profile local |
| `academic-hub-account:<encoded owner>:state-v1` | Versioned envelope of logical metadata keys and copy journal | Whole-envelope read/modify/write; localStorage quota |
| `academic-hub-documents[:account:<owner>]` | IndexedDB metadata and bytes stores, courseKey index | 50 MiB upload/file; 20 MiB university download/file |
| `academic-hub-assignment-drafts[:account:<owner>]` | Draft identities, revisions, staged files | Application safety limits, not verified institutional limits |
| Extension storage.session | Jobs, captures, summaries, transfer capabilities | Finite lifetimes/session quota |
| Extension IndexedDB | Temporary transfer blobs with expiresAt | Opportunistic cleanup, AH-021 |
| Language/paired extension ID | Shared device/origin preferences | Pairing stores an ID, not credentials/capabilities |

## C. Findings by severity

Severity concerns plausible impact under stated conditions, not a claim of actual user damage. Estimates are engineering hours including focused regression tests, before contingency.

### AH-001 — Late private output survives workspace teardown

**Remediation update (2026-10-19):** Phase 8.4A implemented targeted lifecycle fences and regression tests. See [PHASE-8.4A.md](PHASE-8.4A.md) for changes, validation and remaining browser checks. The evidence below describes the original audited defect.

- **HIGH — confirmed defect**, reproduced in an in-memory React probe.
- **Evidence/location:** `src/hooks/useDocuments.tsx:70–78,104–109,111–136`: action continuations have no lifecycle cancellation/owner-generation fence. `download()` awaits resolution and calls `downloadBlob()`; general ZIP has the same late-output pattern. Inventory effects have guards but actions do not. `components/documents/ExtensionDocumentImport.tsx:30–41` can also perform a late history replacement without unmount cleanup.
- **Reproduction:** Start deferred provider download under synthetic A, unmount, activate B, resolve bytes. Browser-save spy is called once; B's database stays empty. Correct cache ownership does not prevent incorrect output lifetime. No real file was downloaded by the probe.
- **Impact:** A private save can appear after logout/account switching, exposing content to the next browser user. Late history effects may affect another route.
- **Solution:** Captured workspace generation and cancellation per private action; abort on teardown, fence browser output/history/completion immediately before execution. Preserve old-owner committed assets without exposing them in new UI. `CourseBatchDownload.tsx:41–45,59,73` already demonstrates better lifecycle checks.
- **Estimate:** 6–10 h. **Dependencies/risks:** Shared actions/receivers, auth remounts, acknowledgements after commit. Test teardown during file resolution, ZIP generation and final chunk/save.

### AH-002 — Cross-tab edits can overwrite newer metadata

- **MEDIUM — potential data-loss race**, confirmed architectural exposure; no real two-browser-context reproduction performed.
- **Evidence/location:** `data/workspace.ts:18–26` rewrites whole envelopes without revision/CAS. `App.tsx` `changeTasks` writes from mounted planner state. `hooks/useCatalog.tsx:19–24` and `useELearning.ts` listen to same-window custom events, not ordinary cross-tab changes; `useBrowserCourses` does listen to storage events. The import Web Lock (`guestImport.ts:97–103`) does not serialize ordinary editors.
- **Impact:** A stale tab can overwrite another tab's successful task/favorite additions. Concurrent envelope writes can lose different logical-key updates as well.
- **Solution:** One revisioned local repository/serialization policy for all writers, using transactional IndexedDB or Web Lock plus revision checks/retry. Add owner-filtered storage/BroadcastChannel reactivity. Notifications alone do not solve write races.
- **Estimate:** 8–12 h. **Dependencies/risks:** All metadata writers and Guest publication compatibility. Test two-tab edits/deletes, different-key writes and imports alongside edits.

### AH-003 — Metadata capability consumed before durable save

- **MEDIUM — confirmed recovery defect by code trace.**
- **Evidence/location:** `extension/background.js:158–165` removes the transfer on confirm; afterward `pages/ExtensionImport.tsx:32–40` persists locally. Storage/quota failure cannot retry the same reviewed capability.
- **Impact:** Freeing storage is insufficient for that confirmation-page retry; a new extension handoff is needed. Existing data is preserved.
- **Solution:** Immutable reviewed payload retained until durable acknowledgement/expiry; idempotent delivery with transfer ID/digest, preserving exact origin/tab/owner checks.
- **Estimate:** 4–6 h. **Dependencies/risks:** Receipt states and replay protections. Test persistence failure then retry, lost acknowledgement and duplicate confirmation.

### AH-004 — Interrupted chunk transfer is not retry-safe

- **MEDIUM — confirmed protocol defect by code trace.**
- **Evidence/location:** `extension/document-jobs.js:125–132` advances offset before receiver acknowledgement. `documents/extensionDocumentTransfer.ts` begins at zero on each run; `documentAuthorize` does not reset offset (`document-jobs.js:120`).
- **Impact:** Lost chunk response, reload or failed IndexedDB save after receipt leaves a ready job rejecting a new offset-zero attempt. Retained bytes alone do not make retry work.
- **Solution:** Immutable offset-addressable reads with explicit acknowledgement, or a safe reset/new capability bound to the same manifest/owner. Validate resumed ranges/digest; preserve successful commit despite acknowledgement loss.
- **Estimate:** 6–10 h. **Dependencies/risks:** Both receivers, replay/expiry/cancel. Test lost replies, quota after receipt, refresh, duplicate chunks and final acknowledgement loss.

### AH-005 — Unlinked import option copies linked entries outside selection

- **MEDIUM — confirmed defect**, reproduced with synthetic data.
- **Evidence/location:** `data/guestImport.ts:79`: `linkedSelected || personal && eligibleSource` does not require missing courseKey in its second branch. Both `workspace.personalChoice` translations promise unlinked entries.
- **Impact:** No selected courses plus the unlinked option still copies an entry linked to an unselected course, retaining a dangling association and exceeding preview scope.
- **Solution:** Explicit linked-selected OR unlinked-and-eligible predicates; preview exact planner items/counts. Do not guess or silently clear uncertain legacy associations.
- **Estimate:** 2–3 h. **Dependencies/risks:** Task selection; test selected/unselected/unlinked personal, unknown and Demo cases in RO/EN.

### AH-006 — Draft copy checks digest shape, not byte agreement

- **MEDIUM — confirmed integrity defect**, reproduced with synthetic data.
- **Evidence/location:** `data/assignmentDraftStorage.ts:25–43` checks size/digest syntax/ID. Normal save hashes bytes (`:61`); `copyDraftIfAbsent(:89–98)` stores structurally valid input without recalculating its digest.
- **Impact:** Changed same-size bytes with an unchanged ID/hash are accepted into an account and accepted on load. Guest originals are not modified, but copy integrity is falsely trusted.
- **Solution:** Hash incoming draft bytes before copying; verify/reuse existing account records consistently without overwriting them. Keep async hashing outside active transactions, then check identity/revision at commit.
- **Estimate:** 3–5 h. **Dependencies/risks:** Draft copy/reuse, quota and revisions. Test equal-sized corruption, intact repeats, cancellation and existing drafts.

### AH-007 — Invalid saved planner dates can break rendering

- **MEDIUM — confirmed defect**, acceptance and formatter failure reproduced in memory.
- **Evidence/location:** `data/plannerStorage.ts:14–16` checks date/time are strings, not valid dates/HH:mm. `i18n/useLocale.ts:8–9` passes them to Intl without a validity guard. `main.tsx:8–10`/`App.tsx` lack a root/route error boundary; the PDF boundary is local.
- **Impact:** Invalid restored dates can throw RangeError rather than display a recoverable record error. Invalid times can reach the picker.
- **Solution:** Real calendar/HH:mm validation at repository boundary; per-record quarantine with originals retained; non-destructive render/recovery boundary. Never invent a corrected date.
- **Estimate:** 5–8 h. **Dependencies/risks:** Legacy/import validation and formatting. Test leap days, malformed values, midnight, DST and original preservation.

### AH-008 — Upcoming means unfinished, regardless of date

- **MEDIUM — confirmed semantics defect.**
- **Evidence/location:** `pages/StudyPlanner.tsx:13` implements Upcoming using `!t.done`, without comparing date/time to now.
- **Impact:** Old incomplete events appear upcoming. Completed filtering and string sorting are separately functional for valid ISO dates/HH:mm.
- **Solution:** Define a documented local/Bucharest comparison; expose overdue unfinished work separately or in All. Personal completion must remain separate from university submission status.
- **Estimate:** 2–3 h. **Dependencies/risks:** AH-007 validation, timezone policy, translated labels. Fixed-clock past/today/future and DST tests.

### AH-009 — Cached-byte integrity differs by entry point

- **MEDIUM — potential integrity risk**, confirmed inconsistency, not evidence of damaged real files.
- **Evidence/location:** `hooks/useDocuments.tsx:17–24` checks size for availability; `documents/providerResources.ts:18` returns non-provider blobs directly; `createZip.ts:25–30` checks size. Viewer signature checks are not stored-digest verification. In contrast, `unitbvDocuments.ts:25–35` and course batch reuse verify hashes.
- **Impact:** Same-size changed bytes may be marked downloaded/exported through local/selection ZIP or individual download although a course batch would reject/re-download them.
- **Solution:** Shared verified-cache resolver, optional stored digest checking before export/reuse and distinct missing/corrupt/unknown-version states. Memoize only against immutable content/version identity. Never silently re-download for preview.
- **Estimate:** 4–6 h. **Dependencies/risks:** Viewer/export latency and provider semantics. Test same-sized corruption across all paths. A hash is integrity evidence, not encryption or current server-version proof.

### AH-010 — Document metadata lacks runtime record validation

- **MEDIUM — potential corruption/recovery risk.**
- **Evidence/location:** `data/documentStorage.ts:40–46` casts getAll results to CourseDocument[]. Consumers read origin/name/size/courseKey immediately. Draft reads have runtime validation; document reads do not. The courseKey index exists but listing reads all records.
- **Impact:** A malformed legacy record can fail a whole inventory/render rather than isolate one bad entry. Catches preserve bytes but do not provide per-record recovery.
- **Solution:** Versioned runtime schema, validation/quarantine and bounded owner/course queries. Preserve unknown records/raw bytes. Plan upgrades and blocked/versionchange recovery; do not reset databases.
- **Estimate:** 6–10 h. **Dependencies/risks:** All stored origins and older formats. Test valid legacy, malformed metadata, missing blobs, quota and blocked upgrades.

### AH-011 — Large export/transfer memory and cancellation limits

- **MEDIUM — potential performance/availability risk**, no device memory profiling performed.
- **Evidence/location:** `documents/files.ts:1–2` allows 50 MiB uploads and 250 MiB aggregate ZIP input. `createZip.ts` holds full buffers and in-memory JSZip output. `extension/download-in-page.js:39–53,131–133` holds chunks/combined bytes and full base64 for a 20 MiB file. Download object URLs live 60 seconds. Inventory starts one Blob transaction per record; general local ZIP has no abort parameter.
- **Impact:** Buffer duplication/compression/object-URL lifetimes can pressure low-memory devices. Batch cancellation stops requests, not an already-running general ZIP compression. Inventory work grows with the full workspace.
- **Solution:** Measured budgets, metadata-total/storage-estimate preflight, bounded indexed queries, cancellable worker/streaming compression where feasible and lower-memory transport if needed. Preserve explicit 20 MiB refusals; estimates do not guarantee quota.
- **Estimate:** 8–12 h. **Dependencies/risks:** ZIP compatibility/progress/partial outputs. Test large inventories and low-memory devices before raising limits.

### AH-012 — Identity/coverage cannot establish authoritative deletion or versioning

- **MEDIUM — Smart Sync architectural improvement**, not a claim current manual additive sync is broken.
- **Evidence/location:** `extension/course-page.js:59–62` can fall back to `name:<title>`. `data/browserSections.ts:5–20` retains absent entities and only reconciles a specific historical control-label suffix. Browser captures lack authoritative file updatedAt/version and capture coverage. Pluginfile paths may contain revisions; stored file ID hashes the URL (`unitbvDocuments.ts:27–28`).
- **Impact:** Renamed title-based sections can leave historical empty sections; new file paths can look like new resources. Absence may mean filtering, collapse, paging, unsupported layout or restricted access. Capture time is not file freshness.
- **Solution:** Observation/coverage metadata and identity confidence; genuine IDs when available, cautious aliases/review for fallback identities. Separate observedAt, actual server revision if exposed, downloadedAt and content hash. Never delete private data based on partial DOM absence.
- **Estimate:** 6–10 h. **Dependencies/risks:** Parser/merge/cache associations and compatibility. Test renamed sections, moved activities, path revisions and incomplete captures.

### AH-013 — No protocol/capability negotiation

- **MEDIUM — interoperability risk/improvement.**
- **Evidence/location:** `providers/extensionBridge.ts:70–79` stores only a validated extension ID after confirmed import. No protocol/capability handshake distinguishes metadata/folders/batches/future sync. `types/index.ts` ELearningProvider requires resource size/updatedAt, while browser observations cannot reliably supply them.
- **Impact:** Older/incompatible paired extensions fail operations generically. Future integration may invent missing timestamps/sizes to satisfy mock DTOs or create another incompatible importer.
- **Solution:** Versioned capability/error envelopes and compatibility checks. A browser-observation adapter must reuse validators/domain repositories with optional unknown fields. Future official providers use the same domain layer with approved authentication separately.
- **Estimate:** 4–8 h. **Dependencies/risks:** Website/extension version compatibility; test old capability sets and reload/update races. Handshake alone needs no broader host permission.

### AH-014 — Session guidance accompanies unrelated failures

- **LOW — confirmed error-message defect.**
- **Evidence/location:** `components/documents/CourseBatchDownload.tsx:106` shows session-required guidance for any failure, including storage/quota/content errors. `extensionBridge.ts:35–40` collapses some underlying errors into generic transfer failures.
- **Impact:** Students may retry Moodle login for a local storage problem; detailed errors and extra guidance can contradict one another.
- **Solution:** Allowlisted typed categories: session/access, network/backoff, pairing/version, content/size, storage, cancellation and unknown transfer. Keep unsupported preview separate from unsupported download.
- **Estimate:** 2–3 h. **Dependencies/risks:** RO/EN and protocol compatibility; assert quota errors do not recommend a session reset.

### AH-015 — Technical strings escape localization

- **LOW — confirmed narrow localization gap.**
- **Evidence/location:** `components/auth/GuestImport.tsx:28` displays raw section enums beside filenames; failure display can show `assignment:<id>` verbatim. Catalog key parity does not translate these dynamic strings.
- **Impact:** Mixed-language/technical import preview and recovery messages, particularly in Romanian.
- **Solution:** Localize known app enums/structured errors; separate safe diagnostics. Preserve original university course/professor/document titles unchanged.
- **Estimate:** 2–3 h. **Dependencies/risks:** Translation parity and label tests; no persisted-data rewrite.

### AH-016 — Theme readiness is partial

- **LOW — improvement**, no real contrast failure was measured.
- **Evidence/location:** Select/TimePicker/viewer/assignment CSS uses `--ah-*` fallbacks; `src/index.css` and much of `BrowserSectionsView.css` hardcode colors. No complete four-theme switching implementation was found.
- **Impact:** Future Light/Neon/Pastel tokens alone cannot theme all surfaces consistently. jsdom does not establish popup positioning or contrast.
- **Solution:** Semantic token inventory and separately approved migration of remaining palette values; contrast/forced-colors/responsive browser tests. Keep Cyber-Teal fallback unchanged until reviewed.
- **Estimate:** 6–10 h. **Dependencies/risks:** CSS cascade, dialog sizing and portal inheritance; visual review required.

### AH-017 — Dependency update/security policy needs definition

- **LOW — supply-chain maintenance risk**, no confirmed vulnerable package identified.
- **Evidence/location:** `package.json` uses `latest` for core/tooling packages and declares no engine policy. The lockfile fixes inspected versions. No advisory/CI update workflow was found in inspected project files.
- **Impact:** Unlocked re-resolution/upgrades can introduce unreviewed major changes. Lockfile-based npm ci helps, but is not advisory review.
- **Solution:** Supported ranges/Node policy, locked CI installs and reviewed advisory/update checks. No upgrade during this audit. No live npm audit submission was made; current advisory status remains unverified.
- **Estimate:** 2–4 h. **Dependencies/risks:** Toolchain compatibility; upgrades need separate review/approval.

### AH-018 — Large eager application bundle

- **LOW — confirmed size observation**, runtime impact not profiled.
- **Evidence/location:** Existing main dist artifact measured **809,365 bytes**. `App.tsx` eagerly imports application/auth pages and extension import UI; `i18n/index.ts` statically registers both locale files. PDF.js/JSZip are already lazy. A new in-memory build succeeded without replacing disk artifacts.
- **Impact:** Potential slower constrained-device/network first load; no production timing or Lighthouse score is asserted.
- **Solution:** Route splitting and bundle budgets before adding dependencies; preserve restoration/shared stores. Split locales only if it helps without missing-key flashes.
- **Estimate:** 4–8 h. **Dependencies/risks:** Route loading boundaries, callback restoration and i18n initialization.

### AH-019 — Dense components/global ownership coupling hinder review

- **LOW — maintainability improvement.**
- **Evidence/location:** `StudyPlanner.tsx:13`, `CourseDetails.tsx:13` and several layout/settings components mix controllers/views in very long lines. AppContent sets module-global workspace during render; most async paths mitigate this through captured owners. `auth/AccountWorkspace.tsx` still exports unused AccountEmpty.
- **Impact:** Harder lifecycle/security review and future adapter integration; no concurrent-render account exploit is claimed.
- **Solution:** Incremental repository/context ownership APIs and smaller named controllers/views; remove dead exports only after usage tests. Preserve explicit owner capture and IDs; avoid a rewrite.
- **Estimate:** 4–8 h. **Dependencies/risks:** Auth/context lifecycle; targeted refactoring under existing tests.

### AH-020 — Browser-only behavior lacks repeatable end-to-end evidence

- **LOW — test-coverage improvement.**
- **Evidence/location:** Tests use jsdom/fake-indexeddb, mock Chrome/auth and synthetic Moodle HTML. `tests/documentSetup.ts` substitutes showModal/close and IndexedDB. It cannot establish native top-layer focus, real worker termination, browser save or email/Moodle redirect behavior.
- **Impact:** Unit tests can pass while platform behavior fails. Responsive styles and touch targets exist but are not browser-verified here.
- **Solution:** Synthetic browser fixtures for account switching/dialogs/ZIP/viewer/unpacked extension. Keep authenticated institutional tests opt-in; do not commit private HTML or credentials. Test supported Chrome versions explicitly.
- **Estimate:** 8–12 h. **Dependencies/risks:** Browser harness/CI approval and authorized live testing. Never auto-submit assignments or mutate actual student data as a test.

### AH-021 — Expired staging bytes are not immediately purged

- **LOW — privacy/retention risk**, logical expiry is enforced correctly.
- **Evidence/location:** `extension/document-store.js:21–28` clears expired blobs only when called. `document-jobs.js` calls it on future starts, deletes on completion/cancel and can remove expired ready files during status checks. Abandoned staging may remain on disk with no later extension activity.
- **Impact:** Ten-minute capability expiry must not be described as physical erasure guaranteed at ten minutes. This is local staging, not remote publication/auth bypass.
- **Solution:** Document logical expiry versus deletion; bounded lifecycle/user-triggered staging cleanup and explicit retention policy. Any timed-cleanup permission must be requested visibly later. Do not purge app documents/drafts as staging cleanup.
- **Estimate:** 3–5 h. **Dependencies/risks:** Active transfers, worker restarts and staging-only cleanup.

## D. Security and privacy risks

### Controls observed

- University host permission is only `https://elearning.unitbv.ro/*`; permissions are scripting/storage. No cookies, webRequest, all_urls, downloads or alarms permission.
- Manifest external connection patterns are restricted to local import paths; runtime checks additionally enforce exact localhost/127.0.0.1 port 5173 origins. Manifest patterns alone are not the whole authorization boundary.
- Internal sender identity/popup/controller checks, exact origin/path/tab/frame capability binding, random capabilities and TTL are present. Shared schemas validate IDs/types/counts and strip unrelated fields.
- Isolated university-page requests use same-origin credentials/mode and refuse redirects. No code reads/forwards cookies, university passwords or hidden tokens. Resource forceview handling is not submission automation.
- Intake rejects login/HTML/error responses, invalid resource relationships, MIME/signature problems, size-limit violations and digest mismatch. This is not malware scanning for arbitrary files.
- React text is escaped and extension UI uses textContent/DOM construction. No production imported-content dangerouslySetInnerHTML/eval pipeline was found. HTML/SVG/Office are excluded from safe preview. i18next escapeValue false relies on React text escaping and is not itself proof of XSS.
- Filename sanitization handles traversal/control/bidi characters and Windows reserved names; archive names are case/normalization-deduplicated. Course-key selection constrains archive membership; drafts are in another database.
- Extension CSP restricts self scripts, forbids object content and extension-origin network connections. Authorized requests execute in the university tab, not a remote upload service.

### Secrets and unverified server controls

Environment values were never printed/copied. Redacted checks found the expected URL/public-key fields, no additional VITE fields and no detected privileged-key prefix/service-role signature. Static privileged-secret patterns across application/extension/public text found zero matches. These bounded checks do not detect every conceivable encoded secret.

`auth/config.ts` accepts public publishable/legacy anon keys and rejects recognized privileged fields before bundling. Real env files are ignored; `.env.example` remains shareable. Public frontend configuration is intentionally public. No service-role key is appropriate.

No Supabase dashboard, RLS policy, deployed headers, redirect allowlist, email sender or university access policy was inspected. The reviewed app has no cloud course/document/draft CRUD to test RLS against. **RLS is unverified**, not proven enabled, disabled or vulnerable. TLS/deployed CSP and current dependency advisories are also unverified.

Namespaces provide app-level separation, not encryption against OS/browser-profile access or same-origin script compromise. Persistent SDK sessions and browser-local drafts require shared-device disclosure; current banners materially explain local-only storage. AH-001 is a distinct late-output gap. No cloud migration/data uploader was found.

## E. Authentication and account isolation

The SDK uses PKCE, persistent sessions, automatic refresh and URL handling with bounded fetch timeout. Test mode disables the real client. Login/register await actual SDK results; registration without a session shows verification instructions. Passwords remain form state, not localStorage/IndexedDB.

AuthContext gates initial restoration, avoids awaited auth API calls inside the SDK's lock-sensitive event callback and version-checks the initial result against newer events. Confirmation captures safe intent, waits for restoration and verifies the matching confirmed server user via getUser. Recovery is separate. Local-scope logout does not claim revocation across devices. Remember Me remains removed with persistence disclosed.

The keyed workspace remount and captured owners correctly protect destination storage on account change. Existing tests and the additional probe confirm old bytes are not written into B. The outstanding issue is side-effect lifetime (AH-001), plus multi-tab revisions (AH-002).

Guest access is deliberate; client session-derived local UI selection is not server authorization. A future backend must authorize independently. Supabase documents that getSession reads stored state and cannot replace trusted server-side authorization. [Supabase getSession](https://supabase.com/docs/reference/javascript/auth-getsession).

Real email/login/logout/recovery browser flows and dashboard settings remain unverified. Localhost confirmation links are machine-local; iPhone testing requires an explicitly approved reachable HTTPS deployment/allowlist, not an invented bridge to desktop localhost.

## F. IndexedDB, imports and data integrity

Preview/selection/confirmation is explicit. Real provenance is selected by default, Demo/Unknown opt-in, Guest originals retained. Document bytes/metadata commit together; normal draft saves verify hashes/revisions, and existing account drafts are preserved. Assets commit before one envelope publishes copied metadata. This is **not** one transaction across localStorage and two IndexedDB databases; retained partial assets/journals are correctly documented.

Quota failures do not publish fake metadata success. Repeated copies use stable IDs, merge selected favorites, retain account preferences and preserve raw deadlines. Tests cover cancellation, conflicts, partial recovery, concurrent imports and several corrupt records. AH-005/006 expose additional missing cases.

UNITBV classification requires validated origin/path/numeric ID, expected provider/mode and matching identities, never a matching name. Explicit fixtures are Demo; uncertain records Unknown. This means observed/imported metadata, not cryptographic proof of current enrollment. Four source counts use canonical categories; old provider URLs map to categories. All remains explicit when editing queries. Default is UNITBV if any exist, otherwise Unknown; a Demo-only workspace can therefore look empty until Demo/All is chosen. That is intentional, not deletion.

Recovery consolidates normalized real URLs and unions partial sections/activities with professor/capture metadata retained. Real and Demo names never cause merging. Absent content remains preserved because visible capture is partial. Do not add destructive absence-based cleanup under deduplication.

Future migrations need runtime schema/version validation, backups, blocked/versionchange handling, revisions and per-record recovery without clearing databases or changing stable keys. AH-002/006/007/009/010 are the main integrity gates.

## G. Chrome extension, Moodle extraction and downloads

### Existing capabilities established from code/tests

- Visible overview discovery supports multiple card layouts, bounded retry and `/my/` plus recommended `/my/courses.php`. Bulk discovery intersects parsed cards with displayed overview links, not arbitrary site links.
- Course extraction validates current identity, visible heading, section/activity links and allowed type/module pairs. Files, folders, announcements/forums, assignments, links, quizzes and Pages are supported. Page project tables are not personal assignment deadlines.
- Bounded scans support dynamic DOM loading. Hidden/collapsed content may be absent; section controls are excluded from names. Missing heading/ID/schema/layout conditions have safe diagnostics.
- Bulk synchronization actually traverses discovered course pages sequentially under explicit user action; it does not equate importing the overview with refreshing all activities. It tracks failures/skips/partial results and cleans owned tabs/controllers on supported cancellation paths.
- Unified/manual folder inspection reads observed visible tree links. Collapsed nested trees may require manual expansion/reinspection. A folder activity is not file bytes. Official external navigation remains a fallback, not a silent POST to an undocumented endpoint.
- Downloads support verified pluginfile links and authorized resource landing pages. Response validation rejects login/error HTML, unexpected redirects, invalid relationships/content and oversized files. Actual responses determine filename/MIME/size. Limits remain 20 MiB/file and 100 files/batch.
- Sequential batches have conservative delay and one eligible temporary-error retry with Retry-After handling. Access restrictions are not aggressively retried. University partial ZIP requires a new explicit choice. Individual actions, local uploads and existing ZIP paths are preserved.

### Limits important to Smart Sync

DOM capture cannot certify complete enrollment, hidden/group-specific content, remote deletion, server modification times or submission status. Filters, pagination, collapse, permissions, layout and loading affect observations. The current additive partial-merge policy is prudent and must remain safe.

Temporary jobs use storage.session plus staging IndexedDB. Existing bulk status can mark interrupted steps and expose partial results; it does not promise durable automatic resume. Worker globals and pending functions cannot be assumed immortal. Smart Sync needs persisted checkpoints and safe new approval/retry, not merely a timer around the loop.

Chrome documents short-lived extension workers and loss of global state. Timing can be delayed; always-on/instant access is not a valid promise. [Worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle), [migration guidance](https://developer.chrome.com/docs/extensions/develop/migrate/to-service-workers).

The current bridge intentionally accepts only local port 5173 origins. A deployed HTTPS site requires explicit manifest/runtime allowlist changes and testing in a later approved change. Do not introduce wildcard origins or weaken trust checks to enable deployment.

## H. UI, accessibility, themes and RO/EN

Website dropdowns share Radix Select for language, catalog, faculty, upload section, planner course and hours/minutes. Radix manages keyboard/typeahead/focus. Portals go outside clipping cards and stay within the native dialog top layer when appropriate. Existing tests assert keyboard selection, Escape/focus and portal ancestry. [Radix Select reference](https://www.radix-ui.com/primitives/docs/components/select).

Real top-layer geometry, collision handling, screen reader announcements, touch and forced colors remain browser tests. `dialog:has(.ah-select-popup) { overflow:visible; }` is a stacking workaround, not proof of correct tall-dialog/mobile layout. No such real-browser failure was observed by this audit.

RO/EN catalogs have key/interpolation parity tests. Header/settings language controls share i18next and a device preference; unsupported browser languages fall back to Romanian. HH:mm is explicitly 24-hour in both locales and remains a plain saved string. Imported titles/names remain unchanged. AH-015 is narrow technical-string leakage, not a wholesale translation failure. Apparent PowerShell console mojibake was checked against UTF-8 source and was not treated as a product defect.

Current dashboard totals use confirmed UNITBV imports/observed assignment deadlines. Fictional hours/streak/progress fixtures are not rendered as official metrics. Demo planner entries are labelled/hidden by default. Guest notifications are explicitly Demo, not a claimed real push backend.

Personal completion is not university submission/grade status. Dashboard deadlines derive from observed course assignments; planner's separate preserved deadlines are a Phase 11 foundation, not a completed synchronized calendar. Unparseable deadline text is retained; supported explicit dates/offsets use locale formatting. Page milestone tables are not turned into personal deadlines.

The schedule has readable date/time blocks, semantic datetime, long-title wrapping, separate deletion and responsive CSS. AH-007/008 cover invalid values/Upcoming semantics. Theme tokens exist but four complete themes do not (AH-016). No measured WCAG conformance, contrast or mobile visual verification is claimed.

## I. Performance and maintainability

Positive controls include lazy PDF.js/worker/JSZip imports; binary-search PDF page visibility; neighboring canvas virtualization; a rendering pixel cap; cancellation/cleanup; object URL revocation; finite DOM/transfer bounds; and conservative sequential university requests.

Pressure points are eager routes/auth/locales, the large existing main asset, whole-workspace getAll/per-record Blob reads, full-buffer ZIP/base64 transport, general ZIP cancellation gaps, repeated whole-envelope parsing/writes and dense mixed controllers/views. AH-011/018/019 recommend bounded improvements. No runtime production timing or memory benchmark was performed.

PDF display uses local canvases, not a PDF script/form/HTML presentation layer. Text is escaped, raster signatures checked, Office preview accurately unsupported. Authorized intake does not make arbitrary documents safe to execute in external applications.

## J. Existing test coverage and missing tests

The 27 suites cover auth/forms/callbacks/navigation; Guest/account isolation/import recovery; catalog/search/favorites/source filters; mock synchronization; extension detection/messaging/workers; Moodle section/folder fixtures; download validation; batch ZIP/progress/backoff/cancellation; transfer/storage; PDF zoom/virtualization/cleanup; assignment staging/submission restrictions; and RO/EN. The four Node tests cover mock import/structure/idempotency/storage recovery using Maps.

Tests replace IndexedDB with fake-indexeddb and use jsdom/mock Chrome/mock auth. They do not clear the student's actual browser databases. Their success does not establish live email, Moodle or native-dialog behavior.

Missing assertions highlighted by this audit:

1. **AH-001:** Deferred file/ZIP/receiver finishes after logout/unmount; assert no browser output/history effect. Existing async tests assert destination isolation but miss this side effect. The ephemeral audit test demonstrated it.
2. **AH-002:** Real two-context interleavings for task/catalog writes, different envelope keys and imports alongside editors.
3. **AH-003/004:** Quota after handoff/chunk receipt, lost replies, repeated receipt, refresh/resume, final acknowledgement loss and owner binding on retry.
4. **AH-005:** Unlinked option plus linked entry on an unselected course, including no selected courses. Reproduced.
5. **AH-006:** Same-size altered draft bytes with original ID/digest, and valid existing-account reuse. Reproduced.
6. **AH-007/008:** Persisted invalid calendar/HH:mm values, fixed-clock Upcoming/overdue and Bucharest DST; non-destructive rendering recovery.
7. **AH-009/010:** Same-size corruption across all local export paths, malformed individual metadata, legacy schemas and blocked upgrades.
8. **AH-011–013:** Large inventory/memory budgets, compression cancellation, partial capture coverage, identity aliases, capabilities and worker restart checkpoints.
9. **AH-014–021:** Category-specific guidance, dynamic translations, real themes/dialogs/mobile/assistive tech and staging expiry versus physical cleanup.

No permanent test files were added. The synthetic probes should become reviewed regression tests in Phase 8.4.

## K. Smart Sync readiness assessment and proposed architecture

| Capability without official API | Feasibility | Conditions/limits |
|---|---|---|
| Discover displayed overview courses | Feasible now | Explicit action, normal login, visible filters/pagination/DOM coverage |
| Refresh known sections/activities sequentially | Feasible now | Discovered authorized URLs only, bounds/cancellation/partial results |
| Inspect folder children | Feasible for supported visible trees | May need manual expansion; report partial/unsupported |
| Detect observed metadata changes | Feasible incrementally | Stable identities and normalized metadata digests |
| Detect file content change without bytes | Not reliably available | Only actual exposed revision/validator evidence helps; capture time does not |
| Verify cached bytes | Feasible | SHA-256 verifies local content, not latest server version |
| Authoritative removal detection | Not reliable from partial DOM | Mark not observed; retain/review; no automatic deletion |
| Download selected authorized files | Feasible now | Existing explicit approval, narrow permissions, 20 MiB limit |
| Instant/unrestricted background updates | Not a supported promise | Worker/browser/session constraints; no current alarms permission |
| Cross-device account documents | Not implemented | Separate approved cloud/security design needed |
| Submit/verify university assignments | Not implemented/authorized | Official external hand-in remains supported path |

Proposed, **not implemented**, flow:

`User action → version/capabilities → captured workspace binding → observation adapter → shared validators → staged repository → incremental diff → review/commit → existing domain projections`.

Keep file acquisition as a separate explicitly approved command. Reuse existing catalog/section merges, byte receiver/cache/ZIP and separate draft boundaries, not a duplicate course dataset.

Proposed observation fields: schema/parser version; opaque job ID; target workspace generation; provider/origin; genuine course ID; stable activity URL/numeric ID if observed; section identity evidence/confidence; observedAt; normalized metadata digest; observed fields; coverage flags; safe errors. **Server updatedAt, revision, size and MIME are optional evidence**, never invented to fit mock DTOs. A cached content hash is not a remote metadata version.

Conflict/deletion policy:

- Real/Demo/Unknown never merge by title.
- Student uploads, assignment drafts, personal notes/planner completion/favorites have separate ownership from observed remote metadata.
- Renamed/moved activities retain genuine external identity; section aliases preserve cache associations. Ambiguity requires review.
- Absence is not deletion. Track last observation and capture coverage; use a reviewable stale/archive state. Never purge files/drafts because a visible capture omits them.
- Use repository revisions/locks and field ownership, not arbitrary last-writer wins.
- Valid local hashes do not prove remote freshness. Fetch bytes only through explicit approved download.

Official Moodle Web Services require institution-enabled services/functions/capabilities and approved authentication. The mobile app's existence is not third-party authorization. Public documentation does not reveal the live site's configuration. [External services](https://docs.moodle.org/dev/Web_services), [service/capability configuration](https://moodledev.io/docs/5.2/apis/subsystems/external/advanced/custom-services).

## L. Prioritized implementation plan for Phase 8.4

**Proposal only; no implementation approval is inferred.** Preserve originals, backups, namespaces, schema compatibility and stable IDs throughout.

| Priority | Work | Acceptance gate | Estimate |
|---|---|---|---|
| P0 | AH-001 lifetime fences | No private browser/history output after teardown; committed old-owner assets stay isolated | 6–10 h |
| P0 | AH-002 revisions/serialization | Two-tab writes/imports cannot silently erase successful edits | 8–12 h |
| P0 | AH-003/004 idempotent handoffs | Storage/network interruption retries without weakening consent/owner binding | 10–16 h |
| P0 | AH-005/006 exact copy/digests | Preview scope matches copied entries; damaged drafts rejected; originals retained | 5–8 h |
| P0 | AH-007 validation/recovery | Invalid saved records remain recoverable and cannot blank a route | 5–8 h |
| P1 | AH-008–013 semantics/cache/schema/budgets/identity/compatibility | Targeted tests and bounded observation foundation | 30–49 h |
| P2 | AH-014–021 UX/i18n/tokens/dependencies/splitting/cleanup/browser harness/retention | Reviewed compatibility, privacy and UI baseline | 31–53 h |

**Total: 95–156 engineering hours** including focused tests, approximately 12–20 eight-hour days before contingency. Allow about 20% for integration/browser uncertainty: **114–187 hours**, roughly 14–24 days. Do not double-count finding estimates and this table. Institutional approvals, deployment/email configuration and future API access are excluded.

Top five repairs:

1. AH-001 — late private output after account teardown.
2. AH-002 — lost edits across tabs/writers.
3. AH-004 — interrupted byte-transfer retry semantics.
4. AH-005 — Guest planner copy exceeds selected/unlinked scope.
5. AH-006 — copied draft bytes not checked against stored hashes.

AH-003 and AH-007 also belong in the initial repair tranche despite the requested top-five list being limited to five.

## M. Detailed implementation plan for Phase 8.5

No Smart Sync source, permissions, migrations or jobs were implemented.

### 1. Contracts and consent — 8–12 h

Versioned metadata-only requests and capability negotiation, opaque workspace generation, exact origin/tab capability binding. Never forward Supabase tokens, email, Moodle passwords or cookies to the extension. User click remains the primary/default trigger; startup/refresh must not silently traverse pages. Define discovered/processed/successful/failed/skipped/partial/cancelled/interrupted distinctly.

### 2. Observation repository — 12–20 h

Reviewed non-destructive schema evolution for observations/checkpoints, stable keys, field ownership, identity confidence and coverage. Preserve current catalog/cache/drafts. Browser adapter and future approved API adapter remain separate acquisition mechanisms sharing validators/domain projections. Unknown size/version fields remain unknown.

### 3. Incremental diff — 12–20 h

Normalize observed fields deterministically; compare metadata digests to the previous baseline. Stage new/changed/moved/unchanged/not-observed/unsupported outcomes. Commit under revisions/locks. No absence-based deletion or capture-time-as-file-version. Review uncertain aliases. Keep Demo fixtures on their separate path.

### 4. Durable sequential coordinator — 12–20 h

Checkpoint before/after each course/folder. On restart mark interrupted, revalidate context and require appropriate explicit restart/approval rather than falsely completed or silent resume. Conservative sequential navigation of discovered courses only. No hidden credentials, undocumented APIs or automatic login. Capped temporary-error retry with Retry-After; restricted/session failures pause for normal user login. Clean only owned tabs/tasks/listeners.

### 5. Review/log/commit — 8–12 h

Show target local workspace, source/coverage, proposed changes, progress and honest partial failures. Bounded scoped logs with safe codes/counts/opaque IDs; no private contents/tokens/raw callback URLs. Explicit review before diagnostic export. Idempotent durable acknowledgements and retained recoverable results after quota/network failure.

### 6. Optional downloads/offline behavior — 6–10 h

Metadata sync does not acquire bytes. Reuse repaired existing file/ZIP approval path as a separate action. Hash-verified cache has honest unknown-remote-version status. Offline cached files may be usable once the app is loaded; an offline app shell is separate work (no registered offline service worker was found). No remote document upload or assignment submission.

### 7. Validation/release — 16–24 h

Fixtures for layouts/coverage, renames/moves, sources, dedup, two-account/two-tab races, hash corruption, quota, lost replies, worker termination, session expiry and every cancellation stage. Preserve downloads/viewer/ZIP/uploads/drafts/favorites/planner. Use authorized opt-in live checks; never submit a real assignment to test the integration.

**Phase 8.5 estimate after 8.4 gates: 74–118 h.** This excludes official API approval, deployment and optional scheduling permissions and does not guarantee institutional compatibility.

### Scheduling rule

No current alarms permission or always-on worker exists. Do not add silent app timers. If scheduling is separately approved, specify interval, visible opt-in, scope, cancellation, notification/permission implications, offline/expiry states and delayed execution. Request any new permission through Chrome's supported mechanism. Manual remains default; metadata scheduling must never silently download files or promise instant updates.

## N. Manual browser checklist

Use synthetic data/separate test profile where feasible. Do not reset real stores. Authenticated Moodle items below require future explicit authorization and were **not performed** here.

- **Auth:** Desktop localhost login/register; confirmation-required/session cases; valid/expired callback; recovery separation/refresh; logout/reload; network failure; RO/EN/fallback. iPhone links need approved reachable HTTPS/redirect configuration. No password/settings changes without approval.
- **Owner lifetime:** Delayed file/ZIP/receiver; logout/switch/unmount before completion. No old output/history effect, original assets retained, new account untouched.
- **Guest copy:** Exact selected versus unlinked scope, real/Demo names, draft digests, repeat copy, quota/interruption, journals/retained partial assets and retry without changing Guest.
- **Two tabs:** Concurrent tasks/favorites/sort, deletion/completion, metadata sync and Guest copy. Verify no lost writes and convergent UI.
- **Moodle metadata:** Overview filters/paging, empty course, ASD Page, missing heading/layout, renamed sections, hidden/collapsed/group content, login/restriction redirects, one failed bulk course, cancellation/worker restart and reviewed partial import.
- **Folders/files:** Expanded/collapsed trees, Finance child, direct versus landing resource, wrong types, expired session, 20 MiB refusal, lost chunk, damaged cache, quota after receipt, retry/cancel. No metadata-triggered downloads or false saved state.
- **ZIP/viewer/drafts:** Individual/course/folder/all/selected ZIP, safe duplicates/section paths, no empty ZIP and explicit partial choice; PDF/image/TXT/CSV/local fallback, unsupported Office, URL cleanup and uploads preserved. Drafts never enter ZIP; hand-in stays external/unverified.
- **Planner:** Observed deadline/course/activity associations, unparseable text, past/today/future, midnight/Bucharest DST, Demo exclusion, completion/delete, long titles and no shifts after refresh/language change.
- **Accessibility/mobile:** Tab/typeahead/arrows/Enter/Space/Escape and focus restoration; 320/375px and touch; zoom/forced colors/screen readers; native dialog/portal clipping; PDF continuous reading/fit/zoom; future palettes only when implemented.
- **Privacy/retention:** Expired capabilities refuse reads; eventual staging cleanup never touches document/draft stores. No private content in diagnostics, third-party viewers or uploads.

## O. Commands, exact results and unverified areas

### Read-only execution policy

No install, upgrade, reset, migration, cleanup, auto-fix or formatter was run. No temporary log/probe/configuration file was saved. Source/test files on disk remained unchanged. Browser/authenticated Moodle actions were not performed.

For Vitest/build, a process-local write guard replaced write/append/mkdir/remove/rename/copy/truncate/write-stream functions in node:fs and fs.promises with a throwing function before importing the runner, followed by syncBuiltinESMExports. This guard is an audit harness, not application code and not a universal OS sandbox. Test source was also inspected for filesystem/network mutations; tests used their known synthetic environments. Child worker configuration used memory transforms and disabled caches.

| Command/check | Actual outcome |
|---|---|
| `node node_modules/typescript/bin/tsc --noEmit --incremental false` | Exit 0, rechecked explicitly; no emitted files/tsbuildinfo. |
| `node --test tests/elearning.test.mjs` | Exit 0: 4 tests, 4 pass, 0 fail, 0 skipped. Storage is a Map fixture. |
| `node --check <file>` for each extension JavaScript file | All 22 passed; no execution against Chrome/Moodle. |
| Initial guarded programmatic Vitest, default forks pool, config/cache/fsModuleCache disabled | Exit 1: 27 initialization failures, **0 tests executed**, AUDIT_READ_ONLY_WRITE_BLOCKED. 30 attempted writes denied. Installed forks runner writes temporary transformed-module copies even with persistent caches disabled. This is a read-only harness restriction, not 27 application failures. |
| Guarded Vitest memory threads configuration below | Exit 0: **27 files / 481 tests passed**, 65.53 s. Three best-effort runner filesystem attempts denied; tests still passed. |
| Ephemeral React probe through in-memory transform of workspace test module, testNamePattern audit-only | Exit 0: **1 passed, 19 skipped**, 2.88 s; demonstrated AH-001 late save after teardown while B stayed empty. Three runner writes denied; test file unchanged. |
| Three synthetic data probes using memory TypeScript loader, Map and fake-indexeddb | Exit 0; all three defect predicates true, output below. No real browser database/network. |
| Guarded `vite.build({configLoader:'native',build:{write:false,emptyOutDir:false}})` | Exit 0: **2,158 modules**, **19 in-memory outputs**, build reported **1.48 s**, **0 writes attempted**. Existing dist untouched. |
| SHA-256 inventory excluding this report/node_modules/.npm-cache/.git | 225 original files unchanged after commands; repeated after report creation. No added/missing protected project file. |
| Redacted config/static signature checks | Expected URL/public-key fields present; no additional VITE fields; no detected privileged-key prefix/service-role signature; zero static privileged-secret pattern matches. No actual values recorded. |

The normal npm build was not run: it ordinarily rewrites dist and executes build-mode TypeScript. The memory production build used the existing config/plugins with a native loader, no config-file mutation, write false and emptyOutDir false. It proves compilation, not deployed hosting/runtime behavior.

### Reproducible guarded Vitest command

The successful command was the following JavaScript supplied to `node --input-type=module -` via PowerShell stdin (not a saved file):

```js
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
let blocked = 0;
const deny = () => {
  blocked++;
  throw new Error('AUDIT_READ_ONLY_WRITE_BLOCKED');
};
for (const name of [
  'writeFile', 'writeFileSync', 'appendFile', 'appendFileSync',
  'mkdir', 'mkdirSync', 'rm', 'rmSync', 'rmdir', 'rmdirSync',
  'unlink', 'unlinkSync', 'rename', 'renameSync',
  'copyFile', 'copyFileSync', 'truncate', 'truncateSync', 'createWriteStream'
]) fs[name] = deny;
for (const name of [
  'writeFile', 'appendFile', 'mkdir', 'rm', 'rmdir',
  'unlink', 'rename', 'copyFile', 'truncate'
]) fs.promises[name] = deny;
syncBuiltinESMExports();
const { startVitest } = await import('vitest/node');
let ctx;
try {
  ctx = await startVitest('test', [], {
    run: true, watch: false, api: false, pool: 'threads',
    config: false, cache: false, fsModuleCache: false,
    environment: 'jsdom', maxWorkers: 2,
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    deps: { optimizer: {
      client: { enabled: false }, ssr: { enabled: false }
    } }
  }, {
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    oxc: { jsx: { runtime: 'automatic' } }
  });
} finally {
  await ctx?.close();
  console.log('Audit filesystem write attempts blocked:', blocked);
}
```

This intentionally avoids normal config/temp/cache writes. It does not verify a live configured Supabase client: test mode disables that client and tests inject services. The normal cache-writing Vitest command was not run. The first forks attempt used the same essential cache/config settings without the memory pool; its blocked writes are preserved above rather than silently reported as passing.

For the production build, the same guard preceded import of Vite, followed by:

```js
const { build } = await import('vite');
const result = await build({
  configLoader: 'native',
  build: { write: false, emptyOutDir: false }
});
// Count generated output entries in result; do not write them.
```

Extension syntax used a PowerShell loop over `Get-ChildItem -LiteralPath extension -Filter *.js -Recurse`, invoking `node --check $script.FullName` and checking each exit code. Node tests were reviewed first: they use local Map storage/mock provider data and no filesystem mutation.

### Additional probe evidence

The extra React probe used `startVitest` with the same guard/options, one thread, only `tests/workspace.test.tsx` and testNamePattern `audit-only`. A process-local Vite transform appended a synthetic test in memory. No test/source file was changed. Core assertions were:

```text
start deferred provider download in synthetic workspace A
wait until provider request exists
unmount provider and activate synthetic workspace B
resolve four-byte synthetic Blob and await original action
assert downloadBlob spy called exactly once
assert listDocuments(B) is empty
```

The first assertion confirms the unwanted late private output; the second confirms that database owner capture still works. This is one demonstrated defect, not two contradictory isolation claims. The spy never downloaded a real file.

Data probe output:

```text
Probe planner: invalid persisted date accepted = true ; formatting throws = true
Probe import scope: selected courses = 0; import committed = true ; unselected linked personal entry copied = true
Probe draft integrity: altered same-size bytes copied = true ; stored digest disagrees with bytes = true
```

Those probes used Node registerHooks and stripTypeScriptTypes with mode transform to load existing modules entirely in memory. Global window.localStorage was a Map and IndexedDB a fresh fake-indexeddb factory. The planner fixture supplied invalid date/time strings; the copy probe selected no courses but supplied a linked personal item; the draft probe changed a four-byte Blob to different four-byte contents while retaining its ID/digest.

An initial loader attempt used an unavailable TypeScript runtime transpile API; a second strip-only attempt rejected TypeScript parameter properties. Both failed before probe execution. The corrected transform-mode run exited 0. These were harness setup errors, not application failures; no transpiled files or dependencies were written.

### External references and limits

Only official public documentation was used to ground integration constraints:

- [Chrome worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) and [worker migration](https://developer.chrome.com/docs/extensions/develop/migrate/to-service-workers).
- [Supabase getSession](https://supabase.com/docs/reference/javascript/auth-getsession) and [sessions](https://supabase.com/docs/guides/auth/sessions).
- [Moodle external services](https://docs.moodle.org/dev/Web_services) and [service/capability configuration](https://moodledev.io/docs/5.2/apis/subsystems/external/advanced/custom-services).
- [Radix Select](https://www.radix-ui.com/primitives/docs/components/select).

Unverified: authenticated UNITBV DOM/network behavior, enrollment/group/hidden content, access/redistribution rules, real remote revisions/removals, Chrome worker termination/mobile/assistive tech, live Supabase account/email/recovery/allowlist settings, RLS/backend policies, deployed security headers/TLS, current dependency advisories, runtime performance and storage eviction. User reports of successful prior live operation are context, not tests performed by this audit.

**Final decision:** Conditional Go for the proposed bounded metadata architecture **after** Phase 8.4 isolation/integrity/protocol gates and authorized browser checks. No-Go for unsupported always-on/deletion/freshness/submission promises. Existing manual functionality can continue within documented limits; this report does not authorize rollout. No Phase 8.4 repair, Smart Sync, API integration, cloud upload, permission expansion or destructive cleanup was implemented. Stop after this report and await explicit approval for the next phase.

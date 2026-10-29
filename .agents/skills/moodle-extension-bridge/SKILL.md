---
name: moodle-extension-bridge
description: >-
  Guides safe modifications to the UNITBV Moodle DOM extraction scripts, Chrome Extension MV3 message bridge, and chunked document transfer pipeline. Use this skill when working on extension/*, src/providers/extensionBridge.ts, src/pages/ExtensionImport.tsx, or src/documents/unitbvDocuments.ts.
---

# Moodle Extension Bridge & Transfer Protocol

Follow this runbook whenever inspecting or modifying communication between `https://elearning.unitbv.ro/*`, the MV3 extension (`extension/`), and the Academic Hub web app (`src/`).

## 1. Origin & Capability Verification (`extension/protocol.js`, `src/providers/extensionBridge.ts`)
1. Verify `HUB_ORIGINS` allows only `http://localhost:5173` and `http://127.0.0.1:5173` on pathname `/extension-import`.
2. Ensure `hubSender(sender, transfer)` checks:
   - `sender.frameId === 0` (top-level frame only)
   - `sender.tab.id === transfer.tabId` (when bound)
   - `Date.now() <= transfer.expiresAt` (`TRANSFER_TTL = 10 * 60 * 1000` ms)
3. Pass only `#extension=<extensionId>&transfer=<uuid>` in the URL hash—never place course metadata or student identifiers in URLs.

## 2. Moodle DOM Extraction Rules
- **Overview (`extension/content-script.js`)**: Bounded polling (9 passes over 3.2s), max 200 courses, course URLs validated via `extension/validation.js` (`^https://elearning.unitbv.ro/course/view\.php\?id=([1-9]\d{0,11})$`).
- **Course Page (`extension/course-page.js`)**: Max 100 sections, max 1,000 activities. Strip query parameters/fragments except verified Moodle module IDs.
- **Folder Page (`extension/folder-page.js`)**: Extract only same-origin `/pluginfile.php/.../mod_folder/content/...` links and bind them to their parent folder URL.
- **Additive Merge (`src/data/browserSections.ts`)**: Web app import (`src/pages/ExtensionImport.tsx`) requires explicit user consent checkbox and performs additive section/activity merging without deleting previously synced items.

## 3. In-Page Download & Chunked Transfer Pipeline
1. **In-Page Fetch (`extension/download-in-page.js`)**:
   - Execute inside the active UNITBV tab with `credentials: 'same-origin', mode: 'same-origin'`.
   - Enforce `MAX_DOCUMENT_BYTES = 20 * 1024 * 1024` (20 MiB).
   - Reject HTML login redirects (`content-type: text/html`) and verify binary magic bytes (`%PDF-`, `PK`, OLE `\xD0\xCF\x11\xE0`, PNG, JPEG).
   - Normalize filenames to NFC, strip path separators/traversal (`..`, `/`, `\`), control/bidi chars, and Windows reserved device names.
   - Compute SHA-256 over the full byte array before staging in `extension/document-store.js`.
2. **Chunked Handoff (`extension/document-jobs.js` → `src/documents/extensionDocumentTransfer.ts`)**:
   - Transfer in `DOCUMENT_CHUNK_BYTES` (512 KiB) base64 chunks.
   - Recompute SHA-256 in `src/documents/unitbvDocuments.ts` and assert exact match against the manifest before committing atomically to `IndexedDB`.

## 4. Verification
After any change to the bridge or transfer pipeline, keep `.d.ts` files in `extension/` synchronized and run `npm.cmd run typecheck` followed by `npm.cmd run test:extension` and `npm.cmd run test:downloads`.

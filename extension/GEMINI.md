# Chrome Extension (`extension/`) — MV3 & UNITBV Security Rules

## Manifest V3 & Permission Boundaries
- **No New Permissions**: Keep `manifest.json` permissions strictly limited to `["scripting", "storage"]` and `host_permissions` to `["https://elearning.unitbv.ro/*"]`. Never request `cookies`, `webRequest`, `downloads`, `alarms`, or `<all_urls>`.
- **No Static Content Scripts**: Do not register static `content_scripts` in `manifest.json`. Inject `content-script.js`, `course-page.js`, `folder-page.js`, and `download-in-page.js` exclusively on explicit user action via `chrome.scripting.executeScript`.
- **Strict CSP & Origin Bridge**: Maintain `script-src 'self'; object-src 'none'; connect-src 'none'`. Restrict external messaging (`chrome.runtime.onMessageExternal` in `background.js` and `protocol.js`) strictly to top-frame (`frameId === 0`) tabs on `http://localhost:5173/extension-import` or `http://127.0.0.1:5173/extension-import` with expiring 10-minute one-time UUID transfer codes (`TRANSFER_TTL`).

## UNITBV Moodle Access & Download Integrity
- **Credential-Free Operation**: Never read, copy, or transmit Moodle cookies, passwords, or tokens. In-page downloads in `download-in-page.js` must use `fetch(url, { credentials: 'same-origin', mode: 'same-origin' })` inside the student's active UNITBV tab.
- **Bounds & Validation**:
  - Enforce caps: max 200 courses (`protocol.js`), max 100 sections and 1,000 activities per course (`course-page.js`), max 100 files per batch (`batch-contract.js`), and max 20 MiB per file (`document-contract.js`).
  - Validate binary magic bytes (`%PDF-`, `PK` ZIP, OLE, PNG, JPEG), reject HTML login pages or JSON error responses, sanitize filenames (strip path traversal, control/bidi chars, and Windows reserved names), and compute SHA-256 digests before staging in `academic-hub-extension-transfers` (`document-store.js`).
- **No Direct Assignment Submission**: Keep `submission-capabilities.js` frozen with `directSubmission: false` and `statusVerification: false`.
- **TypeScript Declarations Parity**: Whenever modifying an `extension/*.js` contract or module that has a companion `extension/*.d.ts` file, update the `.d.ts` definitions to keep `npm.cmd run typecheck` passing.

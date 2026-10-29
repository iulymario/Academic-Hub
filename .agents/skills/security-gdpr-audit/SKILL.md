---
name: security-gdpr-audit
description: >-
  Performs security, privacy, GDPR, authentication, and workspace-isolation audits across Academic Hub. Use this skill when reviewing or modifying src/auth/*, src/data/workspace*, extension/manifest.json, or when the user requests a security/GDPR check.
---

# Security, GDPR & Workspace Isolation Audit Checklist

Use this checklist to verify that code changes preserve Academic Hub's security and privacy guarantees documented in `docs/ACADEMIC-HUB-AUDIT.md`.

## 1. Secrets & Supabase Authentication (`src/auth/`)
- [ ] `assertPublicKeyOnly` (`src/auth/config.ts`) is enforced in both `vite.config.ts` and runtime client creation; `sb_secret_` and non-`anon` JWT keys throw immediately.
- [ ] `.env.local` is never read by agents, logged, or committed.
- [ ] Supabase client (`src/auth/client.ts`) uses `flowType: 'pkce'` and a 15-second fetch abort timeout.
- [ ] Auth callbacks (`src/auth/callback.ts`) validate server user identity and never persist auth codes or tokens in application logs or component state.
- [ ] Logout calls `client.auth.signOut({ scope: 'local' })` (`src/auth/service.ts`) and immediately transitions active workspace state back to `guest`.

## 2. Multi-Account Workspace Isolation & Lifetime Fencing (`src/data/`)
- [ ] All `localStorage` reads/writes for signed-in users route through `academic-hub-account:<owner>:state-v1` (`src/data/workspace.ts`).
- [ ] All `IndexedDB` connections for signed-in users use `:account:<owner>` database suffixes (`src/data/documentStorage.ts`, `src/data/assignmentDraftStorage.ts`).
- [ ] Long-running async operations (single downloads, batch ZIPs, guest data copies) check `workspaceLifetime.isCurrent()` (`src/data/workspaceLifetime.ts`, `AH-001`) before writing storage or triggering a file save.
- [ ] Assignment drafts (`academic-hub-assignment-drafts*`) are never included in course document lists or ZIP archives.

## 3. Content Rendering & File Safety (`src/documents/`, `src/components/documents/`)
- [ ] Local upload validation (`src/documents/files.ts`) rejects `SVG`, `HTML`, and files over 50 MiB.
- [ ] PDF preview (`PdfPreview.tsx`) renders strictly to `<canvas>` using the bundled local worker (no external CDN, no annotation/script layers).
- [ ] Text preview renders via React text nodes (never `dangerouslySetInnerHTML`), capped at 1 MiB.
- [ ] ZIP generation (`src/documents/createZip.ts`) neutralizes path traversal, control characters, and Windows reserved filenames, and caps total input at 250 MiB.

## 4. Chrome Extension & Moodle Policy (`extension/`)
- [ ] `extension/manifest.json` contains only `["scripting", "storage"]` and `["https://elearning.unitbv.ro/*"]` with CSP `script-src 'self'; object-src 'none'; connect-src 'none'`.
- [ ] `extension/submission-capabilities.js` and `src/assignments/submissionPolicy.ts` enforce `directSubmission: false` and `statusVerification: false`.
- [ ] Extension diagnostics (`extension/protocol.js`) log only safe enum codes and integer counts—never student names, grades, or raw Moodle HTML.

# Academic Hub — Project Rules & Model Routing

## Architecture & Stack Invariants
- **Stack**: Client-only React `19.3.0`, TypeScript `7.0.2` (`strict: true`, `verbatimModuleSyntax: true`), Vite `8.3.4`, Tailwind CSS `4.3.3`, React Router `7.18.4`, and Chrome Extension Manifest V3 (`extension/`, `v0.6.0`).
- **No Custom Backend / No Cloud Data Sync**: There is no backend server. All courses, documents, planner items, and assignment drafts remain strictly local (`localStorage` and `IndexedDB`). Never introduce cloud database/storage CRUD for user academic data.
- **Bilingual Parity (`RO` / `EN`)**: Every user-facing string added or changed in UI or extension flows must be updated in both `src/locales/ro.json` and `src/locales/en.json` (or `extension/*-strings.js`). Store message keys/IDs in state, never pre-translated text. Format academic timestamps in `Europe/Bucharest` via `useLocale()`.

## Security & Directory-Cross-Cutting Protections (`src/auth/`, `src/documents/`, `src/assignments/`)
Because `GEMINI.md` files load hierarchically by walking up ancestor directories from the active file to the project root (`src/data/GEMINI.md` only loads inside `src/data/`), the following rules apply project-wide, including `src/auth/` and `src/documents/`:
- **Authentication (`src/auth/`)**:
  - Use Supabase (`@supabase/supabase-js`) exclusively for email/password + PKCE authentication (`src/auth/client.ts`, `src/auth/service.ts`).
  - Preserve `assertPublicKeyOnly` in `src/auth/config.ts` and `vite.config.ts`. Never expose `sb_secret_`, `service_role`, or raw `.env.local` secrets.
  - Sanitize auth errors to safe translation keys; keep `signOut({ scope: 'local' })` and never retain auth codes/tokens in URL state or logs (`src/auth/callback.ts`).
- **Documents, Downloads & ZIP (`src/documents/`, `src/components/documents/`)**:
  - Verify SHA-256 hashes end-to-end (`src/documents/unitbvDocuments.ts`) before saving extension-transferred files to `IndexedDB`.
  - Respect size limits: max 50 MiB per local upload, 20 MiB per extension-transferred file, 250 MiB per ZIP archive (`src/documents/files.ts`, `src/documents/createZip.ts`), and 100 files per batch (`src/documents/courseBatch.ts`).
  - Reject unsafe upload formats (`SVG`, `HTML`, executable scripts). Render PDFs strictly on `<canvas>` without script/form layers (`PdfPreview.tsx`) and text previews as plain React text (max 1 MiB).
  - Bind all async downloads, batch jobs, and browser saves to `useWorkspaceLifetime` / `workspaceLifetime.ts` (`AH-001`) so pending outputs abort immediately on logout or account switch.
- **Assignments (`src/assignments/`)**:
  - Keep `directSubmission: false` and `statusVerification: false` (`src/assignments/submissionPolicy.ts`). Never implement automated Moodle assignment submission; drafts stay isolated from course ZIPs.

## Model Routing & Context Efficiency
- **Primary Agent (Main Model)**: Reserved for code edits, architecture decisions, state/concurrency logic, and security/GDPR audits.
- **Direct Tool Calls (No Subagent)**: For small, targeted lookups (1–3 known files), read files directly without spawning subagents.
- **`research` Subagent + `flash_lite`**: Use for broad mechanical searches (file discovery, symbol/import lookups, checking missing i18n keys across catalogs).
- **`research` Subagent + `flash`**: Use for multi-module exploration (tracing flows across `src/` and `extension/`, summarizing `docs/` or test suites).
- **Subagent Boundaries**: `research` subagents remain strictly read-only with no network access and must never read `.env.local` or credentials.
- **On-Demand Skills**: Activate `.agents/skills/*` (`targeted-verification`, `moodle-extension-bridge`, `security-gdpr-audit`, `bilingual-i18n-check`) only when the current task requires them.

## Project Memory & Multi-Agent Continuity (`docs/project-memory/`)
- **Startup Entry Point**: At the start of every task, read `docs/project-memory/CURRENT_STATE.md` first.
- **Selective Context Loading**: Never load all files in `docs/project-memory/` automatically. Read only the specific document and sections relevant to the current task (`PROJECT_OVERVIEW.md`, `IMPLEMENTED.md`, `ROADMAP.md`, `DECISIONS.md`, `KNOWN_ISSUES.md`, `BUSINESS_PLAN.md`, `LEGAL_COMPLIANCE.md`, `AI_ROUTER_PLAN.md`).
- **Post-Phase Updates**: After completing and verifying a phase or change, update `CURRENT_STATE.md` and the affected `docs/project-memory/*.md` sections with concrete evidence from code paths, tests, and Git commits.

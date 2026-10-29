---
name: targeted-verification
description: >-
  Selects and runs the minimal TypeScript and Vitest verification commands matching modified files in Academic Hub. Use this skill after editing source or test files to verify changes without running the entire 30-file test suite unnecessarily.
---

# Targeted Verification Workflow

Use this skill to verify code changes with minimal execution time and token output.

## 1. Mandatory Typecheck
Always run static type checking first when any `.ts`, `.tsx`, or `extension/*.d.ts` file changes:
```powershell
npm.cmd run typecheck
```

## 2. Directory-to-Test Mapping
Run only the script(s) corresponding to the modified module:

| Modified Area / Files | Targeted Command |
|---|---|
| `src/providers/MockELearningProvider.ts`, `src/data/elearningStorage.ts` | `npm.cmd test` |
| `src/i18n/*`, `src/locales/ro.json`, `src/locales/en.json` | `npm.cmd run test:i18n` |
| `src/pages/Courses.tsx`, `src/hooks/useCatalog.tsx`, `src/data/catalogPreferences.ts` | `npm.cmd run test:catalog` |
| `src/data/documentStorage.ts`, `src/documents/files.ts`, `src/documents/createZip.ts`, `PdfPreview.tsx` | `npm.cmd run test:documents` |
| `src/components/documents/DocumentPreview.tsx`, `src/documents/preview.ts` | `npm.cmd run test:viewer` |
| `src/providers/synchronize.ts`, `src/hooks/useELearning.ts` | `npm.cmd run test:sync` |
| `src/pages/ELearningConnection.tsx` (import regressions) | `npm.cmd run test:import` |
| `extension/content-script.js`, `extension/course-page.js`, `extension/background.js`, `extension/popup.js`, `src/providers/extensionBridge.ts` | `npm.cmd run test:extension` |
| `extension/folder-page.js`, `extension/folder-jobs.js`, `src/components/documents/ImportedFolderActions.tsx` | `npx vitest run tests/folderSync.test.tsx --environment jsdom` |
| `src/components/ui/BrowserSectionsView.tsx`, `src/components/ui/activityPresentation.ts` | `npm.cmd run test:course-ui` |
| `extension/download-in-page.js`, `extension/document-jobs.js`, `src/documents/extensionDocumentTransfer.ts`, `src/documents/unitbvDocuments.ts` | `npm.cmd run test:downloads` |
| `extension/batch-jobs.js`, `src/documents/courseBatch.ts`, `src/components/documents/CourseBatchDownload.tsx` | `npm.cmd run test:batch` |
| `src/assignments/drafts.ts`, `src/data/assignmentDraftStorage.ts`, `src/components/assignments/AssignmentPreparation.tsx` | `npm.cmd run test:assignments` |
| `src/assignments/submissionPolicy.ts`, `extension/submission-capabilities.js`, `src/components/assignments/AssignmentSubmissionPanel.tsx` | `npm.cmd run test:submission` |
| `extension/sync-all-jobs.js`, `extension/sync-all.js`, `extension/sync-all-contract.js` | `npm.cmd run test:sync-all` |
| `src/auth/*`, `src/pages/Login.tsx`, `src/pages/Register.tsx`, `src/pages/ForgotPassword.tsx` | `npm.cmd run test:auth` |
| `src/data/workspace.ts`, `src/data/guestImport.ts`, `src/components/auth/GuestImport.tsx` | `npm.cmd run test:workspace` |
| `src/data/workspaceLifetime.ts`, `src/hooks/useWorkspaceLifetime.ts` | `npx vitest run tests/workspaceLifetime.test.tsx --environment jsdom` |

## 3. Production Build Check
Run `npm.cmd run build` only when modifying `vite.config.ts`, `tsconfig.json`, `src/auth/config.ts`, or before completing a major multi-module feature.

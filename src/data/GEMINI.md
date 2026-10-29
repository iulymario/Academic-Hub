# Local Data & Workspace Isolation Rules (`src/data/`)

## Guest vs. Authenticated Workspace Isolation
- **Strict Namespace Separation (`src/data/workspace.ts`)**:
  - Guest mode (`owner: 'guest'`) uses top-level keys (`academic-hub-browser-courses-v1`, `academic-hub-elearning-v1`, `academic-hub-planner-v1`, `academic-hub-catalog-preferences-v1`) and default IndexedDB databases (`academic-hub-documents`, `academic-hub-assignment-drafts`).
  - Signed-in accounts (`owner: '<userId>'`) must isolate `localStorage` state inside the versioned account envelope `academic-hub-account:<owner>:state-v1` and scope IndexedDB databases to `academic-hub-documents:account:<owner>` and `academic-hub-assignment-drafts:account:<owner>`.
  - Never allow implicit cross-workspace reads or writes. Guest-to-account migration happens only through explicit user selection in `src/data/guestImport.ts`, leaving Guest originals intact.

## Async Lifetime Fencing (`AH-001`)
- **Output Cancellation (`src/data/workspaceLifetime.ts`)**: Any asynchronous operation started under a workspace (document transfers, IndexedDB writes, ZIP generation) must verify that its `WorkspaceLifetime` generation is still active before committing state or triggering a browser download after an `await`.

## Storage Integrity & Non-Destructive Merging
- **Atomic IndexedDB Transactions (`src/data/documentStorage.ts`)**: Always write or delete `metadata` and `bytes` stores within a single atomic transaction; abort and surface localized errors on failure.
- **Isolated Assignment Drafts (`src/data/assignmentDraftStorage.ts`)**: Keep assignment draft blobs and metadata strictly inside `academic-hub-assignment-drafts*`, separate from course documents and excluded from course ZIP exports.
- **Additive Section Merging & Recovery (`src/data/browserSections.ts`, `src/data/elearningStorage.ts`)**: Never treat missing or collapsed Moodle DOM items as deletions during re-sync. Preserve recovery backups (`academic-hub-elearning-recovery-v1`) before overwriting incompatible snapshots, and only update React state after storage persistence succeeds.

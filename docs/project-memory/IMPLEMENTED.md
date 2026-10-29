# Academic Hub — Implemented Features & Verification Inventory

**Baseline Git Commit:** `79f43e24fdc2f1ef7ee489efc6bd86f1d7e3c6d1` (`79f43e2`)  
**Last Updated:** 2026-10-29 (`Europe/Bucharest`)

---

## 1. Rezumatul Validării și Distincția Verificărilor

- **Validare anterioară documentată în depozit (pe baseline-ul `79f43e2`)**:
  - **504 teste unice trecute, 0 eșuate** (rulate prin `npm test` — 4 teste Node.js și suitele Vitest din `package.json` — 500 teste unice în 28 de fișiere Vitest).
  - **`npm run typecheck` (`tsc --noEmit`) și `npm run build` (`tsc -b && vite build`) reușite** fără erori (documentat în `docs/ACADEMIC-HUB-AUDIT.md` și `docs/PHASE-8.4A.md`).
- **Verificare efectuată în sesiunea curentă (2026-10-29)**:
  - Audit static read-only al întregului cod sursă (`src/`, `extension/`, `tests/`, `docs/`, `package.json`, `.git/`). În această sesiune nu s-au executat comenzi de test sau build, conform regulilor de siguranță ale etapei de planificare.

---

## 2. Funcționalități `[IMPLEMENTAT]` (Confirmate în Cod și Testate în Repo)

### 2.1 Arhitectura SPA, Rutare și Bilingvism (`RO` / `EN`)
- **Stack**: React `19.3.0`, React Router `7.18.4`, TypeScript `7.0.2`, Vite `8.3.4`, Tailwind CSS `4.3.3` (`package.json`, `tsconfig.json`, `vite.config.ts`).
- **Rute Publice și Autentificare** (`src/App.tsx`):
  - `/login` (`src/pages/Login.tsx`), `/register` (`src/pages/Register.tsx`), `/forgot-password` (`src/pages/ForgotPassword.tsx`), `/auth/callback` (`src/auth/ConfirmationCallback.tsx`), `/update-password` (`src/pages/UpdatePassword.tsx`), `/demo`.
- **Rute Workspace Local** (`src/App.tsx`, `src/components/layout/AppLayout.tsx`):
  - `/` & `/dashboard` (`src/pages/Dashboard.tsx`), `/courses` (`src/pages/Courses.tsx`), `/courses/:courseId` (`src/pages/CourseDetails.tsx`), `/study-planner` (`src/pages/StudyPlanner.tsx`), `/elearning` (`src/pages/ELearningConnection.tsx`), `/extension-import` (`src/pages/ExtensionImport.tsx`), `/settings` (`src/pages/Settings.tsx`).
- **Bilingvism și Formatare Locală**:
  - Cataloage `src/locales/ro.json` și `src/locales/en.json` cu paritate 1:1 (câte 876 de linii fiecare).
  - Hook-ul `useLocale()` (`src/i18n/useLocale.ts`) formatează datele și orele în fusul orar `Europe/Bucharest` (`ro-RO` / `en-GB`).
  - *Teste asociate*: `tests/i18n.test.tsx`, `tests/catalog.test.tsx`.

### 2.2 Extensia Chrome Manifest V3 (`v0.6.0`) și Puntea de Comunicare
- **Configurație Manifest** (`extension/manifest.json`):
  - `manifest_version: 3`, versiunea `0.6.0`, `minimum_chrome_version: "102"`.
  - Permisiuni înghețate: `["scripting", "storage"]`.
  - `host_permissions`: `["https://elearning.unitbv.ro/*"]`.
  - `externally_connectable`: `http://localhost/extension-import` și `http://127.0.0.1/extension-import`.
  - Content Security Policy: `script-src 'self'; object-src 'none'; connect-src 'none'`.
- **Service Worker & Scripturi Injectate Dinamic**:
  - `extension/background.js`: coordonare mesaje interne și externe (`sender.frameId === 0`), coduri de transfer UUID one-time cu TTL de 10 minute (`600000ms`) în `chrome.storage.session`.
  - `extension/content-script.js`: detecția cardurilor de curs pe `/my/` și `/my/courses.php`.
  - `extension/course-page.js`: extracția secțiunilor (max 100) și activităților vizibile (max 1.000) pe `/course/view.php?id=...`.
  - `extension/folder-page.js`: extracția fișierelor din resursele Moodle de tip Folder (`/mod/folder/view.php?id=...`).
  - `extension/sync-all-jobs.js`, `extension/sync-all.js`: sincronizare secvențială a tuturor cursurilor înrolate, cu raportare de progres și anulare.
  - `extension/download-in-page.js`: descărcare în contextul tab-ului activ (`credentials: 'same-origin'`), limită 20 MiB per fișier, timeout 25s, validare magic bytes (`%PDF-`, `PK`, OLE, PNG, JPEG), respingere pagini HTML de login/eroare și calcul SHA-256 în memorie.
- **Handoff cu Consimțământ Explicit în Aplicația Web**:
  - `src/providers/extensionBridge.ts` și `src/pages/ExtensionImport.tsx` afișează previzualizarea datelor înainte de import și solicită bifarea explicită a consimțământului înainte de salvarea în `localStorage` / `IndexedDB`.
  - *Teste asociate*: `tests/extension.test.tsx`, `tests/extensionWorker.test.ts`, `tests/extensionPopup.test.ts`, `tests/courseDetection.test.ts`, `tests/syncAll.test.tsx`, `tests/folderSync.test.tsx`.

### 2.3 Smart Sync, Study Planner și Conservarea Termenelor-Limită
- **Îmbinare Aditivă Non-Distructivă** (`src/data/browserSections.ts`, `src/data/browserCourseImport.ts`):
  - Sincronizările parțiale ale unei pagini de curs nu șterg niciodată secțiunile colapsate sau activitățile importate anterior.
  - Curățarea automată a sufixelor UI Moodle din titlurile secțiunilor (`Collapse all`, `Expand all`, `Restrânge tot`, `Extinde tot`).
  - Backup automat în chei `*-recovery` în caz de schemă coruptă sau incompatibilă.
- **Study Planner & Termene-Limită** (`src/data/plannerStorage.ts`, `src/assignments/deadline.ts`):
  - Extrage termenele-limită din activitățile de tip temă în obiecte `PreservedDeadline`, păstrând textul original RO/EN fără conversii speculative de fus orar.
  - *Teste asociate*: `tests/courseSync.test.tsx`, `tests/sync.test.tsx`, `tests/importRegression.test.tsx`, `tests/refinements.test.tsx`, `tests/elearning.test.mjs`.

### 2.4 Stocare Documente (`IndexedDB`), Cititor PDF și Arhive ZIP
- **Stocare Atomică în `IndexedDB`** (`src/data/documentStorage.ts`):
  - Tranzacții `readwrite` atomice peste store-urile `metadata` și `bytes`. Orice eroare anulează întreaga tranzacție, prevenind înregistrările orfane.
- **Verificare SHA-256 și Limite de Dimensiune** (`src/documents/unitbvDocuments.ts`, `src/documents/files.ts`, `src/documents/courseBatch.ts`):
  - Verificare SHA-256 cap-coadă la recepția chunk-urilor din extensie și validare `assertKnownResource`.
  - Limite: max 50 MiB upload local, max 20 MiB transfer extensie, max 100 fișiere per batch, max 250 MiB per arhivă ZIP, max 1 MiB previzualizare text.
- **Previzualizare Sigură** (`src/components/documents/PdfPreview.tsx`, `src/components/documents/DocumentPreview.tsx`):
  - Cititor PDF continuu cu fereastră virtuală (randează în `<canvas role="img">` doar paginile vizibile ± 1 vecin, cu zoom 50%–300%, Fit Width, Fit Page, salt la pagină), fără execuție de JavaScript sau formulare PDF.
  - Previzualizare text/CSV ca text React în `<pre>` și validare magic bytes pentru imagini raster.
- **Arhive ZIP pe Secțiuni** (`src/documents/createZip.ts`):
  - Generare în memorie cu `jszip` păstrând structura `<Titlu Curs>/<Titlu Secțiune>/<Fișier Sanitizat>`.
  - *Teste asociate*: `tests/documents.test.tsx`, `tests/documentViewer.test.tsx`, `tests/pdfPreview.test.tsx`, `tests/unitbvDownloads.test.tsx`, `tests/unitbvTransfer.test.ts`, `tests/unitbvDownloadUI.test.tsx`, `tests/courseBatch.test.tsx`, `tests/courseBatchUI.test.tsx`.

### 2.5 Pregătirea Temelor și Politica de Predare Manuală
- **Politică Înghețată** (`src/assignments/submissionPolicy.ts`, `extension/submission-capabilities.js`):
  - `SUBMISSION_CAPABILITIES` este înghețat (`Object.freeze`) cu `mode: 'official-page'`, `directSubmission: false`, `statusVerification: false`.
  - Nu există predare automată către Moodle; utilizatorul este direcționat către pagina oficială Moodle a temei.
- **Ciorne Locale Izolate** (`src/assignments/drafts.ts`, `src/data/assignmentDraftStorage.ts`):
  - Până la 20 de fișiere per temă (max 50 MiB/fișier, 100 MiB total), salvate într-o bază `IndexedDB` separată (`academic-hub-assignment-drafts`), excluse din arhivele ZIP ale cursurilor.
  - *Teste asociate*: `tests/assignments.test.tsx`, `tests/submission.test.tsx`.

### 2.6 Autentificare Supabase, Izolarea Workspace-urilor și Gardul `AH-001`
- **Supabase Auth PKCE** (`src/auth/config.ts`, `src/auth/client.ts`, `src/auth/service.ts`, `src/auth/callback.ts`):
  - `assertPublicKeyOnly` blochează la build (`vite.config.ts`) orice cheie `sb_secret_` sau rol diferit de `anon`.
  - Timeout de 15 secunde pe cererile auth, `signOut({ scope: 'local' })` și sanitizarea erorilor în chei de traducere (`account.errors.*`).
- **Izolare `guest` vs. `account:<userId>` și Import Selectiv** (`src/data/workspace.ts`, `src/data/guestImport.ts`):
  - Datele contului autentificat sunt izolate în plicul `academic-hub-account:<userId>:state-v1` și în baze `IndexedDB` dedicate (`academic-hub-documents:account:<userId>`, `academic-hub-assignment-drafts:account:<userId>`).
  - Importul din Guest în contul autentificat este explicit, selectiv și non-distructiv pentru datele Guest.
- **Gardul de Sesiune `AH-001`** (`src/data/workspaceLifetime.ts`, `src/hooks/useWorkspaceLifetime.ts`):
  - Orice schimbare de workspace incrementează contorul de generație și declanșează `AbortController`, oprind imediat descărcările, transferurile din extensie sau generările de arhive ZIP pornite în sesiunea anterioară.
  - *Teste asociate*: `tests/auth.test.tsx`, `tests/supabaseAuth.test.tsx`, `tests/authNavigation.test.tsx`, `tests/workspace.test.tsx`, `tests/workspaceLifetime.test.tsx`.

---

## 3. Funcționalități `[IMPLEMENTAT / NEVERIFICAT LIVE]`

Aceste componente au logica implementată și verificată prin teste sintetice în depozit, dar necesită verificare manuală într-un mediu live:
1. **Rularea extensiei Chrome în browser pe `https://elearning.unitbv.ro/`**: verificarea extracției pe paginile reale de curs ale profesorilor (care pot avea teme Moodle particularizate, blocuri colapsate sau paginare server-side).
2. **Descărcarea reală de documente din sesiunea autentificată UNITBV**: testarea fluxului `download-in-page.js` pe fișiere PDF/Office reale găzduite pe serverul Moodle UNITBV.
3. **Conectivitatea cu un proiect Supabase live și livrarea SMTP**: testarea recepției reale a emailurilor de confirmare a înregistrării și de resetare a parolei.

---

## 4. Funcționalități `[PLANIFICAT]` (0% Implementate în Cod)

Nu există în prezent nicio implementare în `src/` sau `extension/` pentru:
- Academic AI Router și integrări cu modele LLM.
- Abonamente comerciale (`Free`, `Pro`, `Ultra`).
- Contorizarea tokenurilor și gestiunea creditelor AI.
- Backend comercial (Edge Functions / server API) și tabele cloud pentru abonamente/facturare.
- Procesare plăți (Stripe), facturare fiscală (RO e-Factura / OSS) și panou de administrare/rapoarte.
- Aprobări juridice formale (GDPR comercial, copyright, termeni Moodle) și parteneriate oficiale cu universități.

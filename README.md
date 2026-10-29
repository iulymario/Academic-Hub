# Academic Hub

**Phase 8.2:** Signed-in accounts now use isolated local course/file/draft workspaces and can explicitly copy selected Guest data from Settings. UNITBV is selected by default; Demo/Unknown remain opt-in. Copying is recoverable and leaves Guest originals unchanged. Remember Me was removed; SDK session persistence is explained honestly. Fictional academic metrics are no longer presented as real, and planner/deadline provenance is preserved locally. See [changed files, storage boundaries, copy/recovery behavior, tests and browser checklist](docs/WORKSPACE-IMPORT.md).

**Phase 8.1:** Successful login now opens the signed-in dashboard directly; account settings/logout live in the main layout profile menu. Confirmation callbacks validate the server user and show an explicit dashboard action. RO/EN branded email templates are prepared but not activated. See [exact localhost/HTTPS settings, mobile explanation, template setup, changed files and manual tests](docs/AUTH-NAVIGATION-EMAIL.md). This updates Phase 8’s account-page routing while retaining the guest-data boundary.

**Phase 8:** Real Supabase email/password authentication, confirmation, recovery, session restoration and local logout are implemented. Accounts are kept separate from the shared local guest workspace; no course/document/draft migration or cloud sync occurs. The configured public Auth endpoint was reachable with email confirmation required; live account/email flows still need your manual test. See [configuration, dashboard redirect URLs, changed files, tests and data-boundary details](docs/SUPABASE-AUTH.md). This supersedes Phase 7?s UI-only limitations.

**Phase 7:** Responsive bilingual Login, Register and password-reset guidance now use a bundled, attributed library photograph and a dark teal glass form. Forms validate locally only; no accounts, sessions or credential requests are created. Existing demo access and saved data remain available. See [changed files, limitations and exact browser tests](docs/AUTH-UI.md).

**Phase 6.10C:** Extension **0.6.0** adds a primary **Synchronize all / Sincronizează tot** workflow for visible enrolled courses and supported folder metadata, with automatic import-review preparation and explicit final confirmation. Technical controls are under collapsed Advanced options. Finance folder filenames now use a dedicated responsive layout. See [changed files, checks, security, limitations and real-browser steps](docs/UNITBV-ONE-CLICK-SYNC.md). Authenticated folder traversal and Finance PDF downloads still need live verification.

**Phase 6.10B.2:** Extension **0.5.2** supports ASD’s Moodle Page (`Teme proiect`) as Page metadata, and improves folder-tree/file-link detection. Finance folder files use the existing explicit downloader, cache and viewer; a folder-scoped ZIP reuses the course batch pipeline without unrelated files. See [root causes, changed files, tests, limits and exact real-browser steps](docs/UNITBV-PAGE-AND-FOLDER-FIX.md). Authenticated Finance PDF/ZIP verification remains a manual browser test.

**Phase 6.10B:** Extension **0.5.1** adds bulk failure-stage diagnostics, overview/header layout fixes, safe section-title cleanup and explicit Moodle folder inspection/individual child downloads through the existing confirmed local flow. Existing course ZIPs include inspected folder files. No new permissions or automatic downloads. The exact live ASD cause and Finance folder still need authenticated verification. See [changed files, checks, limitations and exact test steps](docs/UNITBV-SYNC-EDGE-CASES.md).

**Phase 6.10A:** Extension 0.5.0 adds explicit sequential synchronization of visible enrolled UNITBV courses, with a dedicated progress/cancel/results page and the existing confirmed website import. No new permissions or automatic document downloads. See [scope, guided fallback, exact authenticated manual test, limits and changed files](docs/UNITBV-SYNC-ALL.md). Live authenticated bulk traversal still requires manual verification.

**Phase 6.9B:** Added a bilingual submission panel and extension 0.4.1 guidance. Direct submission/status verification remain unavailable because no institution-approved API connector is configured. Saved drafts are unchanged; hand-in and any final confirmation stay on the verified UNITBV page. See [official Moodle research, authorization blocker, safe tests and changed files](docs/UNITBV-ASSIGNMENT-SUBMISSION.md).

**Phase 6.9A:** Synchronized assignment rows offer local submission preparation: select/replace/remove files, save isolated IndexedDB drafts, reopen after refresh, and open the verified official assignment page. Files are never submitted automatically and remain outside course ZIPs. See [limits, manual tests and changed files](docs/ASSIGNMENT-PREPARATION.md).

**Phase 6.8.1:** The local document viewer now fills 95% of the desktop viewport (100% on mobile), with a full-viewport toggle. PDFs scroll continuously, render only nearby pages, and retain page navigation, jump, Fit width/Fit page, anchored zoom and local file actions. See [viewer testing and limits](docs/DOCUMENT-VIEWER.md#phase-681--continuous-reader).

**Phase 6.8:** Downloaded UNITBV activity rows now offer local Preview and Download alongside the original external link. The existing viewer supports PDF navigation/zoom, safe images and plain TXT/CSV, with explicit unsupported-format fallbacks. See [formats, security, theme tokens, exact manual tests and changed files](docs/DOCUMENT-VIEWER.md). Cached preview does not require an open UNITBV tab or an extension reload.

**Phase 6.7:** Course-card/details ZIP actions now support an explicitly confirmed, sequential batch using the existing authorized individual downloader, IndexedDB and JSZip. See the [batch setup, exact manual test, security, limits and changed files](docs/UNITBV-BATCH-ZIP.md). Live authenticated UNITBV bulk downloading has not been verified here. Earlier phase notes below describe their original versions.

**Phase 6.6:** Explicit authorized document download support is implemented with synthetic automated tests; live UNITBV delivery still needs authenticated testing. See the [download mechanism, restrictions, reload steps and changed files](docs/UNITBV-DOWNLOADS.md). Earlier metadata-only phase notes below describe their original versions; the Phase 6.6 guide supersedes their no-download limitation. No automatic file downloads were added.

Prototip educațional realizat cu React, TypeScript, Vite, Tailwind CSS, React Router și Lucide React. Interfața este în română și păstrează tema închisă cu accente teal și smarald.

Interfața este disponibilă și în engleză prin i18next și react-i18next. Selectoarele de limbă din antet și Setări se sincronizează imediat, fără reîncărcare.

## Pornire în Windows PowerShell

Din directorul proiectului, cu Node.js 22.12+ sau o versiune LTS compatibilă:

```powershell
npm.cmd install
npm.cmd run dev
```

Deschide adresa locală afișată de Vite (de obicei http://localhost:5173). Oprește serverul cu Ctrl+C.

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd run preview
```

Comanda `build` verifică TypeScript și generează directorul `dist/`. Pentru găzduire statică, configurează redirecționarea rutelor către `index.html`.

## Organizare

- `src/components/layout/`: Sidebar, Header și AppLayout.
- `src/components/ui/`: carduri, titluri, pictograme și bare de progres.
- `src/pages/`: Dashboard, materii, detalii materie, planificator, setări și acces demo.
- `src/data/mock.ts`: Baze de date, Contabilitate, Management, Informatică economică, activități și indicatori demonstrativi.
- `src/types/index.ts`: tipurile pentru materii, activități și profil.
- `src/App.tsx`: rute și starea comună a aplicației.
- `src/index.css`: Tailwind CSS, tema și regulile responsive.

## Pagini

- `/` și `/dashboard`: situație academică, progres și termene.
- `/courses`: Materiile mele, cu căutare și filtrare pe domenii.
- `/courses/:courseId`: programa și modulele unei materii.
- `/study-planner`: adăugare, finalizare, redeschidere, filtrare și ștergere de activități.
- `/settings`: editarea profilului demonstrativ de student.
- `/login`: personalizarea numelui pentru accesul demo, fără autentificare.
- `/elearning`: configurarea UNITBV și importul demonstrativ al cursurilor.

Profilul pornește de la „Student demo”. Numele, adresa de e-mail, universitatea și preferința demonstrativă pentru mementouri se salvează în localStorage, sub cheia `academic-hub-profile`, și se reîncarcă la revenire. Profilul implicit din versiunea anterioară este înlocuit, iar profilurile personalizate sunt păstrate.

Activitățile din planificator se păstrează până la reîncărcare. Progresul modulelor se păstrează pe durata vizitei paginii. Datele afișate reprezintă o săptămână demonstrativă din octombrie 2026. Mementourile nu trimit notificări.

Aplicația folosește doar date locale demonstrative. Nu include funcții AI, abonamente, plăți, servicii externe sau backend.

## Conectare e-Learning UNITBV

Pagina „Conectare e-Learning” permite selectarea facultății (FSEAA, IESC, Matematică și informatică sau Altă facultate), deschiderea adresei oficiale `https://elearning.unitbv.ro/my/` într-o filă nouă și importarea a patru exemple locale:

- ASD – IE 2 — Vlad Monescu;
- Econometrie – Seminar — Eliza Nichifor;
- Etica în afaceri — Alexandra Zamfir;
- Finanțe — Gheorghița Dinca.

Importul este funcțional local: cursurile apar imediat în Dashboard, Materiile mele și selecția din Planificator. Identificatorii stabili împiedică duplicarea la reimport. Cursul ASD include secțiunea General, cu activitățile Anunțuri și Teme proiect. Activitățile pot fi expandate pentru explicații demo; nu există predare sau anunțuri reale.

Butonul „Sincronizează” / „Sync Now” pornește manual sincronizarea metadatelor prin providerul demo, fără solicitări către UNITBV. Importul separat de cursuri demo rămâne disponibil. Cursurile, facultatea selectată și momentul ultimului import se salvează împreună în localStorage, sub cheia `academic-hub-elearning-v1` (schema versiunea 1). Momentul este stocat ISO UTC și afișat în fusul Europe/Bucharest. La erori de stocare apare un mesaj; datele rămân disponibile în memorie până la reîncărcare. Datele locale incompatibile sunt recuperate pe înregistrări valide, cu avertizare. Conținutul original nu este șters la citire și este copiat într-o cheie de recuperare înainte de înlocuirea explicită prin import sau sincronizare.

Toate facultățile primesc aceleași patru exemple. Facultatea este metadată selectată de utilizator, nu o înscriere verificată. Schimbarea preferinței nu modifică retroactiv cursurile până la următorul import. Profilul existent nu este modificat de import.

### Modelul și punctele de extensie

- `src/types/index.ts`: cursuri normalizate, secțiuni și activități; ID-uri Moodle numerice opționale, tipuri DTO pentru răspunsuri Moodle și contractul `ELearningProvider`.
- `src/providers/MockELearningProvider.ts`: implementare exclusiv locală a contractului și configurația UNITBV.
- `src/data/elearningStorage.ts`: validare la restaurare, salvare versionată și îmbinare fără duplicate.
- `src/hooks/useELearning.ts`: stare comună, import, preferințe și tratarea erorilor.
- `src/pages/ELearningConnection.tsx`: pagina de configurare și starea demonstrativă.
- `src/components/ui/ImportedCourseDetails.tsx`: metadate, secțiuni și activități importate.
- `tests/elearning.test.mjs`: verificări pentru import, reimport, persistență și stocare coruptă sau indisponibilă.

Modelul normalizat este pregătit pentru un viitor adaptor autorizat; nu este o implementare a API-ului Moodle. Câmpurile DTO sunt puncte de plecare și trebuie adaptate la documentația serviciilor autorizate ale instanței respective. Referință: [Moodle External Services](https://moodledev.io/docs/5.1/apis/subsystems/external).

Identificatorii demo nu reprezintă ID-uri Moodle. `originalCourseUrl` este opțional și include un moment de verificare; exemplele nu îl completează, deoarece nu există linkuri de curs verificate. Nu se solicită parole, nu se accesează cookie-uri și nu se citesc pagini autentificate. Deschiderea platformei într-o filă nouă nu conectează Academic Hub la ea.

### Verificări

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
```

Testele folosesc suportul nativ TypeScript din Node.js (verificate cu Node.js 24; necesită o versiune care acceptă eliminarea nativă a tipurilor, de exemplu Node.js 22.18+).

## Traduceri și formatare RO / EN

- `src/locales/ro.json` și `src/locales/en.json`: cataloage cu aceleași chei, grupate după funcționalitate (`common`, `dashboard`, `courses`, `planner`, `settings`, `elearning` etc.).
- `src/i18n/index.ts`: configurarea i18next/react-i18next, fallback română și actualizarea atributului HTML `lang`, a titlului paginii și a descrierii.
- `src/i18n/language.ts`: rezolvarea limbii și cheia localStorage `academic-hub-language`. O preferință salvată `ro` sau `en` are prioritate. Fără preferință validă, un browser în engleză folosește engleza; româna este limba implicită pentru restul limbilor, inclusiv cele nesuportate. Dacă stocarea este blocată, schimbarea limbii continuă să funcționeze în sesiunea curentă.
- `src/i18n/useLocale.ts`: date și numere prin Intl, folosind `ro-RO` sau `en-GB`; timestampurile academice rămân în Europe/Bucharest.
- `src/i18n/content.ts`: traducerea metadatelor și explicațiilor demo, fără modificarea cursurilor sau importurilor stocate. Denumirile originale ale cursurilor, documentelor, modulelor, profesorilor, universităților și facultăților sunt păstrate. Textul introdus de utilizator nu este tradus.
- `src/i18n/useFormValidation.ts`: mesaje de validare localizate pentru formulare.
- `src/components/ui/LanguageSelector.tsx`: selector comun reutilizat în antet și Setări, cu aplicare și salvare imediată, independent de butonul de salvare a profilului.
- `tests/i18n.test.tsx`: teste React în jsdom pentru ambele limbi, sincronizarea selectoarelor, persistență, pagini, filtre, importuri, mesaje și validare.

Pentru o funcționalitate nouă, adaugă cheile în ambele cataloage și folosește `useTranslation()` în componente. Folosește interpolare pentru propoziții dinamice și cheile `_one`, `_few`, `_other` unde sunt necesare forme de plural. Păstrează în stare identificatori sau chei de mesaje, nu texte deja traduse, astfel încât mesajele existente să reacționeze la schimbarea limbii. Folosește `useLocale()` pentru afișarea datelor și numerelor.

```powershell
npm.cmd run test:i18n
```

Aceste teste verifică DOM-ul și comportamentul React în jsdom; nu reprezintă verificare vizuală într-un browser real.

## Catalog interactiv de cursuri

Pagina Materiile mele / My courses folosește aceeași listă comună de cursuri ca Dashboard și detaliile materiilor. Importul demonstrativ existent alimentează catalogul imediat și după reîncărcare; nu există un set separat de cursuri pentru catalog.

- Căutare instantanee după titlu, profesor sau cod, fără diferențe de majuscule și diacritice.
- Filtre combinabile pentru toate cursurile / favorite, sursă și domeniu. Filtrele și căutarea sunt păstrate în URL; tastarea nu adaugă câte o intrare în istoricul browserului.
- Sortare A–Z / Z–A cu Intl.Collator, în funcție de limba interfeței, fără modificarea ordinii datelor comune.
- Buton de favorite separat de linkul cursului, cu etichete RO/EN, stare `aria-pressed` și acces prin tastatură. Favoritele sunt comune între Dashboard și catalog.
- Sursa este afișată pe fiecare card, iar cursurile importate au un indicator discret de mod demonstrativ.
- Stări distincte pentru catalog gol, favorite goale și căutare fără rezultate, cu acțiuni de import sau resetare.

Favoritele și sortarea sunt salvate în localStorage sub cheia `academic-hub-catalog-v1`, schema versiunea 1. Favoritul este identificat prin perechea platformă + ID curs; rămâne asociat cursului la reimport. Preferințele nevalide folosesc valorile implicite cu avertizare. Dacă salvarea este blocată, preferințele funcționează în memoria sesiunii și catalogul afișează o avertizare. Numele originale ale cursurilor, profesorilor, secțiunilor și activităților sunt păstrate. Navigarea continuă către paginile de detalii existente, inclusiv secțiunea General cu Anunțuri și Teme proiect pentru ASD – IE 2.

Fișierele principale sunt `src/pages/Courses.tsx`, `src/components/ui/index.tsx`, `src/hooks/useCatalog.tsx` și `src/data/catalogPreferences.ts`. Providerul preferințelor este montat în `src/App.tsx`; etichetele sunt în cele două cataloage de traduceri. Layoutul responsive și stilurile pentru butoane și filtre sunt în `src/index.css`.

```powershell
npm.cmd run test:catalog
```

Testele catalogului verifică căutarea, favoritele prin tastatură, sortarea, filtrele, persistența, importul repetat, detaliile existente, stările goale și erorile de stocare. Cursurile și integrarea e-Learning rămân demonstrative; catalogul, favoritele și filtrele sunt funcționale local.

## Documente locale și arhive ZIP

Fiecare pagină de materie include un spațiu de documente separat de programa și activitățile existente. Secțiunile disponibile sunt General, Cursuri, Seminare, Laboratoare și Teme, cu etichete RO/EN. Anunțuri și Teme proiect din cursul ASD rămân activități; nu sunt transformate în fișiere fictive.

Se pot încărca PDF, DOCX, PPTX, TXT și imagini raster PNG/JPG/JPEG/GIF/WebP/BMP/AVIF, maximum 50 MiB per fișier. Se afișează numele original, tipul, dimensiunea, secțiunea și acțiunile. SVG, HTML și alte tipuri sunt respinse. Dacă un lot conține un tip neacceptat sau un fișier prea mare, întregul lot este respins înainte de salvare. Datele și octeții sunt salvați atomic în IndexedDB, în baza `academic-hub-documents`, cu ID-uri stabile. Catalogul și preferințele continuă să folosească localStorage, fără documente binare în acesta.

Previzualizarea PDF folosește PDF.js și un worker livrat de aplicație, fără CDN sau URL-uri de document externe. Se redă câte o pagină pe canvas, cu navigare înainte/înapoi. Nu sunt construite straturi pentru scripturi, linkuri, formulare sau atașamente PDF. Imaginile raster folosesc URL-uri Blob temporare; acestea sunt eliberate la închiderea previzualizării. TXT este afișat ca text React, niciodată ca HTML; previzualizarea este limitată la primul MiB. Fișierele DOCX/PPTX pot fi stocate și descărcate, dar nu au previzualizare. Fișierele deteriorate sau PDF-urile criptate/neacceptate pot necesita o aplicație externă; originalul rămâne disponibil pentru descărcare.

Ștergerea unui fișier încărcat necesită confirmare într-un dialog accesibil și elimină atât metadatele, cât și octeții locali. Fișierul original de pe computer nu este modificat. Exemplul TXT demo este creat doar prin butonul explicit „Adaugă fișier demo TXT”; are octeți reali salvați local și este identificat clar ca exemplu neoficial. Butonul nu creează duplicate. Exemplul demo nu are acțiune de ștergere; fișierele încărcate de utilizator pot fi șterse.

### Cum testezi cele trei descărcări

1. **Descarcă materia ZIP / Download course ZIP:** pornește aplicația, deschide o materie, selectează secțiunea și încarcă unul sau mai multe fișiere (sau adaugă exemplul TXT). Apasă butonul din spațiul documentelor. Arhiva conține numai fișierele acelei materii.
2. **Descarcă toate materiile ZIP / Download all courses ZIP:** adaugă fișiere în două materii, apoi mergi la Materiile mele și apasă butonul de deasupra catalogului. Sunt incluse toate materiile din catalog cu documente locale disponibile, indiferent de filtrele de căutare sau favorite.
3. **Selectează și descarcă / Select and download:** deschide dialogul din catalog sau dintr-o materie, bifează o materie întreagă sau fișiere individuale și apasă „Descarcă selecția ZIP”. Doar fișierele bifate sunt incluse. Fără selecție, butonul este dezactivat.

Arhivele sunt create cu JSZip și au structura `Nume materie/Secțiune/Nume fișier`. Numele originale sunt păstrate unde sunt valide; separatoarele, caracterele de control, numele Windows rezervate și căile de traversare sunt neutralizate. Coliziunile primesc sufixe numerice, inclusiv coliziuni între materii cu același nume. Numele secțiunilor din ZIP sunt canonice în română pentru stabilitate, indiferent de limba interfeței. Nu se generează arhive goale și nu se inventează fișiere pentru activități sau pentru documente fără octeți. Fișierele indisponibile sunt omise cu un mesaj explicit; dacă toate lipsesc, nu se descarcă nimic.

Limita unei arhive este 250 MiB de date originale, deoarece arhiva se construiește în memoria browserului. Progresul include citirea fișierelor și generarea ZIP. Butoanele sunt dezactivate cât timp rulează o operațiune. Erorile de stocare, fișierele indisponibile și eșecurile la inițierea descărcării sunt afișate în limba curentă. Browserul nu oferă confirmarea salvării efective pe disc: mesajul indică inițierea descărcării, iar utilizatorul trebuie să verifice lista de descărcări.

Fișierele rămân în același browser și pe aceeași origine după refresh; ștergerea datelor site-ului, modul privat, schimbarea profilului browserului sau a adresei locale poate elimina ori izola accesul la ele. Nu există copie pe server sau sincronizare între dispozitive. Niciun conținut UNITBV autentificat nu este accesat; nu sunt solicitate parole, cookie-uri sau tokenuri.

### Fișiere principale și teste

- `src/types/documents.ts`: modelul documentelor și secțiunile stabile.
- `src/data/documentStorage.ts`: IndexedDB, metadate și octeți, tranzacții atomice.
- `src/documents/files.ts`, `createZip.ts`: validarea extensiilor, limite, nume sigure și generarea arhivelor din octeți reali.
- `src/hooks/useDocuments.tsx`: stare comună, încărcare, ștergere, exemplu demo și descărcări.
- `src/components/documents/`: spațiul materiei, previzualizări PDF/imagine/text, selecția ZIP, controalele catalogului și mesaje.
- `src/components/ui/Modal.tsx`: dialog nativ cu focus și închidere prin Escape.
- `src/App.tsx`, `src/pages/CourseDetails.tsx`, `src/pages/Courses.tsx`: integrarea în aplicația existentă.
- `src/locales/ro.json`, `en.json`, `src/index.css`: traduceri și stiluri responsive.
- `tests/documents.test.tsx`, `pdfPreview.test.tsx`, `documentSetup.ts`: teste IndexedDB, conținut ZIP, upload, ștergere, previzualizare și tratarea erorilor. Testele existente folosesc același mediu IndexedDB simulat.

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run test:i18n
npm.cmd run test:catalog
npm.cmd run test:documents
```

Testele folosesc fake-indexeddb și jsdom; testul PDF verifică integrarea cu API-ul de randare, folosind un renderer simulat. Ele nu înlocuiesc verificarea vizuală într-un browser real. Documentele încărcate și descărcările ZIP sunt funcționale local; integrarea universitară și exemplul TXT rămân demonstrative.

### ZIP direct din cardul materiei

Fiecare card din Materiile mele / My Courses include la bază un buton verde, pe toată lățimea conținutului: „Descarcă tot (.ZIP)” / „Download all (.ZIP)”. Butonul este separat de linkul paginii de detalii și de favorite. Numărul afișat include fișierele locale ale materiei cu date Blob valide și resursele e-Learning declarate descărcabile de provider. Cardul precizează când acestea sunt disponibile la cerere; octeții sunt verificați efectiv la descărcare. Dacă numărul este zero, butonul este dezactivat și apare explicația de încărcare a documentelor din pagina materiei.

Pentru testare, încarcă fișiere în două materii, revino la catalog și apasă butonul unui card. Arhiva trebuie să conțină doar folderul acelei materii și subfolderele secțiunilor sale; pagina de detalii nu se deschide. În timpul generării, cardul afișează indicator și procent, iar clicurile repetate sunt dezactivate. Schimbă limba pentru a verifica eticheta RO/EN. Un card fără fișiere are numărul zero și buton inactiv. Opțiunile globale de descărcare a tuturor materiilor și de selecție rămân deasupra catalogului.

Componenta `src/components/documents/CourseCardZip.tsx` reutilizează `useDocuments().downloadZip([course])`; nu există o a doua implementare ZIP. `CourseCard` din `src/components/ui/index.tsx` o activează prin proprietatea `showZipDownload`, folosită de pagina catalogului. Dashboard păstrează cardurile sale existente. Inventarul de fișiere disponibil este verificat în provider la încărcare, după modificări și înainte de generarea ZIP; verificarea finală din generator protejează și împotriva fișierelor dispărute între timp.


## Sincronizare manuală e-Learning — arhitectură

Sincronizarea metadatelor pornește exclusiv din butonul „Sincronizează” / „Sync Now” de pe pagina Conectare e-Learning. Nu există apeluri ale providerului la pornirea aplicației, refresh, revenirea în pagină, schimbarea limbii, schimbarea facultății sau trecerea timpului. Restaurarea metadatelor și citirea fișierelor deja salvate local nu reprezintă sincronizare. Importul explicit de cursuri demo este o acțiune separată: adaugă cursurile, fără a lista resursele și fără a modifica ultima sincronizare reușită.

### Contract și provider

`ELearningProvider` din `src/types/index.ts` definește:

```ts
readonly id: string
readonly mode: 'demo' | 'authorized'
listCourses(preferences?: ELearningPreferences): Promise<Course[]>
listCourseResources(courseId: string): Promise<ELearningResource[]>
downloadResource(resourceId: string): Promise<Blob>
```

ID-ul resursei este un identificator opac stabil, unic în cadrul providerului, fără URL autentificat. Metadatele conțin provider, curs, secțiune, nume original, tip MIME, dimensiune, timestamp de actualizare și disponibilitate. Nu există câmpuri pentru parole, cookie-uri sau tokenuri. `MockELearningProvider` implementează toate metodele folosind numai exemple locale: câte un TXT pentru cele patru cursuri și un CSV suplimentar pentru ASD. Nu există acces live la UNITBV, iar timestampurile resurselor demo sunt fixe. `getCourses()` rămâne ca alias de compatibilitate, fără a fi folosit pentru sincronizare.

`src/providers/synchronize.ts` listează cursurile și resursele numai când acțiunea manuală este invocată. Resursele sunt deduplicate prin provider + curs + ID; timestampurile normalizate și metadatele sunt comparate pentru a calcula numărul fișierelor noi sau actualizate. Metadatele mai vechi nu înlocuiesc o versiune cunoscută mai nouă. Resursele care dispar dintr-o listare completă sunt păstrate ca indisponibile, fără ștergerea documentelor studentului. Nu se descarcă octeți în această etapă.

`src/hooks/useELearning.ts` expune stările `idle`, `syncing`, `success`, `error`, blochează cererile repetate și salvează `resources`, `lastSuccessfulSyncAt`, `lastSyncSummary` în snapshotul localStorage existent `academic-hub-elearning-v1`. Salvările din versiunea anterioară sunt migrate cu resurse goale și fără timestamp de sincronizare. O eroare de listare sau de salvare păstrează metadatele și timestampul ultimei operațiuni reușite; interfața nu raportează succes dacă salvarea eșuează. Mesajele și datele sunt afișate în RO/EN.

### Resurse și ZIP

`src/documents/providerResources.ts` conectează metadatele sincronizate la același provider de documente, aceleași carduri și același generator JSZip. Resursele sunt vizibile după sincronizare, dar `downloadResource()` este apelat numai la o acțiune explicită de descărcare sau o previzualizare suportată. Previzualizarea unui format neacceptat nu descarcă resursa automat.

Octeții primiți sunt verificați și salvați în IndexedDB, separat de documentele încărcate de utilizator și de metadatele din localStorage. O versiune cache cu același timestamp și aceeași dimensiune este refolosită; o resursă actualizată este descărcată din nou numai când este cerută. Descărcările nu schimbă timestampul sincronizării metadatelor.

Resursele providerului pot avea orice extensie și tip MIME; descărcarea și ZIP-ul nu aplică lista de extensii permisă pentru upload. Numele și extensiile originale sunt păstrate conform regulilor existente de nume sigure și duplicate. Formatele necunoscute sunt doar descărcate, fără randare HTML sau execuție de conținut. Limitele existente de dimensiune și previzualizare rămân aplicabile. Încărcările de la student păstrează validarea de tipuri existentă.

O resursă inaccesibilă sau o descărcare eșuată produce un mesaj clar. Într-un ZIP mixt, fișierele disponibile rămân incluse, iar cele eșuate sunt raportate ca omise. Dacă nu se poate obține niciun fișier, nu se descarcă o arhivă goală. Butoanele ZIP pe materie păstrează izolarea după curs; descărcarea globală și selecția continuă să funcționeze.

### Testare manuală

1. Pornește aplicația: `npm.cmd run dev`. Deschide Conectare e-Learning. La pornire sau refresh, starea este în așteptare și se afișează numai ultimul rezultat salvat.
2. Apasă „Importă cursurile demo” dacă dorești doar lista de cursuri. Nu sunt sincronizate resurse.
3. Apasă „Sincronizează”. Primul rezultat demo este 5 fișiere noi, 0 actualizate. Se salvează momentul reușitei și metadatele; nu se descarcă fișiere.
4. Apasă din nou. Rezultatul este 0 noi, 0 actualizate, fără duplicate. Pentru a verifica actualizările de conținut, testele injectează un provider cu timestamp modificat; UI-ul nu pretinde că datele demo fixe s-au schimbat.
5. Mergi la Materiile mele și apasă ZIP pe ASD. Sunt descărcate numai cele două resurse demo ale acestui curs, cu TXT și CSV în folderul General. O a doua descărcare folosește cache-ul IndexedDB. Fișierele personale încărcate în aceeași materie sunt incluse normal.
6. Reîncarcă pagina. Cursurile, favoritele, resursele și ultimul rezultat rămân salvate, fără un nou apel de sincronizare. Verifică aceleași operațiuni și în engleză.

```powershell
npm.cmd run test:sync
```

`tests/sync.test.tsx` verifică lipsa apelurilor automate, blocarea cererilor repetate, deduplicarea, detectarea actualizărilor, migrarea datelor, persistența, eșecurile, descărcarea la cerere, cache-ul, extensiile arbitrare și izolarea ZIP-urilor pe curs. Testele existente pentru catalog, bilingvism, documente și PDF rămân disponibile.

### Ce lipsește pentru acces UNITBV real

Nu există un provider UNITBV autorizat implementat sau un mecanism de autentificare în această aplicație. Este necesar acordul universității, confirmarea serviciilor Moodle/API disponibile și activarea funcțiilor și permisiunilor necesare pentru listarea cursurilor, resurselor și descărcarea fișierelor în limita accesului studentului. Politicile instanței, rolurile și documentația API trebuie stabilite cu administratorii UNITBV; nu se presupune că vreun endpoint este deja activ.

Un viitor adaptor trebuie conectat la un serviciu autorizat și administrat corespunzător, cu autentificarea gestionată în afara acestui UI. Interfața și contractul actual nu cer și nu stochează parole universitare, cookie-uri de sesiune sau tokenuri. Nu există scraping de pagini autentificate sau mecanisme de ocolire a permisiunilor. Referințe oficiale pentru configurarea administrativă: [Moodle External Services](https://moodledev.io/docs/5.1/apis/subsystems/external) și [Using web services](https://docs.moodle.org/en/Using_web_services).


## Corecția importului demo după sincronizarea manuală

Investigația a urmărit pagina Conectare e-Learning, handlerul `importDemo()`, contractul providerului, metoda `listCourses()`, actualizarea stării comune și salvarea/restaurarea localStorage. Folderul nu conține un repository Git, deci nu a fost disponibilă o comparație istorică. Pe stocare curată, importul celor patru cursuri funcționa în testele existente; nu s-a identificat o incompatibilitate între numele metodei apelate și interfața providerului.

Au fost reproduse trei defecte înaintea corecției:

1. Snapshotul era validat integral. O singură resursă de sincronizare incompatibilă invalida inclusiv cele patru cursuri valide, iar citirea revenea la o listă goală. Noile câmpuri de sincronizare puteau astfel afecta restaurarea importului anterior.
2. `persist()` modifica starea React înainte de salvare și captura eroarea localStorage fără a o propaga. `importDemo()` afișa apoi succes chiar dacă importul nu fusese salvat și urma să dispară la refresh.
3. Mesajul importului era plasat doar după întregul grid al conexiunii și sincronizării, nu lângă butonul apăsat. Extinderea panoului de sincronizare făcea feedbackul greu de observat. Browserul utilizatorului nu a fost disponibil pentru inspecție; cauza exactă a sesiunii sale nu poate fi confirmată numai din aceste teste.

Corecția păstrează furnizorul demo și datele originale. Salvarea trebuie să reușească înainte de actualizarea stării comune și de raportarea succesului. La eșec, cursurile și ultima sincronizare reușită sunt păstrate, iar butonul poate fi folosit din nou. Un răspuns demo gol sau invalid oprește importul cu eroare explicită. Snapshotul curent este urmărit și printr-o referință, astfel încât acțiunile consecutive folosesc cele mai recente preferințe.

Restaurarea recuperează cursurile și resursele valide independent, păstrează preferințele și timestampurile valide și afișează avertizare pentru datele incompatibile. Datele brute originale nu sunt modificate la citire. La prima scriere explicită, o copie exactă este salvată în `academic-hub-elearning-recovery-v1`; dacă există deja o copie diferită, se folosește un sufix numeric. Dacă această copie sau salvarea principală eșuează, importul/sincronizarea nu raportează succes și nu înlocuiește snapshotul existent. JSON-ul imposibil de interpretat nu este inventat sau „reparat” prin fabricarea de cursuri: este păstrat în copie, iar datele demo sunt obținute din provider prin acțiunea explicită a utilizatorului.

Mesajele de import sunt acum lângă butonul de import, iar mesajele sincronizării lângă butonul Sync Now. Erorile sunt anunțate prin `role="alert"`, în RO/EN. Linkul către materiile importate este în același panou cu importul. Instrucțiunea explică separat: importul adaugă cele patru cursuri; butonul Sincronizează descoperă cele cinci materiale demo. Nu există sincronizare automată și nu există acces la materiale UNITBV reale.

Fișiere modificate pentru corecție: `src/hooks/useELearning.ts`, `src/data/elearningStorage.ts`, `src/pages/ELearningConnection.tsx`, `src/locales/ro.json`, `src/locales/en.json`, `package.json`, `README.md`, `tests/i18n.test.tsx`; fișier nou: `tests/importRegression.test.tsx`. Nu au fost modificate baza IndexedDB, documentele încărcate, favoritele sau generatorul ZIP.

### Pașii exacți de verificare

- Înainte de modificare: au fost rulate testele existente pentru sync/catalog/i18n (39 trecute), apoi trei teste noi de regresie. Toate trei au eșuat: 4 cursuri valide deveneau 0, o salvare respinsă producea `elearning.success`, iar feedbackul lipsea din panoul butonului.
- După modificare: testele verifică importul în română, apariția imediată a celor patru titluri în Dashboard și Materiile mele, remount-ul aplicației cu restaurare din localStorage și fără apel automat al providerului.
- Reimportul verifică 0 cursuri noi și 4 reîmprospătate, fără duplicate; două sincronizări manuale verifică 5 resurse noi apoi 0 noi/0 actualizate.
- Datele incompatibile sunt injectate cu un curs valid, un curs invalid, o resursă validă și una invalidă. Se verifică recuperarea datelor valide, păstrarea brută originală, copia de recuperare și păstrarea documentelor IndexedDB și a favoritelor.
- Sunt simulate erori de quota/salvare, eșecul providerului și o listă goală. Se verifică absența succesului fals, mesajele vizibile și posibilitatea unei reîncercări reușite.

```powershell
npm.cmd run test:import
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd exec vitest run tests/importRegression.test.tsx tests/sync.test.tsx tests/documents.test.tsx tests/pdfPreview.test.tsx tests/catalog.test.tsx tests/i18n.test.tsx -- --environment jsdom
```

Pentru verificarea manuală: deschide `/elearning`, apasă „Importă cursurile demo” și urmărește rezultatul imediat sub buton. Deschide Dashboard și Materiile mele pentru cele patru cursuri, apoi reîncarcă pagina. Pentru materiale, revino la Conectare e-Learning și apasă explicit „Sincronizează”; apoi deschide ASD – IE 2 sau folosește ZIP-ul cursului. Materialele sunt doar exemple demo, fără autentificare UNITBV.


## Chrome extension: manual visible-course import (experimental)

The separate `extension/` folder contains a no-build Manifest V3 popup, service worker and explicitly injected course-card reader. The existing demo import, manual demo synchronization, documents/ZIPs, favorites, bilingual interface, settings and planner remain available.

Start the app from this folder in PowerShell:

```powershell
npm.cmd run dev -- --port 5173 --strictPort
```

In Chrome, open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select this project's `extension` folder. Sign in normally on the official UNITBV dashboard, then use the popup's **Detect courses**, review checkbox and **Import to Academic Hub**. In the new local review tab, request the list and confirm the import. Browser-imported course metadata is stored separately from demo data and appears immediately in the shared catalog/dashboard. Use the same local address as your existing app data.

See [extension/README.md](extension/README.md) for complete setup, testing steps, security boundaries, limitations, API references and the full created/modified file list. The local bridge accepts only `http://localhost:5173` and `http://127.0.0.1:5173`; other ports/deployments are intentionally unsupported. It uses Chrome external messaging and an expiring one-time code bound to the new review tab, with no HTTP write endpoint. The extension requests no university credentials or cookie access and performs no background scraping or file downloads. The actual authenticated UNITBV DOM still requires manual validation; unsupported structures produce an error instead of invented courses.

```powershell
npm.cmd run test:extension
npm.cmd run typecheck
npm.cmd run build
```


### Extension detection update (v0.1.1)

Use the popup's **Open UNITBV courses** button for `https://elearning.unitbv.ro/my/courses.php` (recommended); `/my/` remains supported. After clicking Detect, the extension performs bounded retries for dynamic Moodle cards and shows separate no-card, missing-link, unsupported-layout, script-failure and communication messages. Moodle's displayed `aria-hidden` course-title spans are supported without reading hidden accessibility labels. See [extension/README.md](extension/README.md#detection-correction-diagnosis-and-verification) for diagnosis, verified markup sources, reload/testing steps and limitations. Live authenticated UNITBV detection still requires manual verification.


### Extension v0.2.0: manual course structure metadata

After importing a course title from the listing, manually open its UNITBV `/course/view.php?id=…` page, expand the desired sections and use **Sincronizează materia deschisă / Sync current course**. Review the extracted sections, supported activity types, same-origin links, visible extensions and explicit deadlines in the popup, then review/confirm again in Academic Hub. This updates the matching existing course without changing favorite/document keys. Metadata-only resources are displayed separately and are excluded from ZIPs; no university file bytes are downloaded. Missing items in partial page captures are retained rather than treated as deletions. See [extension/README.md](extension/README.md#v020-explicit-current-course-metadata-synchronization) for v0.2.0 reload/test steps, schema boundaries, changed files and limitations.


### Extension v0.2.1: course-page validation debug

The confirmed live diagnostic showed `/my/courses.php` with `course_path`: synchronization was attempted on the listing, not the individual course page. Use **Detect courses** there, then manually open the actual `/course/view.php?id=…` course and use **Sync current course**. ID `239` is explicitly covered by regression tests. Empty visible course content now previews with a warning, while malformed payloads still fail with exact safe reason/field diagnostics. Website and extension execute one shared runtime schema. Reload the extension to **0.2.1** and see [extension/README.md](extension/README.md#v021-validation-tracing-and-id239-regression) for the confirmed trace, changed files and retest instructions.


### Imported UNITBV course details: compact activity browser

This presentation update preserves the extension/import schema, saved metadata, favorites, local documents and all ZIP actions. Chrome-imported course details and the existing website import preview now share compact, searchable activity rows inside collapsible sections. Headers retain source section names/order and show activity counts. All/Documents/Assignments/Announcements/Links filters combine with accent-insensitive title search. Forums are grouped with announcements; folders and quizzes remain available under All/search. Long courses initially open only the first section; short previews stay expanded. Expand all, collapse all and each header are keyboard-operable.

Activity icons, readable type labels and separate accent colors distinguish blue file resources, amber assignments/deadlines, violet announcements/forums, teal links, pink quizzes and yellow folders. Known imported file extensions produce uppercase format badges; assignment names/extensions never turn an assignment into a file. Original deadline text is retained in a compact calendar badge without guessing dates/time zones. Small Open in UNITBV actions use validated same-origin original activity links. Metadata-only status explains that resources are not locally downloaded or included in ZIPs. The local document manager and its ZIP controls remain below the imported activity browser.

To test:

1. Run `npm.cmd run dev`, open My Courses and select an already synchronized Chrome-imported UNITBV course, such as Etica în afaceri. No extension reload or reimport is needed for this website UI update; existing metadata is reused. A title-only course shows an informative empty state until its sections are synchronized through the existing flow.
2. Expand/collapse individual sections and use the all-section controls. Confirm names/order and total counts match the original metadata. Use Tab, Enter and Space to operate the controls; focus should be visible.
3. Search a title, including without Romanian accents, then combine it with each type filter. Reset/clear to restore all sections. Assignments must stay under Assignments even if their title ends in `.pdf`; folders/quizzes remain distinguishable under All.
4. Verify PDF/DOCX/PPTX/XLSX badges only for file resources with known imported extension metadata. Unknown formats should show the file type without a guessed format badge. Check calendar badges against original deadline text.
5. Open an activity in UNITBV using its small row action. It opens in a new tab; Academic Hub does not prefetch or store its bytes. UNITBV handles the link after that explicit click. Unknown/unvalidated activity links show Link unavailable. Metadata-only file rows show Not downloaded.
6. Switch Romanian/English in the website header. Interface labels change instantly while source titles, query text and deadlines remain unchanged.
7. Check desktop, tablet (~768 px) and mobile (~360 px) widths. Rows stack their action on mobile, filters wrap, long titles wrap and sections remain operable without horizontal scrolling.
8. Verify uploaded files and existing per-course/selected/global ZIP behavior still work. Imported metadata must not create ZIP entries without actual locally available bytes.

Created: `src/components/ui/activityPresentation.ts`, `src/components/ui/BrowserSectionsView.css`, `tests/courseActivities.test.tsx`.
Modified: `src/components/ui/BrowserSectionsView.tsx`, `src/components/ui/BrowserCourseDetails.tsx`, `src/index.css` (removed obsolete large-row styles), `src/locales/ro.json`, `src/locales/en.json`, `package.json`, `README.md`.

UI interaction tests: `npm.cmd run test:course-ui`. Required validation: `npm.cmd run typecheck` and `npm.cmd run build`. The automated suite covers filters/search, keyboard accordions, links, safe source text, format/classification safeguards, bilingual controls, and preservation of the input records. Browser-based visual inspection was unavailable in this environment; verify the viewport checks above in the running website.

# Academic Hub — Known Issues, Limitations & Unverified Areas

**Baseline Git Commit:** `79f43e2`  
**Last Updated:** 2026-10-29 (`Europe/Bucharest`)

Acest document centralizează limitările tehnice cunoscute, aspectele care necesită verificare live și dependențele externe ale proiectului.

---

## 1. Aspecte Implementate în Cod, dar Neverificate Live (`[IMPLEMENTAT / NEVERIFICAT LIVE]`)

### KI-001: Verificarea E2E pe DOM-ul Live `https://elearning.unitbv.ro/`
- **Descriere**: Scripturile extensiei (`extension/content-script.js`, `extension/course-page.js`, `extension/folder-page.js`, `extension/download-in-page.js`, `extension/sync-all-jobs.js`) sunt acoperite de suitele de teste din depozit (504 teste unice trecute documentate pe baseline-ul `79f43e2`), însă testele automate rulează pe structuri DOM sintetice în `jsdom`.
- **Impact**: Cadrele didactice sau administratorii Moodle pot folosi șabloane de curs atipice, pluginuri Moodle personalizate sau restricții de acces condiționat care pot necesita ajustarea selectorilor DOM.
- **Plan de rezolvare**: Testare manuală E2E cu extensia încărcată în Chrome (`chrome://extensions` -> Load unpacked) într-o sesiune autentificată de student în **Faza 9**.

### KI-002: Conectivitatea cu un Proiect Supabase Live și Livrarea Emailurilor SMTP
- **Descriere**: Fluxul de autentificare PKCE (`src/auth/*`) și șabloanele bilingve din `docs/email-templates/` sunt verificate prin teste unitare și de integrare, dar livrarea efectivă a emailurilor de confirmare și recuperare a parolei depinde de configurarea unui proiect Supabase activ și a unui serviciu SMTP.
- **Plan de rezolvare**: Validare live în **Faza 9**.

### KI-003: Neexecutarea Testelor în Sesiunea Curentă de Planificare
- **Descriere**: Rezultatul de **504 teste unice trecute, 0 eșuate, `typecheck` și `build` reușite** provine din validarea anterioară documentată pe baseline-ul `79f43e2`. În sesiunea curentă de creare a memoriei proiectului s-a efectuat doar un audit read-only, fără rularea comenzilor de test/build.
- **Plan de rezolvare**: Rularea verificării tehnice cu aprobarea utilizatorului la deschiderea Fazei 9.

---

## 2. Limitări Tehnice și de Arhitectură Cunoscute (`[IMPLEMENTAT]`)

### KI-004: `externally_connectable` Limitat la `localhost` în `extension/manifest.json`
- **Descriere**: În versiunea `0.6.0`, `externally_connectable.matches` acceptă doar `http://localhost/extension-import` și `http://127.0.0.1/extension-import`.
- **Impact**: Extensia funcționează local în modul de dezvoltare, dar nu poate comunica încă cu un domeniu web public HTTPS de producție.
- **Plan de rezolvare**: Adăugarea domeniului HTTPS de producție în `extension/manifest.json` înainte de publicarea în Chrome Web Store (**Faza 14**).

### KI-005: `host_permissions` Limitat la `https://elearning.unitbv.ro/*`
- **Descriere**: Extensia este configurată în prezent exclusiv pentru domeniul e-learning al UNITBV.
- **Impact**: Pentru alte universități din România sau internaționale, extensia va necesita fie adăugarea domeniilor partenere, fie trecerea la `optional_host_permissions` acordate dinamic de utilizator.
- **Plan de rezolvare**: Planificat pentru **Faza 14** (România) și **Faza 15** (Internațional).

### KI-006: Limite de Extracție DOM și Vizibilitate pe Pagina de Curs
- **Descriere**: `extension/course-page.js` extrage doar secțiunile și activitățile prezente în DOM-ul paginii curente (cu limite de siguranță de maximum 100 de secțiuni și 1.000 de activități per curs). Dacă un curs Moodle folosește modul „O secțiune pe pagină” (server-side pagination), secțiunile neafișate în pagina curentă nu sunt extrase automat fără navigarea pe ele.
- **Atenuare existentă**: Smart Sync (`src/data/browserSections.ts`) este aditiv și nu șterge niciodată secțiunile sincronizate anterior.

### KI-007: Stocarea Locală Depinde de Cota Browserului (`IndexedDB` / `localStorage`)
- **Descriere**: Deoarece fișierele sunt salvate local în `IndexedDB`, ștergerea datelor site-ului din setările Chrome sau utilizarea unui profil temporar/Incognito duce la pierderea fișierelor descărcate local.
- **Atenuare existentă**: Aplicația detectează erorile de cotă (`QuotaExceededError`) și le raportează bilingv utilizatorului.

---

## 3. Constrângeri Juridice și Comerciale Deschise (`[PLANIFICAT]`)

### KI-008: Absența Aprobărilor Juridice și Instituționale Formale
- **Descriere**: În acest stadiu nu există încă:
  - Un audit juridic formal semnat de un avocat privind conformitatea GDPR, drepturile de autor sau termenii de utilizare ai platformelor universitare.
  - Acorduri oficiale de parteneriat semnate cu UNITBV sau cu alte universități.
  - Verificarea și semnarea contractelor comerciale cu furnizorii AI privind retenția datelor (Zero Data Retention nu este garantat implicit fără verificarea contractului și a setărilor API).
- **Plan de rezolvare**: Abordat explicit în **Fazele 9, 10 și 12** (vezi `LEGAL_COMPLIANCE.md`).
